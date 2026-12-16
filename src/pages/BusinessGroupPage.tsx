import React, { useMemo, useState, useEffect } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Factory,
  FileSearch,
  Globe,
  History,
  Info,
  Layers,
  MapPin,
  Search,
  ShieldCheck,
  Store,
  Tag,
  Warehouse,
  Wrench,
} from "lucide-react";
import type { NationalDirectoryDataset, UFState } from "../types";
import { SEO } from "../components/SEO";
import { NotFoundPage } from "./NotFoundPage";
import { GroupFootprintMap } from "../components/directory/GroupFootprintMap";
import { computeGroupMetrics } from "../lib/directoryService";
import {
  getEstablishmentCategoryMeta,
  getLocationAccuracyLabel,
  resolveBusinessGroupBySlugOrId,
} from "../lib/directorySearch";
import {
  getOperationalStatusLabel,
  getRelationshipTypeLabel,
  getVerificationStatusLabel,
} from "../data/economicTaxonomy";
import { getStateMeta } from "../data/brazilLocations";
import { normalizeLocationName, safeExternalUrl } from "../lib/companyMetrics";

interface BusinessGroupPageProps {
  dataset: NationalDirectoryDataset;
  isLoading?: boolean;
}

type GroupTabId =
  | "visao_geral"
  | "unidades"
  | "mapa"
  | "empresas"
  | "marcas"
  | "segmentos"
  | "institucional"
  | "fontes_historico";

const BRAND_STATUS_LABEL: Record<string, string> = {
  ativa: "Marca própria ativa",
  licenciada: "Operação / licença comercial",
  descontinuada: "Descontinuada",
  pendente_verificacao: "Vínculo em verificação",
};

export const BusinessGroupPage: React.FC<BusinessGroupPageProps> = ({
  dataset,
  isLoading = false,
}) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [logoFailed, setLogoFailed] = useState(false);

  const [unitQuery, setUnitQuery] = useState("");
  const [unitStateFilter, setUnitStateFilter] = useState<UFState | "">("");
  const [unitCategoryFilter, setUnitCategoryFilter] = useState<string>("");
  const [unitRelationshipFilter, setUnitRelationshipFilter] = useState<string>("");
  const [unitBrandFilter, setUnitBrandFilter] = useState<string>("");
  const [unitStatusFilter, setUnitStatusFilter] = useState<"all" | "active" | "historical_pending">("all");

  const group = useMemo(
    () => (slug ? resolveBusinessGroupBySlugOrId(dataset.groups, slug) : undefined),
    [dataset.groups, slug]
  );

  useEffect(() => {
    setLogoFailed(false);
    setUnitQuery("");
    setUnitStateFilter("");
    setUnitCategoryFilter("");
    setUnitRelationshipFilter("");
    setUnitBrandFilter("");
    setUnitStatusFilter("all");
  }, [group?.id]);

  const groupCompanies = useMemo(
    () => (group ? dataset.companies.filter((c) => c.businessGroupId === group.id) : []),
    [dataset.companies, group]
  );

  const companyIdSet = useMemo(() => new Set(groupCompanies.map((c) => c.id)), [groupCompanies]);
  const companyMap = useMemo(() => new Map(groupCompanies.map((c) => [c.id, c])), [groupCompanies]);

  const groupBrands = useMemo(
    () =>
      group
        ? dataset.brands.filter(
            (b) => b.businessGroupId === group.id || (b.ownerCompanyId && companyIdSet.has(b.ownerCompanyId))
          )
        : [],
    [dataset.brands, group, companyIdSet]
  );
  const brandMap = useMemo(() => new Map(groupBrands.map((b) => [b.id, b])), [groupBrands]);

  const groupEstablishments = useMemo(() => {
    if (!group) return [];
    const seen = new Map<string, (typeof dataset.establishments)[number]>();
    for (const est of dataset.establishments) {
      if (est.businessGroupId === group.id || companyIdSet.has(est.companyId)) {
        seen.set(est.id, est);
      }
    }
    return Array.from(seen.values());
  }, [dataset.establishments, group, companyIdSet]);

  const estIdSet = useMemo(() => new Set(groupEstablishments.map((e) => e.id)), [groupEstablishments]);

  const groupActivities = useMemo(
    () => dataset.activities.filter((a) => estIdSet.has(a.establishmentId)),
    [dataset.activities, estIdSet]
  );

  const groupHistory = useMemo(() => {
    if (!group) return [];
    const brandIdSet = new Set(groupBrands.map((b) => b.id));
    return dataset.history.filter(
      (h) =>
        (h.entityType === "group" && h.entityId === group.id) ||
        (h.entityType === "company" && companyIdSet.has(h.entityId)) ||
        (h.entityType === "brand" && brandIdSet.has(h.entityId)) ||
        (h.entityType === "establishment" && estIdSet.has(h.entityId))
    );
  }, [dataset.history, group, groupBrands, companyIdSet, estIdSet]);

  const groupSources = useMemo(() => {
    if (!group) return [];
    const srcIds = new Set<string>(group.sourceIds || []);
    groupCompanies.forEach((c) => (c.sourceIds || []).forEach((id) => srcIds.add(id)));
    groupBrands.forEach((b) => (b.sourceIds || []).forEach((id) => srcIds.add(id)));
    groupEstablishments.forEach((e) => (e.sourceIds || []).forEach((id) => srcIds.add(id)));
    groupHistory.forEach((h) => {
      if (h.sourceId) srcIds.add(h.sourceId);
    });
    return dataset.sources.filter((s) => srcIds.has(s.id));
  }, [dataset.sources, group, groupCompanies, groupBrands, groupEstablishments, groupHistory]);

  const metrics = useMemo(
    () => (group ? computeGroupMetrics(group.id, dataset) : null),
    [group, dataset]
  );

  const hasGeocodedUnits = useMemo(
    () => groupEstablishments.some((e) => Boolean(e.coordinates)),
    [groupEstablishments]
  );

  const availableTabs = useMemo(() => {
    if (!group) return [];
    const tabs: Array<{ id: GroupTabId; label: string; count?: number }> = [
      { id: "visao_geral", label: "Visão geral" },
    ];
    if (groupEstablishments.length > 0) {
      tabs.push({ id: "unidades", label: "Unidades", count: groupEstablishments.length });
    }
    if (hasGeocodedUnits) {
      tabs.push({ id: "mapa", label: "Mapa" });
    }
    if (groupCompanies.length > 0) {
      tabs.push({ id: "empresas", label: "Empresas", count: groupCompanies.length });
    }
    if (groupBrands.length > 0) {
      tabs.push({ id: "marcas", label: "Marcas", count: groupBrands.length });
    }
    if (group.economicSectors.length > 0 || group.segments.length > 0 || groupActivities.length > 0) {
      tabs.push({ id: "segmentos", label: "Segmentos e atividades" });
    }
    tabs.push({ id: "institucional", label: "Informações institucionais" });
    if (groupSources.length > 0 || groupHistory.length > 0) {
      tabs.push({ id: "fontes_historico", label: "Fontes e histórico" });
    }
    return tabs;
  }, [
    group,
    groupEstablishments.length,
    hasGeocodedUnits,
    groupCompanies.length,
    groupBrands.length,
    groupActivities.length,
    groupSources.length,
    groupHistory.length,
  ]);

  const requestedTab = (searchParams.get("aba") || "visao_geral") as GroupTabId;
  const activeTab: GroupTabId = availableTabs.some((t) => t.id === requestedTab)
    ? requestedTab
    : "visao_geral";

  const handleTabChange = (tabId: GroupTabId) => {
    const next = new URLSearchParams(searchParams);
    if (tabId === "visao_geral") next.delete("aba");
    else next.set("aba", tabId);
    setSearchParams(next, { replace: true });
  };

  const filteredEstablishments = useMemo(() => {
    const q = normalizeLocationName(unitQuery);
    return groupEstablishments.filter((est) => {
      if (unitStateFilter && est.state !== unitStateFilter) return false;
      if (unitCategoryFilter && est.categoryGroup !== unitCategoryFilter) return false;
      if (unitRelationshipFilter && est.relationshipType !== unitRelationshipFilter) return false;
      if (unitBrandFilter && !est.brandIds.includes(unitBrandFilter)) return false;

      const isHistOrPend =
        est.operationalStatus === "encerrado" ||
        est.operationalStatus === "desativado" ||
        est.operationalStatus === "pendente_confirmacao" ||
        est.operationalStatus === "situacao_desconhecida" ||
        est.verificationStatus === "informacao_historica";

      if (unitStatusFilter === "active" && isHistOrPend) return false;
      if (unitStatusFilter === "historical_pending" && !isHistOrPend) return false;

      if (q) {
        const blob = normalizeLocationName(
          `${est.unitName} ${est.city} ${est.state} ${est.establishmentType} ${est.economicTaxonomy.segment} ${est.economicTaxonomy.specialty || ""}`
        );
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [
    groupEstablishments,
    unitQuery,
    unitStateFilter,
    unitCategoryFilter,
    unitRelationshipFilter,
    unitBrandFilter,
    unitStatusFilter,
  ]);

  const unitStatesOptions = useMemo(
    () =>
      Array.from(new Set(groupEstablishments.map((e) => e.state))).sort((a, b) =>
        a.localeCompare(b, "pt-BR")
      ),
    [groupEstablishments]
  );

  const statesFootprintSummary = useMemo(() => {
    const map = new Map<UFState, { uf: UFState; stateName: string; count: number; cities: Set<string> }>();
    for (const est of groupEstablishments) {
      const current = map.get(est.state) || {
        uf: est.state,
        stateName: getStateMeta(est.state)?.name || est.state,
        count: 0,
        cities: new Set<string>(),
      };
      current.count += 1;
      current.cities.add(est.city);
      map.set(est.state, current);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.stateName.localeCompare(b.stateName, "pt-BR"));
  }, [groupEstablishments]);

  if (isLoading && !group) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!group || !metrics) {
    return <NotFoundPage />;
  }

  const websiteHref = safeExternalUrl(group.officialWebsite || undefined);
  const hasRealLogo = Boolean(group.officialLogoUrl && !logoFailed && !group.logoPending);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 text-slate-900 dark:text-slate-100">
      <SEO
        title={`${group.tradeName} — Perfil Nacional do Grupo | Empregômetro`}
        description={group.institutionalDescription}
        canonicalUrl={
          typeof window !== "undefined" ? `${window.location.origin}/grupo/${group.slug}` : undefined
        }
      />

      {/* Breadcrumb & Back */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
          <button
            type="button"
            onClick={() => navigate("/empresas")}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Diretório de Empresas</span>
          </button>
          <span aria-hidden="true">/</span>
          <span>Grupos Empresariais</span>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 dark:text-slate-100">{group.tradeName}</span>
        </div>

        <Link
          to={`/explorar?grupo=${encodeURIComponent(group.id)}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
        >
          <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Explorar mapa nacional</span>
        </Link>
      </div>

      {/* §7.1 Main Institutional Group Header */}
      <header className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            {hasRealLogo && group.officialLogoUrl ? (
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white p-2.5 flex items-center justify-center shrink-0">
                <img
                  src={group.officialLogoUrl}
                  alt={`Logotipo oficial ${group.tradeName}`}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain"
                  onError={() => setLogoFailed(true)}
                />
              </div>
            ) : (
              <div
                aria-label={`Identificação neutra ${group.tradeName}`}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 flex flex-col items-center justify-center shrink-0 px-2 text-center"
              >
                <span className="text-2xl font-black tracking-tight">
                  {group.tradeName.slice(0, 2).toUpperCase()}
                </span>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                  Logo pendente
                </span>
              </div>
            )}

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold">
                <span className="text-blue-700 dark:text-blue-400 uppercase tracking-wider">
                  Grupo Empresarial
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{getVerificationStatusLabel(group.verificationStatus)}</span>
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-600 dark:text-slate-400">
                  Situação: {getOperationalStatusLabel(group.operationalStatus)}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-slate-50">
                {group.tradeName}
              </h1>

              {group.officialName !== group.tradeName && (
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Denominação institucional: {group.officialName}
                </p>
              )}

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
                {group.institutionalDescription}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <span>Origem: {group.originCountry}</span>
                </span>
                <span>
                  Setores:{" "}
                  <strong className="text-slate-900 dark:text-slate-200">
                    {group.economicSectors.join(", ")}
                  </strong>
                </span>
                {websiteHref && (
                  <a
                    href={websiteHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-bold hover:underline"
                  >
                    <span>Site institucional</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* §7.2 Computed Indicators Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Estabelecimentos ativos
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.totalConfirmedEstablishments}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Empresas (PJ)
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.totalCompanies}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Marcas vinculadas
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.totalBrands}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Fábricas / Produção
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.totalFactories}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Lojas · CDs · Adm/Téc
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.totalStores +
                metrics.totalDistributionCenters +
                metrics.totalAdministrativeUnits +
                metrics.totalTechnicalUnits}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block tabular-nums">
              {metrics.totalStores > 0
                ? `${metrics.totalOwnStores} próprias · ${metrics.totalFranchiseOrPartnerStores} franq.`
                : `${metrics.totalDistributionCenters} CD · ${
                    metrics.totalAdministrativeUnits + metrics.totalTechnicalUnits
                  } adm/téc`}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Estados · Municípios
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {metrics.statesWithPresence.length} UF · {metrics.municipalitiesCount}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
              {metrics.statesWithPresence.join(", ") || "—"}
            </span>
          </div>
        </div>

        {(metrics.historicalOrClosedCount > 0 || metrics.pendingConfirmationCount > 0) && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" />
            <span>
              Contagem separada de transparência: este grupo possui{" "}
              <strong className="tabular-nums">{metrics.historicalOrClosedCount}</strong> registro(s)
              histórico(s)/encerrado(s) e{" "}
              <strong className="tabular-nums">{metrics.pendingConfirmationCount}</strong> unidade(s)
              pendente(s) de confirmação, não somados aos estabelecimentos ativos confirmados.
            </span>
          </div>
        )}
      </header>

      {/* §7.4 Conditional Navigation Tabs */}
      <nav
        aria-label="Seções do grupo empresarial"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800"
      >
        {availableTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`px-3.5 py-2 rounded-t-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer border-b-2 ${
                isActive
                  ? "border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900"
                  : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span className="ml-1.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Tab Content */}
      {activeTab === "visao_geral" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="text-lg font-black text-slate-900 dark:text-slate-50">
                Visão Geral Institucional
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {group.institutionalDescription}
              </p>
              {group.historySummary && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Histórico resumido
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {group.historySummary}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Segmentos econômicos
                  </h3>
                  <ul className="space-y-1 text-slate-800 dark:text-slate-200">
                    {group.segments.map((seg) => (
                      <li key={seg} className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span>{seg}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {group.mainProductsOrServices && group.mainProductsOrServices.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Principais produtos e serviços
                    </h3>
                    <ul className="space-y-1 text-slate-800 dark:text-slate-200">
                      {group.mainProductsOrServices.map((prod) => (
                        <li key={prod} className="flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{prod}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>

            {/* Quick territorial presence */}
            {statesFootprintSummary.length > 0 && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-black text-slate-900 dark:text-slate-50">
                    Abrangência Geográfica no Brasil
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleTabChange("unidades")}
                    className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Ver todas as unidades
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {statesFootprintSummary.map((st) => (
                    <button
                      key={st.uf}
                      type="button"
                      onClick={() => {
                        setUnitStateFilter(st.uf);
                        handleTabChange("unidades");
                      }}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {st.stateName} ({st.uf})
                        </span>
                        <span className="text-xs font-extrabold text-blue-700 dark:text-blue-400 tabular-nums">
                          {st.count} {st.count === 1 ? "unidade" : "unidades"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 truncate">
                        {Array.from(st.cities).join(", ")}
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>

          <div className="lg:col-span-4 space-y-6">
            {/* Marcas vinculadas resumido */}
            {groupBrands.length > 0 && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-slate-900 dark:text-slate-50">
                    Marcas relacionadas
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleTabChange("marcas")}
                    className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Ver detalhes
                  </button>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {groupBrands.map((b) => (
                    <li key={b.id} className="py-2.5 first:pt-0 last:pb-0">
                      <Link
                        to={`/marca/${b.slug || b.id}`}
                        className="group flex items-center justify-between gap-2 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 truncate">
                            {b.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {BRAND_STATUS_LABEL[b.status] || b.status} · {b.segment}
                          </p>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Empresas relacionadas resumido */}
            {groupCompanies.length > 0 && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-slate-900 dark:text-slate-50">
                    Empresas e avaliações de trabalhadores
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleTabChange("empresas")}
                    className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Ver todas
                  </button>
                </div>
                <ul className="space-y-2">
                  {groupCompanies.map((c) => (
                    <li key={c.id}>
                      <Link
                        to={`/empresa/${c.slug || c.id}`}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {c.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {c.cityName}/{c.state} ·{" "}
                            {c.ratingsCount > 0 ? `${c.ratingsCount} avaliações` : "Dossiê corporativo"}
                          </p>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}

      {activeTab === "unidades" && (
        <section className="space-y-4">
          {/* Filters */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={unitQuery}
                  onChange={(e) => setUnitQuery(e.target.value)}
                  placeholder="Filtrar por município, nome da unidade ou atividade..."
                  aria-label="Filtrar unidades do grupo"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <select
                value={unitStateFilter}
                onChange={(e) => setUnitStateFilter(e.target.value as UFState | "")}
                aria-label="Estado da unidade"
                className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="">Todos os Estados ({unitStatesOptions.length})</option>
                {unitStatesOptions.map((uf) => (
                  <option key={uf} value={uf}>
                    {getStateMeta(uf)?.name || uf} ({uf})
                  </option>
                ))}
              </select>

              <select
                value={unitCategoryFilter}
                onChange={(e) => setUnitCategoryFilter(e.target.value)}
                aria-label="Tipo de estabelecimento"
                className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="">Todos os tipos</option>
                <option value="industrial">Fábricas / Industrial</option>
                <option value="comercial">Lojas / Comercial</option>
                <option value="logistica">Logística / CD</option>
                <option value="administrativo">Administrativo</option>
                <option value="tecnologia_pesquisa">Técnico / Pesquisa</option>
              </select>

              <select
                value={unitRelationshipFilter}
                onChange={(e) => setUnitRelationshipFilter(e.target.value)}
                aria-label="Vínculo da unidade"
                className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="">Vínculo: Todos</option>
                <option value="propria">Unidade própria</option>
                <option value="franquia">Franquia</option>
                <option value="parceiro_comercial">Parceiro / Operador</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {groupBrands.length > 0 && (
                  <select
                    value={unitBrandFilter}
                    onChange={(e) => setUnitBrandFilter(e.target.value)}
                    aria-label="Filtrar por marca"
                    className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <option value="">Todas as marcas</option>
                    {groupBrands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={unitStatusFilter}
                  onChange={(e) =>
                    setUnitStatusFilter(e.target.value as "all" | "active" | "historical_pending")
                  }
                  aria-label="Situação operacional"
                  className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <option value="all">Todas as situações</option>
                  <option value="active">Apenas ativas confirmadas</option>
                  <option value="historical_pending">Históricas ou pendentes</option>
                </select>
              </div>

              <span className="text-slate-600 dark:text-slate-400 font-semibold tabular-nums">
                {filteredEstablishments.length} unidade(s) exibida(s)
              </span>
            </div>
          </div>

          {/* Units Table / List */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredEstablishments.map((est) => {
              const meta = getEstablishmentCategoryMeta(est.categoryGroup);
              const comp = companyMap.get(est.companyId);
              const estBrands = est.brandIds
                .map((id) => brandMap.get(id)?.name)
                .filter(Boolean);
              const isHistOrPend =
                est.operationalStatus !== "ativo" ||
                est.verificationStatus === "informacao_historica";

              return (
                <Link
                  key={est.id}
                  to={`/unidade/${est.slug || est.id}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-400 dark:hover:border-blue-600 transition-colors flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${meta.badgeClass}`}>
                        {est.establishmentType}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          isHistOrPend
                            ? "text-amber-700 dark:text-amber-400"
                            : "text-emerald-700 dark:text-emerald-400"
                        }`}
                      >
                        {getOperationalStatusLabel(est.operationalStatus)}
                      </span>
                    </div>

                    <h3 className="text-base font-black text-slate-900 dark:text-slate-100 leading-snug">
                      {est.unitName}
                    </h3>

                    <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {est.city}, {est.state}
                        {est.address ? ` · ${est.address}` : " · Endereço detalhado em verificação"}
                      </span>
                    </p>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Atividade: {est.economicTaxonomy.specialty || est.economicTaxonomy.segment}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {getRelationshipTypeLabel(est.relationshipType)}
                      {comp ? ` · ${comp.name}` : ""}
                      {estBrands.length > 0 ? ` · Marcas: ${estBrands.join(", ")}` : ""}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-400 shrink-0">
                      <span>Abrir unidade</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {activeTab === "mapa" && hasGeocodedUnits && (
        <GroupFootprintMap
          groupTradeName={group.tradeName}
          establishments={groupEstablishments}
          brands={groupBrands}
        />
      )}

      {activeTab === "empresas" && groupCompanies.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {groupCompanies.map((comp) => {
            const linkedUnitsCount = groupEstablishments.filter((e) => e.companyId === comp.id).length;
            return (
              <div
                key={comp.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                      {comp.name}
                    </h3>
                    {comp.legalName && comp.legalName !== comp.name && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{comp.legalName}</p>
                    )}
                  </div>
                  <Link
                    to={`/empresa/${comp.slug || comp.id}`}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    Perfil e avaliações
                  </Link>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {comp.description}
                </p>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">CNPJ</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {comp.cnpj || "Não confirmado"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Sede / Referência</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {comp.cityName}/{comp.state}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Unidades vinculadas</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {linkedUnitsCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block">Avaliações registradas</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {comp.ratingsCount}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {activeTab === "marcas" && groupBrands.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groupBrands.map((brand) => {
            const unitsOfBrand = groupEstablishments.filter((e) => e.brandIds.includes(brand.id));
            const brandSite = safeExternalUrl(brand.officialWebsite || undefined);
            return (
              <div
                key={brand.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/marca/${brand.slug || brand.id}`}
                      className="text-base font-black text-slate-900 dark:text-slate-100 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                    >
                      {brand.name}
                    </Link>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                      {BRAND_STATUS_LABEL[brand.status] || brand.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                    {brand.segment}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {brand.description}
                  </p>
                  {brand.productsOrServices && brand.productsOrServices.length > 0 && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Produtos/serviços: {brand.productsOrServices.join(", ")}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/marca/${brand.slug || brand.id}`}
                      className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      <span>Abrir marca</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                    {unitsOfBrand.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUnitBrandFilter(brand.id);
                          handleTabChange("unidades");
                        }}
                        className="font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer tabular-nums"
                      >
                        {unitsOfBrand.length} unid. no grupo
                      </button>
                    )}
                  </div>
                  {brandSite && (
                    <a
                      href={brandSite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-semibold hover:underline"
                    >
                      <span>Site</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {activeTab === "segmentos" && (
        <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-lg font-black text-slate-900 dark:text-slate-50">
              Estrutura Econômica e Atividades por Unidade
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              A taxonomia em 4 níveis do Empregômetro separa setor, segmento, especialidade e produtos/serviços efetivos de cada site, evitando duplicar estabelecimentos multi-atividade.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1">
                <span className="text-[11px] font-bold uppercase text-slate-500">Nível 1 — Setores</span>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {group.economicSectors.join(" · ")}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1">
                <span className="text-[11px] font-bold uppercase text-slate-500">Nível 2 — Segmentos</span>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {group.segments.join(" · ")}
                </p>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1">
                <span className="text-[11px] font-bold uppercase text-slate-500">
                  Nível 4 — Produtos e Aplicações
                </span>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {(group.mainProductsOrServices || []).join(", ") || "Consoante unidade operacional"}
                </p>
              </div>
            </div>
          </div>

          {groupActivities.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-50">
                Atividades Operacionais Registradas ({groupActivities.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-4">Unidade</th>
                      <th className="py-2.5 pr-4">Papel</th>
                      <th className="py-2.5 pr-4">Atividade</th>
                      <th className="py-2.5 pr-4">Setor / Segmento</th>
                      <th className="py-2.5">CNAE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {groupActivities.map((act) => {
                      const est = groupEstablishments.find((e) => e.id === act.establishmentId);
                      return (
                        <tr key={act.id}>
                          <td className="py-3 pr-4 font-bold">
                            {est ? (
                              <Link
                                to={`/unidade/${est.slug || est.id}`}
                                className="text-blue-700 dark:text-blue-400 hover:underline"
                              >
                                {est.unitName}
                              </Link>
                            ) : (
                              act.establishmentId
                            )}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-slate-700 dark:text-slate-300">
                            {act.role === "principal" ? "Principal" : "Secundária"}
                          </td>
                          <td className="py-3 pr-4">
                            <p className="font-bold text-slate-900 dark:text-slate-100">
                              {act.activityName}
                            </p>
                            {act.operationalFunction && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {act.operationalFunction}
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                            {act.sector} · {act.segment}
                          </td>
                          <td className="py-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                            {act.cnaeCode || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === "institucional" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
          <div>
            <span className="text-xs font-bold uppercase text-slate-500 block">Nome oficial</span>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">{group.officialName}</p>
          </div>
          <div>
            <span className="text-xs font-bold uppercase text-slate-500 block">País de origem</span>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">{group.originCountry}</p>
          </div>
          <div>
            <span className="text-xs font-bold uppercase text-slate-500 block">Países com atuação</span>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {group.operatingCountries.join(", ")}
            </p>
          </div>
          {group.foundedDate && (
            <div>
              <span className="text-xs font-bold uppercase text-slate-500 block">Fundação / Marco inicial</span>
              <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                {group.foundedDate}
              </p>
            </div>
          )}
          <div>
            <span className="text-xs font-bold uppercase text-slate-500 block">Status de verificação</span>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {getVerificationStatusLabel(group.verificationStatus)}
            </p>
          </div>
          <div>
            <span className="text-xs font-bold uppercase text-slate-500 block">Última conferência</span>
            <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
              {group.lastVerifiedAt}
            </p>
          </div>
        </section>
      )}

      {activeTab === "fontes_historico" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {groupSources.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <FileSearch className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>Fontes Documentais Consultadas</span>
              </h2>
              <div className="space-y-3">
                {groupSources.map((src) => {
                  const url = safeExternalUrl(src.url || undefined);
                  return (
                    <div
                      key={src.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-sm text-slate-900 dark:text-slate-100">
                          {src.name}
                        </span>
                        <span className="text-slate-500 tabular-nums">{src.consultedAt}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        {src.confirmedSummary}
                      </p>
                      {src.partialNotes && (
                        <p className="text-amber-800 dark:text-amber-300">
                          <strong>Parcial:</strong> {src.partialNotes}
                        </p>
                      )}
                      {src.pendingNotes && (
                        <p className="text-slate-500 dark:text-slate-400">
                          <strong>Pendente:</strong> {src.pendingNotes}
                        </p>
                      )}
                      {url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-bold hover:underline pt-1"
                        >
                          <span>Acessar fonte</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {groupHistory.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <History className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>Histórico de Alterações e Reestruturações</span>
              </h2>
              <div className="space-y-3">
                {groupHistory.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                        {ev.eventType}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {ev.eventDate || ev.recordedAt.slice(0, 10)}
                      </span>
                    </div>
                    {ev.notes && (
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        {ev.notes}
                      </p>
                    )}
                    {(ev.previousValue || ev.newValue) && (
                      <p className="text-slate-500 dark:text-slate-400">
                        {ev.previousValue ? `Anterior: ${ev.previousValue}` : ""}
                        {ev.previousValue && ev.newValue ? " → " : ""}
                        {ev.newValue ? `Atual: ${ev.newValue}` : ""}
                      </p>
                    )}
                    {ev.sourceLabel && (
                      <p className="text-slate-500 dark:text-slate-400">Fonte: {ev.sourceLabel}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
