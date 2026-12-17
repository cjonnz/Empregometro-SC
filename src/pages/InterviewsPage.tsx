import React, { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  HelpCircle,
  Search,
  Building2,
  Clock,
  ThumbsUp,
  PlusCircle,
  ChevronRight,
  ChevronDown,
  Lightbulb,
  MessageSquareQuote,
  X,
} from "lucide-react";
import { Company, InterviewReport } from "../types";
import { SEO } from "../components/SEO";
import { SearchableCompanySelect } from "../components/SearchableCompanySelect";
import { useAuth } from "../context/AuthContext";
import { useUserVotes } from "../hooks/useUserVotes";
import { incrementInterviewHelpful } from "../lib/firebase";

interface InterviewsPageProps {
  companies: Company[];
  interviews: InterviewReport[];
  hasMoreInterviews?: boolean;
  isLoadingMoreInterviews?: boolean;
  onLoadMoreInterviews?: () => void;
  onSelectCompany: (companyId: string) => void;
  onOpenNewInterviewModal: (companyId?: string) => void;
  onRefreshData: () => void;
}

export const InterviewsPage: React.FC<InterviewsPageProps> = ({
  companies,
  interviews,
  hasMoreInterviews = false,
  isLoadingMoreInterviews = false,
  onLoadMoreInterviews,
  onSelectCompany,
  onOpenNewInterviewModal,
  onRefreshData,
}) => {
  const { currentUser, openAuthModal, showToast } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") || "");
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>(searchParams.get("dificuldade") || "all");
  const [selectedOutcome, setSelectedOutcome] = useState<string>(searchParams.get("resultado") || "all");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(searchParams.get("empresa") || "all");
  const [votingIds, setVotingIds] = useState<Set<string>>(new Set());
  const [visibleCount, setVisibleCount] = useState<number>(8);
  const [expandedQuestions, setExpandedQuestions] = useState<Set<string>>(new Set());

  const approvedInterviews = useMemo(
    () => interviews.filter((item) => !item.status || item.status === "approved"),
    [interviews]
  );

  useEffect(() => {
    setVisibleCount(8);
    const next = new URLSearchParams();
    if (searchQuery.trim()) next.set("q", searchQuery.trim());
    if (selectedDifficulty !== "all") next.set("dificuldade", selectedDifficulty);
    if (selectedOutcome !== "all") next.set("resultado", selectedOutcome);
    if (selectedCompanyId !== "all") next.set("empresa", selectedCompanyId);
    setSearchParams(next, { replace: true });
  }, [searchQuery, selectedDifficulty, selectedOutcome, selectedCompanyId, setSearchParams]);

  const interviewIds = useMemo(() => approvedInterviews.map((i) => i.id), [approvedInterviews]);
  const { votes: interviewVotes, setVotes: setInterviewVotes } = useUserVotes(
    "interviews",
    interviewIds,
    currentUser?.id
  );
  const votedIds = useMemo(() => new Set(Object.keys(interviewVotes)), [interviewVotes]);

  const filteredInterviews = useMemo(() => {
    return approvedInterviews.filter((item) => {
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        q === "" ||
        item.role.toLowerCase().includes(q) ||
        item.companyName.toLowerCase().includes(q) ||
        item.questionsAsked.some((question) => question.toLowerCase().includes(q));

      const matchDifficulty = selectedDifficulty === "all" || item.difficulty === selectedDifficulty;
      const matchOutcome = selectedOutcome === "all" || item.gotOffer === selectedOutcome;
      const matchCompany = selectedCompanyId === "all" || item.companyId === selectedCompanyId;

      return matchSearch && matchDifficulty && matchOutcome && matchCompany;
    });
  }, [approvedInterviews, searchQuery, selectedDifficulty, selectedOutcome, selectedCompanyId]);

  const insightsSummary = useMemo(() => {
    const total = filteredInterviews.length;
    if (total === 0) {
      return {
        offerRatePct: 0,
        avgWeeks: 0,
        easyPct: 0,
        mediumPct: 0,
        hardPct: 0,
        topStages: [] as Array<{ stage: string; count: number }>,
      };
    }
    const offers = filteredInterviews.filter((i) =>
      (i.gotOffer || "").toLowerCase().includes("recebeu e") || (i.gotOffer || "").toLowerCase().includes("sim")
    ).length;
    const avgWeeks =
      filteredInterviews.reduce((sum, i) => sum + (i.durationWeeks || 0), 0) / total;
    const easy = filteredInterviews.filter((i) => i.difficulty === "Fácil").length;
    const medium = filteredInterviews.filter((i) => i.difficulty === "Médio").length;
    const hard = filteredInterviews.filter((i) => i.difficulty === "Difícil").length;

    const stageMap = new Map<string, number>();
    for (const item of filteredInterviews) {
      for (const st of new Set(item.stages || [])) {
        stageMap.set(st, (stageMap.get(st) || 0) + 1);
      }
    }
    const topStages = Array.from(stageMap.entries())
      .map(([stage, count]) => ({ stage, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    return {
      offerRatePct: Math.round((offers / total) * 100),
      avgWeeks: Number(avgWeeks.toFixed(1)),
      easyPct: Math.round((easy / total) * 100),
      mediumPct: Math.round((medium / total) * 100),
      hardPct: Math.round((hard / total) * 100),
      topStages,
    };
  }, [filteredInterviews]);

  const handleHelpfulVote = async (id: string) => {
    if (votedIds.has(id) || votingIds.has(id)) return;
    if (!currentUser) {
      showToast("Faça login para marcar este relato como útil.", "info");
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      showToast("Sua conta está suspensa para interações. Contate a moderação.", "error");
      return;
    }
    setVotingIds((prev) => new Set(prev).add(id));
    try {
      await incrementInterviewHelpful(id);
      setInterviewVotes((prev) => ({ ...prev, [id]: "helpful" }));
      showToast("Voto registrado!", "success");
      onRefreshData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("ALREADY_VOTED")) {
        setInterviewVotes((prev) => ({ ...prev, [id]: "helpful" }));
        showToast("Você já votou neste relato de entrevista.", "info");
      } else if (msg.includes("NOT_SYNCED_YET")) {
        showToast("Este relato de catálogo ainda aguarda publicação na nuvem pelo administrador.", "info");
      } else {
        showToast("Não foi possível registrar seu voto neste momento.", "error");
      }
    } finally {
      setVotingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedDifficulty("all");
    setSelectedOutcome("all");
    setSelectedCompanyId("all");
  };

  const researchedProcessHints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companies
      .filter((c) => !c.status || c.status === "approved")
      .filter((c) => selectedCompanyId === "all" || c.id === selectedCompanyId)
      .map((c) => {
        const mention = c.socialMentions?.find((m) =>
          /seletivo|entrevista|vaga|contrata|concurso|carreira|trainee/i.test(
            `${m.topic} ${m.summary}`
          )
        );
        const portalHint =
          c.externalBenchmarks?.[0]?.summary ||
          c.consolidatedSummary ||
          "";
        const hasSignal = Boolean(mention) || /seletivo|vaga|concurso|ingresso|portais/i.test(portalHint);
        if (!hasSignal) return null;
        return {
          companyId: c.id,
          companyName: c.name,
          cityName: c.cityName,
          state: c.state,
          segment: c.segment,
          sourceLabel: mention?.source || c.externalBenchmarks?.[0]?.source || "Dossiê Público",
          topic: mention?.topic || `Fluxo de contratação · ${c.segment}`,
          summary: mention?.summary || portalHint,
          referencePeriod: mention?.referencePeriod || c.externalBenchmarks?.[0]?.referencePeriod,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .filter((item) => {
        if (!q) return true;
        return (
          item.companyName.toLowerCase().includes(q) ||
          item.topic.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.segment.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [companies, searchQuery, selectedCompanyId]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedDifficulty !== "all" ||
    selectedOutcome !== "all" ||
    selectedCompanyId !== "all";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Entrevistas e Processos Seletivos Reais - Empregômetro"
        description="Conheça as etapas reais de processos seletivos, perguntas frequentes e dicas de candidatos em empresas de todo o Brasil."
      />

      {/* Hero */}
      <div className="rounded-3xl bg-slate-900 text-white p-8 sm:p-10 shadow-lg border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-amber-300">
            <MessageSquareQuote className="w-4 h-4" />
            <span>Guia de Processos Seletivos</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-tight">
            Perguntas reais de entrevistas e dicas de quem participou
          </h1>

          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Entenda as etapas do processo seletivo, tempo médio de resposta, nível de dificuldade e orientações práticas deixadas anonimamente por candidatos.
          </p>
        </div>

        <button
          onClick={() => onOpenNewInterviewModal()}
          className="px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 self-start lg:self-auto"
        >
          <PlusCircle className="w-5 h-5" />
          <span>Relatar Minha Entrevista</span>
        </button>
      </div>

      {/* Aggregate Insights KPI Strip */}
      {filteredInterviews.length > 0 && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800">
              <span className="text-xs font-bold text-blue-800 dark:text-blue-300 block">Taxa de Proposta</span>
              <span className="text-2xl font-black text-blue-900 dark:text-blue-200">{insightsSummary.offerRatePct}%</span>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Duração Média</span>
              <span className="text-2xl font-black text-slate-900 dark:text-slate-100">
                {insightsSummary.avgWeeks} sem.
              </span>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Dificuldade (F / M / D)</span>
              <span className="text-sm font-black text-slate-900 dark:text-slate-100 block mt-1.5">
                {insightsSummary.easyPct}% · {insightsSummary.mediumPct}% · {insightsSummary.hardPct}%
              </span>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block">Relatos Analisados</span>
              <span className="text-2xl font-black text-slate-900 dark:text-slate-100">{filteredInterviews.length}</span>
            </div>
          </div>

          {insightsSummary.topStages.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-500 dark:text-slate-400">Etapas mais recorrentes:</span>
              {insightsSummary.topStages.map((s) => (
                <span
                  key={s.stage}
                  className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold tabular-nums"
                >
                  {s.stage} ({s.count})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar cargo, pergunta ou empresa..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
            />
          </div>

          <select
            aria-label="Filtrar entrevistas por dificuldade"
            value={selectedDifficulty}
            onChange={(e) => setSelectedDifficulty(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Todas as Dificuldades</option>
            <option value="Fácil">Fácil</option>
            <option value="Médio">Médio</option>
            <option value="Difícil">Difícil</option>
          </select>

          <select
            aria-label="Filtrar entrevistas por resultado"
            value={selectedOutcome}
            onChange={(e) => setSelectedOutcome(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Todos os Resultados</option>
            <option value="Recebeu e aceitou">Recebeu e aceitou proposta</option>
            <option value="Recebeu e recusou">Recebeu e recusou proposta</option>
            <option value="Não recebeu proposta">Não recebeu proposta</option>
            <option value="Aguardando resposta">Aguardando resposta</option>
          </select>

          <SearchableCompanySelect
            companies={companies}
            value={selectedCompanyId}
            onChange={setSelectedCompanyId}
            ariaLabel="Filtrar entrevistas por empresa"
            includeAllOption
            allLabel="Todas as Empresas"
          />
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-bold">
            <span className="text-slate-500 dark:text-slate-400">Filtros ativos:</span>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>&ldquo;{searchQuery}&rdquo;</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {selectedDifficulty !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedDifficulty("all")}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Dificuldade: {selectedDifficulty}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {selectedOutcome !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedOutcome("all")}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{selectedOutcome}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {selectedCompanyId !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedCompanyId("all")}
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{companies.find((c) => c.id === selectedCompanyId)?.name || "Empresa"}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="text-rose-700 dark:text-rose-400 hover:underline ml-auto cursor-pointer"
            >
              Limpar todos
            </button>
          </div>
        )}
      </div>

      {/* Interviews List */}
      {filteredInterviews.length === 0 ? (
        <div className="p-8 sm:p-10 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <HelpCircle className="w-11 h-11 text-blue-600 dark:text-blue-400 mx-auto" />
          <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {approvedInterviews.length === 0
              ? "Relatos diretos de entrevistas em aberto para a comunidade"
              : "Nenhum relato de entrevista encontrado com os filtros atuais"}
          </h3>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
            {approvedInterviews.length === 0
              ? "Ainda não há entrevistas detalhadas enviadas por candidatos nesta área. Compartilhe as etapas, perguntas e prazos que você vivenciou para inaugurar este painel."
              : "Compartilhe sua experiência no processo seletivo anonimamente ou ajuste os filtros acima."}
          </p>
          <button
            onClick={() =>
              onOpenNewInterviewModal(selectedCompanyId !== "all" ? selectedCompanyId : undefined)
            }
            className="mt-1 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm sm:text-base font-bold cursor-pointer transition-colors"
          >
            Contar Como Foi Minha Entrevista
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredInterviews.slice(0, visibleCount).map((item) => {
            const difficultyBadgeColor =
              item.difficulty === "Fácil"
                ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                : item.difficulty === "Médio"
                ? "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                : "bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800";

            const questions = item.questionsAsked || [];
            const isExpanded = expandedQuestions.has(item.id);
            const shownQuestions = isExpanded ? questions : questions.slice(0, 2);

            return (
              <div
                key={item.id}
                className="p-6 sm:p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-xs space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-md text-xs font-bold border ${difficultyBadgeColor}`}>
                        Dificuldade: {item.difficulty}
                      </span>
                      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                        Experiência {item.experience}
                      </span>
                      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        {item.gotOffer}
                      </span>
                    </div>

                    <h3 className="text-xl font-black text-slate-900 dark:text-slate-100 pt-1">{item.role}</h3>

                    <button
                      onClick={() => onSelectCompany(item.companyId)}
                      className="text-sm font-bold text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1.5 cursor-pointer"
                    >
                      <Building2 className="w-4 h-4" />
                      <span>{item.companyName}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 self-start sm:self-auto tabular-nums">
                    <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Duração: ~{item.durationWeeks} {item.durationWeeks === 1 ? "semana" : "semanas"}</span>
                  </div>
                </div>

                {item.stages && item.stages.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
                      Etapas do Processo Seletivo:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {item.stages.map((stage, idx) => (
                        <React.Fragment key={idx}>
                          <span className="px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold border border-slate-200 dark:border-slate-700 flex items-center gap-2">
                            <span className="w-5 h-5 rounded-md bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 text-xs font-black flex items-center justify-center tabular-nums">
                              {idx + 1}
                            </span>
                            {stage}
                          </span>
                          {idx < item.stages.length - 1 && (
                            <ChevronRight className="w-4 h-4 text-slate-400 hidden sm:inline" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}

                {questions.length > 0 && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>Perguntas Feitas na Entrevista ({questions.length}):</span>
                    </span>
                    <ul className="space-y-1.5">
                      {shownQuestions.map((q, idx) => (
                        <li key={idx} className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-200 flex items-start gap-2">
                          <span className="text-blue-600 dark:text-blue-400 font-bold">•</span>
                          <span>&ldquo;{q}&rdquo;</span>
                        </li>
                      ))}
                    </ul>
                    {questions.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedQuestions((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          })
                        }
                        className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        {isExpanded ? "Mostrar menos perguntas" : `Ver todas as ${questions.length} perguntas`}
                      </button>
                    )}
                  </div>
                )}

                {item.advice && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-1.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                      <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>Orientação para Futuros Candidatos:</span>
                    </span>
                    <p className="text-sm sm:text-base text-slate-800 dark:text-slate-200 leading-relaxed">{item.advice}</p>
                  </div>
                )}

                <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400">
                  <span>Compartilhado por {item.userDisplayName}</span>
                  <button
                    type="button"
                    onClick={() => handleHelpfulVote(item.id)}
                    disabled={votingIds.has(item.id) || votedIds.has(item.id)}
                    className={`flex items-center gap-1.5 px-4 py-2 rounded-xl border font-bold text-sm transition-colors cursor-pointer disabled:opacity-60 ${
                      votedIds.has(item.id)
                        ? "border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300"
                        : "border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <ThumbsUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="tabular-nums">Dica Útil ({item.helpfulCount})</span>
                  </button>
                </div>
              </div>
            );
          })}

          {(visibleCount < filteredInterviews.length || (hasMoreInterviews && onLoadMoreInterviews)) && (
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {visibleCount < filteredInterviews.length && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 8)}
                  className="px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Mostrar mais relatos ({filteredInterviews.length - visibleCount} restantes)</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              )}
              {visibleCount >= filteredInterviews.length && hasMoreInterviews && onLoadMoreInterviews && (
                <button
                  type="button"
                  disabled={isLoadingMoreInterviews}
                  onClick={onLoadMoreInterviews}
                  className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{isLoadingMoreInterviews ? "Carregando relatos..." : "Carregar mais relatos do banco"}</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Researched Public Signals About Hiring Processes */}
      {researchedProcessHints.length > 0 && (
        <section className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100">
                Referências Públicas sobre Contratação e Processos ({researchedProcessHints.length})
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Indícios públicos já catalogados em dossiês e comunidades técnicas enquanto os relatos detalhados de entrevistas crescem.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {researchedProcessHints.map((hint) => (
              <div
                key={hint.companyId}
                className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectCompany(hint.companyId)}
                      className="text-left text-base font-extrabold text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1.5 cursor-pointer"
                    >
                      <Building2 className="w-4 h-4 shrink-0" />
                      <span>{hint.companyName}</span>
                    </button>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      {hint.cityName} - {hint.state}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {hint.topic}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {hint.summary}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">
                    Fonte: <strong className="text-slate-700 dark:text-slate-200">{hint.sourceLabel}</strong>
                    {hint.referencePeriod ? ` · ${hint.referencePeriod}` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenNewInterviewModal(hint.companyId)}
                    className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                  >
                    Relatar entrevista
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
