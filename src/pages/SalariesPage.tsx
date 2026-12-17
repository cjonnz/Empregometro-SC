import React, { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Banknote,
  Search,
  Calculator,
  PlusCircle,
  Building2,
  MapPin,
  TrendingUp,
  ThumbsUp,
  HelpCircle,
  ChevronDown,
  Info,
  X,
} from "lucide-react";
import { Company, SalaryReport } from "../types";
import { SEO } from "../components/SEO";
import { SearchableCompanySelect } from "../components/SearchableCompanySelect";
import { useAuth } from "../context/AuthContext";
import { useUserVotes } from "../hooks/useUserVotes";
import { incrementSalaryHelpful } from "../lib/firebase";
import {
  estimateCompensation2026,
  PJ_TAX_REGIMES,
  type TaxRegimeType,
} from "../lib/salaryCalculator";
import { BRAZIL_STATES, CONTRACT_TYPES } from "../data/brazilLocations";
import { safeExternalUrl } from "../lib/companyMetrics";

interface SalariesPageProps {
  companies: Company[];
  salaries: SalaryReport[];
  hasMoreSalaries?: boolean;
  isLoadingMoreSalaries?: boolean;
  onLoadMoreSalaries?: () => void;
  onSelectCompany: (companyId: string) => void;
  onOpenNewSalaryModal: (companyId?: string) => void;
  onRefreshData: () => void;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

export const SalariesPage: React.FC<SalariesPageProps> = ({
  companies,
  salaries,
  hasMoreSalaries = false,
  isLoadingMoreSalaries = false,
  onLoadMoreSalaries,
  onSelectCompany,
  onOpenNewSalaryModal,
  onRefreshData,
}) => {
  const { currentUser, openAuthModal, showToast } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get("aba") === "calculadora" ? "calculadora" : "salarios";
  const [activeTab, setActiveTab] = useState<"salarios" | "calculadora">(initialTab);

  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") || "");
  const [selectedSeniority, setSelectedSeniority] = useState<string>(searchParams.get("senioridade") || "all");
  const [selectedContract, setSelectedContract] = useState<string>(searchParams.get("regime") || "all");
  const [selectedState, setSelectedState] = useState<string>(searchParams.get("uf") || "all");
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(searchParams.get("empresa") || "all");
  const [votingIds, setVotingIds] = useState<Set<string>>(new Set());
  const [visibleCount, setVisibleCount] = useState<number>(12);

  // Calculator State (2026 official model)
  const [calcGross, setCalcGross] = useState<number>(7500);
  const [calcOvertimeMonthly, setCalcOvertimeMonthly] = useState<number>(0);
  const [calcNightShiftMonthly, setCalcNightShiftMonthly] = useState<number>(0);
  const [calcAdditionalsMonthly, setCalcAdditionalsMonthly] = useState<number>(0);
  const [calcYearlyBonus, setCalcYearlyBonus] = useState<number>(0);
  const [calcDependents, setCalcDependents] = useState<number>(0);
  const [calcOtherDiscounts, setCalcOtherDiscounts] = useState<number>(0);
  const [calcMealAllowance, setCalcMealAllowance] = useState<number>(1200);
  const [calcHealthPlan, setCalcHealthPlan] = useState<number>(600);
  const [taxRegime, setTaxRegime] = useState<TaxRegimeType>("simples_anexo_iii");
  const [pjTaxRate, setPjTaxRate] = useState<number>(6);
  const [pjAccountingCost, setPjAccountingCost] = useState<number>(350);
  const [includeFgts, setIncludeFgts] = useState<boolean>(true);
  const [includePjInss, setIncludePjInss] = useState<boolean>(true);

  const handleRegimeChange = (nextRegime: TaxRegimeType) => {
    setTaxRegime(nextRegime);
    if (nextRegime !== "custom") {
      setPjTaxRate(PJ_TAX_REGIMES[nextRegime].defaultTaxRatePercent);
    }
  };

  const simulation = useMemo(
    () =>
      estimateCompensation2026({
        grossSalary: calcGross,
        overtimeMonthly: calcOvertimeMonthly,
        nightShiftMonthly: calcNightShiftMonthly,
        additionalsMonthly: calcAdditionalsMonthly,
        yearlyBonus: calcYearlyBonus,
        dependents: calcDependents,
        otherDiscounts: calcOtherDiscounts,
        mealAllowance: calcMealAllowance,
        healthPlanValue: calcHealthPlan,
        taxRegime,
        pjTaxRatePercent: pjTaxRate,
        pjAccountingMonthlyCost: pjAccountingCost,
        includeFgtsInCltValue: includeFgts,
        pjIncludeInssMinimum: includePjInss,
      }),
    [
      calcGross,
      calcOvertimeMonthly,
      calcNightShiftMonthly,
      calcAdditionalsMonthly,
      calcYearlyBonus,
      calcDependents,
      calcOtherDiscounts,
      calcMealAllowance,
      calcHealthPlan,
      taxRegime,
      pjTaxRate,
      pjAccountingCost,
      includeFgts,
      includePjInss,
    ]
  );

  useEffect(() => {
    setVisibleCount(12);
    const next = new URLSearchParams();
    if (activeTab === "calculadora") next.set("aba", "calculadora");
    if (searchQuery.trim()) next.set("q", searchQuery.trim());
    if (selectedSeniority !== "all") next.set("senioridade", selectedSeniority);
    if (selectedContract !== "all") next.set("regime", selectedContract);
    if (selectedState !== "all") next.set("uf", selectedState);
    if (selectedCompanyId !== "all") next.set("empresa", selectedCompanyId);
    setSearchParams(next, { replace: true });
  }, [
    activeTab,
    searchQuery,
    selectedSeniority,
    selectedContract,
    selectedState,
    selectedCompanyId,
    setSearchParams,
  ]);

  const approvedSalaries = useMemo(
    () => salaries.filter((s) => !s.status || s.status === "approved"),
    [salaries]
  );

  const salaryIds = useMemo(() => approvedSalaries.map((s) => s.id), [approvedSalaries]);
  const { votes: salaryVotes, setVotes: setSalaryVotes } = useUserVotes(
    "salaries",
    salaryIds,
    currentUser?.id
  );
  const votedIds = useMemo(() => new Set(Object.keys(salaryVotes)), [salaryVotes]);

  const filteredSalaries = useMemo(() => {
    return approvedSalaries.filter((s) => {
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        q === "" ||
        s.role.toLowerCase().includes(q) ||
        s.companyName.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q);

      const matchSeniority = selectedSeniority === "all" || s.seniority === selectedSeniority;
      const matchContract = selectedContract === "all" || s.contractType === selectedContract;
      const matchState = selectedState === "all" || s.state === selectedState;
      const matchCompany = selectedCompanyId === "all" || s.companyId === selectedCompanyId;

      return matchSearch && matchSeniority && matchContract && matchState && matchCompany;
    });
  }, [
    approvedSalaries,
    searchQuery,
    selectedSeniority,
    selectedContract,
    selectedState,
    selectedCompanyId,
  ]);

  const filteredResearchedEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const out: Array<{
      id: string;
      companyId: string;
      companyName: string;
      cityName: string;
      state: string;
      role: string;
      level?: string;
      monthlySalary?: number | null;
      salaryMin?: number | null;
      salaryMax?: number | null;
      periodLabel?: string;
      sourceName: string;
      sourceUrl?: string | null;
      notes?: string;
    }> = [];

    for (const comp of companies) {
      if (comp.status && comp.status !== "approved") continue;
      if (selectedState !== "all" && comp.state !== selectedState) continue;
      if (selectedCompanyId !== "all" && comp.id !== selectedCompanyId) continue;
      for (let i = 0; i < (comp.researchedSalaries || []).length; i += 1) {
        const item = comp.researchedSalaries![i];
        const matchSearch =
          q === "" ||
          item.role.toLowerCase().includes(q) ||
          comp.name.toLowerCase().includes(q) ||
          comp.cityName.toLowerCase().includes(q) ||
          item.sourceName.toLowerCase().includes(q);
        if (!matchSearch) continue;
        out.push({
          id: `${comp.id}-res-${i}`,
          companyId: comp.id,
          companyName: comp.name,
          cityName: comp.cityName,
          state: comp.state,
          role: item.role,
          level: item.level,
          monthlySalary: item.monthlySalary,
          salaryMin: item.salaryMin,
          salaryMax: item.salaryMax,
          periodLabel: item.periodLabel,
          sourceName: item.sourceName,
          sourceUrl: item.sourceUrl,
          notes: item.notes,
        });
      }
    }
    return out;
  }, [companies, searchQuery, selectedState, selectedCompanyId]);

  const marketSummary = useMemo(() => {
    if (filteredSalaries.length === 0) {
      return { min: 0, median: 0, avg: 0, max: 0 };
    }
    const vals = filteredSalaries.map((s) => s.monthlySalary);
    return {
      min: Math.min(...vals),
      median: computeMedian(vals),
      avg: Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length),
      max: Math.max(...vals),
    };
  }, [filteredSalaries]);

  const handleHelpfulVote = async (id: string) => {
    if (votedIds.has(id) || votingIds.has(id)) return;
    if (!currentUser) {
      showToast("Faça login para marcar este salário como útil.", "info");
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      showToast("Sua conta está suspensa para interações. Contate a moderação.", "error");
      return;
    }
    setVotingIds((prev) => new Set(prev).add(id));
    try {
      await incrementSalaryHelpful(id);
      setSalaryVotes((prev) => ({ ...prev, [id]: "helpful" }));
      showToast("Voto de utilidade registrado!", "success");
      onRefreshData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("ALREADY_VOTED")) {
        setSalaryVotes((prev) => ({ ...prev, [id]: "helpful" }));
        showToast("Você já votou neste registro salarial.", "info");
      } else if (msg.includes("NOT_SYNCED_YET")) {
        showToast("Este registro de catálogo ainda aguarda publicação na nuvem pelo administrador.", "info");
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
    setSelectedSeniority("all");
    setSelectedContract("all");
    setSelectedState("all");
    setSelectedCompanyId("all");
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedSeniority !== "all" ||
    selectedContract !== "all" ||
    selectedState !== "all" ||
    selectedCompanyId !== "all";

  const formatBRL = (v: number) =>
    v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Guia de Salários e Calculadora CLT vs PJ 2026 - Empregômetro"
        description="Consulte remunerações reais declaradas em todo o Brasil, filtre por contrato e simule seu salário líquido pelas tabelas oficiais de 2026."
      />

      {/* Header Banner */}
      <div className="rounded-3xl bg-slate-900 text-white p-8 sm:p-10 shadow-lg border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-emerald-300">
            <Banknote className="w-4 h-4" />
            <span>Transparência Salarial no Brasil</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-tight">
            Descubra quanto o mercado realmente paga
          </h1>

          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Compare faixas salariais reais por cargo, senioridade e estado, ou simule seu líquido CLT vs PJ com as tabelas de 2026.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenNewSalaryModal()}
          className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 self-start lg:self-auto"
        >
          <PlusCircle className="w-5 h-5" />
          <span>Informar Salário Anônimo</span>
        </button>
      </div>

      {/* Primary View Switcher: Community Salaries First, Calculator Second */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-1">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("salarios")}
            className={`px-4 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "salarios"
                ? "border-blue-600 text-blue-700 dark:text-blue-400"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Salários da Comunidade ({approvedSalaries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("calculadora")}
            className={`px-4 py-3 font-bold text-sm border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === "calculadora"
                ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
                : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
          >
            <Calculator className="w-4 h-4" />
            <span>Calculadora CLT vs PJ 2026</span>
          </button>
        </div>
      </div>

      {/* TAB 1: COMMUNITY SALARIES EXPLORER */}
      {activeTab === "salarios" && (
        <section className="space-y-6">
          {/* Dynamic Filtered Market Summary Strip */}
          {filteredSalaries.length > 0 && (
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  Resumo Estatístico da Busca ({filteredSalaries.length}{" "}
                  {filteredSalaries.length === 1 ? "registro" : "registros"})
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("calculadora")}
                  className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Simular líquido CLT vs PJ</span>
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Mínimo</span>
                  <span className="text-xl font-black text-slate-900 dark:text-slate-100">
                    R$ {marketSummary.min.toLocaleString("pt-BR")}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800">
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 block">Mediana de Mercado</span>
                  <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400">
                    R$ {marketSummary.median.toLocaleString("pt-BR")}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Média Mensal</span>
                  <span className="text-xl font-black text-slate-900 dark:text-slate-100">
                    R$ {marketSummary.avg.toLocaleString("pt-BR")}
                  </span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Máximo Reportado</span>
                  <span className="text-xl font-black text-slate-900 dark:text-slate-100">
                    R$ {marketSummary.max.toLocaleString("pt-BR")}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar cargo, empresa ou cidade..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
                />
              </div>

              <select
                aria-label="Filtrar salários por estado"
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">Todos os Estados (27 UFs)</option>
                {BRAZIL_STATES.map((st) => (
                  <option key={st.uf} value={st.uf}>
                    {st.uf} — {st.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar salários por contrato"
                value={selectedContract}
                onChange={(e) => setSelectedContract(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">Todos os Contratos (CLT/PJ/etc.)</option>
                {CONTRACT_TYPES.map((ct) => (
                  <option key={ct.value} value={ct.value}>
                    {ct.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar salários por senioridade"
                value={selectedSeniority}
                onChange={(e) => setSelectedSeniority(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">Todas as Senioridades</option>
                <option value="Estágio">Estágio</option>
                <option value="Júnior">Júnior</option>
                <option value="Pleno">Pleno</option>
                <option value="Sênior">Sênior</option>
                <option value="Especialista / Lead">Especialista / Lead</option>
                <option value="Gerência / Coordenação">Gerência / Coordenação</option>
              </select>

              <div className="sm:col-span-2">
                <SearchableCompanySelect
                  companies={companies}
                  value={selectedCompanyId}
                  onChange={setSelectedCompanyId}
                  ariaLabel="Filtrar salários por empresa"
                  includeAllOption
                  allLabel="Todas as Empresas"
                />
              </div>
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
                    <span>Busca: &ldquo;{searchQuery}&rdquo;</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {selectedState !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSelectedState("all")}
                    className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>UF: {selectedState}</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {selectedContract !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSelectedContract("all")}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Contrato: {selectedContract}</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                {selectedSeniority !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSelectedSeniority("all")}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{selectedSeniority}</span>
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

          {filteredSalaries.length === 0 ? (
            filteredResearchedEntries.length > 0 ? (
              <div className="p-6 rounded-2xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    Ainda não há relatos diretos da comunidade para este filtro
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Confira abaixo{" "}
                    <strong className="tabular-nums">{filteredResearchedEntries.length}</strong>{" "}
                    referência(s) salarial(is) pesquisada(s) em portais públicos ou contribua com seu salário anônimo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenNewSalaryModal(selectedCompanyId !== "all" ? selectedCompanyId : undefined)
                  }
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shrink-0 cursor-pointer transition-colors"
                >
                  Informar Salário Anônimo
                </button>
              </div>
            ) : (
              <div className="p-12 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <HelpCircle className="w-12 h-12 text-slate-400 mx-auto" />
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                  Nenhum salário encontrado com os filtros atuais
                </h3>
                <p className="text-base text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  Seja o primeiro a compartilhar a faixa salarial para este cargo ou estado e ajude outros profissionais.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onOpenNewSalaryModal(selectedCompanyId !== "all" ? selectedCompanyId : undefined)
                  }
                  className="mt-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-base font-bold cursor-pointer"
                >
                  Informar Salário Anônimo
                </button>
              </div>
            )
          ) : (
            <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredSalaries.slice(0, visibleCount).map((sal) => (
                  <div
                    key={sal.id}
                    className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md transition-all space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                              {sal.seniority}
                            </span>
                            <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                              {sal.contractType}
                            </span>
                          </div>
                          <h3 className="text-xl font-black text-slate-900 dark:text-slate-100 leading-snug pt-1">
                            {sal.role}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onSelectCompany(sal.companyId)}
                            className="text-sm font-bold text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1.5 cursor-pointer"
                          >
                            <Building2 className="w-4 h-4" />
                            <span>{sal.companyName}</span>
                          </button>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-xs text-slate-600 dark:text-slate-400 font-semibold block">Salário Mensal</span>
                          <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                            R$ {sal.monthlySalary.toLocaleString("pt-BR")}
                          </span>
                          {sal.yearlyBonus !== undefined && sal.yearlyBonus > 0 && (
                            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-400 block tabular-nums mt-0.5">
                              + R$ {sal.yearlyBonus.toLocaleString("pt-BR")} PLR/bônus
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700 dark:text-slate-300 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <span className="flex items-center gap-1.5 font-medium">
                          <MapPin className="w-4 h-4 text-slate-400" />
                          {sal.city} - {sal.state}
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-md">
                          {sal.workModel}
                        </span>
                      </div>

                      {sal.benefits && sal.benefits.length > 0 && (
                        <div className="text-xs text-slate-700 dark:text-slate-300 pt-1">
                          <span className="font-bold text-slate-500 dark:text-slate-400 mr-1.5">Benefícios:</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {sal.benefits.join(" · ")}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-sm text-slate-600 dark:text-slate-400">
                      <span>Informado por {sal.userDisplayName}</span>
                      <button
                        type="button"
                        onClick={() => handleHelpfulVote(sal.id)}
                        disabled={votingIds.has(sal.id) || votedIds.has(sal.id)}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-sm font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                          votedIds.has(sal.id)
                            ? "border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300"
                            : "border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
                        }`}
                      >
                        <ThumbsUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span className="tabular-nums">Útil ({sal.helpfulCount})</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {(visibleCount < filteredSalaries.length || (hasMoreSalaries && onLoadMoreSalaries)) && (
                <div className="flex flex-wrap justify-center gap-3">
                  {visibleCount < filteredSalaries.length && (
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 12)}
                      className="px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>Mostrar mais salários ({filteredSalaries.length - visibleCount} restantes)</span>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  )}
                  {visibleCount >= filteredSalaries.length && hasMoreSalaries && onLoadMoreSalaries && (
                    <button
                      type="button"
                      disabled={isLoadingMoreSalaries}
                      onClick={onLoadMoreSalaries}
                      className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <span>{isLoadingMoreSalaries ? "Carregando salários..." : "Carregar mais salários do banco"}</span>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {filteredResearchedEntries.length > 0 && (
            <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-100">
                    Referências Salariais Pesquisadas em Portais Públicos ({filteredResearchedEntries.length})
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Cargos e faixas apurados no InfoJobs, Indeed, Glassdoor, FIESC e Salário.com.br/CAGED nas empresas mapeadas.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredResearchedEntries.slice(0, 24).map((item) => {
                  const valueLabel =
                    typeof item.salaryMin === "number" &&
                    typeof item.salaryMax === "number" &&
                    item.salaryMin > 0 &&
                    item.salaryMax > 0
                      ? `R$ ${item.salaryMin.toLocaleString("pt-BR")} – R$ ${item.salaryMax.toLocaleString("pt-BR")}`
                      : typeof item.monthlySalary === "number" && item.monthlySalary > 0
                      ? `R$ ${item.monthlySalary.toLocaleString("pt-BR")}`
                      : "A combinar";
                  const safeUrl = safeExternalUrl(item.sourceUrl || undefined);

                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          {item.level && (
                            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 block">
                              {item.level}
                            </span>
                          )}
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
                            {item.role}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onSelectCompany(item.companyId)}
                            className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Building2 className="w-3.5 h-3.5" />
                            <span>
                              {item.companyName} · {item.cityName} - {item.state}
                            </span>
                          </button>
                        </div>
                        <span className="text-base font-black text-emerald-700 dark:text-emerald-400 tabular-nums text-right shrink-0">
                          {valueLabel}
                        </span>
                      </div>

                      {item.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.notes}</p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-700 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>
                          Fonte: <strong className="text-slate-700 dark:text-slate-200">{item.sourceName}</strong>
                          {item.periodLabel ? ` · ${item.periodLabel}` : ""}
                        </span>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-700 dark:text-blue-400 hover:underline font-bold shrink-0"
                          >
                            Abrir fonte
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {filteredResearchedEntries.length > 24 && (
                <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold text-center">
                  Exibindo 24 de {filteredResearchedEntries.length} referências. Use os filtros de empresa ou cargo acima para refinar.
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: INTERACTIVE CLT VS PJ CALCULATOR 2026 */}
      {activeTab === "calculadora" && (
        <section
          id="calculadora"
          className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <Calculator className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100">
                  Calculadora de Salário Líquido (CLT vs PJ — Vigência 2026)
                </h2>
              </div>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
                Cálculo progressivo com INSS 2026 (Portaria MPS/MF nº 13/2026) e IRPF 2026 com redutor da Lei nº 15.270/2025.
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-sm font-bold border border-blue-200 dark:border-blue-800 self-start sm:self-auto shrink-0">
              Tabelas Oficiais 2026
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                  Salário Bruto Mensal CLT (R$)
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-500 dark:text-slate-400 text-base">
                    R$
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={calcGross}
                    onChange={(e) => setCalcGross(Math.max(0, Number(e.target.value)))}
                    className="w-full pl-12 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-black text-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    Dependentes (IRPF)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="15"
                    value={calcDependents}
                    onChange={(e) => setCalcDependents(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    Outros Descontos (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={calcOtherDiscounts}
                    onChange={(e) => setCalcOtherDiscounts(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
                    placeholder="Ex: VT, Coparticipação"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    Vale Refeição / Alim. (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={calcMealAllowance}
                    onChange={(e) => setCalcMealAllowance(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    Plano de Saúde CLT (R$)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={calcHealthPlan}
                    onChange={(e) => setCalcHealthPlan(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
                  />
                </div>
              </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Horas Extras (R$/mês)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={calcOvertimeMonthly}
                      onChange={(e) => setCalcOvertimeMonthly(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Adicional Noturno (R$/mês)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={calcNightShiftMonthly}
                      onChange={(e) => setCalcNightShiftMonthly(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Insalubridade / Adicionais (R$)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={calcAdditionalsMonthly}
                      onChange={(e) => setCalcAdditionalsMonthly(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      PLR / Bônus Anual (R$/ano)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      value={calcYearlyBonus}
                      onChange={(e) => setCalcYearlyBonus(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 block">
                  Parâmetros Pessoa Jurídica (PJ)
                </span>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Regime Tributário PJ
                  </label>
                  <select
                    aria-label="Selecionar regime tributário PJ"
                    value={taxRegime}
                    onChange={(e) => handleRegimeChange(e.target.value as TaxRegimeType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold text-xs cursor-pointer"
                  >
                    {(Object.values(PJ_TAX_REGIMES)).map((reg) => (
                      <option key={reg.id} value={reg.id}>
                        {reg.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Alíquota Efetiva (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="35"
                      step="0.5"
                      value={pjTaxRate}
                      onChange={(e) => {
                        setTaxRegime("custom");
                        setPjTaxRate(Math.max(0, Math.min(35, Number(e.target.value))));
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-bold text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Contabilidade Mensal (R$)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={pjAccountingCost}
                      onChange={(e) => setPjAccountingCost(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-bold text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeFgts}
                      onChange={(e) => setIncludeFgts(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Incluir depósito mensal de 8% de FGTS no pacote CLT</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includePjInss}
                      onChange={(e) => setIncludePjInss(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Considerar INSS pró-labore mínimo (11% sobre R$ 1.621,00)</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="p-6 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black uppercase tracking-wide text-blue-950 dark:text-blue-200">
                    Regime CLT
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-200 text-xs font-bold border border-blue-200 dark:border-blue-800">
                    Carteira Assinada
                  </span>
                </div>

                <div>
                  <span className="text-sm text-slate-700 dark:text-slate-300 font-semibold block">
                    Salário Líquido em Folha:
                  </span>
                  <span className="text-2xl sm:text-3xl font-black text-blue-800 dark:text-blue-300 tabular-nums">
                    R$ {formatBRL(simulation.clt.netMonthlyCash)}
                  </span>
                </div>

                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300 border-t border-blue-200 dark:border-blue-800 pt-3 font-medium">
                  {(simulation.clt.overtimePay > 0 ||
                    simulation.clt.nightShiftPay > 0 ||
                    simulation.clt.additionalsMonthly > 0) && (
                    <div className="flex justify-between text-blue-900 dark:text-blue-200 text-xs font-semibold">
                      <span>Base + Adicionais tributáveis:</span>
                      <span className="tabular-nums">
                        R$ {formatBRL(simulation.clt.grossTaxableMonthly)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>INSS 2026 (Progressivo):</span>
                    <span className="font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                      - R$ {formatBRL(simulation.clt.inssDiscount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>IRPF 2026 (Efetivo {simulation.clt.irpf.effectiveRatePercent}%):</span>
                    <span className="font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                      - R$ {formatBRL(simulation.clt.irpf.finalTax)}
                    </span>
                  </div>
                  {simulation.clt.irpf.lei15270Reducer > 0 && (
                    <div className="flex justify-between text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                      <span>Redutor Lei 15.270/2025 aplicado:</span>
                      <span className="tabular-nums">- R$ {formatBRL(simulation.clt.irpf.lei15270Reducer)}</span>
                    </div>
                  )}
                  {calcMealAllowance > 0 && (
                    <div className="flex justify-between text-emerald-800 dark:text-emerald-300 font-semibold">
                      <span>+ Vale Refeição / Alim.:</span>
                      <span className="tabular-nums">+ R$ {formatBRL(calcMealAllowance)}</span>
                    </div>
                  )}
                  {calcHealthPlan > 0 && (
                    <div className="flex justify-between text-emerald-800 dark:text-emerald-300 font-semibold">
                      <span>+ Plano de Saúde:</span>
                      <span className="tabular-nums">+ R$ {formatBRL(calcHealthPlan)}</span>
                    </div>
                  )}
                  {simulation.clt.monthlyYearlyBonusProRated > 0 && (
                    <div className="flex justify-between text-indigo-800 dark:text-indigo-300 font-semibold">
                      <span>+ Rateio PLR/Bônus (1/12):</span>
                      <span className="tabular-nums">
                        + R$ {formatBRL(simulation.clt.monthlyYearlyBonusProRated)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-700 dark:text-slate-300">
                    <span>+ Provisão 13º + 1/3 Férias:</span>
                    <span className="font-semibold tabular-nums">
                      + R$ {formatBRL(simulation.clt.monthlyProRated13thAndVacationThird)}
                    </span>
                  </div>
                  {includeFgts && (
                    <div className="flex justify-between text-slate-700 dark:text-slate-300">
                      <span>+ FGTS Mensal (8%):</span>
                      <span className="font-semibold tabular-nums">
                        + R$ {formatBRL(simulation.clt.monthlyFgtsDeposit)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between font-black text-slate-900 dark:text-slate-100 pt-2 border-t border-blue-200 dark:border-blue-800">
                    <span>Compensação Mensal Total:</span>
                    <span className="tabular-nums">
                      R$ {formatBRL(simulation.clt.totalMonthlyCompensationValue)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black uppercase tracking-wide text-emerald-950 dark:text-emerald-200">
                    Equivalência PJ
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 text-xs font-bold border border-emerald-200 dark:border-emerald-800">
                    Fator {simulation.pj.equivalenceRatio.toFixed(2)}x CLT
                  </span>
                </div>

                <div>
                  <span className="text-sm text-slate-700 dark:text-slate-300 font-semibold block">
                    Faturamento PJ Equivalente:
                  </span>
                  <span className="text-2xl sm:text-3xl font-black text-emerald-800 dark:text-emerald-300 tabular-nums">
                    R$ {formatBRL(simulation.pj.equivalentMonthlyBilling)}
                  </span>
                </div>

                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300 border-t border-emerald-200 dark:border-emerald-800 pt-3 font-medium">
                  <div className="flex justify-between">
                    <span>Impostos PJ ({simulation.pj.effectiveTaxRatePercent}%):</span>
                    <span className="font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                      - R$ {formatBRL(simulation.pj.estimatedTaxesAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Contabilidade Mensal:</span>
                    <span className="font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                      - R$ {formatBRL(simulation.pj.accountingMonthlyCost)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>INSS Pró-labore:</span>
                    <span className="font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                      - R$ {formatBRL(simulation.pj.inssProLaboreCost)}
                    </span>
                  </div>
                  <div className="flex justify-between font-black text-slate-900 dark:text-slate-100 pt-2 border-t border-emerald-200 dark:border-emerald-800">
                    <span>Líquido PJ para igualar CLT:</span>
                    <span className="tabular-nums">
                      R$ {formatBRL(simulation.pj.estimatedNetAfterCosts)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <div className="flex items-center justify-between gap-2 font-bold text-slate-800 dark:text-slate-100">
                  <span className="inline-flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    Premissas e Vigência ({simulation.calculationDate})
                  </span>
                  <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                    {simulation.rulesVersion}
                  </span>
                </div>
                <ul className="list-disc pl-5 space-y-1">
                  {simulation.assumptions.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
                {simulation.warnings.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1 text-amber-800 dark:text-amber-300 font-semibold">
                    {simulation.warnings.map((warn, idx) => (
                      <p key={idx}>Atenção tributária: {warn}</p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
