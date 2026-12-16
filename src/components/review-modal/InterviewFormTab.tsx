import React from "react";
import { Lightbulb, AlertTriangle, MessageSquareQuote } from "lucide-react";

interface InterviewFormTabProps {
  intRole: string;
  setIntRole: (v: string) => void;
  intExperience: "Positiva" | "Neutra" | "Negativa";
  setIntExperience: (v: "Positiva" | "Neutra" | "Negativa") => void;
  intDifficulty: "Fácil" | "Médio" | "Difícil";
  setIntDifficulty: (v: "Fácil" | "Médio" | "Difícil") => void;
  intGotOffer:
    | "Recebeu e aceitou"
    | "Recebeu e recusou"
    | "Não recebeu proposta"
    | "Aguardando resposta";
  setIntGotOffer: (
    v:
      | "Recebeu e aceitou"
      | "Recebeu e recusou"
      | "Não recebeu proposta"
      | "Aguardando resposta"
  ) => void;
  intDurationWeeks: number;
  setIntDurationWeeks: (v: number) => void;
  intStages: string;
  setIntStages: (v: string) => void;
  intQuestion1: string;
  setIntQuestion1: (v: string) => void;
  intQuestion2: string;
  setIntQuestion2: (v: string) => void;
  intAdvice: string;
  setIntAdvice: (v: string) => void;
  modError: string;
  isSubmitting: boolean;
  isAdmin: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const InterviewFormTab: React.FC<InterviewFormTabProps> = ({
  intRole,
  setIntRole,
  intExperience,
  setIntExperience,
  intDifficulty,
  setIntDifficulty,
  intGotOffer,
  setIntGotOffer,
  intDurationWeeks,
  setIntDurationWeeks,
  intStages,
  setIntStages,
  intQuestion1,
  setIntQuestion1,
  intQuestion2,
  setIntQuestion2,
  intAdvice,
  setIntAdvice,
  modError,
  isSubmitting,
  isAdmin,
  onSubmit,
  onCancel,
}) => {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
            Cargo da Vaga *
          </label>
          <input
            type="text"
            placeholder="Ex: Assistente Administrativo, Desenvolvedor..."
            value={intRole}
            onChange={(e) => setIntRole(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
            Nível de Dificuldade
          </label>
          <select
            value={intDifficulty}
            onChange={(e) => setIntDifficulty(e.target.value as "Fácil" | "Médio" | "Difícil")}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
          >
            <option value="Fácil">Fácil</option>
            <option value="Médio">Médio</option>
            <option value="Difícil">Difícil</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Experiência</label>
          <select
            value={intExperience}
            onChange={(e) => setIntExperience(e.target.value as "Positiva" | "Neutra" | "Negativa")}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
          >
            <option value="Positiva">Positiva</option>
            <option value="Neutra">Neutra</option>
            <option value="Negativa">Negativa</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Resultado</label>
          <select
            value={intGotOffer}
            onChange={(e) => setIntGotOffer(e.target.value as InterviewFormTabProps["intGotOffer"])}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
          >
            <option value="Recebeu e aceitou">Recebeu e aceitou</option>
            <option value="Recebeu e recusou">Recebeu e recusou</option>
            <option value="Não recebeu proposta">Não recebeu proposta</option>
            <option value="Aguardando resposta">Aguardando resposta</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            Duração (semanas)
          </label>
          <input
            type="number"
            min="1"
            max="52"
            value={intDurationWeeks}
            onChange={(e) => setIntDurationWeeks(Number(e.target.value))}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold tabular-nums"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
          Etapas do Processo (separadas por vírgula)
        </label>
        <input
          type="text"
          value={intStages}
          onChange={(e) => setIntStages(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
        />
      </div>

      <div className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
        <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
          <Lightbulb className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Perguntas feitas durante a seleção (Opcional)</span>
        </label>
        <input
          type="text"
          placeholder="Pergunta 1..."
          value={intQuestion1}
          onChange={(e) => setIntQuestion1(e.target.value)}
          className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
        />
        <input
          type="text"
          placeholder="Pergunta 2..."
          value={intQuestion2}
          onChange={(e) => setIntQuestion2(e.target.value)}
          className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
          Orientação para próximos candidatos *
        </label>
        <textarea
          rows={3}
          minLength={10}
          placeholder="Conte o que ajudou na preparação e como foi a transparência nas etapas..."
          value={intAdvice}
          onChange={(e) => setIntAdvice(e.target.value)}
          className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none"
          required
        />
      </div>

      {modError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-semibold flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <span>{modError}</span>
        </div>
      )}

      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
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
          className="px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
        >
          <MessageSquareQuote className="w-4 h-4" />
          <span>
            {isSubmitting
              ? "Verificando e enviando..."
              : isAdmin
              ? "Publicar Relato"
              : "Enviar Relato para Moderação"}
          </span>
        </button>
      </div>
    </form>
  );
};
