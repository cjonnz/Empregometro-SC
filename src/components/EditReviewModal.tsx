import React, { useState, useEffect } from "react";
import {
  Review,
  ContractType,
  WorkScheduleType,
  WorkShiftType,
} from "../types";
import { StarRating } from "./StarRating";
import { useAuth } from "../context/AuthContext";
import {
  updateOwnReviewInFirestore,
  getAuthHeaders,
} from "../lib/firebase";
import { runDeterministicContentModeration } from "../lib/moderation";
import {
  CONTRACT_TYPES,
  WORK_SHIFTS,
  WORK_DEPARTMENTS,
} from "../data/brazilLocations";
import {
  X,
  Pencil,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Briefcase,
  PenLine,
} from "lucide-react";

interface EditReviewModalProps {
  review: Review | null;
  onClose: () => void;
  onSaved: (updated: Review) => void;
}

export const EditReviewModal: React.FC<EditReviewModalProps> = ({
  review,
  onClose,
  onSaved,
}) => {
  const { currentUser, showToast } = useAuth();

  const [userRole, setUserRole] = useState("");
  const [department, setDepartment] = useState("");
  const [employeeStatus, setEmployeeStatus] = useState<"current" | "former">("current");
  const [contractType, setContractType] = useState<ContractType>("CLT");
  const [workSchedule, setWorkSchedule] = useState<WorkScheduleType>("5x2");
  const [workShift, setWorkShift] = useState<WorkShiftType | "">("");
  const [workYears, setWorkYears] = useState<Review["workYears"]>("1 a 2 anos");
  const [experienceYear, setExperienceYear] = useState<number>(new Date().getFullYear());
  const [generalRating, setGeneralRating] = useState<number>(4);
  const [catSalario, setCatSalario] = useState<number>(4);
  const [catBeneficios, setCatBeneficios] = useState<number>(4);
  const [catAmbiente, setCatAmbiente] = useState<number>(4);
  const [catLideranca, setCatLideranca] = useState<number>(4);
  const [catCrescimento, setCatCrescimento] = useState<number>(4);
  const [catSeguranca, setCatSeguranca] = useState<number>(4);
  const [title, setTitle] = useState("");
  const [pros, setPros] = useState("");
  const [cons, setCons] = useState("");
  const [prosOptOut, setProsOptOut] = useState(false);
  const [consOptOut, setConsOptOut] = useState(false);
  const [freeComment, setFreeComment] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!review) return;
    setUserRole(review.userRole || "");
    setDepartment(review.department || "");
    setEmployeeStatus(review.employeeStatus || "current");
    setContractType(review.contractType || "CLT");
    setWorkSchedule(review.workSchedule || "5x2");
    setWorkShift(review.workShift || "");
    setWorkYears(review.workYears || "1 a 2 anos");
    setExperienceYear(review.experienceYear || new Date().getFullYear());
    setGeneralRating(review.generalRating ?? 4);
    setCatSalario(review.categoryRatings?.salario ?? review.generalRating ?? 4);
    setCatBeneficios(review.categoryRatings?.beneficios ?? review.generalRating ?? 4);
    setCatAmbiente(review.categoryRatings?.ambiente ?? review.generalRating ?? 4);
    setCatLideranca(review.categoryRatings?.lideranca ?? review.generalRating ?? 4);
    setCatCrescimento(review.categoryRatings?.crescimento ?? review.generalRating ?? 4);
    setCatSeguranca(review.categoryRatings?.seguranca ?? review.generalRating ?? 4);
    setTitle(review.title || "");
    const pOpt = Boolean(review.prosOptOut || review.pros === "Prefiro não opinar");
    const cOpt = Boolean(review.consOptOut || review.cons === "Prefiro não opinar");
    setProsOptOut(pOpt);
    setConsOptOut(cOpt);
    setPros(pOpt ? "" : review.pros || "");
    setCons(cOpt ? "" : review.cons || "");
    setFreeComment(review.freeComment || "");
    setErrorMsg("");
  }, [review]);

  useEffect(() => {
    if (!review) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [review, onClose]);

  if (!review || !currentUser || currentUser.id !== review.userId) return null;

  const isAdmin = currentUser.role === "admin";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (currentUser.isSuspended) {
      setErrorMsg("Sua conta está suspensa e não pode editar avaliações.");
      return;
    }

    if (
      userRole.trim().length < 2 ||
      department.trim().length < 2 ||
      !workShift ||
      title.trim().length < 5
    ) {
      setErrorMsg(
        "Informe o cargo, o setor (mín. 2 caracteres), o turno de trabalho e um título com pelo menos 5 caracteres."
      );
      return;
    }

    const effectivePros = prosOptOut ? "Prefiro não opinar" : pros.trim();
    const effectiveCons = consOptOut ? "Prefiro não opinar" : cons.trim();
    const cleanFree = freeComment.trim();

    if (!prosOptOut && effectivePros.length < 25) {
      setErrorMsg(
        "Escreva os Pontos Positivos (mínimo 25 caracteres) ou marque \"Prefiro não opinar\"."
      );
      return;
    }

    if (!consOptOut && effectiveCons.length < 25) {
      setErrorMsg(
        "Escreva os Pontos Negativos (mínimo 25 caracteres) ou marque \"Prefiro não opinar\"."
      );
      return;
    }

    const localMod = runDeterministicContentModeration({
      title,
      pros: cleanFree ? `${effectivePros} ${cleanFree}` : effectivePros,
      cons: effectiveCons,
    });
    if (!localMod.approved) {
      setErrorMsg(localMod.reason);
      return;
    }

    setIsSaving(true);
    try {
      const authHeaders = await getAuthHeaders();
      const modRes = await fetch("/api/content-check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          contentType: "review",
          title,
          role: userRole.trim(),
          department: department.trim(),
          pros: effectivePros,
          cons: effectiveCons,
          ...(cleanFree ? { freeComment: cleanFree } : {}),
        }),
      });
      const modPayload = await modRes.json().catch(() => null);
      if (!modRes.ok || !modPayload || modPayload.approved !== true) {
        setErrorMsg(
          modPayload?.reason ||
            modPayload?.error ||
            "A moderação automática bloqueou a edição enviada."
        );
        setIsSaving(false);
        return;
      }

      const categoryRatings = {
        salario: catSalario,
        beneficios: catBeneficios,
        ambiente: catAmbiente,
        lideranca: catLideranca,
        crescimento: catCrescimento,
        seguranca: catSeguranca,
      };

      const meta = await updateOwnReviewInFirestore(
        review.id,
        currentUser.id,
        {
          userRole: userRole.trim(),
          department: department.trim(),
          employeeStatus,
          contractType,
          workSchedule,
          workShift: workShift as WorkShiftType,
          workYears,
          experienceYear,
          generalRating,
          categoryRatings,
          title: title.trim(),
          pros: effectivePros,
          cons: effectiveCons,
          prosOptOut,
          consOptOut,
          freeComment: cleanFree,
        },
        {
          previousReview: review,
          isAdmin,
        }
      );

      const updated: Review = {
        ...review,
        userRole: userRole.trim(),
        department: department.trim(),
        employeeStatus,
        contractType,
        workSchedule,
        workShift: workShift as WorkShiftType,
        workYears,
        experienceYear,
        generalRating,
        categoryRatings,
        title: title.trim(),
        pros: effectivePros,
        cons: effectiveCons,
        prosOptOut,
        consOptOut,
        freeComment: cleanFree || undefined,
        isEdited: meta.isEdited,
        editedAt: meta.editedAt,
        editHistory: meta.editHistory,
        status: meta.status,
      };

      showToast(
        meta.status === "approved"
          ? "Avaliação atualizada com histórico de alterações registrado."
          : modPayload?.pendingManualReview
          ? "Alterações salvas em fila de moderação manual (fail-closed) até revisão."
          : "Alterações salvas e encaminhadas para análise da moderação.",
        "success"
      );
      onSaved(updated);
      onClose();
    } catch {
      setErrorMsg("Não foi possível salvar a edição agora. Tente novamente.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-review-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-6 max-h-[92vh] flex flex-col text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <Pencil className="w-5 h-5" />
            </div>
            <div>
              <h2 id="edit-review-modal-title" className="font-extrabold text-lg text-slate-900 dark:text-white">
                Editar Avaliação — {review.companyName}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Suas alterações ficam registradas de forma transparente no botão &ldquo;Ver alterações&rdquo;.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar edição"
            className="p-2 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Cargo, Setor, Turno e Vínculo</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                  Cargo / Função *
                </label>
                <input
                  type="text"
                  value={userRole}
                  onChange={(e) => setUserRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="edit-review-department"
                  className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
                >
                  Setor / Área *
                </label>
                <input
                  id="edit-review-department"
                  type="text"
                  list="edit-review-departments"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Ex: Fundição, TI, Produção..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-semibold"
                  required
                />
                <datalist id="edit-review-departments">
                  {WORK_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                  Vínculo com a Empresa *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEmployeeStatus("current")}
                    aria-pressed={employeeStatus === "current"}
                    className={`px-2.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${
                      employeeStatus === "current"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }`}
                  >
                    Atual
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmployeeStatus("former")}
                    aria-pressed={employeeStatus === "former"}
                    className={`px-2.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${
                      employeeStatus === "former"
                        ? "bg-slate-800 dark:bg-slate-600 text-white border-slate-800 dark:border-slate-600"
                        : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }`}
                  >
                    Ex-trabalhador
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="edit-review-work-shift"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1"
                >
                  <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Turno de Trabalho *</span>
                </label>
                <select
                  id="edit-review-work-shift"
                  value={workShift}
                  onChange={(e) => setWorkShift(e.target.value as WorkShiftType | "")}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
                  required
                >
                  <option value="">Selecione o turno...</option>
                  {WORK_SHIFTS.map((sh) => (
                    <option key={sh.value} value={sh.value}>
                      {sh.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Regime</label>
                <select
                  value={contractType}
                  onChange={(e) => setContractType(e.target.value as ContractType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
                >
                  {CONTRACT_TYPES.map((ct) => (
                    <option key={ct.value} value={ct.value}>
                      {ct.value}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Tempo / Ano</label>
                <div className="flex gap-1.5">
                  <select
                    aria-label="Tempo de casa"
                    value={workYears}
                    onChange={(e) => setWorkYears(e.target.value as Review["workYears"])}
                    className="w-full px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                  >
                    <option value="< 1 ano">&lt; 1 ano</option>
                    <option value="1 a 2 anos">1-2 anos</option>
                    <option value="3 a 5 anos">3-5 anos</option>
                    <option value="mais de 5 anos">&gt; 5 anos</option>
                  </select>
                  <input
                    aria-label="Ano base"
                    type="number"
                    min="2015"
                    max="2026"
                    value={experienceYear}
                    onChange={(e) => setExperienceYear(Number(e.target.value))}
                    className="w-16 px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="font-bold text-sm text-slate-900 dark:text-white block">
                  Nota Geral (0 a 5)
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Atualize a nota geral e os 6 pilares se desejar.
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-black text-2xl text-blue-700 dark:text-blue-400 tabular-nums">
                  {generalRating}.0
                </span>
                <StarRating
                  rating={generalRating}
                  interactive
                  allowZero
                  onChange={setGeneralRating}
                  size="lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                { label: "Salário & Remuneração", val: catSalario, set: setCatSalario },
                { label: "Benefícios", val: catBeneficios, set: setCatBeneficios },
                { label: "Ambiente de Trabalho", val: catAmbiente, set: setCatAmbiente },
                { label: "Liderança & Gestão", val: catLideranca, set: setCatLideranca },
                { label: "Crescimento & Carreira", val: catCrescimento, set: setCatCrescimento },
                { label: "Segurança Ocupacional", val: catSeguranca, set: setCatSeguranca },
              ].map((p, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{p.label}</span>
                  <StarRating rating={p.val} interactive allowZero onChange={p.set} size="sm" />
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
              Título Resumo *
            </label>
            <input
              type="text"
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-medium"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-emerald-900 dark:text-emerald-300">Pontos Positivos *</label>
                <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-400 tabular-nums">
                  {prosOptOut ? "Não opinar" : `${pros.trim().length}/25 mín.`}
                </span>
              </div>
              <textarea
                rows={4}
                disabled={prosOptOut}
                value={prosOptOut ? "" : pros}
                onChange={(e) => setPros(e.target.value)}
                placeholder={prosOptOut ? "Marcado como: Prefiro não opinar" : ""}
                className="w-full p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-800 disabled:bg-slate-100 dark:disabled:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none"
                required={!prosOptOut}
              />
              <label className="flex items-center gap-2 text-xs font-semibold text-emerald-950 dark:text-emerald-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prosOptOut}
                  onChange={(e) => setProsOptOut(e.target.checked)}
                  className="w-4 h-4 rounded border-emerald-400"
                />
                <span>Não há pontos positivos / Prefiro não opinar</span>
              </label>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/30 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-amber-900 dark:text-amber-300">Pontos Negativos *</label>
                <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400 tabular-nums">
                  {consOptOut ? "Não opinar" : `${cons.trim().length}/25 mín.`}
                </span>
              </div>
              <textarea
                rows={4}
                disabled={consOptOut}
                value={consOptOut ? "" : cons}
                onChange={(e) => setCons(e.target.value)}
                placeholder={consOptOut ? "Marcado como: Prefiro não opinar" : ""}
                className="w-full p-3 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-800 disabled:bg-slate-100 dark:disabled:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none"
                required={!consOptOut}
              />
              <label className="flex items-center gap-2 text-xs font-semibold text-amber-950 dark:text-amber-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={consOptOut}
                  onChange={(e) => setConsOptOut(e.target.checked)}
                  className="w-4 h-4 rounded border-amber-400"
                />
                <span>Não há pontos negativos / Prefiro não opinar</span>
              </label>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <PenLine className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Comentário livre (Opcional)</span>
              </label>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {freeComment.length}/2500
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={2500}
              value={freeComment}
              onChange={(e) => setFreeComment(e.target.value)}
              placeholder="Escreva livremente sobre sua rotina ou atualizações..."
              className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none"
            />
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSaving ? "Salvando alterações..." : "Salvar Alterações"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
