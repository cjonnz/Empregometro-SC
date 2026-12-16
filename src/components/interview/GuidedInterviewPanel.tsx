import React, { useState } from "react";
import type {
  Company,
  ContractType,
  InterviewAnswerRecord,
  InterviewCapabilities,
  InterviewDraftPayload,
  InterviewFollowUpQuestion,
  InterviewSession,
  InterviewTranscriptRecord,
  SeniorityLevel,
  WorkModelType,
  WorkShiftType,
} from "../../types";
import { CATEGORY_LABELS_PT } from "../../lib/interviewValidation";
import { InterviewFlowService, type InterviewStepDefinition } from "../../lib/interviewFlow";
import { CONTRACT_TYPES, WORK_DEPARTMENTS, WORK_SHIFTS } from "../../data/brazilLocations";
import { VoiceRecorderControl } from "./VoiceRecorderControl";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Loader2,
  SkipForward,
  Sparkles,
  Check,
} from "lucide-react";

const COMMON_BENEFITS = [
  "Vale Refeição (VR)",
  "Vale Alimentação (VA)",
  "Plano de Saúde",
  "Plano Odontológico",
  "Auxílio Academia",
  "Participação nos Lucros (PLR)",
  "Auxílio Home Office",
  "Auxílio Creche",
  "Seguro de Vida",
  "Auxílio Educação",
];

interface GuidedInterviewPanelProps {
  session: InterviewSession;
  companies: Company[];
  capabilities: InterviewCapabilities | null;
  isInterpreting: boolean;
  onUpdateDraft: (updater: (prev: InterviewDraftPayload) => InterviewDraftPayload) => void;
  onSaveStepAnswer: (
    step: InterviewStepDefinition,
    text: string,
    transcript?: InterviewTranscriptRecord
  ) => void;
  onSkipOptionalStep: (step: InterviewStepDefinition) => void;
  onChangeStepIndex: (nextIndex: number) => void;
  onRequestAiInterpretation: (step: InterviewStepDefinition, text: string) => Promise<void>;
  onAnswerFollowUp: (followUp: InterviewFollowUpQuestion, answerText: string) => Promise<void>;
  onDismissFollowUp: (followUp: InterviewFollowUpQuestion) => void;
  onProceedToSummary: () => void;
}

export const GuidedInterviewPanel: React.FC<GuidedInterviewPanelProps> = ({
  session,
  companies,
  capabilities,
  isInterpreting,
  onUpdateDraft,
  onSaveStepAnswer,
  onSkipOptionalStep,
  onChangeStepIndex,
  onRequestAiInterpretation,
  onAnswerFollowUp,
  onDismissFollowUp,
  onProceedToSummary,
}) => {
  const steps = InterviewFlowService.getStepsForContributionType(session.contributionType);
  const currentIndex = Math.max(
    0,
    steps.findIndex((s) => s.key === session.currentStep)
  );
  const activeStep = steps[currentIndex] || steps[0];
  const existingAnswer: InterviewAnswerRecord | undefined = session.answers[activeStep.key];

  const [stepValidationMsg, setStepValidationMsg] = useState("");
  const [followUpText, setFollowUpText] = useState("");

  const draft = session.draftPayload;
  const selectedCompany = companies.find((c) => c.id === draft.selectedCompanyId);
  const activeFollowUp = session.pendingFollowUps[0];

  const getStepNarrativeValue = (): string => {
    if (existingAnswer && existingAnswer.editedText !== undefined) {
      return existingAnswer.editedText;
    }
    if (activeStep.key === "positive_points" && !draft.prosOptOut) return draft.pros;
    if (activeStep.key === "negative_points" && !draft.consOptOut) return draft.cons;
    if (activeStep.key === "interview_stages_advice") return draft.intAdvice;
    return "";
  };

  const narrativeValue = getStepNarrativeValue();

  const handleNarrativeChange = (val: string, transcript?: InterviewTranscriptRecord) => {
    setStepValidationMsg("");
    onSaveStepAnswer(activeStep, val, transcript);

    if (activeStep.key === "positive_points") {
      onUpdateDraft((prev) => ({ ...prev, prosOptOut: false, pros: val }));
    } else if (activeStep.key === "negative_points") {
      onUpdateDraft((prev) => ({ ...prev, consOptOut: false, cons: val }));
    } else if (activeStep.key === "interview_stages_advice") {
      onUpdateDraft((prev) => ({ ...prev, intAdvice: val }));
    }
  };

  const validateCurrentStep = (): boolean => {
    if (activeStep.key === "company") {
      if (draft.selectedCompanyId === "NEW" && draft.customCompanyName?.trim().length < 2) {
        setStepValidationMsg("Informe o nome da empresa acima ou escolha uma empresa da lista.");
        return false;
      }
      if (!draft.selectedCompanyId) {
        setStepValidationMsg("Selecione uma empresa antes de continuar.");
        return false;
      }
    }

    if (session.contributionType === "review" && activeStep.key === "role_context") {
      const hasNarrative = narrativeValue.trim().length >= 10;
      const hasStructured =
        draft.userRole.trim().length >= 2 &&
        draft.department.trim().length >= 2 &&
        Boolean(draft.workShift);
      if (!hasStructured && !hasNarrative) {
        setStepValidationMsg(
          "Preencha seu Cargo, Setor e Turno (ou escreva/grave um relato explicando seu cargo e rotina)."
        );
        return false;
      }
    }

    if (session.contributionType === "salary") {
      if (activeStep.key === "salary_role" && draft.salRole.trim().length < 2 && narrativeValue.trim().length < 5) {
        setStepValidationMsg("Informe o cargo ou descreva a função exercida.");
        return false;
      }
      if (activeStep.key === "salary_values" && (Number(draft.salMonthly) < 300 && narrativeValue.trim().length < 5)) {
        setStepValidationMsg("Informe um salário mensal válido (mínimo R$ 300).");
        return false;
      }
    }

    if (session.contributionType === "interview") {
      if (activeStep.key === "interview_role" && draft.intRole.trim().length < 2 && narrativeValue.trim().length < 5) {
        setStepValidationMsg("Informe o cargo da vaga ou descreva o processo.");
        return false;
      }
      if (activeStep.key === "interview_stages_advice" && draft.intAdvice.trim().length < 10 && narrativeValue.trim().length < 10) {
        setStepValidationMsg("Compartilhe recomendações sobre o processo seletivo (mínimo 10 caracteres).");
        return false;
      }
    }

    setStepValidationMsg("");
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    if (currentIndex + 1 < steps.length) {
      onChangeStepIndex(currentIndex + 1);
    } else {
      onProceedToSummary();
    }
  };

  const handleSkip = () => {
    setStepValidationMsg("");
    onSkipOptionalStep(activeStep);
    if (currentIndex + 1 < steps.length) {
      onChangeStepIndex(currentIndex + 1);
    } else {
      onProceedToSummary();
    }
  };

  const handleTriggerInterpret = async () => {
    const fallbackText =
      narrativeValue.trim() ||
      (activeStep.key === "role_context"
        ? `Cargo: ${draft.userRole}. Setor: ${draft.department}. Turno: ${draft.workShift}.`
        : activeStep.key === "salary_role"
        ? `Cargo salarial: ${draft.salRole}, senioridade ${draft.salSeniority}.`
        : activeStep.key === "salary_values"
        ? `Salário mensal R$ ${draft.salMonthly}, bônus R$ ${draft.salYearlyBonus}.`
        : "");
    if (fallbackText.trim().length < 3) {
      setStepValidationMsg("Escreva ou grave um breve trecho antes de pedir sugestão à IA.");
      return;
    }
    setStepValidationMsg("");
    await onRequestAiInterpretation(activeStep, fallbackText);
  };

  return (
    <div className="space-y-5">
      {/* Progress Bar & Step Counter */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <span className="text-blue-700 dark:text-blue-400">
            Etapa {currentIndex + 1} de {steps.length} · {CATEGORY_LABELS_PT[activeStep.category]}
          </span>
          <span className="text-slate-600 dark:text-slate-300 tabular-nums">
            {session.completionPercentage}% concluído
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all duration-300"
            style={{ width: `${Math.max(8, session.completionPercentage)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {steps.map((st, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered = Boolean(session.answers[st.key]?.editedText?.trim());
            const isSkipped = session.skippedQuestionKeys.includes(st.key);
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => {
                  setStepValidationMsg("");
                  onChangeStepIndex(idx);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  isCurrent
                    ? "bg-blue-600 text-white border-blue-600"
                    : isAnswered
                    ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800"
                    : isSkipped
                    ? "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                    : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                {idx + 1}. {st.required ? "*" : ""}{CATEGORY_LABELS_PT[st.category].split(" ")[0]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Single Question Card */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              {activeStep.title}
            </h3>
            {!activeStep.required && (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                Opcional
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {activeStep.explanation}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 italic">
            {activeStep.example}
          </p>
        </div>

        {/* Step-specific structured inputs */}
        {activeStep.key === "company" && (
          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-sm text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider block text-blue-700 dark:text-blue-400">
                Empresa selecionada acima
              </span>
              <span className="font-extrabold">
                {draft.selectedCompanyId === "NEW"
                  ? draft.customCompanyName?.trim() || "Nova empresa (preencha o nome acima)"
                  : selectedCompany
                  ? `${selectedCompany.name} (${selectedCompany.cityName} - ${selectedCompany.state})`
                  : "Selecione uma empresa no campo acima"}
              </span>
            </div>
            <CheckCircle2 className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          </div>
        )}

        {session.contributionType === "review" && activeStep.key === "role_context" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div>
              <label htmlFor="guided-role" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Cargo / Função *
              </label>
              <input
                id="guided-role"
                type="text"
                placeholder="Ex: Operador de Produção, Analista..."
                value={draft.userRole}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, userRole: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              />
            </div>
            <div>
              <label htmlFor="guided-department" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Setor / Área *
              </label>
              <input
                id="guided-department"
                type="text"
                list="guided-departments-list"
                placeholder="Ex: Fundição, TI, Logística..."
                value={draft.department}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, department: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              />
              <datalist id="guided-departments-list">
                {WORK_DEPARTMENTS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="guided-shift" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Turno de Trabalho *
              </label>
              <select
                id="guided-shift"
                value={draft.workShift}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, workShift: e.target.value as WorkShiftType | "" }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              >
                <option value="">Selecione o turno...</option>
                {WORK_SHIFTS.map((sh) => (
                  <option key={sh.value} value={sh.value}>
                    {sh.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Vínculo</label>
                <select
                  value={draft.employeeStatus}
                  onChange={(e) =>
                    onUpdateDraft((p) => ({ ...p, employeeStatus: e.target.value as "current" | "former" }))
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="current">Atual</option>
                  <option value="former">Ex-trabalhador</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Regime</label>
                <select
                  value={draft.contractType}
                  onChange={(e) => onUpdateDraft((p) => ({ ...p, contractType: e.target.value as ContractType }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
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

        {session.contributionType === "salary" && activeStep.key === "salary_role" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Cargo *</label>
              <input
                type="text"
                placeholder="Ex: Técnico de Enfermagem, Desenvolvedor..."
                value={draft.salRole}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, salRole: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Senioridade</label>
              <select
                value={draft.salSeniority}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, salSeniority: e.target.value as SeniorityLevel }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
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
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Regime</label>
              <select
                value={draft.salContract}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, salContract: e.target.value as ContractType }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              >
                {CONTRACT_TYPES.map((ct) => (
                  <option key={ct.value} value={ct.value}>
                    {ct.value}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Modelo</label>
              <select
                value={draft.salWorkModel}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, salWorkModel: e.target.value as WorkModelType }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              >
                <option value="Presencial">Presencial</option>
                <option value="Híbrido">Híbrido</option>
                <option value="100% Remoto">100% Remoto</option>
              </select>
            </div>
          </div>
        )}

        {session.contributionType === "salary" && activeStep.key === "salary_values" && (
          <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Salário Mensal (R$) *
                </label>
                <input
                  type="number"
                  min={300}
                  step={50}
                  value={draft.salMonthly}
                  onChange={(e) => onUpdateDraft((p) => ({ ...p, salMonthly: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  PLR / Bônus Anual (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={draft.salYearlyBonus}
                  onChange={(e) => onUpdateDraft((p) => ({ ...p, salYearlyBonus: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_BENEFITS.map((ben) => {
                const selected = draft.selectedBenefits.includes(ben);
                return (
                  <button
                    key={ben}
                    type="button"
                    onClick={() =>
                      onUpdateDraft((p) => ({
                        ...p,
                        selectedBenefits: selected
                          ? p.selectedBenefits.filter((b) => b !== ben)
                          : [...p.selectedBenefits, ben],
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer ${
                      selected
                        ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200"
                        : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    <span>{ben}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {session.contributionType === "interview" && activeStep.key === "interview_role" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Cargo da Vaga *</label>
              <input
                type="text"
                placeholder="Ex: Assistente Administrativo, Desenvolvedor..."
                value={draft.intRole}
                onChange={(e) => onUpdateDraft((p) => ({ ...p, intRole: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Experiência</label>
              <select
                value={draft.intExperience}
                onChange={(e) =>
                  onUpdateDraft((p) => ({
                    ...p,
                    intExperience: e.target.value as "Positiva" | "Neutra" | "Negativa",
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              >
                <option value="Positiva">Positiva</option>
                <option value="Neutra">Neutra</option>
                <option value="Negativa">Negativa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Dificuldade</label>
              <select
                value={draft.intDifficulty}
                onChange={(e) =>
                  onUpdateDraft((p) => ({
                    ...p,
                    intDifficulty: e.target.value as "Fácil" | "Médio" | "Difícil",
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              >
                <option value="Fácil">Fácil</option>
                <option value="Médio">Médio</option>
                <option value="Difícil">Difícil</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Resultado</label>
              <select
                value={draft.intGotOffer}
                onChange={(e) =>
                  onUpdateDraft((p) => ({
                    ...p,
                    intGotOffer: e.target.value as InterviewDraftPayload["intGotOffer"],
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              >
                <option value="Recebeu e aceitou">Recebeu e aceitou</option>
                <option value="Recebeu e recusou">Recebeu e recusou</option>
                <option value="Não recebeu proposta">Não recebeu proposta</option>
                <option value="Aguardando resposta">Aguardando resposta</option>
              </select>
            </div>
          </div>
        )}

        {/* Narrative input + Voice option */}
        {activeStep.allowsVoice && (
          <div className="space-y-3">
            <div>
              <label
                htmlFor={`guided-answer-${activeStep.key}`}
                className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
              >
                Seu relato para esta etapa (digite ou use gravação de voz)
              </label>
              <textarea
                id={`guided-answer-${activeStep.key}`}
                rows={4}
                maxLength={8000}
                placeholder="Conte sua experiência com suas próprias palavras (sem citar nomes de colegas ou gestores)..."
                value={narrativeValue}
                onChange={(e) => handleNarrativeChange(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm resize-y focus:border-blue-500 focus:outline-none"
              />
            </div>

            {activeStep.key === "positive_points" && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.prosOptOut}
                  onChange={(e) =>
                    onUpdateDraft((p) => ({ ...p, prosOptOut: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-400"
                />
                <span>Não há pontos positivos / Prefiro não opinar</span>
              </label>
            )}

            {activeStep.key === "negative_points" && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.consOptOut}
                  onChange={(e) =>
                    onUpdateDraft((p) => ({ ...p, consOptOut: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-400"
                />
                <span>Não há pontos negativos / Prefiro não opinar</span>
              </label>
            )}

            <VoiceRecorderControl
              interviewId={session.id}
              questionKey={activeStep.key}
              capabilities={capabilities}
              currentText={narrativeValue}
              onTextChange={(txt) => handleNarrativeChange(txt)}
              onTranscriptCaptured={(rec) => handleNarrativeChange(narrativeValue || rec.editedTranscript, rec)}
              existingTranscript={existingAnswer?.transcript}
              appendMode={false}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={isInterpreting}
                onClick={() => void handleTriggerInterpret()}
                className="px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-800 dark:text-blue-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isInterpreting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {isInterpreting
                    ? "Organizando relato..."
                    : "Organizar resposta e verificar lacunas"}
                </span>
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Complementos utilizados: {session.totalFollowUpsAsked}/8
              </span>
            </div>
          </div>
        )}

        {/* Adaptive Follow-up Card (strictly bounded, neutral, skippable) */}
        {activeFollowUp && (
          <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 block">
                    Pergunta complementar opcional ({CATEGORY_LABELS_PT[activeFollowUp.target_category]})
                  </span>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeFollowUp.question}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {activeFollowUp.reason}
                  </p>
                </div>
              </div>
            </div>

            <textarea
              rows={2}
              placeholder="Responda brevemente se desejar aprofundar este ponto..."
              value={followUpText}
              onChange={(e) => setFollowUpText(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 text-sm"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFollowUpText("");
                  onDismissFollowUp(activeFollowUp);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Pular pergunta
              </button>
              <button
                type="button"
                disabled={followUpText.trim().length < 3 || isInterpreting}
                onClick={() => {
                  const text = followUpText.trim();
                  setFollowUpText("");
                  void onAnswerFollowUp(activeFollowUp, text);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                Registrar complemento
              </button>
            </div>
          </div>
        )}

        {/* Identified topics badges */}
        {session.identifiedTopics.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Pontos já mapeados no seu relato
            </span>
            <div className="flex flex-wrap gap-1.5">
              {session.identifiedTopics.slice(-6).map((t, i) => (
                <span
                  key={`${t.category}-${i}`}
                  title={`Evidência literal: "${t.evidence}"`}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-200"
                >
                  ✓ {CATEGORY_LABELS_PT[t.category]}
                </span>
              ))}
            </div>
          </div>
        )}

        {stepValidationMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-800 dark:text-rose-200"
          >
            {stepValidationMsg}
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => {
              setStepValidationMsg("");
              onChangeStepIndex(Math.max(0, currentIndex - 1));
            }}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>

          <div className="flex items-center gap-2">
            {activeStep.allowSkip && (
              <button
                type="button"
                onClick={handleSkip}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Pular etapa opcional</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>
                {currentIndex + 1 >= steps.length ? "Revisar e Finalizar" : "Próxima etapa"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
