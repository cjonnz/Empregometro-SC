import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Building2, Search, Star, Compass, ChevronDown, X, Layers, MapPin } from "lucide-react";
import {
  Company,
  SearchFilters,
  BrazilRegion,
  UFState,
  NationalDirectoryDataset,
  EstablishmentCategoryGroup,
} from "../types";
import { CompanyCard } from "../components/CompanyCard";
import { BrazilMapExplorer } from "../components/BrazilMapExplorer";
import { NationalEstablishmentsMap } from "../components/directory/NationalEstablishmentsMap";
import { SEO } from "../components/SEO";
import { EmptyState } from "../components/EmptyState";
import { BRAZIL_STATES, BRAZIL_REGIONS, COMPANY_SEGMENTS, getStateMeta } from "../data/brazilLocations";
import { normalizeLocationName, getCompanyDisplayScore } from "../lib/companyMetrics";
import { buildNationalDirectoryCatalog } from "../lib/directoryService";
import type { DirectoryFilterCriteria } from "../lib/directorySearch";

interface ExplorePageProps {
  companies: Company[];
  directoryDataset?: NationalDirectoryDataset;
  onSelectCompany: (companyId: string) => void;
  onNavigateToSearch: (filters?: Partial<SearchFilters>) => void;
  onOpenNewReview?: (companyId?: string) => void;
  onOpenNewCompanyModal?: () => void;
}

export const ExplorePage: React.FC<ExplorePageProps> = ({
  companies,
  directoryDataset,
  onSelectCompany,
  onNavigateToSearch,
  onOpenNewReview,
  onOpenNewCompanyModal,
}) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialModeParam = searchParams.get("modo") === "territorio" ? "territorio" : "unidades";
  const [exploreMode, setExploreMode] = useState<"unidades" | "territorio">(initialModeParam);

  const initialUfParam = (searchParams.get("uf") || "").toUpperCase() as UFState;
  const initialStateMeta = initialUfParam ? getStateMeta(initialUfParam) : undefined;
  const initialCityParam = searchParams.get("cidade") || "";

  const [selectedRegion, setSelectedRegion] = useState<BrazilRegion | "all">(
    initialStateMeta?.region || "all"
  );
  const [selectedState, setSelectedState] = useState<UFState | null>(
    initialStateMeta ? initialStateMeta.uf : null
  );
  const [selectedCity, setSelectedCity] = useState<{ name: string; ibgeId?: string } | null>(
    initialStateMeta && initialCityParam ? { name: initialCityParam } : null
  );
  const [selectedSegment, setSelectedSegment] = useState<string>("");
  const [rankTab, setRankTab] = useState<"overall" | "salary" | "environment" | "benefits">("overall");
  const [visibleCount, setVisibleCount] = useState<number>(12);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (selectedState) {
      next.set("uf", selectedState);
      if (selectedCity?.name) {
        next.set("cidade", selectedCity.name);
      } else {
        next.delete("cidade");
      }
    } else {
      next.delete("uf");
      next.delete("cidade");
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [selectedState, selectedCity, searchParams, setSearchParams]);

  useEffect(() => {
    const urlUf = (searchParams.get("uf") || "").toUpperCase() as UFState;
    const urlCity = searchParams.get("cidade") || "";
    const meta = urlUf ? getStateMeta(urlUf) : undefined;

    if (meta && meta.uf !== selectedState) {
      setSelectedState(meta.uf);
      setSelectedRegion(meta.region);
    } else if (!urlUf && selectedState !== null) {
      setSelectedState(null);
      setSelectedCity(null);
    }

    if (meta && urlCity && urlCity !== selectedCity?.name) {
      setSelectedCity({ name: urlCity });
    } else if (!urlCity && selectedCity !== null && meta?.uf === selectedState) {
      setSelectedCity(null);
    }
  }, [searchParams]);

  useEffect(() => {
    setVisibleCount(12);
  }, [selectedRegion, selectedState, selectedCity, selectedSegment]);

  const handleMapLocationChange = useCallback(
    (loc: { uf: UFState | null; city: { name: string; ibgeId?: string } | null }) => {
      if (loc.uf) {
        const meta = getStateMeta(loc.uf);
        if (meta) setSelectedRegion(meta.region);
        setSelectedState(loc.uf);
        setSelectedCity(loc.city);
      } else {
        setSelectedState(null);
        setSelectedCity(null);
      }
    },
    []
  );

  const approvedCompanies = useMemo(
    () => companies.filter((c) => !c.status || c.status === "approved"),
    [companies]
  );

  const effectiveDirectoryDataset = useMemo(
    () => directoryDataset ?? buildNationalDirectoryCatalog(approvedCompanies),
    [directoryDataset, approvedCompanies]
  );

  const initialDirectoryCriteria = useMemo<DirectoryFilterCriteria>(
    () => ({
      query: searchParams.get("q") || undefined,
      businessGroupId: searchParams.get("grupo") || undefined,
      companyId: searchParams.get("empresa") || undefined,
      brandId: searchParams.get("marca") || undefined,
      sector: searchParams.get("setor") || undefined,
      categoryGroup: (searchParams.get("categoria") as EstablishmentCategoryGroup) || undefined,
      state: selectedState || "",
      city: selectedCity?.name || "",
      region: selectedRegion,
    }),
    [searchParams, selectedState, selectedCity, selectedRegion]
  );

  const handleDirectoryCriteriaChange = useCallback(
    (next: DirectoryFilterCriteria) => {
      const nextUf = next.state ? (next.state as UFState) : null;
      const nextCity = nextUf && next.city ? { name: next.city } : null;
      if (nextUf !== selectedState) {
        setSelectedState(nextUf);
        const meta = nextUf ? getStateMeta(nextUf) : undefined;
        if (meta) setSelectedRegion(meta.region);
      }
      if ((nextCity?.name || null) !== (selectedCity?.name || null)) {
        setSelectedCity(nextCity);
      }
    },
    [selectedState, selectedCity]
  );

  const filteredCompanies = useMemo(() => {
    const regionUfs =
      selectedRegion === "all"
        ? null
        : new Set(BRAZIL_STATES.filter((st) => st.region === selectedRegion).map((s) => s.uf));

    return approvedCompanies.filter((c) => {
      if (selectedState) {
        if (c.state !== selectedState) return false;
        if (selectedCity?.name) {
          const normTarget = normalizeLocationName(selectedCity.name);
          if (normalizeLocationName(c.cityName) !== normTarget) return false;
        }
      } else if (regionUfs && !regionUfs.has(c.state)) {
        return false;
      }
      if (selectedSegment && c.segment !== selectedSegment) return false;
      return true;
    });
  }, [approvedCompanies, selectedRegion, selectedState, selectedCity, selectedSegment]);

  const rankedCompanies = useMemo(() => {
    if (rankTab === "overall") {
      return [...approvedCompanies]
        .filter((c) => getCompanyDisplayScore(c).score !== null)
        .sort((a, b) => {
          const scoreDiff =
            (getCompanyDisplayScore(b).score ?? -1) -
            (getCompanyDisplayScore(a).score ?? -1);
          if (scoreDiff !== 0) return scoreDiff;
          return (
            (b.ratingsCount || 0) - (a.ratingsCount || 0) ||
            (b.externalBenchmarks?.length || 0) - (a.externalBenchmarks?.length || 0)
          );
        });
    }

    return [...approvedCompanies]
      .filter((c) => (c.ratingsCount || 0) > 0)
      .sort((a, b) => {
        if (rankTab === "salary") return b.categoryRatings.salario - a.categoryRatings.salario;
        if (rankTab === "environment") return b.categoryRatings.ambiente - a.categoryRatings.ambiente;
        if (rankTab === "benefits") return b.categoryRatings.beneficios - a.categoryRatings.beneficios;
        return b.overallRating - a.overallRating;
      });
  }, [approvedCompanies, rankTab]);

  const activeStateMeta = selectedState ? getStateMeta(selectedState) : undefined;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12 text-slate-900 dark:text-slate-100">
      <SEO
        title="Explorar Regiões e 27 Estados do Brasil | Empregômetro"
        description="Explore avaliações trabalhistas nas 5 regiões do IBGE e nos 26 estados e Distrito Federal."
      />

      {/* Compact Territory Header */}
      <div className="rounded-2xl bg-slate-900 dark:bg-slate-900/90 border border-transparent dark:border-slate-800 p-7 sm:p-9 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-300">
            <Compass className="w-4 h-4" />
            <span>Mapeamento Territorial IBGE · 27 UFs</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
            Explorar Empresas pelo Mapa do Brasil
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Clique em qualquer estado ou município no mapa para filtrar empresas, comparar médias regionais e navegar direto para os relatos.
          </p>
        </div>

        <button
          onClick={() =>
            onNavigateToSearch({
              state: selectedState || undefined,
              city: selectedCity?.name || undefined,
              segment: selectedSegment || undefined,
            })
          }
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-blue-600 text-white hover:bg-blue-500 transition-colors cursor-pointer shrink-0"
        >
          <Search className="w-4 h-4" />
          <span>
            {selectedCity
              ? `Buscar em ${selectedCity.name} (${selectedState})`
              : selectedState
              ? `Buscar em ${selectedState}`
              : "Abrir Catálogo Completo"}
          </span>
        </button>
      </div>

      {/* Mode Switcher: National Establishments Directory Map vs 27-UF Territory Map */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 text-xs sm:text-sm font-bold gap-1"
          role="tablist"
          aria-label="Modo de visualização do mapa nacional"
        >
          <button
            type="button"
            role="tab"
            aria-selected={exploreMode === "unidades"}
            onClick={() => setExploreMode("unidades")}
            className={`px-3.5 py-2 rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer ${
              exploreMode === "unidades"
                ? "bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Unidades e Grupos (Mapa Nacional)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={exploreMode === "territorio"}
            onClick={() => setExploreMode("territorio")}
            className={`px-3.5 py-2 rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer ${
              exploreMode === "territorio"
                ? "bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>Território IBGE e Avaliações (27 UFs)</span>
          </button>
        </div>

        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
          {effectiveDirectoryDataset.groups.length} grupo(s) · {effectiveDirectoryDataset.establishments.length} unidade(s) no diretório
        </span>
      </div>

      {/* Interactive National Map (Establishments Directory Mode or Territory Mode) */}
      {exploreMode === "unidades" ? (
        <NationalEstablishmentsMap
          dataset={effectiveDirectoryDataset}
          initialCriteria={initialDirectoryCriteria}
          onCriteriaChange={handleDirectoryCriteriaChange}
        />
      ) : (
        <BrazilMapExplorer
          companies={approvedCompanies}
          onNavigateToSearch={onNavigateToSearch}
          externalSelectedUf={selectedState}
          externalSelectedCity={selectedCity}
          onLocationChange={handleMapLocationChange}
          onOpenNewReview={onOpenNewReview}
          onOpenNewCompanyModal={onOpenNewCompanyModal}
        />
      )}

      {/* Synchronized Territory Filter Bar + Companies Grid (no duplicated state/region button grids) */}
      <section className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
              {selectedCity && activeStateMeta
                ? `Empresas em ${selectedCity.name}, ${activeStateMeta.name}`
                : activeStateMeta
                ? `Empresas em ${activeStateMeta.name} (${activeStateMeta.uf})`
                : selectedRegion === "all"
                ? "Todas as Empresas Mapeadas no País"
                : `Empresas na Região ${selectedRegion}`}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
              {filteredCompanies.length} {filteredCompanies.length === 1 ? "empresa encontrada" : "empresas encontradas"} nesta seleção territorial.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact Region Selector Pills */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setSelectedRegion("all");
                  setSelectedState(null);
                  setSelectedCity(null);
                }}
                className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  selectedRegion === "all" && !selectedState
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Brasil
              </button>
              {BRAZIL_REGIONS.map((region) => {
                const isActive = selectedRegion === region && !selectedState;
                return (
                  <button
                    key={region}
                    type="button"
                    onClick={() => {
                      setSelectedRegion(region);
                      setSelectedState(null);
                      setSelectedCity(null);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                      isActive
                        ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {region}
                  </button>
                );
              })}
            </div>

            <select
              value={selectedSegment}
              onChange={(e) => setSelectedSegment(e.target.value)}
              aria-label="Filtrar por setor"
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Todos os Setores</option>
              {COMPANY_SEGMENTS.map((seg) => (
                <option key={seg} value={seg}>
                  {seg}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Active Territory Chips */}
        {(selectedState || selectedCity || selectedSegment) && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            {selectedState && (
              <button
                type="button"
                onClick={() => {
                  setSelectedState(null);
                  setSelectedCity(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 inline-flex items-center gap-1.5 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/60"
              >
                <span>UF: {activeStateMeta?.name || selectedState}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {selectedCity && (
              <button
                type="button"
                onClick={() => setSelectedCity(null)}
                className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 inline-flex items-center gap-1.5 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/60"
              >
                <span>Município: {selectedCity.name}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {selectedSegment && (
              <button
                type="button"
                onClick={() => setSelectedSegment("")}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <span>Setor: {selectedSegment}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {filteredCompanies.length > 0 ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredCompanies.slice(0, visibleCount).map((company) => (
                <CompanyCard
                  key={company.id}
                  company={company}
                  onClick={() => onSelectCompany(company.id)}
                />
              ))}
            </div>
            {visibleCount < filteredCompanies.length && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 12)}
                  className="px-6 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Mostrar mais empresas ({filteredCompanies.length - visibleCount} restantes)</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <EmptyState
            icon={Building2}
            title="Nenhuma empresa cadastrada nesta seleção"
            description="Ainda não há avaliações registradas para este estado, município ou setor específico. Explore todo o Brasil ou cadastre uma nova empresa."
            actionLabel="Explorar Catálogo Nacional"
            onAction={() => onNavigateToSearch({ state: selectedState || "" })}
            secondaryActionLabel="Limpar Filtros"
            onSecondaryAction={() => {
              setSelectedRegion("all");
              setSelectedState(null);
              setSelectedCity(null);
              setSelectedSegment("");
            }}
          />
        )}
      </section>

      {/* National Rankings */}
      <section className="space-y-6 pt-6 border-t border-slate-200 dark:border-slate-800">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50">
              Destaques Nacionais por Critério
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300">
              {rankTab === "overall"
                ? "Classificação geral consolidando avaliações da comunidade e médias de portais públicos."
                : "Classificação calculada nos pilares detalhados enviados pelos trabalhadores."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold">
            {[
              { id: "overall", label: "Geral" },
              { id: "salary", label: "Melhores Salários" },
              { id: "benefits", label: "Benefícios" },
              { id: "environment", label: "Ambiente" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setRankTab(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  rankTab === tab.id
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 font-bold shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {rankedCompanies.slice(0, 3).map((company, index) => (
            <div key={company.id} className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                <span>#{index + 1} no Ranking Nacional</span>
              </div>
              <CompanyCard company={company} onClick={() => onSelectCompany(company.id)} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
