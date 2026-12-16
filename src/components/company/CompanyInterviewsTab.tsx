import React, { useState, useMemo, useEffect } from "react";
import { Company, InterviewReport } from "../../types";
import { EmptyState } from "../EmptyState";
import { HelpCircle, PlusCircle, Clock, ThumbsUp, ChevronDown } from "lucide-react";

interface CompanyInterviewsTabProps {
  company: Company;
  publicInterviews: InterviewReport[];
  votedIds: Set<string>;
  onOpenNewInterview: () => void;
  onVoteInterview: (interviewId: string) => void;
}

export const CompanyInterviewsTab: React.FC<CompanyInterviewsTabProps> = ({
  company,
  publicInterviews,
  votedIds,
  onOpenNewInterview,
  onVoteInterview,
}) => {
  const [interviewOutcomeFilter, setInterviewOutcomeFilter] = useState<
    "all" | "offer" | "no_offer"
  >("all");
  const [interviewDifficultyFilter, setInterviewDifficultyFilter] = useState<string>("");
  const [visibleInterviews, setVisibleInterviews] = useState(8);

  useEffect(() => {
    setInterviewOutcomeFilter("all");
    setInterviewDifficultyFilter("");
  }, [company.id]);

  useEffect(() => {
    setVisibleInterviews(8);
  }, [company.id, interviewOutcomeFilter, interviewDifficultyFilter]);

  const filteredInterviews = useMemo(() => {
    return publicInterviews.filter((i) => {
      const offerText = (i.gotOffer || "").toLowerCase();
      if (interviewOutcomeFilter === "offer" && !offerText.includes("recebeu e") && !offerText.includes("sim")) {
        return false;
      }
      if (interviewOutcomeFilter === "no_offer" && (offerText.includes("recebeu e") || offerText.includes("sim"))) {
        return false;
      }
      if (interviewDifficultyFilter && i.difficulty !== interviewDifficultyFilter) {
        return false;
      }
      return true;
    });
  }, [publicInterviews, interviewOutcomeFilter, interviewDifficultyFilter]);

  const interviewStats = useMemo(() => {
    if (publicInterviews.length === 0) {
      return { offerPct: 0, avgWeeks: 0, stageFunnel: [] as Array<{ stage: string; pct: number; count: number }> };
    }
    const offers = publicInterviews.filter((i) => {
      const offerText = (i.gotOffer || "").toLowerCase();
      return offerText.includes("sim") || offerText.includes("recebeu e");
    }).length;
    const avgWeeks =
      publicInterviews.reduce((sum, i) => sum + (i.durationWeeks || 0), 0) /
      publicInterviews.length;

    const stageCounts = new Map<string, number>();
    for (const item of publicInterviews) {
      const uniqueStages = new Set(item.stages || []);
      for (const st of uniqueStages) {
        stageCounts.set(st, (stageCounts.get(st) || 0) + 1);
      }
    }

    const stageFunnel = Array.from(stageCounts.entries())
      .map(([stage, count]) => ({
        stage,
        count,
        pct: Math.round((count / publicInterviews.length) * 100),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      offerPct: Math.round((offers / publicInterviews.length) * 100),
      avgWeeks: Number(avgWeeks.toFixed(1)),
      stageFunnel,
    };
  }, [publicInterviews]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
            Processos Seletivos em {company.name}
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Etapas mais comuns, dificuldade e orientações deixadas por quem participou da seleção.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewInterview}
          className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white font-bold text-sm inline-flex items-center gap-2 self-start sm:self-auto shrink-0 whitespace-nowrap cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Relatar Entrevista</span>
        </button>
      </div>

      {publicInterviews.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Receberam Proposta</span>
              <span className="text-2xl font-black text-blue-700 dark:text-blue-400 mt-1 block">
                {interviewStats.offerPct}%
              </span>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Duração Média</span>
              <span className="text-2xl font-black text-slate-900 dark:text-slate-50 mt-1 block">
                {interviewStats.avgWeeks} semanas
              </span>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Relatos Publicados</span>
              <span className="text-2xl font-black text-slate-900 dark:text-slate-50 mt-1 block">
                {publicInterviews.length}
              </span>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            {interviewStats.stageFunnel.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  Etapas Mais Frequentes no Processo
                </h4>
                <div className="space-y-2">
                  {interviewStats.stageFunnel.map((st) => (
                    <div key={st.stage} className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="w-44 font-bold text-slate-700 dark:text-slate-300 truncate shrink-0">
                        {st.stage}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 dark:bg-blue-500"
                          style={{ width: `${st.pct}%` }}
                        />
                      </div>
                      <span className="w-16 text-right font-bold text-slate-900 dark:text-slate-100">
                        {st.pct}% ({st.count})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-xs font-bold">
                {[
                  { id: "all" as const, label: "Todos resultados" },
                  { id: "offer" as const, label: "Recebeu proposta" },
                  { id: "no_offer" as const, label: "Sem proposta" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setInterviewOutcomeFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap ${
                      interviewOutcomeFilter === opt.id
                        ? "bg-slate-900 dark:bg-blue-600 text-white"
                        : "text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filtrar dificuldade da entrevista"
                value={interviewDifficultyFilter}
                onChange={(e) => setInterviewDifficultyFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <option value="">Dificuldade: Todas</option>
                <option value="Fácil">Fácil</option>
                <option value="Médio">Médio</option>
                <option value="Difícil">Difícil</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {filteredInterviews.length === 0 ? (
        <EmptyState
          icon={HelpCircle}
          title={
            publicInterviews.length === 0
              ? `Nenhum relato de entrevista para ${company.name}`
              : "Nenhuma entrevista encontrada neste filtro"
          }
          description="Conte como foram as etapas e ajude outros candidatos a se prepararem."
          actionLabel="Relatar Entrevista"
          onAction={onOpenNewInterview}
        />
      ) : (
        <div className="space-y-4">
          {filteredInterviews.slice(0, visibleInterviews).map((item) => (
            <div
              key={item.id}
              className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1">
                    Dificuldade: {item.difficulty} · {item.gotOffer}
                  </span>
                  <h4 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">{item.role}</h4>
                </div>

                <div className="text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-4 h-4 text-slate-400" />
                  <span>Duração: {item.durationWeeks} semanas</span>
                </div>
              </div>

              {item.stages && item.stages.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5">
                    Etapas do processo
                  </span>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    {item.stages.map((s, idx) => `${idx + 1}. ${s}`).join("  →  ")}
                  </p>
                </div>
              )}

              {item.questionsAsked && item.questionsAsked.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">
                    Perguntas relatadas
                  </span>
                  <ul className="space-y-1 text-sm text-slate-800 dark:text-slate-200">
                    {item.questionsAsked.map((q, idx) => (
                      <li key={idx}>· &ldquo;{q}&rdquo;</li>
                    ))}
                  </ul>
                </div>
              )}

              {item.advice && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="text-xs font-bold text-amber-700 dark:text-amber-400 block mb-1">
                    Orientação do candidato
                  </span>
                  <p>{item.advice}</p>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
                <span>Relatado por {item.userDisplayName}</span>
                <button
                  type="button"
                  onClick={() => onVoteInterview(item.id)}
                  disabled={votedIds.has(item.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer tabular-nums disabled:opacity-60 whitespace-nowrap"
                >
                  <ThumbsUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Útil ({item.helpfulCount})</span>
                </button>
              </div>
            </div>
          ))}
          {visibleInterviews < filteredInterviews.length && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleInterviews((prev) => prev + 8)}
                className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>Mostrar mais relatos ({filteredInterviews.length - visibleInterviews} restantes)</span>
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
