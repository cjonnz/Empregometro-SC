import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  GitCompareArrows,
  MapPin,
  PlusCircle,
  Search,
  Star,
  X,
} from "lucide-react";
import type {
  Company,
  Establishment,
  NationalDirectoryDataset,
  SearchFilters,
  UFState,
} from "../../types";
import type { IbgeCityRecord } from "../../data/brazilLocations";
import {
  getCompanyDisplayScore,
  getResearchedSalarySpan,
  normalizeLocationName,
  resolveCompanyBadgeColor,
} from "../../lib/companyMetrics";
import type {
  MapLevel,
  MunicipalityAggMetrics,
  StateAggMetrics,
} from "./mapGeoUtils";
import {
  REGION_MAP_PALETTE,
  getMiniBarColor,
  getRatingChipColor,
} from "./mapPalettes";

interface MapStateDrawerProps {
  selectedUf: UFState;
  selectedStateMeta: StateAggMetrics;
  selectedCity: { name: string; ibgeId?: string } | null;
  selectedCompany: Company | null;
  activeLevel: MapLevel;
  stateDrawerTab: "cities" | "companies";
  onChangeStateDrawerTab: (tab: "cities" | "companies") => void;
  stateSegmentFilter: string;
  onChangeStateSegmentFilter: (seg: string) => void;
  segmentsInSelectedUf: string[];
  cityCompanySort: "highest" | "lowest" | "most_reviewed";
  onChangeCityCompanySort: (sort: "highest" | "lowest" | "most_reviewed") => void;
  searchTerm: string;
  onChangeSearchTerm: (val: string) => void;
  cityListFilter: "all" | "with_companies";
  onChangeCityListFilter: (filter: "all" | "with_companies") => void;
  hoveredCityKey: string | null;
  onHoverCityKey: (key: string | null) => void;
  ufCityRecords: IbgeCityRecord[];
  ufGeoError: string | null;
  stateMunicipalitiesList: MunicipalityAggMetrics[];
  companiesInSelectedMunicipality: Company[];
  companiesInSelectedUf: Company[];
  municipalitySummary: {
    totalReviews: number;
    avgRating: number;
    avgRec: number;
    segments: string[];
  } | null;
  directoryDataset?: NationalDirectoryDataset;
  onSelectUf: (uf: UFState) => void;
  onSelectCity: (cityName: string, ibgeId?: string, ufOverride?: UFState) => void;
  onSelectCompanyId: (id: string | null) => void;
  onSelectCompanyFromUf: (comp: Company) => void;
  onStepBack: () => void;
  onResetToBrazil: () => void;
  onNavigateToSearch: (filters?: Partial<SearchFilters>) => void;
  onOpenNewReview?: (companyId?: string) => void;
  onOpenNewCompanyModal?: () => void;
}

export const MapStateDrawer: React.FC<MapStateDrawerProps> = ({
  selectedUf,
  selectedStateMeta,
  selectedCity,
  selectedCompany,
  activeLevel,
  stateDrawerTab,
  onChangeStateDrawerTab,
  stateSegmentFilter,
  onChangeStateSegmentFilter,
  segmentsInSelectedUf,
  cityCompanySort,
  onChangeCityCompanySort,
  searchTerm,
  onChangeSearchTerm,
  cityListFilter,
  onChangeCityListFilter,
  hoveredCityKey,
  onHoverCityKey,
  ufCityRecords,
  ufGeoError,
  stateMunicipalitiesList,
  companiesInSelectedMunicipality,
  companiesInSelectedUf,
  municipalitySummary,
  directoryDataset,
  onSelectUf,
  onSelectCity,
  onSelectCompanyId,
  onSelectCompanyFromUf,
  onStepBack,
  onResetToBrazil,
  onNavigateToSearch,
  onOpenNewReview,
  onOpenNewCompanyModal,
}) => {
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(true);
  const [logoFailed, setLogoFailed] = useState(false);

  const selectedCompanyMiniBars = useMemo(() => {
    if (!selectedCompany) return [];
    return [
      { label: "Salário", score: selectedCompany.categoryRatings?.salario ?? 0 },
      { label: "Benefícios", score: selectedCompany.categoryRatings?.beneficios ?? 0 },
      { label: "Ambiente", score: selectedCompany.categoryRatings?.ambiente ?? 0 },
      { label: "Liderança", score: selectedCompany.categoryRatings?.lideranca ?? 0 },
      { label: "Crescimento", score: selectedCompany.categoryRatings?.crescimento ?? 0 },
      { label: "Segurança", score: selectedCompany.categoryRatings?.seguranca ?? 0 },
    ];
  }, [selectedCompany]);

  const establishmentsInSelectedMunicipality: Establishment[] = useMemo(() => {
    if (!directoryDataset?.establishments || !selectedCity) return [];
    const targetNorm = normalizeLocationName(selectedCity.name);
    return directoryDataset.establishments.filter(
      (est) =>
        est.state === selectedUf &&
        est.operationalStatus !== "encerrado" &&
        est.operationalStatus !== "desativado" &&
        ((selectedCity.ibgeId && est.cityIbgeId === selectedCity.ibgeId) ||
          normalizeLocationName(est.city) === targetNorm)
    );
  }, [directoryDataset?.establishments, selectedUf, selectedCity]);

  return (
    <aside
      aria-label={`Dados territoriais de ${selectedStateMeta.name} (${selectedUf})`}
      className="lg:col-span-5 flex flex-col bg-white dark:bg-slate-900 lg:max-h-[600px] overflow-hidden text-slate-900 dark:text-slate-100"
    >
      {/* Mobile Sheet Toggle Handle */}
      <div className="lg:hidden px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
          {selectedCompany
            ? selectedCompany.name
            : selectedCity
            ? `${selectedCity.name} (${selectedUf})`
            : `${selectedStateMeta.name} (${selectedUf})`}
        </span>
        <button
          type="button"
          onClick={() => setMobileSheetExpanded((v) => !v)}
          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-100 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          {mobileSheetExpanded ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Recolher</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Expandir</span>
            </>
          )}
        </button>
      </div>

      <div
        className={`${
          mobileSheetExpanded ? "flex" : "hidden lg:flex"
        } flex-col p-5 sm:p-6 overflow-y-auto space-y-4 flex-1`}
      >
        {/* Header Controls + Clickable Breadcrumb */}
        <div className="space-y-2.5 pb-3 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {(selectedCity || selectedCompany) && (
                <button
                  type="button"
                  onClick={onStepBack}
                  className="min-h-8 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/15 dark:border-white/20"
                  style={{
                    backgroundColor:
                      REGION_MAP_PALETTE[selectedStateMeta.region]?.swatch || "#2563EB",
                  }}
                />
                <span className="truncate">
                  Região {selectedStateMeta.region} · Capital: {selectedStateMeta.capital}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={onResetToBrazil}
              aria-label="Fechar painel do estado"
              title="Fechar painel e voltar ao mapa do Brasil"
              className="min-h-8 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>Fechar</span>
            </button>
          </div>

          <nav
            aria-label="Caminho territorial no mapa"
            className="flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400 flex-wrap"
          >
            <button
              type="button"
              onClick={onResetToBrazil}
              className="hover:text-blue-700 dark:hover:text-sky-400 cursor-pointer"
            >
              Brasil
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
            <button
              type="button"
              onClick={() => onSelectUf(selectedUf)}
              className={`cursor-pointer truncate max-w-[140px] ${
                activeLevel === "estado"
                  ? "text-slate-900 dark:text-slate-100"
                  : "text-blue-700 dark:text-sky-400 hover:underline"
              }`}
            >
              {selectedStateMeta.name} ({selectedUf})
            </button>
            {selectedCity && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                <button
                  type="button"
                  onClick={() => onSelectCompanyId(null)}
                  className={`cursor-pointer truncate max-w-[130px] ${
                    activeLevel === "municipio"
                      ? "text-slate-900 dark:text-slate-100"
                      : "text-blue-700 dark:text-sky-400 hover:underline"
                  }`}
                >
                  {selectedCity.name}
                </button>
              </>
            )}
            {selectedCompany && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                <span className="text-slate-900 dark:text-slate-100 truncate max-w-[150px]">
                  {selectedCompany.name}
                </span>
              </>
            )}
          </nav>
        </div>

        {/* LEVEL 4: EMPRESA */}
        {activeLevel === "empresa" && selectedCompany && (
          <div className="space-y-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`w-14 h-14 rounded-2xl ${resolveCompanyBadgeColor(
                  selectedCompany.badgeBgColor
                )} text-white flex items-center justify-center font-display font-black text-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700`}
              >
                {selectedCompany.logoUrl && !logoFailed ? (
                  <img
                    src={selectedCompany.logoUrl}
                    alt={selectedCompany.name}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="w-full h-full object-contain bg-white p-1.5"
                  />
                ) : (
                  <span>{selectedCompany.name.charAt(0)}</span>
                )}
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-blue-700 dark:text-sky-400">
                  {selectedCompany.segment}
                </span>
                <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-slate-50 truncate">
                  {selectedCompany.name}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    {selectedCompany.cityName} - {selectedCompany.state}
                  </span>
                </p>
              </div>
            </div>

            {(() => {
              const ds = getCompanyDisplayScore(selectedCompany);
              const salarySpan = getResearchedSalarySpan(selectedCompany);
              return (
                <>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {ds.sourceType === "external" ? "Média Externa" : "Nota Geral"}
                      </p>
                      <p className="font-mono text-lg font-bold text-slate-900 dark:text-slate-50 tabular-nums flex items-center gap-1">
                        <Star
                          className={`w-4 h-4 ${
                            ds.sourceType === "external"
                              ? "fill-blue-500 text-blue-600 dark:text-sky-400"
                              : ds.sourceType === "none"
                              ? "text-slate-400"
                              : "fill-amber-400 text-amber-500"
                          }`}
                        />
                        <span>{ds.score !== null ? ds.score.toFixed(1) : "S/N"}</span>
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {selectedCompany.ratingsCount > 0 ? "Avaliações" : "Portais"}
                      </p>
                      <p className="font-mono text-lg font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                        {selectedCompany.ratingsCount > 0
                          ? selectedCompany.ratingsCount
                          : ds.count}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {selectedCompany.ratingsCount > 0 ? "Recomendam" : "Salários"}
                      </p>
                      <p className="font-mono text-lg font-bold text-blue-700 dark:text-sky-400 tabular-nums">
                        {selectedCompany.ratingsCount > 0
                          ? `${selectedCompany.recommendationPercentage}%`
                          : salarySpan
                          ? `${salarySpan.count} c.`
                          : "—"}
                      </p>
                    </div>
                  </div>

                  {selectedCompany.ratingsCount > 0 ? (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 py-2 border-y border-slate-100 dark:border-slate-800">
                      {selectedCompanyMiniBars.map((b) => (
                        <div key={b.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-600 dark:text-slate-300">
                              {b.label}
                            </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                              {b.score.toFixed(1)}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${getMiniBarColor(b.score)}`}
                              style={{
                                width: `${Math.min(100, Math.max(0, (b.score / 5) * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-2.5 border-y border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          Fontes Externas
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-right">
                          {ds.sourceType === "external"
                            ? ds.sourcesLabel
                            : "Sem notas em portais públicos"}
                        </span>
                      </div>
                      {salarySpan && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-500 dark:text-slate-400">
                            Faixa Pesquisada
                          </span>
                          <span className="font-bold text-blue-700 dark:text-sky-400 tabular-nums">
                            R$ {salarySpan.min.toLocaleString("pt-BR")} – R${" "}
                            {salarySpan.max.toLocaleString("pt-BR")}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              );
            })()}

            {(selectedCompany.pros[0] || selectedCompany.cons[0]) && (
              <div className="space-y-2 text-xs">
                {selectedCompany.pros[0] && (
                  <p className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-blue-800 dark:text-sky-300">Destaque:</strong>{" "}
                      {selectedCompany.pros[0]}
                    </span>
                  </p>
                )}
                {selectedCompany.cons[0] && (
                  <p className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-rose-800 dark:text-rose-300">Atenção:</strong>{" "}
                      {selectedCompany.cons[0]}
                    </span>
                  </p>
                )}
              </div>
            )}

            {selectedCompany.consolidatedSummary && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Resumo da Comunidade
                </p>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {selectedCompany.consolidatedSummary}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <div className="flex flex-col sm:flex-row gap-2">
                <Link
                  to={`/empresa/${selectedCompany.slug || selectedCompany.id}`}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <span>Abrir página da empresa</span>
                  <ExternalLink className="w-4 h-4" />
                </Link>
                <Link
                  to={`/comparar?a=${encodeURIComponent(selectedCompany.id)}`}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <GitCompareArrows className="w-4 h-4" />
                  <span>Comparar</span>
                </Link>
              </div>
              {onOpenNewReview && (
                <button
                  type="button"
                  onClick={() => onOpenNewReview(selectedCompany.id)}
                  className="w-full px-4 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-800 dark:text-blue-300 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Avaliar esta empresa anonimamente</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* LEVEL 3: MUNICÍPIO */}
        {activeLevel === "municipio" && selectedCity && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-xs font-semibold text-blue-700 dark:text-sky-400 font-mono tabular-nums">
                Município Selecionado{selectedCity.ibgeId ? ` · IBGE ${selectedCity.ibgeId}` : ""}
              </p>
              <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-slate-50">
                {selectedCity.name} — {selectedUf}
              </h3>
              {municipalitySummary ? (
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>{companiesInSelectedMunicipality.length} empresa(s)</span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span>{municipalitySummary.totalReviews} avaliação(ões)</span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className={getRatingChipColor(municipalitySummary.avgRating)}>
                    Nota local {municipalitySummary.avgRating.toFixed(1)}
                  </span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span>{municipalitySummary.avgRec}% recomendam</span>
                </div>
              ) : establishmentsInSelectedMunicipality.length > 0 ? (
                <p className="text-xs font-semibold text-blue-700 dark:text-sky-400 tabular-nums">
                  {establishmentsInSelectedMunicipality.length} unidade(s) operacional(is) mapeada(s) neste município
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  0 empresas cadastradas ainda
                </p>
              )}
            </div>

            {companiesInSelectedMunicipality.length > 1 && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-500 dark:text-slate-400">Ordenar:</span>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5">
                  {[
                    { id: "highest" as const, label: "Maior nota" },
                    { id: "lowest" as const, label: "Menor nota" },
                    { id: "most_reviewed" as const, label: "Mais avaliadas" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeCityCompanySort(opt.id)}
                      className={`px-2 py-1 rounded-md font-bold cursor-pointer whitespace-nowrap ${
                        cityCompanySort === opt.id
                          ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {companiesInSelectedMunicipality.length > 0 ? (
              <div className="space-y-2.5">
                {companiesInSelectedMunicipality.map((company) => (
                  <button
                    key={company.id}
                    type="button"
                    onClick={() => onSelectCompanyId(company.id)}
                    className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 hover:border-blue-300 dark:hover:border-blue-700 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {company.logoUrl ? (
                        <img
                          src={company.logoUrl}
                          alt={company.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-lg object-contain bg-white p-1 border border-slate-200 dark:border-slate-700 shrink-0"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <div
                          className={`w-8 h-8 rounded-lg ${resolveCompanyBadgeColor(
                            company.badgeBgColor
                          )} text-white font-black text-xs flex items-center justify-center shrink-0`}
                        >
                          {company.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-display font-bold text-slate-900 dark:text-slate-100 truncate">
                          {company.name}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                          {company.neighborhood ? `${company.neighborhood} · ` : ""}
                          {company.segment} ·{" "}
                          {company.ratingsCount > 0
                            ? `${company.ratingsCount} avaliação(ões)`
                            : company.externalBenchmarks && company.externalBenchmarks.length > 0
                            ? `${company.externalBenchmarks.length} portal(is) externo(s)`
                            : "Base documental"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                      {(() => {
                        const ds = getCompanyDisplayScore(company);
                        return (
                          <>
                            <Star
                              className={`w-4 h-4 ${
                                ds.sourceType === "external"
                                  ? "fill-blue-500 text-blue-600 dark:text-sky-400"
                                  : ds.sourceType === "none"
                                  ? "text-slate-300 dark:text-slate-600"
                                  : "fill-amber-400 text-amber-500"
                              }`}
                            />
                            <span>
                              {ds.score !== null
                                ? `${ds.score.toFixed(1)}${ds.sourceType === "external" ? "*" : ""}`
                                : "S/N"}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                  </button>
                ))}
              </div>
            ) : null}

            {/* Establishments in Municipality when present */}
            {establishmentsInSelectedMunicipality.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Unidades mapeadas em {selectedCity.name} ({establishmentsInSelectedMunicipality.length})
                </p>
                <div className="space-y-1.5">
                  {establishmentsInSelectedMunicipality.slice(0, 6).map((est) => (
                    <Link
                      key={est.id}
                      to={`/unidade/${est.slug || est.id}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 hover:border-blue-400 text-xs transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {est.unitName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {est.establishmentType} · {est.neighborhood || est.city}
                        </p>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {companiesInSelectedMunicipality.length === 0 &&
              establishmentsInSelectedMunicipality.length === 0 && (
                <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-center space-y-3">
                  <Building2 className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-100">
                    Nenhuma empresa cadastrada em {selectedCity.name}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Este município faz parte da base oficial do IBGE, mas ainda não possui relatos públicos aprovados.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {onOpenNewCompanyModal && (
                      <button
                        type="button"
                        onClick={onOpenNewCompanyModal}
                        className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Cadastrar empresa aqui</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateToSearch({
                          state: selectedUf,
                          city: selectedCity.name,
                        })
                      }
                      className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      Abrir filtros completos
                    </button>
                  </div>
                </div>
              )}
          </div>
        )}

        {/* LEVEL 2: ESTADO (UF) */}
        {activeLevel === "estado" && (
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-blue-700 dark:text-sky-400 font-mono tabular-nums">
                    Estado · IBGE {selectedStateMeta.ibgeCode}
                  </p>
                  <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-slate-50 tracking-tight">
                    {selectedStateMeta.name} ({selectedUf})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateToSearch({ state: selectedUf })}
                  className="text-xs font-bold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer pt-1 shrink-0 whitespace-nowrap"
                >
                  Ver no catálogo →
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {selectedStateMeta.companiesCount}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                    Empresas
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {selectedStateMeta.approvedReviewsCount}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                    Avaliações
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <p className="font-mono text-base font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {selectedStateMeta.municipalitiesWithRecords}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                    Cidades
                  </p>
                </div>
                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <p
                    className={`font-mono text-base font-bold tabular-nums ${
                      selectedStateMeta.avgRating > 0
                        ? getRatingChipColor(selectedStateMeta.avgRating)
                        : "text-slate-400"
                    }`}
                  >
                    {selectedStateMeta.avgRating > 0
                      ? selectedStateMeta.avgRating.toFixed(1)
                      : "—"}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                    Nota Média
                  </p>
                </div>
              </div>

              {companiesInSelectedUf.length > 0 && (
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => onChangeStateDrawerTab("cities")}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      stateDrawerTab === "cities"
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Municípios ({ufCityRecords.length || stateMunicipalitiesList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeStateDrawerTab("companies")}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      stateDrawerTab === "companies"
                        ? "bg-white dark:bg-slate-700 text-blue-700 dark:text-sky-300 shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    Empresas em {selectedUf} ({selectedStateMeta.companiesCount})
                  </button>
                </div>
              )}

              {stateDrawerTab === "cities" ? (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(e) => onChangeSearchTerm(e.target.value)}
                      placeholder={`Filtrar município em ${selectedUf}...`}
                      aria-label={`Filtrar município em ${selectedStateMeta.name}`}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  {selectedStateMeta.municipalitiesWithRecords > 0 && (
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => onChangeCityListFilter("all")}
                        className={`flex-1 py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          cityListFilter === "all"
                            ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs font-bold"
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        Todos os municípios
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeCityListFilter("with_companies")}
                        className={`flex-1 py-1.5 px-2.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          cityListFilter === "with_companies"
                            ? "bg-white dark:bg-slate-700 text-blue-700 dark:text-sky-300 shadow-xs font-bold"
                            : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        Com empresas ({selectedStateMeta.municipalitiesWithRecords})
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                segmentsInSelectedUf.length > 1 && (
                  <select
                    aria-label={`Filtrar setor em ${selectedUf}`}
                    value={stateSegmentFilter}
                    onChange={(e) => onChangeStateSegmentFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                  >
                    <option value="">Todos os setores em {selectedUf}</option>
                    {segmentsInSelectedUf.map((seg) => (
                      <option key={seg} value={seg}>
                        {seg}
                      </option>
                    ))}
                  </select>
                )
              )}

              {ufGeoError && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5">
                  {ufGeoError}
                </p>
              )}
            </div>

            {stateDrawerTab === "cities" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
                  <span>
                    Municípios de {selectedUf}{" "}
                    {ufCityRecords.length > 0 ? `(${ufCityRecords.length} oficiais IBGE)` : ""}
                  </span>
                  <span>Empresas · Nota</span>
                </div>

                <div className="space-y-1.5">
                  {stateMunicipalitiesList.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onMouseEnter={() => onHoverCityKey(m.key)}
                      onMouseLeave={() => onHoverCityKey(null)}
                      onClick={() => onSelectCity(m.cityName, m.cityIbgeId)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer ${
                        hoveredCityKey === m.key
                          ? "bg-blue-100/70 dark:bg-blue-900/60 border-blue-400 dark:border-blue-500 text-slate-950 dark:text-white font-bold"
                          : m.companiesCount > 0 || m.establishmentsCount > 0
                          ? "bg-blue-50/50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 hover:border-blue-400 text-slate-900 dark:text-slate-100 font-semibold"
                          : "bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <span className="truncate">{m.cityName}</span>
                      <span className="flex items-center gap-2 shrink-0 font-mono text-xs font-bold tabular-nums">
                        <span
                          className={
                            m.companiesCount > 0 || m.establishmentsCount > 0
                              ? "text-blue-700 dark:text-sky-400"
                              : "text-slate-400 dark:text-slate-500"
                          }
                        >
                          {m.companiesCount > 0 ? m.companiesCount : m.establishmentsCount}
                        </span>
                        {m.avgRating > 0 && (
                          <span className={`${getRatingChipColor(m.avgRating)} font-extrabold`}>
                            ★ {m.avgRating.toFixed(1)}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                  {stateMunicipalitiesList.length === 0 && (
                    <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                      Nenhum município encontrado para "{searchTerm}".
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {companiesInSelectedUf.map((comp) => (
                  <button
                    key={comp.id}
                    type="button"
                    onClick={() => onSelectCompanyFromUf(comp)}
                    className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 hover:bg-blue-50/60 dark:hover:bg-blue-950/40 hover:border-blue-300 dark:hover:border-blue-700 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-display font-bold text-slate-900 dark:text-slate-100 truncate">
                        {comp.name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {comp.cityName} · {comp.segment} ·{" "}
                        {comp.ratingsCount > 0
                          ? `${comp.ratingsCount} avaliação(ões)`
                          : comp.externalBenchmarks && comp.externalBenchmarks.length > 0
                          ? `${comp.externalBenchmarks.length} portal(is) externo(s)`
                          : "Base documental"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 font-mono font-bold text-sm text-slate-900 dark:text-slate-100 tabular-nums">
                      {(() => {
                        const ds = getCompanyDisplayScore(comp);
                        return (
                          <>
                            <Star
                              className={`w-4 h-4 ${
                                ds.sourceType === "external"
                                  ? "fill-blue-500 text-blue-600 dark:text-sky-400"
                                  : ds.sourceType === "none"
                                  ? "text-slate-300 dark:text-slate-600"
                                  : "fill-amber-400 text-amber-500"
                              }`}
                            />
                            <span>
                              {ds.score !== null
                                ? `${ds.score.toFixed(1)}${ds.sourceType === "external" ? "*" : ""}`
                                : "S/N"}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
