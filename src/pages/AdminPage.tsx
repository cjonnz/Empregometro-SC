import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import {
  fetchAdminReports,
  fetchAdminUsers,
  fetchAdminRoles,
  grantAdminRole,
  revokeAdminRole,
  adminSetUserSuspension,
  adminUpdateCompanyStatus,
  adminUpdateReviewStatus,
  adminUpdateSalaryStatus,
  adminUpdateInterviewStatus,
  adminUpdateReportStatus,
  seedInitialCatalogIfAdminEmpty,
} from "../lib/firebase";
import { INITIAL_COMPANIES, INITIAL_REVIEWS } from "../data/initialData";
import {
  JOINVILLE_MUNICIPAL_INDICATORS,
  EXCLUDED_OR_AUDITED_ENTITIES,
  JOINVILLE_MUNICIPAL_DISCLAIMER,
} from "../data/municipalIndicators";
import { getCompanyDisplayScore, safeExternalUrl } from "../lib/companyMetrics";
import { AdminMarketTrendsWidget } from "../components/admin/AdminMarketTrendsWidget";
import { AdminDirectoryConsole } from "../components/admin/AdminDirectoryConsole";
import { ReviewCard } from "../components/ReviewCard";
import { buildNationalDirectoryCatalog } from "../lib/directoryService";
import {
  Company,
  Review,
  SalaryReport,
  InterviewReport,
  Report,
  AdminUserRecord,
  AdminRoleRecord,
  NationalDirectoryDataset,
} from "../types";
import { SEO } from "../components/SEO";
import {
  ShieldCheck,
  Building2,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Lock,
  Download,
  RefreshCw,
  Search,
  Globe,
  Clock,
  ExternalLink,
  Database,
  Users,
  Ban,
  UserCheck,
  ChevronDown,
  Banknote,
  MessageSquareQuote,
  KeyRound,
  UserPlus,
  Trash2,
  X,
  CheckCheck,
  Eye,
  Crown,
  Layers,
} from "lucide-react";

interface AdminPageProps {
  companies: Company[];
  reviews: Review[];
  salaries?: SalaryReport[];
  interviews?: InterviewReport[];
  directoryDataset?: NationalDirectoryDataset;
  onRefreshData: () => void;
}

type ModerationTarget =
  | { kind: "company"; id: string; title: string; status: "rejected" }
  | {
      kind: "review";
      id: string;
      title: string;
      companyId?: string;
      status: "flagged" | "rejected";
      authorUid?: string;
      wasApproved?: boolean;
    }
  | { kind: "salary"; id: string; title: string; status: "rejected" }
  | { kind: "interview"; id: string; title: string; status: "rejected" };

function moderationPriority(status?: string): number {
  if (status === "flagged") return 0;
  if (status === "pending") return 1;
  if (status === "rejected") return 3;
  return 2;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  companies,
  reviews,
  salaries = [],
  interviews = [],
  directoryDataset,
  onRefreshData,
}) => {
  const { currentUser, openAuthModal, showToast } = useAuth();
  const [activeAdminTab, setActiveAdminTab] = useState<
    | "dashboard"
    | "directory"
    | "pending_companies"
    | "companies"
    | "reviews"
    | "salaries"
    | "interviews"
    | "users"
    | "reports"
    | "moderators"
  >("dashboard");

  const resolvedDirectoryDataset = useMemo(
    () => directoryDataset || buildNationalDirectoryCatalog(companies),
    [directoryDataset, companies]
  );

  const [reports, setReports] = useState<Report[]>([]);
  const [usersList, setUsersList] = useState<AdminUserRecord[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);
  const [bootstrapEmails, setBootstrapEmails] = useState<string[]>([]);
  const [loadingAdminLists, setLoadingAdminLists] = useState(false);
  const [seedingCatalog, setSeedingCatalog] = useState(false);
  const [isConferencePreviewOpen, setIsConferencePreviewOpen] = useState(false);

  const vipPreviewReview = useMemo(
    () => INITIAL_REVIEWS.find((r) => r.id === "rev-whirlpool-vip-1") || INITIAL_REVIEWS.find((r) => r.isVip) || null,
    []
  );
  const whirlpoolPreviewCompany = useMemo(
    () => INITIAL_COMPANIES.find((c) => c.id === "comp-12") || null,
    []
  );

  useEffect(() => {
    if (!isConferencePreviewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsConferencePreviewOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isConferencePreviewOpen]);

  // Filters & Pagination
  const [companySearch, setCompanySearch] = useState("");
  const [companyStatusFilter, setCompanyStatusFilter] = useState<
    "all" | "approved" | "pending" | "rejected"
  >("all");
  const [companyTerritoryFilter, setCompanyTerritoryFilter] = useState<
    "all" | "joinville" | "regiao_de_joinville"
  >("all");
  const [companySegmentFilter, setCompanySegmentFilter] = useState("");
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewStatusFilter, setReviewStatusFilter] = useState<
    "all" | "pending" | "approved" | "flagged" | "rejected"
  >("all");
  const [reviewOriginFilter, setReviewOriginFilter] = useState<"all" | "real" | "simulated">("all");
  const [reviewReliabilityFilter, setReviewReliabilityFilter] = useState<"all" | "A" | "B" | "C" | "D">("all");
  const [salarySearch, setSalarySearch] = useState("");
  const [salaryStatusFilter, setSalaryStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");
  const [interviewSearch, setInterviewSearch] = useState("");
  const [interviewStatusFilter, setInterviewStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");
  const [userSearch, setUserSearch] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(20);

  // Multi-select batch queues
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<Set<string>>(new Set());
  const [selectedReviewIds, setSelectedReviewIds] = useState<Set<string>>(new Set());
  const [selectedSalaryIds, setSelectedSalaryIds] = useState<Set<string>>(new Set());
  const [selectedInterviewIds, setSelectedInterviewIds] = useState<Set<string>>(new Set());
  const [batchApproving, setBatchApproving] = useState(false);

  // Moderation Reason Modal State
  const [reasonTarget, setReasonTarget] = useState<ModerationTarget | null>(null);
  const [reasonText, setReasonText] = useState("");
  const [savingReason, setSavingReason] = useState(false);

  // Suspension Modal State
  const [suspendTarget, setSuspendTarget] = useState<AdminUserRecord | null>(null);
  const [suspensionReason, setSuspensionReason] = useState("");
  const [savingSuspension, setSavingSuspension] = useState(false);

  // Moderator Role Grant State
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminUid, setNewAdminUid] = useState("");
  const [savingAdminRole, setSavingAdminRole] = useState(false);

  useEffect(() => {
    setVisibleLimit(20);
  }, [
    activeAdminTab,
    companySearch,
    companyStatusFilter,
    reviewSearch,
    reviewStatusFilter,
    salarySearch,
    salaryStatusFilter,
    interviewSearch,
    interviewStatusFilter,
    userSearch,
  ]);

  useEffect(() => {
    if (!suspendTarget && !reasonTarget) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSuspendTarget(null);
        setSuspensionReason("");
        setReasonTarget(null);
        setReasonText("");
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [suspendTarget, reasonTarget]);

  const loadComplianceQueues = useCallback(async () => {
    if (!currentUser || currentUser.role !== "admin") return;
    setLoadingAdminLists(true);
    try {
      const [repList, usrList, roleData] = await Promise.all([
        fetchAdminReports(),
        fetchAdminUsers().catch(() => [] as AdminUserRecord[]),
        fetchAdminRoles().catch(() => ({ roles: [] as AdminRoleRecord[], bootstrapEmails: [] })),
      ]);
      setReports(repList);
      setUsersList(usrList);
      setAdminRoles(roleData.roles);
      setBootstrapEmails(roleData.bootstrapEmails);
    } catch {
      showToast("Erro ao carregar filas de compliance e moderação.", "error");
    } finally {
      setLoadingAdminLists(false);
    }
  }, [currentUser, showToast]);

  useEffect(() => {
    loadComplianceQueues();
  }, [loadComplianceQueues]);

  const filteredCompanies = useMemo(
    () =>
      companies.filter((c) => {
        if (companyStatusFilter !== "all" && (c.status || "approved") !== companyStatusFilter) {
          return false;
        }
        if (companyTerritoryFilter !== "all") {
          const scope = c.regionScope || (c.cityIbgeId === "4209102" ? "joinville" : "nacional");
          if (scope !== companyTerritoryFilter) return false;
        }
        if (companySegmentFilter && c.segment !== companySegmentFilter) {
          return false;
        }
        const q = companySearch.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.state.toLowerCase().includes(q) ||
          c.cityName.toLowerCase().includes(q) ||
          (c.cnpj || "").includes(companySearch)
        );
      }),
    [companies, companySearch, companyStatusFilter, companyTerritoryFilter, companySegmentFilter]
  );

  // Pending / flagged items surfaced at the top automatically
  const filteredReviews = useMemo(
    () =>
      reviews
        .filter((r) => {
          if (reviewStatusFilter !== "all" && r.status !== reviewStatusFilter) {
            return false;
          }
          const isSim = Boolean(r.isSimulated || r.excludedFromMetrics);
          if (reviewOriginFilter === "real" && isSim) return false;
          if (reviewOriginFilter === "simulated" && !isSim) return false;
          if (reviewReliabilityFilter !== "all" && r.reliabilityGrade !== reviewReliabilityFilter) {
            return false;
          }
          const q = reviewSearch.toLowerCase();
          return (
            r.title.toLowerCase().includes(q) ||
            r.companyName.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => moderationPriority(a.status) - moderationPriority(b.status)),
    [reviews, reviewSearch, reviewStatusFilter, reviewOriginFilter, reviewReliabilityFilter]
  );

  const filteredSalaries = useMemo(
    () =>
      salaries
        .filter((s) => {
          const st = s.status || "approved";
          if (salaryStatusFilter !== "all" && st !== salaryStatusFilter) {
            return false;
          }
          const q = salarySearch.toLowerCase();
          return (
            s.role.toLowerCase().includes(q) ||
            s.companyName.toLowerCase().includes(q) ||
            s.city.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => moderationPriority(a.status || "approved") - moderationPriority(b.status || "approved")),
    [salaries, salarySearch, salaryStatusFilter]
  );

  const filteredInterviews = useMemo(
    () =>
      interviews
        .filter((i) => {
          const st = i.status || "approved";
          if (interviewStatusFilter !== "all" && st !== interviewStatusFilter) {
            return false;
          }
          const q = interviewSearch.toLowerCase();
          return (
            i.role.toLowerCase().includes(q) ||
            i.companyName.toLowerCase().includes(q)
          );
        })
        .sort((a, b) => moderationPriority(a.status || "approved") - moderationPriority(b.status || "approved")),
    [interviews, interviewSearch, interviewStatusFilter]
  );

  const filteredUsers = useMemo(
    () =>
      usersList.filter((u) => {
        const q = userSearch.trim().toLowerCase();
        if (!q) return true;
        return (
          u.realName.toLowerCase().includes(q) ||
          u.internalEmail.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q)
        );
      }),
    [usersList, userSearch]
  );

  const sortedReports = useMemo(
    () =>
      [...reports].sort(
        (a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1)
      ),
    [reports]
  );

  if (!currentUser || currentUser.role !== "admin") {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-6 text-slate-900 dark:text-slate-100">
        <SEO
          title="Acesso Restrito - Moderação Empregômetro"
          description="Área exclusiva para administradores autorizados."
          noindex
        />
        <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100">Acesso Restrito à Moderação</h1>
          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            Esta área é protegida por validação de credencial administrativa. Entre com uma conta autorizada para acessar as filas de auditoria e compliance.
          </p>
          {!currentUser && (
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base cursor-pointer"
            >
              Entrar como Administrador
            </button>
          )}
        </div>
      </div>
    );
  }

  const toggleId = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleFullRefresh = async () => {
    onRefreshData();
    await loadComplianceQueues();
  };

  const handleSeedCatalog = async () => {
    setSeedingCatalog(true);
    try {
      const seeded = await seedInitialCatalogIfAdminEmpty(currentUser.id);
      if (seeded) {
        showToast("Novos registros do catálogo inicial gravados no Firestore.", "success");
        await handleFullRefresh();
      } else {
        showToast("Todos os registros do catálogo inicial já estão no Firestore.", "info");
      }
    } finally {
      setSeedingCatalog(false);
    }
  };

  const handleApproveCompany = async (companyId: string, companyName: string) => {
    try {
      await adminUpdateCompanyStatus(companyId, "approved");
      showToast(`Empresa "${companyName}" aprovada e publicada.`, "success");
      onRefreshData();
    } catch {
      showToast("Erro ao aprovar empresa no Firestore.", "error");
    }
  };

  const handleBatchApproveCompanies = async () => {
    if (selectedCompanyIds.size === 0) return;
    setBatchApproving(true);
    try {
      await Promise.all(
        Array.from(selectedCompanyIds).map((id) => adminUpdateCompanyStatus(id, "approved"))
      );
      showToast(`${selectedCompanyIds.size} empresa(s) aprovada(s) em lote.`, "success");
      setSelectedCompanyIds(new Set());
      onRefreshData();
    } catch {
      showToast("Erro ao aprovar empresas em lote.", "error");
    } finally {
      setBatchApproving(false);
    }
  };

  const handleApproveReview = async (rev: Review) => {
    try {
      await adminUpdateReviewStatus(
        rev.id,
        "approved",
        rev.companyId,
        undefined,
        rev.userId,
        rev.status === "approved"
      );
      showToast("Avaliação aprovada e contabilizada.", "success");
      onRefreshData();
    } catch {
      showToast("Não foi possível aprovar esta avaliação.", "error");
    }
  };

  const handleBatchApproveReviews = async () => {
    if (selectedReviewIds.size === 0) return;
    setBatchApproving(true);
    try {
      const targets = reviews.filter((r) => selectedReviewIds.has(r.id));
      await Promise.all(
        targets.map((rev) =>
          adminUpdateReviewStatus(
            rev.id,
            "approved",
            rev.companyId,
            undefined,
            rev.userId,
            rev.status === "approved"
          )
        )
      );
      showToast(`${targets.length} avaliação(ões) aprovada(s) em lote.`, "success");
      setSelectedReviewIds(new Set());
      onRefreshData();
    } catch {
      showToast("Erro ao aprovar avaliações em lote.", "error");
    } finally {
      setBatchApproving(false);
    }
  };

  const handleApproveSalary = async (sal: SalaryReport) => {
    try {
      await adminUpdateSalaryStatus(sal.id, "approved");
      showToast("Salário aprovado e publicado.", "success");
      onRefreshData();
    } catch {
      showToast("Erro ao aprovar salário.", "error");
    }
  };

  const handleBatchApproveSalaries = async () => {
    if (selectedSalaryIds.size === 0) return;
    setBatchApproving(true);
    try {
      await Promise.all(
        Array.from(selectedSalaryIds).map((id) => adminUpdateSalaryStatus(id, "approved"))
      );
      showToast(`${selectedSalaryIds.size} salário(s) aprovado(s) em lote.`, "success");
      setSelectedSalaryIds(new Set());
      onRefreshData();
    } catch {
      showToast("Erro ao aprovar salários em lote.", "error");
    } finally {
      setBatchApproving(false);
    }
  };

  const handleApproveInterview = async (item: InterviewReport) => {
    try {
      await adminUpdateInterviewStatus(item.id, "approved");
      showToast("Relato de entrevista aprovado e publicado.", "success");
      onRefreshData();
    } catch {
      showToast("Erro ao aprovar relato de entrevista.", "error");
    }
  };

  const handleBatchApproveInterviews = async () => {
    if (selectedInterviewIds.size === 0) return;
    setBatchApproving(true);
    try {
      await Promise.all(
        Array.from(selectedInterviewIds).map((id) => adminUpdateInterviewStatus(id, "approved"))
      );
      showToast(`${selectedInterviewIds.size} entrevista(s) aprovada(s) em lote.`, "success");
      setSelectedInterviewIds(new Set());
      onRefreshData();
    } catch {
      showToast("Erro ao aprovar entrevistas em lote.", "error");
    } finally {
      setBatchApproving(false);
    }
  };

  const handleConfirmModerationReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonTarget) return;
    if (reasonText.trim().length < 5) {
      showToast("Informe o motivo da decisão de moderação (mín. 5 caracteres).", "error");
      return;
    }

    setSavingReason(true);
    try {
      const cleanReason = reasonText.trim();
      if (reasonTarget.kind === "company") {
        await adminUpdateCompanyStatus(reasonTarget.id, "rejected", cleanReason);
        showToast(`Inclusão de "${reasonTarget.title}" rejeitada.`, "info");
      } else if (reasonTarget.kind === "review") {
        await adminUpdateReviewStatus(
          reasonTarget.id,
          reasonTarget.status,
          reasonTarget.companyId,
          cleanReason,
          reasonTarget.authorUid,
          reasonTarget.wasApproved
        );
        showToast(
          reasonTarget.status === "flagged"
            ? "Avaliação sinalizada para revisão."
            : "Avaliação rejeitada/ocultada.",
          "info"
        );
      } else if (reasonTarget.kind === "salary") {
        await adminUpdateSalaryStatus(reasonTarget.id, "rejected", cleanReason);
        showToast("Registro salarial rejeitado.", "info");
      } else if (reasonTarget.kind === "interview") {
        await adminUpdateInterviewStatus(reasonTarget.id, "rejected", cleanReason);
        showToast("Relato de entrevista rejeitado.", "info");
      }

      setReasonTarget(null);
      setReasonText("");
      onRefreshData();
    } catch {
      showToast("Não foi possível concluir a moderação.", "error");
    } finally {
      setSavingReason(false);
    }
  };

  const handleResolveReport = async (
    rep: Report,
    action: "resolved" | "dismissed",
    alsoRejectReview: boolean
  ) => {
    try {
      await adminUpdateReportStatus(rep.id, action);
      if (alsoRejectReview) {
        const targetReview = reviews.find((r) => r.id === rep.reviewId);
        await adminUpdateReviewStatus(
          rep.reviewId,
          "rejected",
          targetReview?.companyId,
          `Removido após denúncia acatada (${rep.reason}).`
        ).catch(() => undefined);
      }
      showToast(
        action === "resolved"
          ? "Denúncia acatada e encerrada."
          : "Denúncia improcedente descartada.",
        "info"
      );
      await handleFullRefresh();
    } catch {
      showToast("Erro ao processar denúncia.", "error");
    }
  };

  const handleConfirmUserSuspension = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    const nextSuspended = !suspendTarget.isSuspended;
    if (nextSuspended && suspensionReason.trim().length < 5) {
      showToast("Informe o motivo da suspensão (mínimo 5 caracteres).", "error");
      return;
    }

    setSavingSuspension(true);
    try {
      await adminSetUserSuspension(
        suspendTarget.uid,
        nextSuspended,
        nextSuspended ? suspensionReason.trim() : "",
        currentUser.id
      );
      showToast(
        nextSuspended
          ? `Conta de ${suspendTarget.realName} suspensa para novas publicações.`
          : `Conta de ${suspendTarget.realName} reativada.`,
        "success"
      );
      setSuspendTarget(null);
      setSuspensionReason("");
      await loadComplianceQueues();
    } catch {
      showToast("Não foi possível alterar o status da conta.", "error");
    } finally {
      setSavingSuspension(false);
    }
  };

  const handleGrantAdminRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail.trim().includes("@")) {
      showToast("Informe um e-mail válido.", "error");
      return;
    }
    setSavingAdminRole(true);
    try {
      const res = await grantAdminRole({
        email: newAdminEmail.trim(),
        uid: newAdminUid.trim() || undefined,
        grantedBy: currentUser.id,
      });
      if (!res.granted) {
        showToast(res.error || "Não foi possível conceder permissão.", "error");
        return;
      }
      showToast(`Permissão de moderação concedida para ${newAdminEmail.trim()}.`, "success");
      setNewAdminEmail("");
      setNewAdminUid("");
      await loadComplianceQueues();
    } finally {
      setSavingAdminRole(false);
    }
  };

  const handleRevokeAdminRole = async (roleRec: AdminRoleRecord) => {
    if (roleRec.uid === currentUser.id || roleRec.isBootstrap) {
      showToast("A credencial principal ou da sessão atual não pode ser revogada aqui.", "error");
      return;
    }
    const res = await revokeAdminRole(roleRec.uid);
    if (!res.revoked) {
      showToast(res.error || "Não foi possível revogar a permissão.", "error");
      return;
    }
    showToast(`Acesso administrativo de ${roleRec.email || roleRec.uid} revogado.`, "info");
    await loadComplianceQueues();
  };

  const handleExportJson = () => {
    const backup = {
      timestamp: new Date().toISOString(),
      companies,
      reviews,
      salaries,
      interviews,
      reports,
      usersCount: usersList.length,
      blueprint_tables: {
        empresas: companies.map((c) => ({
          id: c.id,
          nome_fantasia: c.name,
          razao_social: c.legalName || c.name,
          cnpj: c.cnpj || null,
          cidade: c.cityName,
          uf: c.state,
          ibge_municipio: c.cityIbgeId || null,
          setor: c.segment,
          cnae: c.cnae || null,
          porte: c.companySize || null,
          coordenadas: c.coordinates || null,
          logo_url: c.logoUrl || null,
          status_pesquisa: c.researchStatus || "mapeada_parcial",
          confianca: c.confidenceLevel || "medio",
        })),
        unidades: companies.flatMap((c) =>
          (c.units || []).map((u) => ({ empresa_id: c.id, ...u }))
        ),
        beneficios: companies.flatMap((c) =>
          (c.formalBenefits || []).map((b) => ({ empresa_id: c.id, ...b }))
        ),
        vantagens_internas: companies.flatMap((c) =>
          (c.internalPerks || []).map((p) => ({ empresa_id: c.id, ...p }))
        ),
        salarios_fontes_publicas: companies.flatMap((c) =>
          (c.researchedSalaries || []).map((s) => ({ empresa_id: c.id, ...s }))
        ),
        processos_mpt: companies.flatMap((c) =>
          (c.laborProceedings || []).map((l) => ({ empresa_id: c.id, ...l }))
        ),
        indicadores_municipais: {
          aviso_metodologico: JOINVILLE_MUNICIPAL_DISCLAIMER,
          registros: JOINVILLE_MUNICIPAL_INDICATORS,
        },
        fontes: companies.flatMap((c) =>
          (c.publicSources || []).map((src) => ({ empresa_id: c.id, ...src }))
        ),
        auditoria_lacunas: {
          entidades_excluidas_ou_reclassificadas: EXCLUDED_OR_AUDITED_ENTITIES,
          lacunas_por_empresa: companies
            .filter((c) => (c.researchGaps || []).length > 0)
            .map((c) => ({ empresa_id: c.id, nome: c.name, lacunas: c.researchGaps })),
        },
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `empregometro-auditoria-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exportação JSON (incluindo schema Blueprint) concluída.", "success");
  };

  const pendingCompanies = companies.filter((c) => c.status === "pending");
  const pendingReviewsCount = reviews.filter(
    (r) => r.status === "pending" || r.status === "flagged"
  ).length;
  const pendingSalariesCount = salaries.filter((s) => s.status === "pending").length;
  const pendingInterviewsCount = interviews.filter((i) => i.status === "pending").length;
  const pendingReports = reports.filter((r) => r.status === "pending");
  const suspendedUsersCount = usersList.filter((u) => u.isSuspended).length;

  const visiblePendingReviewIds = filteredReviews
    .slice(0, visibleLimit)
    .filter((r) => r.status === "pending" || r.status === "flagged")
    .map((r) => r.id);
  const visiblePendingSalaryIds = filteredSalaries
    .slice(0, visibleLimit)
    .filter((s) => s.status === "pending")
    .map((s) => s.id);
  const visiblePendingInterviewIds = filteredInterviews
    .slice(0, visibleLimit)
    .filter((i) => i.status === "pending")
    .map((i) => i.id);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col md:flex-row">
      <SEO
        title="Painel Administrativo & Moderação - Empregômetro"
        description="Auditoria de empresas, moderação de relatos, salários, entrevistas, denúncias e gestão de usuários."
        noindex
      />

      {/* Sidebar */}
      <aside className="w-full md:w-72 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between shrink-0 space-y-6">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-black text-base tracking-tight text-slate-900 dark:text-slate-100 block">
                EMPREGÔMETRO
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 block">
                Moderação &amp; Compliance
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm">
            <span className="text-slate-600 dark:text-slate-400 block text-xs font-semibold">Operador Autenticado</span>
            <span className="font-bold text-slate-900 dark:text-slate-100 truncate block">
              {currentUser.internalEmail}
            </span>
          </div>

          <nav className="space-y-1.5">
            {[
              { id: "dashboard", label: "Visão Geral", icon: Building2 },
              {
                id: "directory",
                label: `Diretório Nacional (${resolvedDirectoryDataset.establishments.length})`,
                icon: Layers,
                badge:
                  resolvedDirectoryDataset.duplicates.filter((d) => d.status === "pendente_revisao").length > 0
                    ? resolvedDirectoryDataset.duplicates.filter((d) => d.status === "pendente_revisao").length
                    : undefined,
              },
              {
                id: "pending_companies",
                label: "Novas Empresas",
                icon: Clock,
                badge: pendingCompanies.length > 0 ? pendingCompanies.length : undefined,
              },
              {
                id: "companies",
                label: `Empresas (${companies.length})`,
                icon: Building2,
              },
              {
                id: "reviews",
                label: `Avaliações (${reviews.length})`,
                icon: MessageSquare,
                badge: pendingReviewsCount > 0 ? pendingReviewsCount : undefined,
              },
              {
                id: "salaries",
                label: `Salários (${salaries.length})`,
                icon: Banknote,
                badge: pendingSalariesCount > 0 ? pendingSalariesCount : undefined,
              },
              {
                id: "interviews",
                label: `Entrevistas (${interviews.length})`,
                icon: MessageSquareQuote,
                badge: pendingInterviewsCount > 0 ? pendingInterviewsCount : undefined,
              },
              {
                id: "users",
                label: `Usuários (${usersList.length})`,
                icon: Users,
                badge: suspendedUsersCount > 0 ? suspendedUsersCount : undefined,
              },
              {
                id: "reports",
                label: "Denúncias",
                icon: AlertTriangle,
                badge: pendingReports.length > 0 ? pendingReports.length : undefined,
              },
              {
                id: "moderators",
                label: `Moderadores (${adminRoles.length})`,
                icon: KeyRound,
              },
            ].map((nav) => {
              const Icon = nav.icon;
              const isActive = activeAdminTab === nav.id;
              return (
                <button
                  type="button"
                  key={nav.id}
                  onClick={() => setActiveAdminTab(nav.id as typeof activeAdminTab)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                    isActive
                      ? "bg-blue-600 text-white"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-slate-500 dark:text-slate-400"}`} />
                    <span>{nav.label}</span>
                  </div>
                  {nav.badge !== undefined && (
                    <span className="px-2 py-0.5 rounded-md text-xs bg-rose-600 text-white font-black tabular-nums">
                      {nav.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="w-full py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Auditoria JSON</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 sm:p-8 lg:p-10 space-y-6 overflow-y-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-xs">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
              {activeAdminTab === "dashboard" && "Painel Geral de Operações"}
              {activeAdminTab === "directory" && "Diretório Empresarial Nacional & Importação"}
              {activeAdminTab === "pending_companies" && "Fila de Verificação de Novas Empresas"}
              {activeAdminTab === "companies" && "Catálogo Nacional de Empresas"}
              {activeAdminTab === "reviews" && "Moderação de Avaliações"}
              {activeAdminTab === "salaries" && "Moderação de Salários"}
              {activeAdminTab === "interviews" && "Moderação de Entrevistas"}
              {activeAdminTab === "users" && "Gestão e Suspensão de Usuários"}
              {activeAdminTab === "reports" && "Fila de Denúncias da Comunidade"}
              {activeAdminTab === "moderators" && "Controle de Acessos Administrativos (RBAC)"}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Itens pendentes ou sinalizados são priorizados automaticamente no topo de cada fila.
            </p>
          </div>

          <button
            type="button"
            onClick={handleFullRefresh}
            disabled={loadingAdminLists}
            className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-bold flex items-center gap-2 shrink-0 self-start sm:self-auto cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loadingAdminLists ? "animate-spin" : ""}`} />
            <span>Atualizar Filas</span>
          </button>
        </div>

        {/* NATIONAL DIRECTORY GOVERNANCE (§23, §24, §25) */}
        {activeAdminTab === "directory" && (
          <AdminDirectoryConsole
            dataset={resolvedDirectoryDataset}
            legacyCompanies={companies}
            reviews={reviews}
            salaries={salaries}
            interviews={interviews}
            adminUid={currentUser.id}
            onRefreshData={onRefreshData}
            showToast={showToast}
          />
        )}

        {/* DASHBOARD */}
        {activeAdminTab === "dashboard" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => setActiveAdminTab("pending_companies")}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 shadow-xs text-left hover:border-blue-300 dark:hover:border-blue-700 transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Empresas
                </span>
                <p className="text-3xl font-black text-blue-700 dark:text-blue-400 tabular-nums">{companies.length}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {pendingCompanies.length} aguardando revisão
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveAdminTab("reviews")}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 shadow-xs text-left hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Avaliações
                </span>
                <p className="text-3xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">{reviews.length}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {pendingReviewsCount} em moderação
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveAdminTab("salaries")}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 shadow-xs text-left hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Salários &amp; Entrevistas
                </span>
                <p className="text-3xl font-black text-slate-900 dark:text-slate-100 tabular-nums">
                  {salaries.length + interviews.length}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {pendingSalariesCount + pendingInterviewsCount} pendentes
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveAdminTab("reports")}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5 shadow-xs text-left hover:border-rose-300 dark:hover:border-rose-700 transition-colors cursor-pointer"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Denúncias Abertas
                </span>
                <p className="text-3xl font-black text-rose-700 dark:text-rose-400 tabular-nums">
                  {pendingReports.length}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">Aguardando decisão</p>
              </button>
            </div>

            <AdminMarketTrendsWidget reviews={reviews} salaries={salaries} />

            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-black text-lg text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Database className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <span>Publicação e Sincronização de Catálogo no Firestore</span>
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                    {(() => {
                      const existingCompIds = new Set(companies.map((c) => c.id));
                      const existingRevIds = new Set(reviews.map((r) => r.id));
                      const missingComps = INITIAL_COMPANIES.filter((c) => !existingCompIds.has(c.id)).length;
                      const missingRevs = INITIAL_REVIEWS.filter((r) => !existingRevIds.has(r.id)).length;
                      if (missingComps > 0 || missingRevs > 0) {
                        return `Há ${missingComps} empresa(s) e ${missingRevs} avaliação(ões) do catálogo inicial prontas para publicação idempotente no Firestore (sem sobrescrever registros existentes).`;
                      }
                      return "Todos os registros do catálogo inicial já estão publicados no Firestore.";
                    })()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {vipPreviewReview && (
                    <button
                      type="button"
                      onClick={() => setIsConferencePreviewOpen(true)}
                      className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Prévia Completa para Conferência</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSeedCatalog}
                    disabled={seedingCatalog}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shrink-0 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {seedingCatalog ? "Publicando..." : "Publicar Catálogo Inicial"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PENDING COMPANIES */}
        {activeAdminTab === "pending_companies" && (
          <div className="space-y-4">
            {pendingCompanies.length > 0 && (
              <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      pendingCompanies.slice(0, visibleLimit).length > 0 &&
                      pendingCompanies.slice(0, visibleLimit).every((c) => selectedCompanyIds.has(c.id))
                    }
                    onChange={(e) => {
                      const ids = pendingCompanies.slice(0, visibleLimit).map((c) => c.id);
                      setSelectedCompanyIds(e.target.checked ? new Set(ids) : new Set());
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Selecionar empresas visíveis ({pendingCompanies.slice(0, visibleLimit).length})</span>
                </label>

                {selectedCompanyIds.size > 0 && (
                  <button
                    type="button"
                    disabled={batchApproving}
                    onClick={handleBatchApproveCompanies}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>Aprovar selecionadas ({selectedCompanyIds.size})</span>
                  </button>
                )}
              </div>
            )}

            {pendingCompanies.length === 0 ? (
              <div className="p-12 rounded-2xl border border-slate-200 bg-white text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h3 className="text-lg font-bold text-slate-900">Nenhuma empresa pendente</h3>
                <p className="text-sm text-slate-600">
                  Todas as solicitações de cadastro de empresas já foram analisadas.
                </p>
              </div>
            ) : (
              <>
                {pendingCompanies.slice(0, visibleLimit).map((c) => {
                  const safeWebsite = safeExternalUrl(c.websiteUrl);
                  return (
                    <div
                      key={c.id}
                      className="p-6 rounded-2xl border border-amber-200 bg-amber-50/40 space-y-4 shadow-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-amber-200">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${c.name}`}
                            checked={selectedCompanyIds.has(c.id)}
                            onChange={() => toggleId(setSelectedCompanyIds, c.id)}
                            className="mt-1.5 w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-black text-lg text-slate-900">{c.name}</h3>
                              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                Pendente
                              </span>
                            </div>
                            <p className="text-sm text-slate-700 mt-1">
                              {c.cityName}, {c.state} • {c.segment}
                              {c.cnpj ? ` • CNPJ: ${c.cnpj}` : ""}
                            </p>
                          </div>
                        </div>

                        {safeWebsite && (
                          <a
                            href={safeWebsite}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-blue-700 text-sm font-bold inline-flex items-center gap-2 hover:bg-blue-50"
                          >
                            <Globe className="w-4 h-4" />
                            <span>Site Oficial</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>

                      <p className="text-sm text-slate-800 bg-white p-4 rounded-xl border border-slate-200">
                        {c.description}
                      </p>

                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setReasonTarget({
                              kind: "company",
                              id: c.id,
                              title: c.name,
                              status: "rejected",
                            });
                            setReasonText("");
                          }}
                          className="px-4 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Rejeitar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveCompany(c.id, c.name)}
                          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Aprovar Empresa</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
                {visibleLimit < pendingCompanies.length && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + 20)}
                      className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>
                        Mostrar mais ({pendingCompanies.length - visibleLimit} restantes)
                      </span>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* COMPANIES DIRECTORY */}
        {activeAdminTab === "companies" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por nome, UF ou CNPJ..."
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <select
                aria-label="Filtrar status da empresa"
                value={companyStatusFilter}
                onChange={(e) => setCompanyStatusFilter(e.target.value as typeof companyStatusFilter)}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
              >
                <option value="all">Todos os status</option>
                <option value="approved">Ativas</option>
                <option value="pending">Pendentes</option>
                <option value="rejected">Rejeitadas</option>
              </select>

              <select
                aria-label="Filtrar território da empresa"
                value={companyTerritoryFilter}
                onChange={(e) => setCompanyTerritoryFilter(e.target.value as typeof companyTerritoryFilter)}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
              >
                <option value="all">Todos os territórios</option>
                <option value="joinville">Joinville (SC)</option>
                <option value="regiao_de_joinville">Região de Joinville</option>
              </select>

              <select
                aria-label="Filtrar segmento da empresa"
                value={companySegmentFilter}
                onChange={(e) => setCompanySegmentFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
              >
                <option value="">Todos os segmentos</option>
                {Array.from(new Set(companies.map((c) => c.segment)))
                  .sort()
                  .map((seg) => (
                    <option key={seg} value={seg}>
                      {seg}
                    </option>
                  ))}
              </select>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
              <table className="w-full text-left text-sm text-slate-700">
                <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-4">Empresa</th>
                    <th className="p-4">CNPJ</th>
                    <th className="p-4">Localização</th>
                    <th className="p-4">Segmento</th>
                    <th className="p-4">Nota</th>
                    <th className="p-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCompanies.slice(0, visibleLimit).map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="p-4 font-bold text-slate-900">{c.name}</td>
                      <td className="p-4 font-mono text-xs text-slate-600">{c.cnpj || "—"}</td>
                      <td className="p-4">
                        {c.cityName}, {c.state}
                      </td>
                      <td className="p-4">{c.segment}</td>
                      <td className="p-4 font-bold tabular-nums">
                        {(() => {
                          const ds = getCompanyDisplayScore(c);
                          if (ds.score === null) {
                            return <span className="text-slate-400">S/N</span>;
                          }
                          return (
                            <span className={ds.sourceType === "external" ? "text-blue-700" : "text-amber-700"}>
                              {ds.score.toFixed(1)}
                              {ds.sourceType === "external" ? "*" : ""}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2.5 py-1 rounded-md text-xs font-bold border ${
                            c.status === "rejected"
                              ? "bg-rose-50 text-rose-800 border-rose-200"
                              : c.status === "pending"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          {c.status === "rejected"
                            ? "Rejeitada"
                            : c.status === "pending"
                            ? "Pendente"
                            : "Ativa"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {visibleLimit < filteredCompanies.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 20)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Mostrar mais ({filteredCompanies.length - visibleLimit} restantes)</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* REVIEWS MODERATION (with Batch Approval) */}
        {activeAdminTab === "reviews" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Pesquisar título ou empresa..."
                    value={reviewSearch}
                    onChange={(e) => setReviewSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <select
                  aria-label="Filtrar status da avaliação"
                  value={reviewStatusFilter}
                  onChange={(e) => setReviewStatusFilter(e.target.value as typeof reviewStatusFilter)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
                >
                  <option value="all">Todos os status</option>
                  <option value="pending">Pendentes</option>
                  <option value="approved">Aprovadas</option>
                  <option value="flagged">Sinalizadas</option>
                  <option value="rejected">Rejeitadas</option>
                </select>

                <select
                  aria-label="Filtrar origem do relato"
                  value={reviewOriginFilter}
                  onChange={(e) => setReviewOriginFilter(e.target.value as typeof reviewOriginFilter)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
                >
                  <option value="all">Origem: Todos</option>
                  <option value="real">Somente Reais</option>
                  <option value="simulated">Somente Simulados</option>
                </select>

                <select
                  aria-label="Filtrar confiabilidade"
                  value={reviewReliabilityFilter}
                  onChange={(e) => setReviewReliabilityFilter(e.target.value as typeof reviewReliabilityFilter)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
                >
                  <option value="all">Confiabilidade: Todas</option>
                  <option value="A">Grau A (Verificado)</option>
                  <option value="B">Grau B (Consistente)</option>
                  <option value="C">Grau C (Parcial)</option>
                  <option value="D">Grau D (Demonstrativo)</option>
                </select>
              </div>

              {visiblePendingReviewIds.length > 0 && (
                <div className="flex items-center gap-3 bg-white px-4 py-2 rounded-xl border border-slate-200">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visiblePendingReviewIds.every((id) => selectedReviewIds.has(id))}
                      onChange={(e) =>
                        setSelectedReviewIds(
                          e.target.checked ? new Set(visiblePendingReviewIds) : new Set()
                        )
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>Selecionar pendentes ({visiblePendingReviewIds.length})</span>
                  </label>
                  {selectedReviewIds.size > 0 && (
                    <button
                      type="button"
                      disabled={batchApproving}
                      onClick={handleBatchApproveReviews}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Aprovar selecionados ({selectedReviewIds.size})</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-4">
              {filteredReviews.slice(0, visibleLimit).map((rev) => {
                const isActionablePending = rev.status === "pending" || rev.status === "flagged";
                return (
                  <div
                    key={rev.id}
                    className={`p-6 rounded-2xl border bg-white space-y-4 shadow-xs ${
                      isActionablePending ? "border-amber-300 bg-amber-50/20" : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        {isActionablePending && (
                          <input
                            type="checkbox"
                            aria-label={`Selecionar avaliação ${rev.title}`}
                            checked={selectedReviewIds.has(rev.id)}
                            onChange={() => toggleId(setSelectedReviewIds, rev.id)}
                            className="mt-1.5 w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                          />
                        )}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-lg text-slate-900">&ldquo;{rev.title}&rdquo;</span>
                            {rev.isVip && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 text-slate-800 text-xs font-extrabold">
                                <Crown className="w-3 h-3 text-amber-600" aria-hidden="true" />
                                <span>{rev.vipLabel || "VIP"}</span>
                              </span>
                            )}
                            {(rev.isSimulated || rev.excludedFromMetrics) && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold">
                                SIMULADO
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-slate-600">
                            Empresa: <strong className="text-blue-700">{rev.companyName}</strong> •{" "}
                            {rev.contractType} • {rev.department || "Geral"} •{" "}
                            {rev.workShiftDetail || rev.workShift || "Diurno / Comercial"} • Autor:{" "}
                            <strong>{rev.userDisplayName}</strong>
                          </p>
                          {rev.rejectionReason && (
                            <p className="text-xs font-semibold text-rose-700">
                              Motivo registrado: {rev.rejectionReason}
                            </p>
                          )}
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-md text-xs font-bold uppercase border ${
                          rev.status === "approved"
                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                            : rev.status === "flagged" || rev.status === "rejected"
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {rev.status}
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 text-sm text-slate-800 space-y-2 border border-slate-200 leading-relaxed">
                      <p>
                        <strong className="text-emerald-800">Pontos Fortes:</strong> {rev.pros}
                      </p>
                      <p>
                        <strong className="text-amber-800">Pontos a Melhorar:</strong> {rev.cons}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setReasonTarget({
                            kind: "review",
                            id: rev.id,
                            title: rev.title,
                            companyId: rev.companyId,
                            status: "flagged",
                            authorUid: rev.userId,
                            wasApproved: rev.status === "approved",
                          });
                          setReasonText(rev.rejectionReason || "");
                        }}
                        className="px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-bold cursor-pointer"
                      >
                        Sinalizar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReasonTarget({
                            kind: "review",
                            id: rev.id,
                            title: rev.title,
                            companyId: rev.companyId,
                            status: "rejected",
                            authorUid: rev.userId,
                            wasApproved: rev.status === "approved",
                          });
                          setReasonText(rev.rejectionReason || "");
                        }}
                        className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-sm font-bold cursor-pointer"
                      >
                        Rejeitar / Ocultar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveReview(rev)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                      >
                        Aprovar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {visibleLimit < filteredReviews.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 20)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    Mostrar mais relatos ({filteredReviews.length - visibleLimit} restantes)
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* SALARIES MODERATION (with Batch Approval) */}
        {activeAdminTab === "salaries" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Pesquisar cargo, empresa ou cidade..."
                    value={salarySearch}
                    onChange={(e) => setSalarySearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <select
                  value={salaryStatusFilter}
                  onChange={(e) => setSalaryStatusFilter(e.target.value as typeof salaryStatusFilter)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
                >
                  <option value="all">Todos os status</option>
                  <option value="pending">Pendentes</option>
                  <option value="approved">Aprovados</option>
                  <option value="rejected">Rejeitados</option>
                </select>
              </div>

              {visiblePendingSalaryIds.length > 0 && (
                <div className="flex items-center gap-3 bg-white px-4 py-2 rounded-xl border border-slate-200">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visiblePendingSalaryIds.every((id) => selectedSalaryIds.has(id))}
                      onChange={(e) =>
                        setSelectedSalaryIds(
                          e.target.checked ? new Set(visiblePendingSalaryIds) : new Set()
                        )
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>Selecionar pendentes ({visiblePendingSalaryIds.length})</span>
                  </label>
                  {selectedSalaryIds.size > 0 && (
                    <button
                      type="button"
                      disabled={batchApproving}
                      onClick={handleBatchApproveSalaries}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Aprovar selecionados ({selectedSalaryIds.size})</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {filteredSalaries.length === 0 ? (
              <div className="p-12 rounded-2xl border border-slate-200 bg-white text-center text-base text-slate-600">
                Nenhum registro salarial nesta seleção.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredSalaries.slice(0, visibleLimit).map((sal) => {
                  const isPending = sal.status === "pending";
                  return (
                    <div
                      key={sal.id}
                      className={`p-6 rounded-2xl border bg-white space-y-4 shadow-xs ${
                        isPending ? "border-amber-300 bg-amber-50/20" : "border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          {isPending && (
                            <input
                              type="checkbox"
                              aria-label={`Selecionar salário ${sal.role}`}
                              checked={selectedSalaryIds.has(sal.id)}
                              onChange={() => toggleId(setSelectedSalaryIds, sal.id)}
                              className="mt-1.5 w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                            />
                          )}
                          <div className="space-y-1">
                            <span className="font-black text-lg text-slate-900">
                              {sal.role} ({sal.seniority})
                            </span>
                            <p className="text-sm text-slate-600">
                              Empresa: <strong className="text-blue-700">{sal.companyName}</strong> •{" "}
                              {sal.contractType} • {sal.city} - {sal.state}
                            </p>
                            <p className="text-base font-black text-emerald-700 tabular-nums">
                              R$ {sal.monthlySalary.toLocaleString("pt-BR")}/mês
                            </p>
                            {sal.rejectionReason && (
                              <p className="text-xs font-semibold text-rose-700">
                                Motivo: {sal.rejectionReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <span
                          className={`px-3 py-1 rounded-md text-xs font-bold uppercase border ${
                            (sal.status || "approved") === "approved"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : sal.status === "rejected"
                              ? "bg-rose-50 text-rose-800 border-rose-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {sal.status || "approved"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReasonTarget({
                              kind: "salary",
                              id: sal.id,
                              title: `${sal.role} (${sal.companyName})`,
                              status: "rejected",
                            });
                            setReasonText(sal.rejectionReason || "");
                          }}
                          className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-sm font-bold cursor-pointer"
                        >
                          Rejeitar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveSalary(sal)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                        >
                          Aprovar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {visibleLimit < filteredSalaries.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 20)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    Mostrar mais salários ({filteredSalaries.length - visibleLimit} restantes)
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* INTERVIEWS MODERATION (with Batch Approval) */}
        {activeAdminTab === "interviews" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Pesquisar cargo ou empresa..."
                    value={interviewSearch}
                    onChange={(e) => setInterviewSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <select
                  value={interviewStatusFilter}
                  onChange={(e) =>
                    setInterviewStatusFilter(e.target.value as typeof interviewStatusFilter)
                  }
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold cursor-pointer"
                >
                  <option value="all">Todos os status</option>
                  <option value="pending">Pendentes</option>
                  <option value="approved">Aprovados</option>
                  <option value="rejected">Rejeitados</option>
                </select>
              </div>

              {visiblePendingInterviewIds.length > 0 && (
                <div className="flex items-center gap-3 bg-white px-4 py-2 rounded-xl border border-slate-200">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visiblePendingInterviewIds.every((id) =>
                        selectedInterviewIds.has(id)
                      )}
                      onChange={(e) =>
                        setSelectedInterviewIds(
                          e.target.checked ? new Set(visiblePendingInterviewIds) : new Set()
                        )
                      }
                      className="w-4 h-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>Selecionar pendentes ({visiblePendingInterviewIds.length})</span>
                  </label>
                  {selectedInterviewIds.size > 0 && (
                    <button
                      type="button"
                      disabled={batchApproving}
                      onClick={handleBatchApproveInterviews}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Aprovar selecionados ({selectedInterviewIds.size})</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {filteredInterviews.length === 0 ? (
              <div className="p-12 rounded-2xl border border-slate-200 bg-white text-center text-base text-slate-600">
                Nenhum relato de entrevista nesta seleção.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredInterviews.slice(0, visibleLimit).map((item) => {
                  const isPending = item.status === "pending";
                  return (
                    <div
                      key={item.id}
                      className={`p-6 rounded-2xl border bg-white space-y-4 shadow-xs ${
                        isPending ? "border-amber-300 bg-amber-50/20" : "border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          {isPending && (
                            <input
                              type="checkbox"
                              aria-label={`Selecionar entrevista ${item.role}`}
                              checked={selectedInterviewIds.has(item.id)}
                              onChange={() => toggleId(setSelectedInterviewIds, item.id)}
                              className="mt-1.5 w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                            />
                          )}
                          <div className="space-y-1">
                            <span className="font-black text-lg text-slate-900">{item.role}</span>
                            <p className="text-sm text-slate-600">
                              Empresa: <strong className="text-blue-700">{item.companyName}</strong> •{" "}
                              {item.difficulty} • {item.gotOffer}
                            </p>
                            {item.rejectionReason && (
                              <p className="text-xs font-semibold text-rose-700">
                                Motivo: {item.rejectionReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <span
                          className={`px-3 py-1 rounded-md text-xs font-bold uppercase border ${
                            (item.status || "approved") === "approved"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : item.status === "rejected"
                              ? "bg-rose-50 text-rose-800 border-rose-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          }`}
                        >
                          {item.status || "approved"}
                        </span>
                      </div>

                      <p className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800">
                        {item.advice}
                      </p>

                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReasonTarget({
                              kind: "interview",
                              id: item.id,
                              title: `${item.role} (${item.companyName})`,
                              status: "rejected",
                            });
                            setReasonText(item.rejectionReason || "");
                          }}
                          className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-sm font-bold cursor-pointer"
                        >
                          Rejeitar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveInterview(item)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                        >
                          Aprovar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {visibleLimit < filteredInterviews.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 20)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    Mostrar mais entrevistas ({filteredInterviews.length - visibleLimit} restantes)
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* USERS MANAGEMENT TAB */}
        {activeAdminTab === "users" && (
          <div className="space-y-4">
            <div className="relative max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar usuário por nome, e-mail ou UID..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {filteredUsers.length === 0 ? (
              <div className="p-12 rounded-2xl border border-slate-200 bg-white text-center text-base text-slate-600">
                Nenhum usuário encontrado ou índice de usuários vazio.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
                <table className="w-full text-left text-sm text-slate-700">
                  <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-4">Titular</th>
                      <th className="p-4">E-mail / UID</th>
                      <th className="p-4">Localidade</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.slice(0, visibleLimit).map((usr) => (
                      <tr key={usr.uid} className="hover:bg-slate-50">
                        <td className="p-4">
                          <span className="font-bold text-slate-900 block">{usr.realName}</span>
                          {usr.jobTitle && (
                            <span className="text-xs text-slate-500">{usr.jobTitle}</span>
                          )}
                        </td>
                        <td className="p-4">
                          <span className="font-medium text-slate-800 block">
                            {usr.internalEmail}
                          </span>
                          <span className="font-mono text-xs text-slate-500">{usr.uid}</span>
                        </td>
                        <td className="p-4">
                          {usr.locationCity || usr.locationState
                            ? `${usr.locationCity || "—"} ${
                                usr.locationState ? `- ${usr.locationState}` : ""
                              }`
                            : "—"}
                        </td>
                        <td className="p-4">
                          {usr.isSuspended ? (
                            <div className="space-y-1">
                              <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200 inline-block">
                                Suspenso
                              </span>
                              {usr.suspensionReason && (
                                <p className="text-xs text-rose-700 max-w-xs">
                                  {usr.suspensionReason}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Ativo
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          {usr.uid !== currentUser.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setSuspendTarget(usr);
                                setSuspensionReason(usr.suspensionReason || "");
                              }}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border ${
                                usr.isSuspended
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                  : "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
                              }`}
                            >
                              {usr.isSuspended ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Reativar</span>
                                </>
                              ) : (
                                <>
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Suspender</span>
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {visibleLimit < filteredUsers.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 20)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    Mostrar mais usuários ({filteredUsers.length - visibleLimit} restantes)
                  </span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* REPORTS QUEUE */}
        {activeAdminTab === "reports" && (
          <div className="space-y-4">
            {sortedReports.length === 0 ? (
              <div className="p-12 rounded-2xl border border-slate-200 text-center text-base text-slate-600 bg-white">
                Nenhuma denúncia registrada até o momento.
              </div>
            ) : (
              <>
                {sortedReports.slice(0, visibleLimit).map((rep) => (
                  <div
                    key={rep.id}
                    className={`p-6 rounded-2xl border bg-white space-y-4 shadow-xs ${
                      rep.status === "pending" ? "border-rose-300 bg-rose-50/15" : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-rose-700 text-base">
                        Motivo: {rep.reason}
                      </span>
                      <span className="px-2.5 py-1 rounded-md text-xs uppercase font-bold bg-slate-100 text-slate-800 border border-slate-200">
                        {rep.status}
                      </span>
                    </div>

                    <p className="text-sm text-slate-800 font-medium">
                      <strong>Relato Alvo:</strong> &ldquo;{rep.reviewTitle}&rdquo; ({rep.companyName})
                    </p>

                    <p className="p-4 rounded-xl bg-slate-50 text-sm text-slate-800 leading-relaxed border border-slate-200">
                      <strong>Descrição:</strong> {rep.description}
                    </p>

                    {rep.status === "pending" && (
                      <div className="flex flex-wrap items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => handleResolveReport(rep, "dismissed", false)}
                          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold cursor-pointer"
                        >
                          Descartar (Manter Relato)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveReport(rep, "resolved", true)}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer"
                        >
                          Acatar e Ocultar Relato
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {visibleLimit < sortedReports.length && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((prev) => prev + 20)}
                      className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>Mostrar mais denúncias ({sortedReports.length - visibleLimit} restantes)</span>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* MODERATORS RBAC */}
        {activeAdminTab === "moderators" && (
          <div className="space-y-6">
            <div className="p-6 rounded-2xl border border-slate-200 bg-white space-y-4 shadow-xs">
              <div className="space-y-1">
                <h2 className="font-black text-lg text-slate-900 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-blue-600" />
                  <span>Conceder Acesso de Moderação (admins/&#123;uid&#125;)</span>
                </h2>
                <p className="text-sm text-slate-600">
                  Operadores adicionais precisam ter realizado ao menos um login com Google verificado. Em ambientes sem Firebase Admin IAM, informe também o UID do usuário.
                </p>
              </div>

              <form
                onSubmit={handleGrantAdminRole}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    E-mail Google do Moderador *
                  </label>
                  <input
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="moderador@dominio.com.br"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    UID Firebase (opcional com Admin SDK)
                  </label>
                  <input
                    type="text"
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder="Ex: uid123..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-mono"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingAdminRole}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  {savingAdminRole ? "Concedendo..." : "Conceder Acesso"}
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
              <table className="w-full text-left text-sm text-slate-700">
                <thead className="bg-slate-50 text-slate-700 uppercase text-xs font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-4">E-mail</th>
                    <th className="p-4">UID</th>
                    <th className="p-4">Origem</th>
                    <th className="p-4 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bootstrapEmails.map((em) => (
                    <tr key={`boot-${em}`} className="bg-blue-50/40">
                      <td className="p-4 font-bold text-slate-900">{em}</td>
                      <td className="p-4 font-mono text-xs text-slate-500">bootstrap</td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-blue-100 text-blue-900">
                          Administrador Principal
                        </span>
                      </td>
                      <td className="p-4 text-right text-xs text-slate-500">Protegido</td>
                    </tr>
                  ))}
                  {adminRoles.map((roleRec) => (
                    <tr key={roleRec.uid} className="hover:bg-slate-50">
                      <td className="p-4 font-bold text-slate-900">{roleRec.email || "—"}</td>
                      <td className="p-4 font-mono text-xs text-slate-600">{roleRec.uid}</td>
                      <td className="p-4 text-xs text-slate-600">
                        {roleRec.isBootstrap ? "Bootstrap" : "Coleção admins"}
                      </td>
                      <td className="p-4 text-right">
                        {roleRec.uid !== currentUser.id && !roleRec.isBootstrap ? (
                          <button
                            type="button"
                            onClick={() => handleRevokeAdminRole(roleRec)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revogar</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Sessão atual</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Moderation Reason Modal */}
      {reasonTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setReasonTarget(null);
            setReasonText("");
          }}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 sm:p-7 space-y-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-black text-slate-900">
                  {reasonTarget.status === "flagged"
                    ? "Sinalizar para Revisão"
                    : "Rejeitar / Ocultar Conteúdo"}
                </h3>
                <p className="text-sm text-slate-600 mt-0.5 truncate max-w-xs">
                  {reasonTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReasonTarget(null);
                  setReasonText("");
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmModerationReason} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  Motivo registrado para auditoria e ciência do titular *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder="Ex: Citação nominal de terceiros ou dados insuficientes para verificação."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setReasonTarget(null);
                    setReasonText("");
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingReason}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  {savingReason ? "Aplicando..." : "Confirmar Decisão"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Suspend / Reactivate User Modal */}
      {suspendTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="suspend-user-modal-title"
          onClick={() => {
            setSuspendTarget(null);
            setSuspensionReason("");
          }}
        >
          <div
            className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 sm:p-7 space-y-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="suspend-user-modal-title" className="text-xl font-black text-slate-900">
                  {suspendTarget.isSuspended ? "Reativar Conta" : "Suspender Conta"}
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  {suspendTarget.realName} ({suspendTarget.internalEmail})
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSuspendTarget(null);
                  setSuspensionReason("");
                }}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmUserSuspension} className="space-y-4">
              {!suspendTarget.isSuspended ? (
                <div>
                  <label className="block text-sm font-bold text-slate-800 mb-1.5">
                    Motivo da Suspensão *
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    placeholder="Ex: Publicação reiterada de dados pessoais (CPF/telefone) ou fraude."
                    value={suspensionReason}
                    onChange={(e) => setSuspensionReason(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-600"
                  />
                </div>
              ) : (
                <p className="text-sm text-slate-700 bg-emerald-50 border border-emerald-200 p-4 rounded-xl">
                  Ao reativar esta conta, o usuário voltará a poder publicar avaliações, salários e denúncias sob as regras da comunidade.
                </p>
              )}

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSuspendTarget(null);
                    setSuspensionReason("");
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-sm hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingSuspension}
                  className={`px-5 py-2.5 rounded-xl text-white font-bold text-sm cursor-pointer disabled:opacity-50 ${
                    suspendTarget.isSuspended
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-rose-600 hover:bg-rose-700"
                  }`}
                >
                  {savingSuspension
                    ? "Aplicando..."
                    : suspendTarget.isSuspended
                    ? "Confirmar Reativação"
                    : "Confirmar Suspensão"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRE-PUBLISH CONFERENCE PREVIEW MODAL (Whirlpool VIP + Catalog Summary) */}
      {isConferencePreviewOpen && vipPreviewReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="conference-preview-title"
          onClick={() => setIsConferencePreviewOpen(false)}
        >
          <div
            className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-amber-50/70 dark:bg-amber-950/40">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                  <Crown className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 id="conference-preview-title" className="font-black text-base sm:text-lg text-slate-900 dark:text-white">
                    Prévia Completa para Conferência — Avaliação VIP (Whirlpool)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Confira integralmente os dados, notas separadas, turno T4, período e avisos legais antes da publicação definitiva no Firestore.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConferencePreviewOpen(false)}
                aria-label="Fechar prévia de conferência"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {whirlpoolPreviewCompany && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-semibold block">Empresa</span>
                    <strong className="text-slate-900 dark:text-white text-sm">
                      {whirlpoolPreviewCompany.name}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-semibold block">Avaliações consolidadas</span>
                    <strong className="text-slate-900 dark:text-white text-sm tabular-nums">
                      {whirlpoolPreviewCompany.ratingsCount === 1
                        ? "1 registro"
                        : `${whirlpoolPreviewCompany.ratingsCount} registros`}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-semibold block">Nota geral da empresa</span>
                    <strong className="text-slate-900 dark:text-white text-sm tabular-nums">
                      {whirlpoolPreviewCompany.overallRating.toFixed(1)} / 5.0
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 font-semibold block">Status no Firestore</span>
                    <strong className="text-slate-900 dark:text-white text-sm">
                      {reviews.some((r) => r.id === vipPreviewReview.id) ? "Já publicado" : "Pronto para publicar"}
                    </strong>
                  </div>
                </div>
              )}

              <ReviewCard
                review={vipPreviewReview}
                companySlug={whirlpoolPreviewCompany?.slug}
                onOpenReportModal={() => {}}
              />
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3 flex-wrap">
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Publicação idempotente: nenhum registro histórico existente será sobrescrito ou apagado.
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsConferencePreviewOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  Fechar Prévia
                </button>
                {!reviews.some((r) => r.id === vipPreviewReview.id) && (
                  <button
                    type="button"
                    disabled={seedingCatalog}
                    onClick={async () => {
                      await handleSeedCatalog();
                      setIsConferencePreviewOpen(false);
                    }}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    {seedingCatalog ? "Publicando..." : "Confirmar e Publicar no Firestore"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
