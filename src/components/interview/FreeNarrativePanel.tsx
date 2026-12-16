import React, { useState } from "react";
import type {
  InterviewCapabilities,
  InterviewFollowUpQuestion,
  InterviewSession,
  InterviewTranscriptRecord,
} from "../../types";
import { CATEGORY_LABELS_PT } from "../../lib/interviewValidation";
import { VoiceRecorderControl } from "./VoiceRecorderControl";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Sparkles,
} from "lucide-react";

interface FreeNarrativePanelProps {
  session: InterviewSession;
  capabilities: InterviewCapabilities | null;
  isInterpreting: boolean;
  onNarrativeChange: (nextText: string, transcript?: InterviewTranscriptRecord) => void;
  onOrganizeWithAi: () => Promise<void>;
  onAnswerFollowUp: (followUp: InterviewFollowUpQuestion, answerText: string) => Promise<void>;
  onDismissFollowUp: (followUp: InterviewFollowUpQuestion) => void;
  onProceedToSummary: () => void;
}

export const FreeNarrativePanel: React.FC<FreeNarrativePanelProps> = ({
  session,
  capabilities,
  isInterpreting,
  onNarrativeChange,
  onOrganizeWithAi,
  onAnswerFollowUp,
  onDismissFollowUp,
  onProceedToSummary,
}) => {
  const [errorMsg, setErrorMsg] = useState("");
  const [followUpText, setFollowUpText] = useState("");

  const narrative = session.draftPayload.freeNarrativeText || "";
  const freeAnswer = session.answers.free_narrative;
  const activeFollowUp = session.pendingFollowUps[0];

  const handleOrganizeClick = async () => {
    if (narrative.trim().length < 10) {
      setErrorMsg("Escreva ou grave ao menos algumas frases sobre sua experiência para organizar o relato.");
      return;
    }
    setErrorMsg("");
    await onOrganizeWithAi();
  };

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-4">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
            Relato Livre (Texto ou Voz)
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            Conte tudo de uma vez sobre sua experiência na empresa: cargo, setor, turno, remuneração, benefícios, clima, liderança, pontos positivos e o que pode melhorar. Nós organizamos os tópicos automaticamente para você revisar antes de publicar.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="free-narrative-textarea"
              className="text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              Seu relato livre *
            </label>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {narrative.length}/8000
            </span>
          </div>
          <textarea
            id="free-narrative-textarea"
            rows={6}
            maxLength={8000}
            placeholder="Ex: Trabalhei como Analista de Logística no 2º turno (CLT) por 2 anos. O salário caía em dia, tinha VR de R$ 700 e plano de saúde, mas a cobrança por metas na alta temporada era pesada..."
            value={narrative}
            onChange={(e) => {
              setErrorMsg("");
              onNarrativeChange(e.target.value);
            }}
            className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm resize-y focus:border-blue-500 focus:outline-none"
          />
        </div>

        <VoiceRecorderControl
          interviewId={session.id}
          questionKey="free_narrative"
          capabilities={capabilities}
          currentText={narrative}
          onTextChange={(txt) => onNarrativeChange(txt)}
          onTranscriptCaptured={(rec) => {
            const nextVal = narrative.trim() ? `${narrative.trim()}\n${rec.editedTranscript}` : rec.editedTranscript;
            onNarrativeChange(nextVal, rec);
          }}
          existingTranscript={freeAnswer?.transcript}
          appendMode={true}
        />

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={isInterpreting}
            onClick={() => void handleOrganizeClick()}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            {isInterpreting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>
              {isInterpreting ? "Analisando e organizando..." : "Organizar relato com IA"}
            </span>
          </button>

          <button
            type="button"
            onClick={onProceedToSummary}
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Revisar e dar suas notas</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {capabilities && !capabilities.geminiConfigured && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Modo direto ativo: após escrever seu texto, clique em{" "}
            <strong className="text-slate-700 dark:text-slate-200">Revisar e dar suas notas</strong>{" "}
            para conferir os campos e enviar sua avaliação manualmente.
          </p>
        )}
      </div>

      {/* Extraction & Follow-up Feedback */}
      {(session.identifiedTopics.length > 0 ||
        session.missingTopics.length > 0 ||
        session.contradictions.length > 0) && (
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
          {session.identifiedTopics.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Tópicos identificados com evidência no seu texto</span>
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {session.identifiedTopics.map((topic, idx) => (
                  <div
                    key={`${topic.category}-${idx}`}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
                  >
                    <span className="font-bold text-slate-900 dark:text-white block">
                      {CATEGORY_LABELS_PT[topic.category]}
                    </span>
                    <p className="text-slate-600 dark:text-slate-300">{topic.normalized_information}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                      Trecho: &ldquo;{topic.evidence}&rdquo;
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {session.missingTopics.length > 0 && (
            <div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Assuntos opcionais ainda não comentados:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {session.missingTopics.map((cat) => (
                  <span
                    key={cat}
                    className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    {CATEGORY_LABELS_PT[cat]}
                  </span>
                ))}
              </div>
            </div>
          )}

          {session.contradictions.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-1">
              <span className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>Pontos para confirmar</span>
              </span>
              {session.contradictions.map((c, idx) => (
                <p key={idx} className="text-xs text-amber-800 dark:text-amber-300">
                  {c}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {activeFollowUp && (
        <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2.5">
          <div className="flex items-start gap-2">
            <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 block">
                Pergunta opcional ({CATEGORY_LABELS_PT[activeFollowUp.target_category]})
              </span>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {activeFollowUp.question}
              </p>
            </div>
          </div>
          <textarea
            rows={2}
            placeholder="Responda aqui se quiser complementar seu relato..."
            value={followUpText}
            onChange={(e) => setFollowUpText(e.target.value)}
            className="w-full p-2.5 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setFollowUpText("");
                onDismissFollowUp(activeFollowUp);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold cursor-pointer"
            >
              Pular
            </button>
            <button
              type="button"
              disabled={followUpText.trim().length < 3 || isInterpreting}
              onClick={() => {
                const txt = followUpText.trim();
                setFollowUpText("");
                void onAnswerFollowUp(activeFollowUp, txt);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              Adicionar ao relato
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
