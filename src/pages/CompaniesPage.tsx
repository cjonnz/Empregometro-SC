import React, { useState, useMemo, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  BrazilRegion,
  Company,
  NationalDirectoryDataset,
  Review,
  SalaryReport,
  SearchFilters,
  UFState,
} from "../types";
import { CompanyCard } from "../components/CompanyCard";
import { NationalEstablishmentsMap } from "../components/directory/NationalEstablishmentsMap";
import { SEO } from "../components/SEO";
import { AdSenseBanner } from "../components/AdSenseBanner";
import { EmptyState } from "../components/EmptyState";
import { useDebouncedValue } from "../lib/cache";
import { normalizeLocationName, getCompanyDisplayScore } from "../lib/companyMetrics";
import { buildNationalDirectoryCatalog } from "../lib/directoryService";
import { searchNationalDirectory, type DirectoryFilterCriteria } from "../lib/directorySearch";
import {
  BRAZIL_STATES,
  BRAZIL_REGIONS,
  COMPANY_SEGMENTS,
  CONTRACT_TYPES,
  WORK_SHIFTS,
  IbgeCityRecord,
  fetchCityRecordsByUF,
  getFallbackCities,
  getStateMeta,
  matchesGeography,
} from "../data/brazilLocations";
import {
  Search,
  PlusCircle,
  Building2,
  SlidersHorizontal,
  ChevronDown,
  MapPin,
  X,
  Layers,
  Tag,
  ArrowUpRight,
  List,
  Map as MapIcon,
} from "lucide-react";

interface CompaniesPageProps {
  companies: Company[];
  directoryDataset?: NationalDirectoryDataset;
  reviews?: Review[];
  salaries?: SalaryReport[];
  initialFilters?: Partial<SearchFilters>;
  hasMoreCompanies?: boolean;
  isLoadingMoreCompanies?: boolean;
  onLoadMoreCompanies?: () => void;
  onSelectCompany: (companyId: string) => void;
  onOpenNewReview: () => void;
  onOpenNewCompanyModal?: () => void;
}

export const CompaniesPage: React.FC<CompaniesPageProps> = ({
  companies,
  directoryDataset,
  reviews = [],
  salaries = [],
  initialFilters,
  hasMoreCompanies = false,
  isLoadingMoreCompanies = false,
  onLoadMoreCompanies,
  onSelectCompany,
  onOpenNewReview,
  onOpenNewCompanyModal,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<"list" | "map">(() =>
    searchParams.get("visualizacao") === "mapa" ? "map" : "list"
  );
  const [query, setQuery] = useState(initialFilters?.query || "");
  const debouncedQuery = useDebouncedValue(query, 250);

  const [state, setState] = useState(initialFilters?.state || "");
  const [city, setCity] = useState(initialFilters?.city || "");
  const [cityIbgeId, setCityIbgeId] = useState<string>("");
  const [segment, setSegment] = useState(initialFilters?.segment || "");
  const [contractType, setContractType] = useState(initialFilters?.contractType || "");
  const [workShift, setWorkShift] = useState("");
  const [regionFilter, setRegionFilter] = useState<BrazilRegion | "">(() => {
    const paramReg = searchParams.get("regiao") as BrazilRegion | null;
    if (paramReg && BRAZIL_REGIONS.includes(paramReg)) return paramReg;
    if (initialFilters?.state) {
      return getStateMeta(initialFilters.state)?.region || "";
    }
    return "";
  });
  const [sortBy, setSortBy] = useState<SearchFilters["sortBy"]>(
    initialFilters?.sortBy || "highest_rating"
  );

  const [citiesOptions, setCitiesOptions] = useState<IbgeCityRecord[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(12);

  useEffect(() => {
    if (initialFilters) {
      if (initialFilters.query !== undefined) setQuery(initialFilters.query);
      if (initialFilters.state !== undefined) {
        setState(initialFilters.state);
        const stMeta = initialFilters.state ? getStateMeta(initialFilters.state) : undefined;
        if (stMeta) setRegionFilter(stMeta.region);
      }
      if (initialFilters.city !== undefined) setCity(initialFilters.city);
      if (initialFilters.segment !== undefined) setSegment(initialFilters.segment);
      if (initialFilters.contractType !== undefined) setContractType(initialFilters.contractType);
      if (initialFilters.sortBy !== undefined) setSortBy(initialFilters.sortBy);
    }
  }, [initialFilters]);

  useEffect(() => {
    setVisibleCount(12);
    const next = new URLSearchParams();
    if (debouncedQuery.trim()) next.set("q", debouncedQuery.trim());
    if (regionFilter) next.set("regiao", regionFilter);
    if (state) next.set("uf", state);
    if (city) next.set("cidade", city);
    if (segment) next.set("setor", segment);
    if (contractType) next.set("regime", contractType);
    if (workShift) next.set("turno", workShift);
    if (sortBy && sortBy !== "highest_rating") next.set("ordenar", sortBy);
    if (viewMode === "map") next.set("visualizacao", "mapa");
    setSearchParams(next, { replace: true });
  }, [debouncedQuery, regionFilter, state, city, segment, contractType, workShift, sortBy, viewMode, setSearchParams]);

  useEffect(() => {
    if (!state) {
      setCitiesOptions([]);
      return;
    }
    let active = true;
    setLoadingCities(true);
    fetchCityRecordsByUF(state).then((records) => {
      if (!active) return;
      const byNorm = new Map<string, IbgeCityRecord>();
      const baseRecords: IbgeCityRecord[] =
        records.length > 0
          ? records
          : getFallbackCities(state).map((nome) => ({ id: "", nome }));

      for (const rec of baseRecords) {
        if (!rec.nome) continue;
        byNorm.set(normalizeLocationName(rec.nome), rec);
      }
      companies.forEach((c) => {
        if (c.state === state && c.cityName) {
          const norm = normalizeLocationName(c.cityName);
          const existing = byNorm.get(norm);
          if (!existing) {
            byNorm.set(norm, { id: c.cityIbgeId || "", nome: c.cityName });
          } else if (!existing.id && c.cityIbgeId) {
            byNorm.set(norm, { id: c.cityIbgeId, nome: existing.nome });
          }
        }
      });

      setCitiesOptions(
        Array.from(byNorm.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      );
      setLoadingCities(false);
    });
    return () => {
      active = false;
    };
  }, [state, companies]);

  const handleStateChange = (newUF: string) => {
    setState(newUF);
    setCity("");
    setCityIbgeId("");
    if (newUF) {
      const meta = getStateMeta(newUF);
      if (meta) setRegionFilter(meta.region);
    }
  };

  const companyMetaLookup = useMemo(() => {
    const map = new Map<string, { contracts: Set<string>; shifts: Set<string> }>();
    for (const r of reviews) {
      if (r.status !== "approved" || r.isSimulated || r.excludedFromMetrics) continue;
      const entry = map.get(r.companyId) || { contracts: new Set(), shifts: new Set() };
      if (r.contractType) entry.contracts.add(r.contractType);
      if (r.workShift) entry.shifts.add(r.workShift);
      map.set(r.companyId, entry);
    }
    for (const s of salaries) {
      if (s.status && s.status !== "approved") continue;
      const entry = map.get(s.companyId) || { contracts: new Set(), shifts: new Set() };
      if (s.contractType) entry.contracts.add(s.contractType);
      map.set(s.companyId, entry);
    }
    return map;
  }, [reviews, salaries]);

  // Faceted counts so users see live availability in dropdown options
  const facetCounts = useMemo(() => {
    const byState = new Map<string, number>();
    const bySegment = new Map<string, number>();
    const byContract = new Map<string, number>();
    const byShift = new Map<string, number>();
    const byCityInState = new Map<string, number>();

    for (const c of companies) {
      byState.set(c.state, (byState.get(c.state) || 0) + 1);
      bySegment.set(c.segment, (bySegment.get(c.segment) || 0) + 1);
      if (state && c.state === state && c.cityName) {
        const key = normalizeLocationName(c.cityName);
        byCityInState.set(key, (byCityInState.get(key) || 0) + 1);
      }
      const meta = companyMetaLookup.get(c.id);
      if (meta) {
        meta.contracts.forEach((ct) => byContract.set(ct, (byContract.get(ct) || 0) + 1));
        meta.shifts.forEach((sh) => byShift.set(sh, (byShift.get(sh) || 0) + 1));
      }
    }
    return { byState, bySegment, byContract, byShift, byCityInState };
  }, [companies, companyMetaLookup, state]);

  const filteredCompanies = useMemo(() => {
    return companies
      .filter((c) => {
        if (debouncedQuery.trim()) {
          const q = debouncedQuery.toLowerCase();
          const matchName = c.name.toLowerCase().includes(q);
          const matchCity = c.cityName.toLowerCase().includes(q);
          const matchDesc = c.description.toLowerCase().includes(q);
          const matchCnpj = (c.cnpj || "").replace(/\D/g, "").includes(q.replace(/\D/g, "") || "__none__");
          if (!matchName && !matchCity && !matchDesc && !matchCnpj) return false;
        }

        if (
          !matchesGeography(c, {
            region: regionFilter || "all",
            uf: (state as UFState) || "",
            cityIbgeId,
            cityName: city,
          })
        ) {
          return false;
        }

        if (segment && c.segment !== segment) return false;

        if (contractType) {
          const meta = companyMetaLookup.get(c.id);
          if (!meta || !meta.contracts.has(contractType)) return false;
        }

        if (workShift) {
          const meta = companyMetaLookup.get(c.id);
          if (!meta || !meta.shifts.has(workShift)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "highest_rating") {
          const scoreDiff =
            (getCompanyDisplayScore(b).score ?? -1) - (getCompanyDisplayScore(a).score ?? -1);
          if (scoreDiff !== 0) return scoreDiff;
          return b.ratingsCount - a.ratingsCount;
        }
        if (sortBy === "most_reviewed") return b.ratingsCount - a.ratingsCount;
        if (sortBy === "best_environment") {
          const diff = b.categoryRatings.ambiente - a.categoryRatings.ambiente;
          return diff !== 0
            ? diff
            : (getCompanyDisplayScore(b).score ?? -1) - (getCompanyDisplayScore(a).score ?? -1);
        }
        if (sortBy === "best_benefits") {
          const diff = b.categoryRatings.beneficios - a.categoryRatings.beneficios;
          return diff !== 0
            ? diff
            : (getCompanyDisplayScore(b).score ?? -1) - (getCompanyDisplayScore(a).score ?? -1);
        }
        return 0;
      });
  }, [companies, debouncedQuery, regionFilter, state, city, cityIbgeId, segment, contractType, workShift, sortBy, companyMetaLookup]);

  const effectiveDirectoryDataset = useMemo(
    () => directoryDataset ?? buildNationalDirectoryCatalog(companies),
    [directoryDataset, companies]
  );

  const mapInitialCriteria = useMemo<DirectoryFilterCriteria>(
    () => ({
      query: debouncedQuery.trim() || undefined,
      region: regionFilter || "all",
      state: (state as UFState) || "",
      city: city || "",
    }),
    [debouncedQuery, regionFilter, state, city]
  );

  const handleEmbeddedMapCriteriaChange = (next: DirectoryFilterCriteria) => {
    const nextUf = next.state || "";
    const nextCity = next.city || "";
    const nextQuery = next.query || "";
    if (nextUf !== state) setState(nextUf);
    if (nextCity !== city) setCity(nextCity);
    if (nextQuery !== query && next.query !== undefined) setQuery(nextQuery);
  };

  const directoryQuickMatches = useMemo(() => {
    if (!effectiveDirectoryDataset || debouncedQuery.trim().length < 2) return null;
    const res = searchNationalDirectory(effectiveDirectoryDataset, debouncedQuery, {
      stateFilter: state,
      maxPerCategory: 4,
    });
    if (
      res.groups.length === 0 &&
      res.brands.length === 0 &&
      res.establishments.length === 0
    ) {
      return null;
    }
    return res;
  }, [effectiveDirectoryDataset, debouncedQuery, state]);

  const resetFilters = () => {
    setQuery("");
    setRegionFilter("");
    setState("");
    setCity("");
    setCityIbgeId("");
    setSegment("");
    setContractType("");
    setWorkShift("");
    setSortBy("highest_rating");
  };

  const hasActiveFilters = Boolean(query || regionFilter || state || city || segment || contractType || workShift);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Buscar e Comparar Empresas | Empregômetro"
        description="Pesquise empresas brasileiras por estado, município IBGE, setor, regime CLT ou PJ e turno de trabalho."
      />

      {/* Title & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-slate-50">
            Buscar e Comparar Empresas
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-300">
            Mapeamento nacional nos 26 estados e DF com filtros por município, regime contratual e turno
          </p>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
          {onOpenNewCompanyModal && (
            <button
              onClick={onOpenNewCompanyModal}
              className="px-5 h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-slate-800 dark:text-slate-100 text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cadastrar Empresa
            </button>
          )}
          <button
            onClick={onOpenNewReview}
            className="px-5 h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Avaliar Empresa</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400">
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filtros Nacionais</span>
          </div>
          {hasActiveFilters && (
            <button onClick={resetFilters} className="text-xs sm:text-sm text-rose-700 dark:text-rose-400 hover:underline font-bold cursor-pointer">
              Limpar Filtros
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="space-y-1 block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block">Empresa, cidade ou CNPJ</span>
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Ex.: Empresa, São Paulo, Manaus, Brasília..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </label>

          <label className="space-y-1 block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block">Estado (UF)</span>
            <select
              value={state}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="">Todos os Estados ({companies.length})</option>
              {BRAZIL_STATES.filter((st) => !regionFilter || st.region === regionFilter).map((st) => {
                const count = facetCounts.byState.get(st.uf) || 0;
                return (
                  <option key={st.uf} value={st.uf}>
                    {st.name} ({st.uf}) {count > 0 ? `— ${count}` : ""}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block">Município (IBGE)</span>
            <select
              value={city}
              disabled={!state || loadingCities}
              onChange={(e) => {
                const nextCity = e.target.value;
                setCity(nextCity);
                const matched = citiesOptions.find((rec) => rec.nome === nextCity);
                setCityIbgeId(matched?.id || "");
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <option value="">
                {!state ? "Escolha um Estado primeiro" : loadingCities ? "Carregando municípios..." : "Todos os Municípios"}
              </option>
              {citiesOptions.map((ct) => {
                const count = facetCounts.byCityInState.get(normalizeLocationName(ct.nome)) || 0;
                return (
                  <option key={ct.id || ct.nome} value={ct.nome}>
                    {ct.nome}{count > 0 ? ` (${count})` : ""}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block">Setor de Atuação</span>
            <select
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="">Todos os Setores</option>
              {COMPANY_SEGMENTS.map((seg) => {
                const count = facetCounts.bySegment.get(seg) || 0;
                return (
                  <option key={seg} value={seg}>
                    {seg}{count > 0 ? ` (${count})` : ""}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block">Regime Contratual</span>
            <select
              value={contractType}
              onChange={(e) => setContractType(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="">Regime: Todos (CLT, PJ...)</option>
              {CONTRACT_TYPES.map((ct) => {
                const count = facetCounts.byContract.get(ct.value) || 0;
                return (
                  <option key={ct.value} value={ct.value}>
                    {ct.label}{count > 0 ? ` (${count})` : ""}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block">Turno de Trabalho</span>
            <select
              value={workShift}
              onChange={(e) => setWorkShift(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="">Turno: Todos (Diurno, 1º, 2º...)</option>
              {WORK_SHIFTS.map((sh) => {
                const count = facetCounts.byShift.get(sh.value) || 0;
                return (
                  <option key={sh.value} value={sh.value}>
                    {sh.label}{count > 0 ? ` (${count})` : ""}
                  </option>
                );
              })}
            </select>
          </label>
        </div>

        {/* Sorting & IBGE Macro-region Scope */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-3 text-sm">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-slate-600 dark:text-slate-300 font-semibold">Região (IBGE):</span>
            <button
              type="button"
              onClick={() => {
                setRegionFilter("");
              }}
              className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-colors cursor-pointer ${
                regionFilter === ""
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              Todo o Brasil
            </button>
            {BRAZIL_REGIONS.map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => {
                  setRegionFilter(reg);
                  if (state && getStateMeta(state)?.region !== reg) {
                    setState("");
                    setCity("");
                    setCityIbgeId("");
                  }
                }}
                className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-colors cursor-pointer ${
                  regionFilter === reg
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {reg}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-slate-600 dark:text-slate-300 font-semibold">Ordenar por:</span>
            {[
              { id: "highest_rating", label: "Maior Nota Geral" },
              { id: "most_reviewed", label: "Mais Avaliadas" },
              { id: "best_environment", label: "Melhor Ambiente" },
              { id: "best_benefits", label: "Melhores Benefícios" },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setSortBy(st.id as any)}
                className={`px-3.5 py-1.5 rounded-lg border font-bold text-sm transition-colors cursor-pointer ${
                  sortBy === st.id
                    ? "bg-blue-600 text-white border-blue-600"
                    : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Removable Active Filter Chips + Map Bridge */}
      <div className="space-y-3">
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="text-slate-500 dark:text-slate-400">Filtros ativos:</span>
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <span>Busca: &ldquo;{query}&rdquo;</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {regionFilter && (
              <button
                type="button"
                onClick={() => setRegionFilter("")}
                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-300 inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900/60"
              >
                <span>Região: {regionFilter}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {state && (
              <button
                type="button"
                onClick={() => handleStateChange("")}
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 inline-flex items-center gap-1 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/60"
              >
                <span>UF: {state}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {city && (
              <button
                type="button"
                onClick={() => {
                  setCity("");
                  setCityIbgeId("");
                }}
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 inline-flex items-center gap-1 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/60"
              >
                <span>Município: {city}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {segment && (
              <button
                type="button"
                onClick={() => setSegment("")}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <span>Setor: {segment}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {contractType && (
              <button
                type="button"
                onClick={() => setContractType("")}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <span>Regime: {contractType}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {workShift && (
              <button
                type="button"
                onClick={() => setWorkShift("")}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <span>Turno: {workShift}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-300 font-medium">
          <span className="tabular-nums">
            Exibindo <strong className="text-slate-900 dark:text-slate-100 font-bold">{Math.min(visibleCount, filteredCompanies.length)}</strong> de{" "}
            <strong className="text-slate-900 dark:text-slate-100 font-bold">{filteredCompanies.length}</strong> empresas filtradas ({companies.length} no total)
          </span>

          <div className="flex flex-wrap items-center gap-2.5">
            {state && (
              <Link
                to={`/explorar?uf=${encodeURIComponent(state)}${city ? `&cidade=${encodeURIComponent(city)}` : ""}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-800 dark:text-blue-300 text-xs font-bold transition-colors whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  Abrir {city ? `${city} (${state})` : state} no Explorar
                </span>
              </Link>
            )}

            <div
              role="group"
              aria-label="Modo de exibição do diretório de empresas"
              className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-bold"
            >
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === "list"
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "map"}
                onClick={() => setViewMode("map")}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === "map"
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Mapa</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Categorized Directory Matches (Groups, Brands, Units) */}
      {directoryQuickMatches && (
        <section
          aria-label="Correspondências no diretório nacional"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <h2 className="text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Diretório Nacional — Grupos, Marcas e Unidades</span>
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Correspondências para &ldquo;{debouncedQuery}&rdquo;
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {directoryQuickMatches.groups.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Grupos empresariais
                </h3>
                <ul className="space-y-1.5">
                  {directoryQuickMatches.groups.map((grp) => (
                    <li key={grp.id}>
                      <Link
                        to={`/grupo/${grp.slug}`}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-blue-400 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {grp.tradeName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {grp.economicSectors.join(", ")}
                          </p>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {directoryQuickMatches.brands.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Marcas
                </h3>
                <ul className="space-y-1.5">
                  {directoryQuickMatches.brands.map((item) => (
                    <li key={item.brand.id}>
                      <Link
                        to={`/marca/${item.brand.slug || item.brand.id}`}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-blue-400 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1">
                            <Tag className="w-3 h-3 text-indigo-600 shrink-0" />
                            <span>{item.brand.name}</span>
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.group ? `Grupo: ${item.group.tradeName}` : item.brand.segment}
                          </p>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {directoryQuickMatches.establishments.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Unidades e estabelecimentos
                </h3>
                <ul className="space-y-1.5">
                  {directoryQuickMatches.establishments.map((item) => (
                    <li key={item.establishment.id}>
                      <Link
                        to={`/unidade/${item.establishment.slug || item.establishment.id}`}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-blue-400 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {item.establishment.unitName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.establishment.establishmentType} · {item.establishment.city}/
                            {item.establishment.state}
                          </p>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Map View or Grid of Results */}
      {viewMode === "map" ? (
        <NationalEstablishmentsMap
          dataset={effectiveDirectoryDataset}
          initialCriteria={mapInitialCriteria}
          onCriteriaChange={handleEmbeddedMapCriteriaChange}
        />
      ) : filteredCompanies.length > 0 ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCompanies.slice(0, visibleCount).map((comp) => (
              <CompanyCard key={comp.id} company={comp} onClick={onSelectCompany} />
            ))}
          </div>
          {(visibleCount < filteredCompanies.length || (hasMoreCompanies && onLoadMoreCompanies)) && (
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {visibleCount < filteredCompanies.length && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 12)}
                  className="px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Mostrar mais empresas ({filteredCompanies.length - visibleCount} restantes)</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              )}
              {hasMoreCompanies && onLoadMoreCompanies && (
                <button
                  type="button"
                  onClick={onLoadMoreCompanies}
                  disabled={isLoadingMoreCompanies}
                  className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <span>{isLoadingMoreCompanies ? "Carregando..." : "Carregar mais do catálogo"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          icon={Building2}
          title="Nenhuma empresa encontrada com estes filtros"
          description="Não encontrou a empresa desejada nesta localidade? Cadastre-a gratuitamente para publicar a primeira avaliação anônima."
          actionLabel="Cadastrar Nova Empresa"
          onAction={onOpenNewCompanyModal}
          secondaryActionLabel="Limpar Filtros"
          onSecondaryAction={resetFilters}
        />
      )}

      <AdSenseBanner
        slotId={import.meta.env.VITE_ADSENSE_SLOT_DIRECTORY}
        format="horizontal"
      />
    </div>
  );
};
