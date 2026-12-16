import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Company,
  NationalDirectoryDataset,
  Review,
  ReviewReply,
  PlatformStats,
  SearchFilters,
} from "../types";
import { CompanyCard } from "../components/CompanyCard";
import { ReviewCard } from "../components/ReviewCard";
import { ReviewShowcaseCarousel, buildShowcaseSequence } from "../components/ReviewShowcaseCarousel";
import { BrazilMapExplorer } from "../components/BrazilMapExplorer";
import { useAuth } from "../context/AuthContext";
import { Logo } from "../components/Logo";
import { SEO } from "../components/SEO";
import { AdSenseBanner } from "../components/AdSenseBanner";
import { useUserVotes } from "../hooks/useUserVotes";
import type { ContributorIndex } from "../lib/contributorBadges";
import { resolveCompanyBadgeColor, getCompanyDisplayScore } from "../lib/companyMetrics";
import {
  findNearestCompanies,
  formatDistanceKm,
  type GeoPosition,
} from "../lib/geolocation";
import {
  PlusCircle,
  ArrowRight,
  Lock,
  Banknote,
  MessageSquare,
  GitCompare,
  LocateFixed,
  MapPin,
  Loader2,
  AlertCircle,
  Star,
} from "lucide-react";

interface HomePageProps {
  companies: Company[];
  directoryDataset?: NationalDirectoryDataset;
  reviews: Review[];
  repliesByReviewId?: Map<string, ReviewReply[]>;
  contributorIndex?: ContributorIndex;
  stats: PlatformStats;
  companySlugMap?: Map<string, string>;
  onSelectCompany: (companyId: string) => void;
  onOpenNewReview: (
    companyId?: string,
    initialTab?: "review" | "salary" | "interview"
  ) => void;
  onNavigateToSearch: (filter?: Partial<SearchFilters>) => void;
  onOpenReportModal: (review: Review) => void;
  onOpenNewCompanyModal?: () => void;
  onReplyAdded?: (reply: ReviewReply) => void;
  onReplyDeleted?: (replyId: string) => void;
  onReviewUpdated?: (updated: Review) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  companies,
  directoryDataset,
  reviews,
  repliesByReviewId,
  contributorIndex,
  stats,
  companySlugMap,
  onSelectCompany,
  onOpenNewReview,
  onNavigateToSearch,
  onOpenReportModal,
  onOpenNewCompanyModal,
  onReplyAdded,
  onReplyDeleted,
  onReviewUpdated,
}) => {
  const { currentUser } = useAuth();

  const publicApprovedCompanies = useMemo(
    () => companies.filter((c) => !c.status || c.status === "approved"),
    [companies]
  );

  const mostSearchedCompanies = useMemo(
    () =>
      publicApprovedCompanies
        .filter((c) => c.mostSearched || c.ratingsCount > 250)
        .slice(0, 3),
    [publicApprovedCompanies]
  );

  const topRatedCompanies = useMemo(
    () =>
      [...publicApprovedCompanies]
        .sort((a, b) => {
          const diff =
            (getCompanyDisplayScore(b).score ?? -1) -
            (getCompanyDisplayScore(a).score ?? -1);
          return diff !== 0 ? diff : b.ratingsCount - a.ratingsCount;
        })
        .slice(0, 3),
    [publicApprovedCompanies]
  );

  const companiesById = useMemo(
    () => new Map(publicApprovedCompanies.map((c) => [c.id, c])),
    [publicApprovedCompanies]
  );

  const showcaseSequence = useMemo(() => buildShowcaseSequence(reviews, 6), [reviews]);

  const recentReviews = useMemo(
    () =>
      reviews
        .filter((r) => r.status === "approved" && !r.isSimulated && !r.excludedFromMetrics)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 3),
    [reviews]
  );

  // Evita exibir o mesmo relato único em duplicidade logo abaixo da vitrine
  const nonDuplicatedRecentReviews = useMemo(() => {
    if (recentReviews.length <= 1 && showcaseSequence.length === 1) {
      return [];
    }
    return recentReviews;
  }, [recentReviews, showcaseSequence]);

  const recentReviewIds = useMemo(
    () => Array.from(new Set([...showcaseSequence, ...nonDuplicatedRecentReviews].map((r) => r.id))),
    [showcaseSequence, nonDuplicatedRecentReviews]
  );
  const { votes: userReviewVotes } = useUserVotes("reviews", recentReviewIds, currentUser?.id);

  // Browser Geolocation Discovery State
  const [geoStatus, setGeoStatus] = useState<"idle" | "locating" | "ready" | "error">("idle");
  const [userPosition, setUserPosition] = useState<GeoPosition | null>(null);
  const [geoRadiusKm, setGeoRadiusKm] = useState<number>(25);
  const [geoErrorMessage, setGeoErrorMessage] = useState<string>("");

  const nearbyMatches = useMemo(() => {
    if (!userPosition) return [];
    return findNearestCompanies(publicApprovedCompanies, userPosition, {
      radiusKm: geoRadiusKm > 0 ? geoRadiusKm : null,
      limit: 6,
    });
  }, [publicApprovedCompanies, userPosition, geoRadiusKm]);

  const handleRequestGeolocation = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoStatus("error");
      setGeoErrorMessage(
        "Seu navegador não oferece suporte à API de geolocalização. Utilize o filtro por estado ou cidade."
      );
      return;
    }

    setGeoStatus("locating");
    setGeoErrorMessage("");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserPosition({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        });
        setGeoStatus("ready");
      },
      (err) => {
        setGeoStatus("error");
        if (err.code === 1) {
          setGeoErrorMessage(
            "Permissão de localização recusada no navegador. Você pode autorizar o acesso nas configurações do site ou buscar manualmente por cidade."
          );
        } else if (err.code === 3) {
          setGeoErrorMessage(
            "Tempo limite excedido ao obter sua localização. Tente novamente ou use o filtro de cidade."
          );
        } else {
          setGeoErrorMessage(
            "Não foi possível determinar sua localização atual neste dispositivo."
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  };

  return (
    <div className="space-y-12 sm:space-y-16 pb-20 text-slate-900 dark:text-slate-100">
      <SEO
        title="Empregômetro — Transparência do Mercado de Trabalho no Brasil"
        description="Descubra a realidade das empresas nos 26 estados e DF através de avaliações anônimas de trabalhadores. Compare salários CLT/PJ, ambiente e liderança."
      />

      {/* Brand Hero */}
      <section className="pt-8 pb-8 sm:pt-10 sm:pb-10 bg-gradient-to-b from-white via-slate-50/70 to-slate-50 dark:from-slate-900 dark:via-slate-950/80 dark:to-slate-950">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3 text-center flex flex-col items-center">
          <div className="flex justify-center items-center">
            <Logo className="h-14 sm:h-16 md:h-20 w-auto mx-auto" idPrefix="hero" />
          </div>
          <h1 className="font-display text-2xl sm:text-4xl lg:text-[42px] font-black tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
            Conheça a realidade das empresas antes de aceitar uma proposta.
          </h1>
          <p className="text-base sm:text-lg font-normal text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl mx-auto">
            Avaliações anônimas sobre salários, cultura e gestão em todo o Brasil, sem vínculo ou interferência corporativa.
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-semibold flex items-center justify-center gap-1.5 pt-1">
            <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Relatos 100% anônimos protegidos pela LGPD.</span>
          </p>
        </div>
      </section>

      {/* Interactive Brazil Map */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-4 sm:-mt-5">
        <BrazilMapExplorer
          companies={publicApprovedCompanies}
          directoryDataset={directoryDataset}
          onNavigateToSearch={onNavigateToSearch}
          onOpenNewReview={(companyId) => onOpenNewReview(companyId, "review")}
          onOpenNewCompanyModal={onOpenNewCompanyModal}
        />
      </section>

      {/* Platform Statistics */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-1">
            <span className="font-mono font-bold text-3xl sm:text-4xl text-blue-700 dark:text-blue-400 block tabular-nums">
              {stats.totalCompanies.toLocaleString("pt-BR")}
            </span>
            <p className="font-display text-sm text-slate-800 dark:text-slate-100 font-bold">Empresas Mapeadas</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums">
              {stats.evaluatedCompanies.toLocaleString("pt-BR")} com avaliações aprovadas
            </p>
          </div>

          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-1">
            <span className="font-mono font-bold text-3xl sm:text-4xl text-emerald-700 dark:text-emerald-400 block tabular-nums">
              {stats.municipalitiesWithCompanies.toLocaleString("pt-BR")}
            </span>
            <p className="font-display text-sm text-slate-800 dark:text-slate-100 font-bold">Municípios com Registros</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums">
              Cobertura em {stats.totalMunicipalitiesBrazil.toLocaleString("pt-BR")} municípios IBGE
            </p>
          </div>

          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-1">
            <span className="font-mono font-bold text-3xl sm:text-4xl text-slate-900 dark:text-slate-50 block tabular-nums">
              {stats.totalReviews.toLocaleString("pt-BR")}
            </span>
            <p className="font-display text-sm text-slate-800 dark:text-slate-100 font-bold">Avaliações Reais</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Publicadas e auditadas</p>
          </div>

          <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center space-y-1">
            <span className="font-mono font-bold text-3xl sm:text-4xl text-amber-600 dark:text-amber-400 block tabular-nums">
              {stats.statesWithRecords} / {stats.totalStates}
            </span>
            <p className="font-display text-sm text-slate-800 dark:text-slate-100 font-bold">Estados com Registros</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Cobertura em todo o território nacional
            </p>
          </div>
        </div>
      </section>

      {/* Geolocation Discovery Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-black text-xl sm:text-2xl text-slate-900 dark:text-slate-50 tracking-tight flex items-center gap-2">
                <LocateFixed className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Empresas Próximas à Sua Localização</span>
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Use a geolocalização do navegador para localizar empregadores mapeados ao seu redor e comparar distância por bairro ou unidade.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1">
                {[
                  { value: 10, label: "10 km" },
                  { value: 25, label: "25 km" },
                  { value: 50, label: "50 km" },
                  { value: 0, label: "Todo Brasil" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setGeoRadiusKm(opt.value)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      geoRadiusKm === opt.value
                        ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleRequestGeolocation}
                disabled={geoStatus === "locating"}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {geoStatus === "locating" ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Localizando...</span>
                  </>
                ) : (
                  <>
                    <LocateFixed className="w-4 h-4" />
                    <span>
                      {geoStatus === "ready" ? "Atualizar Localização" : "Buscar Perto de Mim"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {geoStatus === "error" && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{geoErrorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateToSearch({ state: "SC", city: "Joinville" })}
                className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0 cursor-pointer"
              >
                Ver empresas em Joinville (SC)
              </button>
            </div>
          )}

          {geoStatus === "ready" && userPosition && (
            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Coordenadas detectadas ({userPosition.lat.toFixed(3)}, {userPosition.lng.toFixed(3)})
                    {geoRadiusKm > 0 ? ` · raio de até ${geoRadiusKm} km` : " · ordenação nacional por distância"}
                  </span>
                </span>
                <span className="tabular-nums font-bold text-slate-800 dark:text-slate-200">
                  {nearbyMatches.length} empregador(es) encontrado(s)
                </span>
              </div>

              {nearbyMatches.length === 0 ? (
                <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center space-y-2.5">
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Nenhuma empresa mapeada dentro de {geoRadiusKm} km do seu ponto atual.
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Amplie o raio para &ldquo;Todo Brasil&rdquo; para ordenar os empregadores pesquisados pela menor distância até você.
                  </p>
                  <button
                    type="button"
                    onClick={() => setGeoRadiusKm(0)}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
                  >
                    Ordenar Todo Brasil por Proximidade
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {nearbyMatches.map(({ company, distanceKm, coordinates }) => (
                    <Link
                      key={company.id}
                      to={`/empresa/${company.slug}`}
                      onClick={() => onSelectCompany(company.id)}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/30 dark:hover:bg-blue-950/30 transition-all flex items-start justify-between gap-3 group"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {company.logoUrl ? (
                          <img
                            src={company.logoUrl}
                            alt={company.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-contain bg-slate-50 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 shrink-0"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-lg ${resolveCompanyBadgeColor(
                              company.badgeBgColor
                            )} text-white font-black text-sm flex items-center justify-center shrink-0`}
                          >
                            {company.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 truncate">
                            {company.name}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                            {company.neighborhood ? `${company.neighborhood} · ` : ""}
                            {company.cityName}, {company.state}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] font-bold pt-0.5">
                            {(() => {
                              const ds = getCompanyDisplayScore(company);
                              if (ds.sourceType === "internal" && ds.score !== null) {
                                return (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 tabular-nums">
                                    <Star className="w-3 h-3 fill-current" />
                                    <span>
                                      {ds.score.toFixed(1)} ({company.ratingsCount})
                                    </span>
                                  </span>
                                );
                              }
                              if (ds.sourceType === "external" && ds.score !== null) {
                                return (
                                  <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 tabular-nums">
                                    <Star className="w-3 h-3 fill-current" />
                                    <span>
                                      {ds.score.toFixed(1)} (Média externa)
                                    </span>
                                  </span>
                                );
                              }
                              return <span className="text-slate-500 dark:text-slate-400">S/N · Base cadastral</span>;
                            })()}
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="text-slate-500 dark:text-slate-400 capitalize">
                              precisão {coordinates.precision}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 text-xs font-black tabular-nums shrink-0">
                        {formatDistanceKm(distanceKm)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Most Searched Companies */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <h2 className="font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-slate-50">
              Empresas Mais Pesquisadas
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300">
              Organizações com maior volume de buscas e relatos no país
            </p>
          </div>

          <button
            onClick={() => onNavigateToSearch()}
            className="text-base font-bold text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <span>Ver Lista Completa</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(mostSearchedCompanies.length > 0 ? mostSearchedCompanies : companies).slice(0, 3).map((comp) => (
            <CompanyCard key={comp.id} company={comp} onClick={onSelectCompany} />
          ))}
        </div>
      </section>

      {/* Top Rated Companies */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <h2 className="font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-slate-50">
              Empresas Mais Bem Avaliadas
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-300">
              Pontuações de destaque em remuneração, cultura e segurança
            </p>
          </div>

          <button
            onClick={() => onNavigateToSearch({ sortBy: "highest_rating" })}
            className="text-base font-bold text-blue-700 dark:text-blue-400 hover:underline flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <span>Ver Ranking</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {topRatedCompanies.slice(0, 3).map((comp) => (
            <CompanyCard key={comp.id} company={comp} onClick={onSelectCompany} />
          ))}
        </div>
      </section>

      {/* Cross-Platform Intelligence Tools (replaces redundant state card grid already in BrazilMapExplorer) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-4">
          <h2 className="font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-slate-50">
            Ferramentas para sua Decisão de Carreira
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300">
            Cruze faixas salariais, processos seletivos e indicadores lado a lado
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Link
            to="/salarios"
            className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all group flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                <Banknote className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-lg text-slate-900 dark:text-slate-50 group-hover:text-blue-700 dark:group-hover:text-blue-400">
                Salários CLT vs PJ e Simulador
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Consulte medianas por cargo, senioridade e estado, além da calculadora líquida CLT vs PJ 2026.
              </p>
            </div>
            <span className="text-sm font-bold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1.5">
              <span>Explorar salários</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>

          <Link
            to="/comparar"
            className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all group flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                <GitCompare className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-lg text-slate-900 dark:text-slate-50 group-hover:text-blue-700 dark:group-hover:text-blue-400">
                Comparador Lado a Lado
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Compare 2 empresas nos 6 pilares de trabalho, radar visual, sentimento e salários por cargo.
              </p>
            </div>
            <span className="text-sm font-bold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1.5">
              <span>Comparar empresas</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>

          <Link
            to="/entrevistas"
            className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md transition-all group flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-lg text-slate-900 dark:text-slate-50 group-hover:text-blue-700 dark:group-hover:text-blue-400">
                Entrevistas e Etapas Reais
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Veja duração média, perguntas frequentes, dificuldade e taxa de oferta relatada por candidatos.
              </p>
            </div>
            <span className="text-sm font-bold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1.5">
              <span>Ver processos seletivos</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
        </div>
      </section>

      {/* Env-gated AdSense Banner (renders null until configured) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <AdSenseBanner
          slotId={import.meta.env.VITE_ADSENSE_SLOT_HOME}
          format="horizontal"
        />
      </div>

      {/* Latest Reviews & Rotating Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-4">
          <h2 className="font-black text-2xl sm:text-3xl tracking-tight text-slate-900 dark:text-slate-50">
            Últimas Avaliações Publicadas
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-300">
            Depoimentos recentes e relatos em rotação compartilhados por trabalhadores brasileiros
          </p>
        </div>

        <ReviewShowcaseCarousel
          reviews={reviews}
          title="Vitrine de Relatos em Rotação"
          subtitle="Sequência equilibrada com alternância automática entre avaliações regulares e destaques VIP."
          showCompanyHeader
          companiesById={companiesById}
          onSelectCompany={onSelectCompany}
          userVotes={userReviewVotes}
          onOpenReportModal={onOpenReportModal}
          repliesByReviewId={repliesByReviewId}
          getAuthorStats={contributorIndex ? (rev) => contributorIndex.getForReview(rev) : undefined}
          getReplyStats={contributorIndex ? (rpl) => contributorIndex.getForReply(rpl) : undefined}
          onReplyAdded={onReplyAdded}
          onReplyDeleted={onReplyDeleted}
          onReviewUpdated={onReviewUpdated}
        />

        {nonDuplicatedRecentReviews.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Leitura Direta · Registros Recentes
            </h3>
            <div className="space-y-5">
              {nonDuplicatedRecentReviews.map((rev) => (
                <ReviewCard
                  key={rev.id}
                  review={rev}
                  companySlug={companySlugMap?.get(rev.companyId)}
                  initialUserVote={userReviewVotes[rev.id] || null}
                  onOpenReportModal={onOpenReportModal}
                  replies={repliesByReviewId?.get(rev.id)}
                  authorStats={contributorIndex ? contributorIndex.getForReview(rev) : null}
                  getReplyStats={contributorIndex ? (rpl) => contributorIndex.getForReply(rpl) : undefined}
                  onReplyAdded={onReplyAdded}
                  onReplyDeleted={onReplyDeleted}
                  onReviewUpdated={onReviewUpdated}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Call To Action */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 md:p-12 rounded-2xl bg-slate-900 dark:bg-slate-900/90 border border-transparent dark:border-slate-800 text-white flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 text-center md:text-left">
            <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Já trabalhou em alguma empresa brasileira?
            </h3>
            <p className="text-base text-slate-300 max-w-xl leading-relaxed">
              Compartilhe sua experiência real com total sigilo e ajude outros profissionais a escolher melhor.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
            {onOpenNewCompanyModal && (
              <button
                onClick={onOpenNewCompanyModal}
                className="px-5 h-12 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/25 transition-colors cursor-pointer"
              >
                Cadastrar Empresa
              </button>
            )}
            <button
              onClick={() => onOpenNewReview()}
              className="px-6 h-12 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <PlusCircle className="w-5 h-5" />
              <span>Avaliar Minha Empresa</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
