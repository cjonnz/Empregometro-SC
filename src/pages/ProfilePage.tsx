import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  deleteOwnReviewAtomic,
  updateOwnReviewInFirestore,
  updateOwnSalaryInFirestore,
  deleteOwnSalaryInFirestore,
  updateOwnInterviewInFirestore,
  deleteOwnInterviewInFirestore,
  addAuditLog,
  getAuthHeaders,
} from "../lib/firebase";
import { runDeterministicContentModeration } from "../lib/moderation";
import { maskRealName } from "../lib/security";
import {
  BRAZIL_STATES,
  CONTRACT_TYPES,
  fetchCitiesByUF,
} from "../data/brazilLocations";
import {
  Review,
  ReviewReply,
  SalaryReport,
  InterviewReport,
  UFState,
  SeniorityLevel,
  WorkModelType,
  WorkShiftType,
} from "../types";
import { ReviewCard } from "../components/ReviewCard";
import { SEO } from "../components/SEO";
import { EmptyState } from "../components/EmptyState";
import { ProfileAccountCard } from "../components/profile/ProfileAccountCard";
import { EditReviewForm } from "../components/profile/EditReviewForm";
import { LgpdPrivacySection } from "../components/profile/LgpdPrivacySection";
import {
  buildContributorIndex,
  BADGE_CATALOG,
  getNextTierTarget,
  type ContributorIndex,
} from "../lib/contributorBadges";
import {
  Shield,
  Award,
  MessageSquare,
  Trash2,
  AlertTriangle,
  LockKeyhole,
  History,
  LogOut,
  Banknote,
  Briefcase,
  UserCheck,
  Pencil,
  Clock,
  X,
  Trophy,
} from "lucide-react";

interface ProfilePageProps {
  reviews: Review[];
  repliesByReviewId?: Map<string, ReviewReply[]>;
  contributorIndex?: ContributorIndex;
  salaries: SalaryReport[];
  interviews: InterviewReport[];
  companySlugMap?: Map<string, string>;
  onOpenReportModal: (review: Review) => void;
  onRefreshData: () => void;
  onReplyAdded?: (reply: ReviewReply) => void;
  onReplyDeleted?: (replyId: string) => void;
}

function parseProfileTab(raw: string | null): "contributions" | "lgpd" | "security" {
  if (raw === "privacidade" || raw === "lgpd") return "lgpd";
  if (raw === "seguranca" || raw === "security") return "security";
  return "contributions";
}

const renderModerationStatusBadge = (
  status?: "approved" | "pending" | "flagged" | "rejected"
) => {
  if (status === "approved" || !status) {
    return (
      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
        Aprovado
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1">
        <Clock className="w-3.5 h-3.5" />
        Em moderação
      </span>
    );
  }
  if (status === "flagged") {
    return (
      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
        Em revisão editorial
      </span>
    );
  }
  return (
    <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
      Recusado pela moderação
    </span>
  );
};

async function verifyServerModeration(fields: {
  type?: "review" | "salary" | "interview";
  title: string;
  role?: string;
  department?: string;
  pros: string;
  cons: string;
}): Promise<{ ok: boolean; error?: string }> {
  const localCheck = runDeterministicContentModeration(fields);
  if (!localCheck.approved) {
    return { ok: false, error: localCheck.reason };
  }

  try {
    const authHeaders = await getAuthHeaders();
    const res = await fetch("/api/content-check", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify(fields),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.approved !== true) {
      return {
        ok: false,
        error:
          data?.reason ||
          data?.error ||
          "A verificação automática bloqueou este envio no momento. Revise o texto ou tente novamente em instantes.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Não foi possível validar o conteúdo no servidor. Tente novamente em instantes.",
    };
  }
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  reviews,
  repliesByReviewId,
  contributorIndex,
  salaries,
  interviews,
  companySlugMap,
  onOpenReportModal,
  onRefreshData,
  onReplyAdded,
  onReplyDeleted,
}) => {
  const {
    currentUser,
    openAuthModal,
    logout,
    updateProfile,
    securityLogs,
    updateConsents,
    deleteAccount,
    showToast,
    refreshUserData,
  } = useAuth();

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<"contributions" | "lgpd" | "security">(() =>
    parseProfileTab(searchParams.get("aba"))
  );
  const [contributionSubTab, setContributionSubTab] = useState<
    "reviews" | "salaries" | "interviews"
  >("reviews");
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Profile Edit State
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(currentUser?.realName || "");
  const [editJobTitle, setEditJobTitle] = useState(currentUser?.jobTitle || "");
  const [editState, setEditState] = useState<UFState | "">(
    currentUser?.locationState || "SP"
  );
  const [editCity, setEditCity] = useState(currentUser?.locationCity || "");
  const [citiesForUf, setCitiesForUf] = useState<string[]>([]);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Granular Consents State
  const [consents, setConsents] = useState(
    currentUser?.granularConsents || {
      essential: true,
      analytics: false,
      benchmarkSharing: true,
      marketing: false,
    }
  );

  // Delete confirmation states
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [confirmDeleteSalaryId, setConfirmDeleteSalaryId] = useState<string | null>(null);
  const [deletingSalaryId, setDeletingSalaryId] = useState<string | null>(null);
  const [confirmDeleteInterviewId, setConfirmDeleteInterviewId] = useState<string | null>(null);
  const [deletingInterviewId, setDeletingInterviewId] = useState<string | null>(null);

  // Edit Review state
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [revEditTitle, setRevEditTitle] = useState("");
  const [revEditRole, setRevEditRole] = useState("");
  const [revEditDepartment, setRevEditDepartment] = useState("");
  const [revEditStatus, setRevEditStatus] = useState<"current" | "former">("current");
  const [revEditContract, setRevEditContract] = useState<Review["contractType"]>("CLT");
  const [revEditSchedule, setRevEditSchedule] = useState<Review["workSchedule"]>("5x2");
  const [revEditShift, setRevEditShift] = useState<WorkShiftType | "">("");
  const [revEditYears, setRevEditYears] = useState<Review["workYears"]>("1 a 2 anos");
  const [revEditYear, setRevEditYear] = useState<number>(2026);
  const [revEditGeneralRating, setRevEditGeneralRating] = useState<number>(4);
  const [revEditCategories, setRevEditCategories] = useState<Review["categoryRatings"]>({
    salario: 4,
    beneficios: 4,
    ambiente: 4,
    lideranca: 4,
    crescimento: 4,
    seguranca: 4,
  });
  const [revEditPros, setRevEditPros] = useState("");
  const [revEditCons, setRevEditCons] = useState("");
  const [revEditProsOptOut, setRevEditProsOptOut] = useState(false);
  const [revEditConsOptOut, setRevEditConsOptOut] = useState(false);
  const [revEditFreeComment, setRevEditFreeComment] = useState("");
  const [savingReviewEdit, setSavingReviewEdit] = useState(false);

  // Edit Salary state
  const [editingSalaryId, setEditingSalaryId] = useState<string | null>(null);
  const [salEditRole, setSalEditRole] = useState("");
  const [salEditSeniority, setSalEditSeniority] = useState<SeniorityLevel>("Pleno");
  const [salEditContract, setSalEditContract] = useState<SalaryReport["contractType"]>("CLT");
  const [salEditSchedule, setSalEditSchedule] = useState<SalaryReport["workSchedule"]>("5x2");
  const [salEditMonthly, setSalEditMonthly] = useState("");
  const [salEditBonus, setSalEditBonus] = useState("");
  const [salEditBenefits, setSalEditBenefits] = useState("");
  const [salEditModel, setSalEditModel] = useState<WorkModelType>("Híbrido");
  const [salEditCity, setSalEditCity] = useState("");
  const [salEditState, setSalEditState] = useState<UFState>("SP");
  const [savingSalaryEdit, setSavingSalaryEdit] = useState(false);

  // Edit Interview state
  const [editingInterviewId, setEditingInterviewId] = useState<string | null>(null);
  const [intEditRole, setIntEditRole] = useState("");
  const [intEditExperience, setIntEditExperience] =
    useState<InterviewReport["experience"]>("Positiva");
  const [intEditDifficulty, setIntEditDifficulty] =
    useState<InterviewReport["difficulty"]>("Médio");
  const [intEditGotOffer, setIntEditGotOffer] =
    useState<InterviewReport["gotOffer"]>("Recebeu e aceitou");
  const [intEditDuration, setIntEditDuration] = useState<number>(2);
  const [intEditStages, setIntEditStages] = useState("");
  const [intEditQuestions, setIntEditQuestions] = useState("");
  const [intEditAdvice, setIntEditAdvice] = useState("");
  const [savingInterviewEdit, setSavingInterviewEdit] = useState(false);

  // Account Deletion Modal State
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  useEffect(() => {
    setActiveTab(parseProfileTab(searchParams.get("aba")));
  }, [searchParams]);

  const handleSelectProfileTab = (tab: "contributions" | "lgpd" | "security") => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === "contributions") {
      next.delete("aba");
    } else if (tab === "lgpd") {
      next.set("aba", "privacidade");
    } else {
      next.set("aba", "seguranca");
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    setAvatarFailed(false);
    if (currentUser) {
      setEditName(currentUser.realName || "");
      setEditJobTitle(currentUser.jobTitle || "");
      setEditState(currentUser.locationState || "SP");
      setEditCity(currentUser.locationCity || "");
      if (currentUser.granularConsents) {
        setConsents(currentUser.granularConsents);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    if (!editState) {
      setCitiesForUf([]);
      return;
    }
    fetchCitiesByUF(editState).then((list) => {
      if (active) setCitiesForUf(list);
    });
    return () => {
      active = false;
    };
  }, [editState]);

  useEffect(() => {
    if (!showDeleteAccountModal) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowDeleteAccountModal(false);
        setDeleteConfirmText("");
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [showDeleteAccountModal]);

  const userStats = useMemo(() => {
    if (!currentUser) return null;
    const fallbackIdx =
      contributorIndex ||
      buildContributorIndex({
        reviews,
        salaries,
        interviews,
        currentUser,
      });
    return fallbackIdx.getForUser(currentUser);
  }, [contributorIndex, reviews, salaries, interviews, currentUser]);

  if (!currentUser || !userStats) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-6 text-slate-900 dark:text-slate-100">
        <SEO
          title="Minha Conta & Privacidade LGPD - Empregômetro"
          description="Acesse sua conta para gerenciar suas contribuições anônimas e exercer seus direitos da LGPD."
          noindex
        />
        <div className="p-10 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
            <LockKeyhole className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-50">
            Acesse sua Conta Verificada
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            Entre com sua conta Google para gerenciar suas avaliações, exportar seus dados conforme a LGPD e acompanhar o histórico de segurança.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="px-7 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base shadow-sm cursor-pointer transition-colors"
          >
            Entrar Agora
          </button>
        </div>
      </div>
    );
  }

  const userReviews = reviews.filter((r) => r.userId === currentUser.id);
  const userSalaries = salaries.filter((s) => s.authorUid === currentUser.id);
  const userInterviews = interviews.filter((i) => i.authorUid === currentUser.id);
  const totalContributions = userReviews.length + userSalaries.length + userInterviews.length;
  const targetTier = getNextTierTarget(userStats.points);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editName.trim().length < 2) {
      showToast("Informe um nome válido (mínimo 2 caracteres).", "error");
      return;
    }
    setIsSavingProfile(true);
    try {
      await updateProfile({
        realName: editName.trim(),
        jobTitle: editJobTitle.trim(),
        locationState: (editState || undefined) as UFState | undefined,
        locationCity: editCity.trim(),
      });
      setIsEditingProfile(false);
    } catch {
      showToast("Não foi possível atualizar os dados cadastrais.", "error");
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleConsentToggle = async (key: keyof typeof consents) => {
    if (key === "essential") return;
    const updated = { ...consents, [key]: !consents[key] };
    setConsents(updated);
    await updateConsents(updated);
  };

  const handleExportData = async () => {
    try {
      const exportPayload = {
        exportedAt: new Date().toISOString(),
        legalBasis: "Lei nº 13.709/2018 (LGPD) — Art. 18, II e V",
        profile: {
          uid: currentUser.id,
          realName: currentUser.realName,
          maskedPublicName: maskRealName(currentUser.realName),
          internalEmail: currentUser.internalEmail,
          jobTitle: currentUser.jobTitle || null,
          locationCity: currentUser.locationCity || null,
          locationState: currentUser.locationState || null,
          createdAt: currentUser.createdAt,
          reputationTier: currentUser.reputationTier,
          reputationPoints: currentUser.reputationPoints,
        },
        lgpdConsent: {
          version: currentUser.lgpdConsentVersion,
          consentDate: currentUser.lgpdConsentDate,
          granularConsents: currentUser.granularConsents,
        },
        contributions: {
          reviews: userReviews,
          salaries: userSalaries,
          interviews: userInterviews,
        },
        securityAuditLogs: securityLogs,
      };

      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `empregometro-dados-lgpd-${currentUser.id.slice(0, 8)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      await addAuditLog(
        currentUser.id,
        "DATA_EXPORTED",
        "Titular realizou o download completo dos seus dados pessoais em JSON (Art. 18 LGPD).",
        "info"
      );
      await refreshUserData();
      showToast("Download dos seus dados (LGPD) concluído.", "success");
    } catch {
      showToast("Não foi possível exportar os dados.", "error");
    }
  };

  const startEditReview = (rev: Review) => {
    setEditingReviewId(rev.id);
    setRevEditTitle(rev.title);
    setRevEditRole(rev.userRole);
    setRevEditDepartment(rev.department || "");
    setRevEditStatus(rev.employeeStatus);
    setRevEditContract(rev.contractType);
    setRevEditSchedule(rev.workSchedule || "5x2");
    setRevEditShift(rev.workShift || "");
    setRevEditYears(rev.workYears);
    setRevEditYear(rev.experienceYear);
    setRevEditGeneralRating(rev.generalRating);
    setRevEditCategories({
      salario: rev.categoryRatings?.salario ?? rev.generalRating,
      beneficios: rev.categoryRatings?.beneficios ?? rev.generalRating,
      ambiente: rev.categoryRatings?.ambiente ?? rev.generalRating,
      lideranca: rev.categoryRatings?.lideranca ?? rev.generalRating,
      crescimento: rev.categoryRatings?.crescimento ?? rev.generalRating,
      seguranca: rev.categoryRatings?.seguranca ?? rev.generalRating,
    });
    const pOpt = Boolean(rev.prosOptOut || rev.pros === "Prefiro não opinar");
    const cOpt = Boolean(rev.consOptOut || rev.cons === "Prefiro não opinar");
    setRevEditProsOptOut(pOpt);
    setRevEditConsOptOut(cOpt);
    setRevEditPros(pOpt ? "" : rev.pros);
    setRevEditCons(cOpt ? "" : rev.cons);
    setRevEditFreeComment(rev.freeComment || "");
  };

  const handleSaveReviewEdit = async (rev: Review, e: React.FormEvent) => {
    e.preventDefault();
    const roleClean = revEditRole.trim() || rev.userRole.trim();
    const deptClean = revEditDepartment.trim();
    const effectivePros = revEditProsOptOut ? "Prefiro não opinar" : revEditPros.trim();
    const effectiveCons = revEditConsOptOut ? "Prefiro não opinar" : revEditCons.trim();
    const cleanFree = revEditFreeComment.trim();

    if (
      roleClean.length < 2 ||
      deptClean.length < 2 ||
      !revEditShift ||
      revEditTitle.trim().length < 5 ||
      (!revEditProsOptOut && effectivePros.length < 25) ||
      (!revEditConsOptOut && effectiveCons.length < 25)
    ) {
      showToast(
        "Cargo, setor, turno de trabalho, título (mín. 5) e pontos positivos/negativos (mín. 25 cada ou \"Prefiro não opinar\") são obrigatórios.",
        "error"
      );
      return;
    }

    setSavingReviewEdit(true);
    try {
      const mod = await verifyServerModeration({
        type: "review",
        title: revEditTitle.trim(),
        role: roleClean,
        department: deptClean,
        pros: cleanFree ? `${effectivePros} ${cleanFree}` : effectivePros,
        cons: effectiveCons,
      });
      if (!mod.ok) {
        showToast(mod.error || "Conteúdo reprovado pelas regras de conduta.", "error");
        return;
      }

      const result = await updateOwnReviewInFirestore(
        rev.id,
        currentUser.id,
        {
          userRole: roleClean,
          department: deptClean,
          employeeStatus: revEditStatus,
          contractType: revEditContract,
          workSchedule: revEditSchedule,
          workShift: revEditShift as WorkShiftType,
          workYears: revEditYears,
          experienceYear: revEditYear,
          generalRating: revEditGeneralRating,
          categoryRatings: revEditCategories,
          title: revEditTitle.trim(),
          pros: effectivePros,
          cons: effectiveCons,
          prosOptOut: revEditProsOptOut,
          consOptOut: revEditConsOptOut,
          freeComment: cleanFree,
        },
        {
          previousReview: rev,
          isAdmin: currentUser.role === "admin",
        }
      );
      setEditingReviewId(null);
      showToast(
        result.status === "approved"
          ? "Avaliação atualizada com histórico de alterações registrado."
          : "Avaliação atualizada e enviada para nova análise de moderação.",
        "success"
      );
      onRefreshData();
    } catch {
      showToast("Não foi possível atualizar esta avaliação.", "error");
    } finally {
      setSavingReviewEdit(false);
    }
  };

  const handleDeleteReview = async (rev: Review) => {
    setDeletingReviewId(rev.id);
    try {
      await deleteOwnReviewAtomic(
        rev.id,
        rev.companyId,
        currentUser.id,
        rev.experienceYear
      );
      setConfirmDeleteReviewId(null);
      showToast("Avaliação removida permanentemente.", "success");
      onRefreshData();
    } catch {
      showToast("Não foi possível excluir esta avaliação.", "error");
    } finally {
      setDeletingReviewId(null);
    }
  };

  const startEditSalary = (sal: SalaryReport) => {
    setEditingSalaryId(sal.id);
    setSalEditRole(sal.role);
    setSalEditSeniority(sal.seniority);
    setSalEditContract(sal.contractType);
    setSalEditSchedule(sal.workSchedule);
    setSalEditMonthly(String(sal.monthlySalary));
    setSalEditBonus(sal.yearlyBonus ? String(sal.yearlyBonus) : "");
    setSalEditBenefits((sal.benefits || []).join(", "));
    setSalEditModel(sal.workModel);
    setSalEditCity(sal.city);
    setSalEditState(sal.state);
  };

  const handleSaveSalaryEdit = async (sal: SalaryReport, e: React.FormEvent) => {
    e.preventDefault();
    const numericSalary = Number(salEditMonthly);
    const numericBonus = salEditBonus ? Number(salEditBonus) : undefined;
    if (
      salEditRole.trim().length < 2 ||
      salEditCity.trim().length < 2 ||
      Number.isNaN(numericSalary) ||
      numericSalary < 300 ||
      numericSalary > 250000
    ) {
      showToast(
        "Informe cargo, cidade (mín. 2 caracteres) e salário mensal entre R$ 300 e R$ 250.000.",
        "error"
      );
      return;
    }
    if (
      numericBonus !== undefined &&
      (Number.isNaN(numericBonus) || numericBonus < 0 || numericBonus > 2000000)
    ) {
      showToast("Informe um valor de bônus anual entre R$ 0 e R$ 2.000.000.", "error");
      return;
    }

    setSavingSalaryEdit(true);
    try {
      const mod = await verifyServerModeration({
        type: "salary",
        title: `${salEditRole.trim()} - ${sal.companyName}`,
        pros: salEditBenefits.trim() || "Registro salarial atualizado",
        cons: `${salEditCity} ${salEditState} ${salEditContract}`,
      });
      if (!mod.ok) {
        showToast(mod.error || "Registro salarial contém termos inválidos.", "error");
        return;
      }

      await updateOwnSalaryInFirestore(sal.id, currentUser.id, {
        role: salEditRole.trim(),
        seniority: salEditSeniority,
        contractType: salEditContract,
        workSchedule: salEditSchedule,
        monthlySalary: numericSalary,
        yearlyBonus: salEditBonus ? Number(salEditBonus) : undefined,
        benefits: salEditBenefits
          .split(",")
          .map((b) => b.trim())
          .filter(Boolean),
        workModel: salEditModel,
        city: salEditCity.trim(),
        state: salEditState,
      });
      setEditingSalaryId(null);
      showToast("Salário atualizado e reencaminhado para moderação.", "success");
      onRefreshData();
    } catch {
      showToast("Não foi possível atualizar este salário.", "error");
    } finally {
      setSavingSalaryEdit(false);
    }
  };

  const handleDeleteSalary = async (salaryId: string) => {
    setDeletingSalaryId(salaryId);
    try {
      await deleteOwnSalaryInFirestore(salaryId, currentUser.id);
      setConfirmDeleteSalaryId(null);
      showToast("Registro salarial removido permanentemente.", "success");
      onRefreshData();
    } catch {
      showToast("Não foi possível excluir este registro salarial.", "error");
    } finally {
      setDeletingSalaryId(null);
    }
  };

  const startEditInterview = (item: InterviewReport) => {
    setEditingInterviewId(item.id);
    setIntEditRole(item.role);
    setIntEditExperience(item.experience);
    setIntEditDifficulty(item.difficulty);
    setIntEditGotOffer(item.gotOffer);
    setIntEditDuration(item.durationWeeks);
    setIntEditStages((item.stages || []).join(", "));
    setIntEditQuestions((item.questionsAsked || []).join("\n"));
    setIntEditAdvice(item.advice || "");
  };

  const handleSaveInterviewEdit = async (item: InterviewReport, e: React.FormEvent) => {
    e.preventDefault();
    const stagesList = intEditStages
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
    const duration = Math.round(Number(intEditDuration) || 0);
    if (
      intEditRole.trim().length < 2 ||
      intEditAdvice.trim().length < 10 ||
      stagesList.length === 0 ||
      duration < 1 ||
      duration > 52
    ) {
      showToast(
        "Informe cargo (mín. 2 caracteres), ao menos 1 etapa, duração (1 a 52 semanas) e orientação (mín. 10 caracteres).",
        "error"
      );
      return;
    }

    setSavingInterviewEdit(true);
    try {
      const mod = await verifyServerModeration({
        type: "interview",
        title: `${intEditRole.trim()} - ${item.companyName}`,
        pros: stagesList.join(", "),
        cons: `${intEditQuestions.trim()} ${intEditAdvice.trim()}`,
      });
      if (!mod.ok) {
        showToast(mod.error || "Conteúdo contém termos bloqueados pela moderação.", "error");
        return;
      }

      await updateOwnInterviewInFirestore(item.id, currentUser.id, {
        role: intEditRole.trim(),
        experience: intEditExperience,
        difficulty: intEditDifficulty,
        gotOffer: intEditGotOffer,
        durationWeeks: duration,
        stages: stagesList,
        questionsAsked: intEditQuestions
          .split("\n")
          .map((q) => q.trim())
          .filter(Boolean)
          .slice(0, 15),
        advice: intEditAdvice.trim(),
      });
      setEditingInterviewId(null);
      showToast("Entrevista atualizada e enviada para nova revisão de moderação.", "success");
      onRefreshData();
    } catch {
      showToast("Não foi possível atualizar este relato de entrevista.", "error");
    } finally {
      setSavingInterviewEdit(false);
    }
  };

  const handleDeleteInterview = async (interviewId: string) => {
    setDeletingInterviewId(interviewId);
    try {
      await deleteOwnInterviewInFirestore(interviewId, currentUser.id);
      setConfirmDeleteInterviewId(null);
      showToast("Relato de entrevista removido permanentemente.", "success");
      onRefreshData();
    } catch {
      showToast("Não foi possível excluir este relato.", "error");
    } finally {
      setDeletingInterviewId(null);
    }
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== "EXCLUIR") {
      showToast('Digite "EXCLUIR" em maiúsculas para confirmar.', "error");
      return;
    }
    setIsDeletingAccount(true);
    try {
      const res = await deleteAccount();
      if (!res.success && res.error) {
        showToast(res.error, "error");
      } else {
        setShowDeleteAccountModal(false);
      }
    } finally {
      setIsDeletingAccount(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 sm:py-10 px-4 sm:px-6 lg:px-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Painel do Titular, Privacidade & LGPD - Empregômetro"
        description="Gerencie seus dados pessoais, consentimentos LGPD, contribuições anônimas e auditoria de segurança."
        noindex
      />

      <div className="max-w-6xl mx-auto space-y-6">
        <ProfileAccountCard
          currentUser={currentUser}
          userStats={userStats}
          avatarFailed={avatarFailed}
          setAvatarFailed={setAvatarFailed}
          isEditingProfile={isEditingProfile}
          setIsEditingProfile={setIsEditingProfile}
          editName={editName}
          setEditName={setEditName}
          editJobTitle={editJobTitle}
          setEditJobTitle={setEditJobTitle}
          editState={editState}
          setEditState={setEditState}
          editCity={editCity}
          setEditCity={setEditCity}
          citiesForUf={citiesForUf}
          isSavingProfile={isSavingProfile}
          onSaveProfile={handleSaveProfile}
          onExportData={handleExportData}
        />

        {/* Navigation Tabs (3 Focused Sections) */}
        <div className="flex flex-wrap gap-2.5 border-b border-slate-200 dark:border-slate-800 pb-4">
          <button
            type="button"
            onClick={() => handleSelectProfileTab("contributions")}
            className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === "contributions"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span className="tabular-nums">Contribuições &amp; Badges ({totalContributions})</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectProfileTab("lgpd")}
            className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === "lgpd"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Privacidade &amp; LGPD</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectProfileTab("security")}
            className={`px-5 py-2.5 rounded-xl font-bold text-sm transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              activeTab === "security"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800"
            }`}
          >
            <History className="w-4 h-4" />
            <span>Segurança &amp; Sessões</span>
          </button>
        </div>

        {/* TAB 1: CONTRIBUTIONS & BADGES */}
        {activeTab === "contributions" && (
          <div className="space-y-6">
            {/* Contribution Level & Unlockable Badges Panel */}
            <section
              aria-label="Nível de contribuição e badges"
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <h2 className="text-lg font-black text-slate-900 dark:text-slate-50">
                      Nível de Contribuição &amp; Badges
                    </h2>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    Publique avaliações detalhadas, salários, entrevistas e comentários úteis para desbloquear o selo{" "}
                    <strong className="text-slate-900 dark:text-slate-100">Top Avaliador</strong>.
                  </p>
                </div>

                <div className="min-w-[220px] space-y-1.5 tabular-nums">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className="text-slate-900 dark:text-slate-100">
                      Nível {userStats.tier} ({userStats.points} pts)
                    </span>
                    {targetTier.nextTier && targetTier.nextPoints !== null ? (
                      <span className="text-slate-500 dark:text-slate-400">
                        Próximo: {targetTier.nextTier} ({targetTier.nextPoints} pts)
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400">Nível máximo atingido</span>
                    )}
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${targetTier.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {BADGE_CATALOG.map((badge) => {
                  const unlocked = userStats.badges.includes(badge.id);
                  return (
                    <div
                      key={badge.id}
                      className={`p-3.5 rounded-xl border space-y-1.5 ${
                        unlocked
                          ? "bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-slate-900 dark:text-slate-100"
                          : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 opacity-85"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
                          <Award
                            className={`w-4 h-4 shrink-0 ${
                              unlocked ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500"
                            }`}
                          />
                          <span>{badge.label}</span>
                        </span>
                        <span
                          className={`text-[10px] font-extrabold ${
                            unlocked ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400 dark:text-slate-500"
                          }`}
                        >
                          {unlocked ? "Ativo" : "Bloqueado"}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                        {unlocked ? badge.description : badge.requirementHint}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Contribution Stats Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => setContributionSubTab("reviews")}
                className={`p-5 rounded-2xl border flex items-center gap-4 text-left cursor-pointer transition-colors ${
                  contributionSubTab === "reviews"
                    ? "bg-blue-50/70 dark:bg-blue-950/50 border-blue-400 dark:border-blue-600"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-sm text-slate-600 dark:text-slate-300 font-semibold block">Avaliações</span>
                  <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
                    {userReviews.length}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setContributionSubTab("salaries")}
                className={`p-5 rounded-2xl border flex items-center gap-4 text-left cursor-pointer transition-colors ${
                  contributionSubTab === "salaries"
                    ? "bg-emerald-50/70 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-600"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-sm text-slate-600 dark:text-slate-300 font-semibold block">
                    Salários Informados
                  </span>
                  <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
                    {userSalaries.length}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setContributionSubTab("interviews")}
                className={`p-5 rounded-2xl border flex items-center gap-4 text-left cursor-pointer transition-colors ${
                  contributionSubTab === "interviews"
                    ? "bg-amber-50/70 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-sm text-slate-600 dark:text-slate-300 font-semibold block">Entrevistas</span>
                  <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
                    {userInterviews.length}
                  </span>
                </div>
              </button>
            </div>

            {/* Sub-tab: REVIEWS */}
            {contributionSubTab === "reviews" && (
              userReviews.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="Você ainda não enviou avaliações"
                  description="Suas avaliações de empresas são publicadas sob pseudônimo e ajudam trabalhadores em todo o Brasil."
                />
              ) : (
                <div className="space-y-4">
                  <h2 className="text-xl font-black text-slate-900 dark:text-slate-50">
                    Minhas Avaliações ({userReviews.length})
                  </h2>

                  <div className="space-y-4">
                    {userReviews.map((rev) => (
                      <div key={rev.id} className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                          <div className="flex items-center gap-2">
                            {renderModerationStatusBadge(rev.status)}
                            {rev.rejectionReason && (
                              <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                                Motivo: {rev.rejectionReason}
                              </span>
                            )}
                          </div>
                        </div>

                        {editingReviewId === rev.id ? (
                          <EditReviewForm
                            review={rev}
                            revEditRole={revEditRole}
                            setRevEditRole={setRevEditRole}
                            revEditDepartment={revEditDepartment}
                            setRevEditDepartment={setRevEditDepartment}
                            revEditStatus={revEditStatus}
                            setRevEditStatus={setRevEditStatus}
                            revEditShift={revEditShift}
                            setRevEditShift={setRevEditShift}
                            revEditContract={revEditContract}
                            setRevEditContract={setRevEditContract}
                            revEditTitle={revEditTitle}
                            setRevEditTitle={setRevEditTitle}
                            revEditGeneralRating={revEditGeneralRating}
                            setRevEditGeneralRating={setRevEditGeneralRating}
                            revEditCategories={revEditCategories}
                            setRevEditCategories={setRevEditCategories}
                            revEditPros={revEditPros}
                            setRevEditPros={setRevEditPros}
                            revEditCons={revEditCons}
                            setRevEditCons={setRevEditCons}
                            revEditProsOptOut={revEditProsOptOut}
                            setRevEditProsOptOut={setRevEditProsOptOut}
                            revEditConsOptOut={revEditConsOptOut}
                            setRevEditConsOptOut={setRevEditConsOptOut}
                            revEditFreeComment={revEditFreeComment}
                            setRevEditFreeComment={setRevEditFreeComment}
                            savingReviewEdit={savingReviewEdit}
                            onCancel={() => setEditingReviewId(null)}
                            onSubmit={(e) => handleSaveReviewEdit(rev, e)}
                          />
                        ) : (
                          <>
                            <ReviewCard
                              review={rev}
                              companySlug={companySlugMap?.get(rev.companyId)}
                              onOpenReportModal={onOpenReportModal}
                              replies={repliesByReviewId?.get(rev.id)}
                              onReplyAdded={onReplyAdded}
                              onReplyDeleted={onReplyDeleted}
                            />
                            <div className="flex flex-wrap items-center justify-end gap-3 px-2">
                              <button
                                type="button"
                                onClick={() => startEditReview(rev)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-bold cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                                <span>Editar</span>
                              </button>

                              {confirmDeleteReviewId === rev.id ? (
                                <div className="flex flex-wrap items-center gap-2 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-4 py-2 rounded-xl">
                                  <span className="text-sm font-bold text-rose-900 dark:text-rose-200">
                                    Confirmar exclusão definitiva?
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteReview(rev)}
                                    disabled={deletingReviewId === rev.id}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {deletingReviewId === rev.id ? "Excluindo..." : "Sim, Excluir"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteReviewId(null)}
                                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReviewId(rev.id)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-sm font-bold cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  <span>Excluir relato (LGPD)</span>
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )
            )}

            {/* Sub-tab: SALARIES */}
            {contributionSubTab === "salaries" && (
              userSalaries.length === 0 ? (
                <EmptyState
                  icon={Banknote}
                  title="Você ainda não enviou registros salariais"
                  description="Compartilhe seu cargo e faixa salarial de forma anônima para apoiar o comparativo salarial brasileiro."
                />
              ) : (
                <div className="space-y-4">
                  <h2 className="text-xl font-black text-slate-900 dark:text-slate-50">
                    Meus Salários Informados ({userSalaries.length})
                  </h2>

                  {userSalaries.map((sal) => (
                    <div
                      key={sal.id}
                      className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                    >
                      {editingSalaryId === sal.id ? (
                        <form
                          onSubmit={(e) => handleSaveSalaryEdit(sal, e)}
                          className="space-y-4"
                        >
                          <div className="flex items-center justify-between">
                            <h3 className="font-black text-lg text-slate-900 dark:text-slate-50">
                              Editar Salário — {sal.companyName}
                            </h3>
                            <button
                              type="button"
                              onClick={() => setEditingSalaryId(null)}
                              className="text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input
                              type="text"
                              value={salEditRole}
                              onChange={(e) => setSalEditRole(e.target.value)}
                              placeholder="Cargo"
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-semibold"
                              required
                            />
                            <select
                              value={salEditSeniority}
                              onChange={(e) =>
                                setSalEditSeniority(e.target.value as SeniorityLevel)
                              }
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            >
                              <option value="Estágio">Estágio</option>
                              <option value="Júnior">Júnior</option>
                              <option value="Pleno">Pleno</option>
                              <option value="Sênior">Sênior</option>
                              <option value="Especialista / Lead">Especialista / Lead</option>
                              <option value="Gerência / Coordenação">
                                Gerência / Coordenação
                              </option>
                            </select>
                            <select
                              value={salEditContract}
                              onChange={(e) =>
                                setSalEditContract(
                                  e.target.value as SalaryReport["contractType"]
                                )
                              }
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            >
                              {CONTRACT_TYPES.map((ct) => (
                                <option key={ct.value} value={ct.value}>
                                  {ct.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input
                              type="number"
                              value={salEditMonthly}
                              onChange={(e) => setSalEditMonthly(e.target.value)}
                              placeholder="Salário Mensal (R$)"
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm tabular-nums"
                              required
                            />
                            <input
                              type="number"
                              value={salEditBonus}
                              onChange={(e) => setSalEditBonus(e.target.value)}
                              placeholder="PLR/Bônus anual (opcional)"
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm tabular-nums"
                            />
                            <select
                              value={salEditModel}
                              onChange={(e) =>
                                setSalEditModel(e.target.value as WorkModelType)
                              }
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            >
                              <option value="Presencial">Presencial</option>
                              <option value="Híbrido">Híbrido</option>
                              <option value="100% Remoto">100% Remoto</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input
                              type="text"
                              value={salEditCity}
                              onChange={(e) => setSalEditCity(e.target.value)}
                              placeholder="Cidade"
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                              required
                            />
                            <select
                              value={salEditState}
                              onChange={(e) => setSalEditState(e.target.value as UFState)}
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            >
                              {BRAZIL_STATES.map((st) => (
                                <option key={st.uf} value={st.uf}>
                                  {st.uf} — {st.name}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={salEditBenefits}
                              onChange={(e) => setSalEditBenefits(e.target.value)}
                              placeholder="Benefícios separados por vírgula"
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                            />
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={savingSalaryEdit}
                              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                            >
                              {savingSalaryEdit ? "Salvando..." : "Salvar Alterações"}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {renderModerationStatusBadge(sal.status)}
                                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                  {sal.seniority} · {sal.contractType}
                                </span>
                              </div>
                              <h3 className="text-lg font-black text-slate-900 dark:text-slate-50">
                                {sal.role} — {sal.companyName}
                              </h3>
                              <p className="text-sm text-slate-600 dark:text-slate-300">
                                {sal.workModel} · {sal.city} - {sal.state}
                              </p>
                              {sal.rejectionReason && (
                                <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                                  Motivo da moderação: {sal.rejectionReason}
                                </p>
                              )}
                            </div>

                            <div className="text-right">
                              <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                                R$ {sal.monthlySalary.toLocaleString("pt-BR")}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => startEditSalary(sal)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-bold cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                              <span>Editar</span>
                            </button>

                            {confirmDeleteSalaryId === sal.id ? (
                              <div className="flex flex-wrap items-center gap-2 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-1.5 rounded-xl">
                                <span className="text-xs font-bold text-rose-900 dark:text-rose-200">Confirmar?</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSalary(sal.id)}
                                  disabled={deletingSalaryId === sal.id}
                                  className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  {deletingSalaryId === sal.id ? "Excluindo..." : "Excluir"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteSalaryId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSalaryId(sal.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-sm font-bold cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>Excluir (LGPD)</span>
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}

            {/* Sub-tab: INTERVIEWS */}
            {contributionSubTab === "interviews" && (
              userInterviews.length === 0 ? (
                <EmptyState
                  icon={Briefcase}
                  title="Você ainda não relatou entrevistas"
                  description="Conte como foi seu processo seletivo para ajudar candidatos em todo o Brasil."
                />
              ) : (
                <div className="space-y-4">
                  <h2 className="text-xl font-black text-slate-900 dark:text-slate-50">
                    Minhas Entrevistas ({userInterviews.length})
                  </h2>

                  {userInterviews.map((item) => (
                    <div
                      key={item.id}
                      className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                    >
                      {editingInterviewId === item.id ? (
                        <form
                          onSubmit={(e) => handleSaveInterviewEdit(item, e)}
                          className="space-y-4"
                        >
                          <div className="flex items-center justify-between">
                            <h3 className="font-black text-lg text-slate-900 dark:text-slate-50">
                              Editar Entrevista — {item.companyName}
                            </h3>
                            <button
                              type="button"
                              onClick={() => setEditingInterviewId(null)}
                              className="text-sm font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input
                              type="text"
                              value={intEditRole}
                              onChange={(e) => setIntEditRole(e.target.value)}
                              placeholder="Cargo"
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-semibold"
                              required
                            />
                            <select
                              value={intEditDifficulty}
                              onChange={(e) =>
                                setIntEditDifficulty(
                                  e.target.value as InterviewReport["difficulty"]
                                )
                              }
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            >
                              <option value="Fácil">Fácil</option>
                              <option value="Médio">Médio</option>
                              <option value="Difícil">Difícil</option>
                            </select>
                            <select
                              value={intEditGotOffer}
                              onChange={(e) =>
                                setIntEditGotOffer(
                                  e.target.value as InterviewReport["gotOffer"]
                                )
                              }
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            >
                              <option value="Recebeu e aceitou">Recebeu e aceitou</option>
                              <option value="Recebeu e recusou">Recebeu e recusou</option>
                              <option value="Não recebeu proposta">Não recebeu proposta</option>
                              <option value="Aguardando resposta">Aguardando resposta</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <select
                              value={intEditExperience}
                              onChange={(e) =>
                                setIntEditExperience(
                                  e.target.value as InterviewReport["experience"]
                                )
                              }
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                            >
                              <option value="Positiva">Experiência Positiva</option>
                              <option value="Neutra">Experiência Neutra</option>
                              <option value="Negativa">Experiência Negativa</option>
                            </select>
                            <input
                              type="number"
                              min={1}
                              max={52}
                              value={intEditDuration}
                              onChange={(e) => setIntEditDuration(Number(e.target.value))}
                              placeholder="Duração em semanas"
                              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                            />
                          </div>

                          <input
                            type="text"
                            value={intEditStages}
                            onChange={(e) => setIntEditStages(e.target.value)}
                            placeholder="Etapas separadas por vírgula"
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                          />
                          <textarea
                            rows={2}
                            value={intEditQuestions}
                            onChange={(e) => setIntEditQuestions(e.target.value)}
                            placeholder="Perguntas feitas (uma por linha)"
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                          />
                          <textarea
                            rows={3}
                            value={intEditAdvice}
                            onChange={(e) => setIntEditAdvice(e.target.value)}
                            placeholder="Dica prática para candidatos"
                            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
                            required
                          />

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={savingInterviewEdit}
                              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                            >
                              {savingInterviewEdit ? "Salvando..." : "Salvar Alterações"}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {renderModerationStatusBadge(item.status)}
                              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                {item.difficulty} · {item.gotOffer}
                              </span>
                            </div>
                            <h3 className="text-lg font-black text-slate-900 dark:text-slate-50">
                              {item.role} — {item.companyName}
                            </h3>
                            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{item.advice}</p>
                            {item.rejectionReason && (
                              <p className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                                Motivo da moderação: {item.rejectionReason}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => startEditInterview(item)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-bold cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                              <span>Editar</span>
                            </button>

                            {confirmDeleteInterviewId === item.id ? (
                              <div className="flex flex-wrap items-center gap-2 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-1.5 rounded-xl">
                                <span className="text-xs font-bold text-rose-900 dark:text-rose-200">Confirmar?</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteInterview(item.id)}
                                  disabled={deletingInterviewId === item.id}
                                  className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  {deletingInterviewId === item.id ? "Excluindo..." : "Excluir"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteInterviewId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteInterviewId(item.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-sm font-bold cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span>Excluir (LGPD)</span>
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        )}

        {/* TAB 2: LGPD & PRIVACY */}
        {activeTab === "lgpd" && (
          <LgpdPrivacySection
            currentUser={currentUser}
            consents={consents}
            onConsentToggle={handleConsentToggle}
            onOpenDeleteAccountModal={() => setShowDeleteAccountModal(true)}
          />
        )}

        {/* TAB 3: SECURITY & SESSIONS */}
        {activeTab === "security" && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <UserCheck className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-slate-900 dark:text-slate-50">
                    Autenticação Verificada via Provedor Seguro
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    E-mail verificado:{" "}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {currentUser.isEmailVerified ? "Sim (Verificado)" : "Pendente"}
                    </strong>{" "}
                    • Regras de acesso com isolamento de dados privados.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={logout}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-sm flex items-center gap-2 cursor-pointer self-start sm:self-auto"
              >
                <LogOut className="w-4 h-4" />
                <span>Encerrar Sessão</span>
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs space-y-4">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-700 dark:text-amber-400">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-lg text-slate-900 dark:text-slate-50">
                    Histórico de Auditoria da Conta
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Registro transparente de acessos, atualizações e exportações de dados.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {securityLogs.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400 py-4">Nenhum evento registrado ainda.</p>
                ) : (
                  securityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`font-mono font-bold uppercase text-xs px-2 py-0.5 rounded ${
                              log.severity === "critical"
                                ? "bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                                : log.severity === "warning"
                                ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                                : "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200"
                            }`}
                          >
                            {log.event}
                          </span>
                          <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                            {new Date(log.timestamp).toLocaleString("pt-BR")}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{log.description}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Delete Account Confirmation Modal */}
      {showDeleteAccountModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
          onClick={() => {
            setShowDeleteAccountModal(false);
            setDeleteConfirmText("");
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 sm:p-8 space-y-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5 text-rose-700 dark:text-rose-400">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h3 id="delete-account-modal-title" className="text-xl font-black text-slate-900 dark:text-slate-50">
                  Confirmar Exclusão
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteAccountModal(false);
                  setDeleteConfirmText("");
                }}
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
              Esta ação apaga permanentemente seu cadastro privado, histórico de auditoria e sessão autenticada. Para confirmar, digite{" "}
              <strong className="font-mono text-rose-700 dark:text-rose-400">EXCLUIR</strong> abaixo:
            </p>

            <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Digite EXCLUIR"
                className="w-full px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/40 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-bold text-base focus:outline-none focus:ring-2 focus:ring-rose-600"
                required
              />

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteAccountModal(false);
                    setDeleteConfirmText("");
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isDeletingAccount}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  {isDeletingAccount ? "Excluindo..." : "Confirmar Exclusão"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
