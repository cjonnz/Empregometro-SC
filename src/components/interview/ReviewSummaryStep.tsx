import React from "react";
import type {
  Company,
  ContractType,
  InterviewDraftPayload,
  InterviewSession,
  SeniorityLevel,
  WorkModelType,
  WorkShiftType,
} from "../../types";
import { WORK_PILLARS } from "../../lib/companyMetrics";
import { CATEGORY_LABELS_PT } from "../../lib/interviewValidation";
import { CONTRACT_TYPES, WORK_DEPARTMENTS, WORK_SHIFTS } from "../../data/brazilLocations";
import { StarRating } from "../StarRating";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";

interface ReviewSummaryStepProps {
  session: InterviewSession;
  companies: Company[];
  modError: string;
  isSubmitting: boolean;
  isAdmin: boolean;
  onUpdateDraft: (updater: (prev: InterviewDraftPayload) => InterviewDraftPayload) => void;
  onBackToEdit: () => void;
  onCancel: () => void;
  onSubmitFinal: (e: React.FormEvent) => void;
}

export const ReviewSummaryStep: React.FC<ReviewSummaryStepProps> = ({
  session,
  companies,
  modError,
  isSubmitting,
  isAdmin,
  onUpdateDraft,
  onBackToEdit,
  onCancel,
  onSubmitFinal,
}) => {
  const draft = session.draftPayload;
  const companyObj = companies.find((c) => c.id === draft.selectedCompanyId);
  const companyLabel =
    draft.selectedCompanyId === "NEW"
      ? draft.customCompanyName?.trim() || "Nova empresa"
      : companyObj?.name || "Empresa selecionada";

  const hasVoiceTranscript = Object.values(session.answers).some(
    (ans) => Boolean(ans.transcript?.originalTranscript)
  );

  return (
    <form onSubmit={onSubmitFinal} className="space-y-5">
      <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400 block">
            Revisão Final antes de Enviar
          </span>
          <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
            Confira e ajuste o resumo para {companyLabel}
          </h3>
        </div>
        <button
          type="button"
          onClick={onBackToEdit}
          className="px-3 py-1.5 rounded-lg border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-800 text-xs font-bold text-blue-700 dark:text-blue-300 inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar às perguntas</span>
        </button>
      </div>

      {/* Category coverage badges */}
      {session.identifiedTopics.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {Array.from(new Set(session.identifiedTopics.map((t) => t.category))).map((cat) => (
            <span
              key={cat}
              className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-200"
            >
              ✓ {CATEGORY_LABELS_PT[cat]}
            </span>
          ))}
        </div>
      )}

      {session.contributionType === "review" && (
        <>
          {/* Structured Role Context */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Contexto do Trabalho
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Cargo *</label>
                <input
                  type="text"
                  value={draft.userRole}
                  onChange={(e) => onUpdateDraft((p) => ({ ...p, userRole: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Setor / Área *</label>
                <input
                  type="text"
                  list="summary-depts"
                  value={draft.department}
                  onChange={(e) => onUpdateDraft((p) => ({ ...p, department: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                  required
                />
                <datalist id="summary-depts">
                  {WORK_DEPARTMENTS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Turno de Trabalho *</label>
                <select
                  value={draft.workShift}
                  onChange={(e) =>
                    onUpdateDraft((p) => ({ ...p, workShift: e.target.value as WorkShiftType | "" }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                  required
                >
                  <option value="">Selecione...</option>
                  {WORK_SHIFTS.map((sh) => (
                    <option key={sh.value} value={sh.value}>
                      {sh.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* EXPLICIT WORKER RATING - NEVER INVENTED BY AI */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-blue-50/80 via-white to-slate-50 dark:from-blue-950/30 dark:via-slate-900 dark:to-slate-900 border border-blue-200 dark:border-blue-900/60 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400 block">
                  Avaliação Numérica (definida exclusivamente por você)
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  A inteligência artificial nunca inventa estrelas. Escolha sua nota final de 0 a 5 antes de publicar.
                </p>
              </div>

              <div className="flex flex-col items-start sm:items-end gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-black text-2xl tabular-nums text-blue-700 dark:text-blue-400">
                    {draft.generalRating === null ? "Sem nota" : `${draft.generalRating}.0`}
                  </span>
                  <StarRating
                    rating={draft.generalRating ?? 0}
                    interactive
                    allowZero
                    onChange={(val) =>
                      onUpdateDraft((p) => ({
                        ...p,
                        generalRating: val,
                        ratingUnknown: false,
                      }))
                    }
                    size="lg"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Nota geral manual">
                  {[0, 1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() =>
                        onUpdateDraft((p) => ({
                          ...p,
                          generalRating: score,
                          ratingUnknown: false,
                        }))
                      }
                      aria-label={`Nota final ${score}`}
                      aria-pressed={draft.generalRating === score}
                      className={`w-7 h-7 rounded-lg text-xs font-extrabold tabular-nums border cursor-pointer ${
                        draft.generalRating === score
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDraft((p) => ({
                        ...p,
                        generalRating: null,
                        ratingUnknown: true,
                      }))
                    }
                    aria-pressed={Boolean(draft.ratingUnknown && draft.generalRating === null)}
                    className={`px-2.5 h-7 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      draft.ratingUnknown && draft.generalRating === null
                        ? "bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700"
                        : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    Não sei avaliar
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-blue-100 dark:border-blue-900/50">
              {WORK_PILLARS.map((pillar) => {
                const isNa = Boolean(draft.pillarNotApplicable?.[pillar.key]);
                return (
                  <div
                    key={pillar.key}
                    className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                        {pillar.label}
                      </span>
                      <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isNa}
                          onChange={(e) =>
                            onUpdateDraft((p) => ({
                              ...p,
                              pillarNotApplicable: {
                                ...(p.pillarNotApplicable || {}),
                                [pillar.key]: e.target.checked,
                              },
                            }))
                          }
                        />
                        <span>Não se aplica</span>
                      </label>
                    </div>
                    {isNa ? (
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        N/A
                      </span>
                    ) : (
                      <StarRating
                        rating={draft.categoryRatings[pillar.key]}
                        interactive
                        allowZero
                        onChange={(val) =>
                          onUpdateDraft((p) => ({
                            ...p,
                            categoryRatings: { ...p.categoryRatings, [pillar.key]: val },
                          }))
                        }
                        size="sm"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Editable Text Summary */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold mb-1">Título Resumo *</label>
              <input
                type="text"
                minLength={5}
                value={draft.title}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, title: e.target.value }))}
                placeholder="Ex: Bons benefícios, mas turno exige bastante"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium"
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-emerald-900 dark:text-emerald-300">
                  <span>Pontos Positivos *</span>
                  <span>{draft.prosOptOut ? "Não opinar" : `${draft.pros.trim().length}/25 mín.`}</span>
                </div>
                <textarea
                  rows={3}
                  disabled={draft.prosOptOut}
                  value={draft.prosOptOut ? "" : draft.pros}
                  onChange={(e) => onUpdateDraft((p) => ({ ...p, pros: e.target.value }))}
                  className="w-full p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-800 text-sm"
                />
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.prosOptOut}
                    onChange={(e) => onUpdateDraft((p) => ({ ...p, prosOptOut: e.target.checked }))}
                  />
                  <span>Prefiro não opinar</span>
                </label>
              </div>

              <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/30 space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-amber-900 dark:text-amber-300">
                  <span>Pontos Negativos *</span>
                  <span>{draft.consOptOut ? "Não opinar" : `${draft.cons.trim().length}/25 mín.`}</span>
                </div>
                <textarea
                  rows={3}
                  disabled={draft.consOptOut}
                  value={draft.consOptOut ? "" : draft.cons}
                  onChange={(e) => onUpdateDraft((p) => ({ ...p, cons: e.target.value }))}
                  className="w-full p-2.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-800 text-sm"
                />
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.consOptOut}
                    onChange={(e) => onUpdateDraft((p) => ({ ...p, consOptOut: e.target.checked }))}
                  />
                  <span>Prefiro não opinar</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Comentário adicional (Opcional)</label>
              <textarea
                rows={2}
                value={draft.freeComment}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, freeComment: e.target.value }))}
                className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>
        </>
      )}

      {session.contributionType === "salary" && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold mb-1">Cargo *</label>
            <input
              type="text"
              value={draft.salRole}
              onChange={(e) => onUpdateDraft((p) => ({ ...p, salRole: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Salário Mensal (R$) *</label>
            <input
              type="number"
              min={300}
              value={draft.salMonthly}
              onChange={(e) => onUpdateDraft((p) => ({ ...p, salMonthly: Number(e.target.value) }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Senioridade</label>
            <select
              value={draft.salSeniority}
              onChange={(e) => onUpdateDraft((p) => ({ ...p, salSeniority: e.target.value as SeniorityLevel }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="Estágio">Estágio</option>
              <option value="Júnior">Júnior</option>
              <option value="Pleno">Pleno</option>
              <option value="Sênior">Sênior</option>
              <option value="Especialista / Lead">Especialista / Lead</option>
              <option value="Gerência / Coordenação">Gerência / Coordenação</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Modelo / Regime</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={draft.salWorkModel}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, salWorkModel: e.target.value as WorkModelType }))}
                className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="Presencial">Presencial</option>
                <option value="Híbrido">Híbrido</option>
                <option value="100% Remoto">100% Remoto</option>
              </select>
              <select
                value={draft.salContract}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, salContract: e.target.value as ContractType }))}
                className="w-full px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                {CONTRACT_TYPES.map((ct) => (
                  <option key={ct.value} value={ct.value}>
                    {ct.value}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {session.contributionType === "interview" && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Cargo da Vaga *</label>
              <input
                type="text"
                value={draft.intRole}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, intRole: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Etapas (vírgula)</label>
              <input
                type="text"
                value={draft.intStages}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, intStages: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Orientação para próximos candidatos *</label>
            <textarea
              rows={3}
              minLength={10}
              value={draft.intAdvice}
              onChange={(e) => onUpdateDraft((p) => ({ ...p, intAdvice: e.target.value }))}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              required
            />
          </div>
        </div>
      )}

      {hasVoiceTranscript && (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Transcrições originais preservadas internamente na sessão para rastreabilidade; apenas o texto revisado acima será publicado.
          </span>
        </div>
      )}

      {modError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-semibold flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <span>{modError}</span>
        </div>
      )}

      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>
            {isSubmitting
              ? "Verificando e enviando..."
              : isAdmin
              ? "Publicar Contribuição"
              : "Enviar para Moderação"}
          </span>
        </button>
      </div>
    </form>
  );
};
