import React, { useMemo, useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  ExternalLink,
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
} from "lucide-react";
import type {
  Company,
  Establishment,
  NationalDirectoryDataset,
  UFState,
} from "../types";
import { SEO } from "../components/SEO";
import { NotFoundPage } from "./NotFoundPage";
import {
  getEstablishmentCategoryMeta,
  resolveBrandBySlugOrId,
} from "../lib/directorySearch";
import {
  getOperationalStatusLabel,
  getRelationshipTypeLabel,
  getVerificationStatusLabel,
} from "../data/economicTaxonomy";
import { getStateMeta } from "../data/brazilLocations";
import { normalizeLocationName, safeExternalUrl } from "../lib/companyMetrics";

interface BrandProfilePageProps {
  dataset: NationalDirectoryDataset;
  isLoading?: boolean;
}

const BRAND_STATUS_LABELS: Record<string, string> = {
  ativa: "Marca própria ativa",
  licenciada: "Licenciada / operação comercial",
  descontinuada: "Descontinuada",
  pendente_verificacao: "Vínculo em verificação",
};

export const BrandProfilePage: React.FC<BrandProfilePageProps> = ({
  dataset,
  isLoading = false,
}) => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const [logoFailed, setLogoFailed] = useState(false);
  const [unitQuery, setUnitQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<UFState | "">("");
  const [ownershipFilter, setOwnershipFilter] = useState<"all" | "propria" | "terceiros">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "historical_pending">("all");

  const brand = useMemo(
    () => (slug ? resolveBrandBySlugOrId(dataset.brands, slug) : undefined),
    [dataset.brands, slug]
  );

  useEffect(() => {
    setLogoFailed(false);
    setUnitQuery("");
    setStateFilter("");
    setOwnershipFilter("all");
    setStatusFilter("all");
  }, [brand?.id]);

  const group = useMemo(() => {
    if (!brand?.businessGroupId) return undefined;
    return dataset.groups.find((g) => g.id === brand.businessGroupId);
  }, [dataset.groups, brand]);

  const ownerCompany = useMemo(() => {
    if (!brand?.ownerCompanyId) return undefined;
    return dataset.companies.find((c) => c.id === brand.ownerCompanyId);
  }, [dataset.companies, brand]);

  const brandEstablishments = useMemo(() => {
    if (!brand) return [];
    return dataset.establishments.filter(
      (est) => est.brandIds.includes(brand.id) || est.primaryBrandId === brand.id
    );
  }, [dataset.establishments, brand]);

  const companyById = useMemo(
    () => new Map(dataset.companies.map((c) => [c.id, c])),
    [dataset.companies]
  );

  const operatingCompanies = useMemo(() => {
    if (!brand) return [];
    const map = new Map<string, Company>();
    if (ownerCompany) map.set(ownerCompany.id, ownerCompany);
    for (const cid of brand.operatingCompanyIds || []) {
      const c = companyById.get(cid);
      if (c) map.set(c.id, c);
    }
    for (const est of brandEstablishments) {
      const c = companyById.get(est.companyId);
      if (c) map.set(c.id, c);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [brand, ownerCompany, brandEstablishments, companyById]);

  const filteredEstablishments = useMemo(() => {
    const normQ = normalizeLocationName(unitQuery);
    return brandEstablishments.filter((est) => {
      if (stateFilter && est.state !== stateFilter) return false;
      if (ownershipFilter === "propria" && est.relationshipType !== "propria") return false;
      if (ownershipFilter === "terceiros" && est.relationshipType === "propria") return false;

      const isHistOrPend =
        est.operationalStatus === "encerrado" ||
        est.operationalStatus === "desativado" ||
        est.operationalStatus === "pendente_confirmacao" ||
        est.operationalStatus === "situacao_desconhecida" ||
        est.verificationStatus === "informacao_historica";

      if (statusFilter === "active" && isHistOrPend) return false;
      if (statusFilter === "historical_pending" && !isHistOrPend) return false;

      if (normQ) {
        const compName = companyById.get(est.companyId)?.name || "";
        const blob = normalizeLocationName(
          `${est.unitName} ${est.city} ${est.state} ${est.establishmentType} ${compName} ${est.economicTaxonomy.segment} ${est.economicTaxonomy.specialty || ""}`
        );
        if (!blob.includes(normQ)) return false;
      }
      return true;
    });
  }, [brandEstablishments, unitQuery, stateFilter, ownershipFilter, statusFilter, companyById]);

  const ownUnits = useMemo(
    () => filteredEstablishments.filter((est) => est.relationshipType === "propria"),
    [filteredEstablishments]
  );

  const partnerOrFranchiseUnits = useMemo(
    () => filteredEstablishments.filter((est) => est.relationshipType !== "propria"),
    [filteredEstablishments]
  );

  const totalOwnCount = useMemo(
    () =>
      brandEstablishments.filter(
        (e) => e.relationshipType === "propria" && e.operationalStatus === "ativo"
      ).length,
    [brandEstablishments]
  );

  const totalPartnerCount = useMemo(
    () =>
      brandEstablishments.filter(
        (e) => e.relationshipType !== "propria" && e.operationalStatus === "ativo"
      ).length,
    [brandEstablishments]
  );

  const footprintStats = useMemo(() => {
    const states = new Set<UFState>();
    const municipalities = new Set<string>();
    for (const est of brandEstablishments) {
      if (est.operationalStatus === "encerrado" || est.operationalStatus === "desativado") continue;
      states.add(est.state);
      municipalities.add(`${normalizeLocationName(est.city)}::${est.state}`);
    }
    return {
      states: Array.from(states).sort((a, b) => a.localeCompare(b, "pt-BR")),
      municipalitiesCount: municipalities.size,
    };
  }, [brandEstablishments]);

  const availableStates = useMemo(
    () =>
      Array.from(new Set(brandEstablishments.map((e) => e.state))).sort((a, b) =>
        a.localeCompare(b, "pt-BR")
      ),
    [brandEstablishments]
  );

  const brandSources = useMemo(() => {
    if (!brand) return [];
    const ids = new Set<string>(brand.sourceIds || []);
    for (const est of brandEstablishments) {
      (est.sourceIds || []).forEach((sid) => ids.add(sid));
    }
    return dataset.sources.filter((s) => ids.has(s.id));
  }, [brand, brandEstablishments, dataset.sources]);

  const brandHistory = useMemo(() => {
    if (!brand) return [];
    const estIds = new Set(brandEstablishments.map((e) => e.id));
    return dataset.history.filter(
      (h) =>
        (h.entityType === "brand" && h.entityId === brand.id) ||
        (h.entityType === "establishment" && estIds.has(h.entityId))
    );
  }, [brand, brandEstablishments, dataset.history]);

  if (isLoading && !brand) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!brand) {
    return <NotFoundPage />;
  }

  const websiteHref = safeExternalUrl(brand.officialWebsite || group?.officialWebsite || undefined);
  const logoSrc = brand.logoUrl || (!brand.logoPending && group?.officialLogoUrl ? group.officialLogoUrl : null);
  const showLogo = Boolean(logoSrc && !logoFailed && !brand.logoPending);

  const renderUnitCard = (est: Establishment) => {
    const catMeta = getEstablishmentCategoryMeta(est.categoryGroup);
    const comp = companyById.get(est.companyId);
    const isHistOrPend =
      est.operationalStatus !== "ativo" ||
      est.verificationStatus === "informacao_historica";

    return (
      <Link
        key={est.id}
        to={`/unidade/${est.slug || est.id}`}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-400 dark:hover:border-blue-600 transition-colors flex flex-col justify-between gap-3"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {est.establishmentType} · {catMeta.shortLabel}
            </span>
            <span
              className={`font-semibold ${
                isHistOrPend
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-emerald-700 dark:text-emerald-400"
              }`}
            >
              {getOperationalStatusLabel(est.operationalStatus)}
            </span>
          </div>

          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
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
            Operada por: <span className="font-semibold text-slate-700 dark:text-slate-200">{comp?.name || est.companyId}</span>
          </p>
        </div>

        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{getRelationshipTypeLabel(est.relationshipType)}</span>
          <span className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-400 shrink-0">
            <span>Abrir unidade</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </Link>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 text-slate-900 dark:text-slate-100">
      <SEO
        title={`${brand.name} — Perfil da Marca e Unidades no Brasil | Empregômetro`}
        description={brand.description}
        canonicalUrl={
          typeof window !== "undefined" ? `${window.location.origin}/marca/${brand.slug || brand.id}` : undefined
        }
      />

      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          {group ? (
            <Link
              to={`/grupo/${group.slug}`}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Grupo {group.tradeName}</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => navigate("/empresas")}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Diretório de Empresas</span>
            </button>
          )}
          <span aria-hidden="true">/</span>
          <span>Marcas Comerciais</span>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 dark:text-slate-100">{brand.name}</span>
        </div>

        <Link
          to={`/explorar?marca=${encodeURIComponent(brand.id)}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
        >
          <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Explorar no mapa nacional</span>
        </Link>
      </div>

      {/* Brand Identity Header */}
      <header className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            {showLogo && logoSrc ? (
              <div className="w-20 h-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white p-2.5 flex items-center justify-center shrink-0">
                <img
                  src={logoSrc}
                  alt={`Logotipo oficial ${brand.name}`}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-full object-contain"
                  onError={() => setLogoFailed(true)}
                />
              </div>
            ) : (
              <div
                aria-label={`Identificação neutra da marca ${brand.name}`}
                className="w-20 h-20 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 flex flex-col items-center justify-center shrink-0 px-2 text-center"
              >
                <span className="text-xl font-black tracking-tight">
                  {brand.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                  Logo pendente
                </span>
              </div>
            )}

            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <span className="text-blue-700 dark:text-blue-400 font-bold">
                  Marca Comercial
                </span>
                <span aria-hidden="true">·</span>
                <span>{BRAND_STATUS_LABELS[brand.status] || brand.status}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{getVerificationStatusLabel(brand.verificationStatus)}</span>
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
                {brand.name}
              </h1>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-3xl">
                {brand.description}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-slate-400" />
                  <span>Segmento: <strong className="text-slate-900 dark:text-slate-200">{brand.segment}</strong></span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-slate-400" />
                  <span>Países: {brand.operatingCountries.join(", ")}</span>
                </span>
                {websiteHref && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-bold hover:underline"
                    >
                      <span>Site oficial</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
              Unidades próprias ativas
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {totalOwnCount}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
              Franquias / parceiros ativos
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {totalPartnerCount}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
              Estados · Municípios
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {footprintStats.states.length} UF · {footprintStats.municipalitiesCount}
            </span>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
              Empresas operadoras (PJ)
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
              {operatingCompanies.length}
            </span>
          </div>
        </div>
      </header>

      {/* Ownership & Linked Corporations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-base font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Estrutura Societária e Operação</span>
          </h2>

          {group ? (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
                Grupo empresarial detentor / controlador
              </span>
              <Link
                to={`/grupo/${group.slug}`}
                className="text-sm font-black text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>{group.tradeName}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {group.officialName} · {group.originCountry}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grupo controlador direto ainda não vinculado neste cadastro.
            </p>
          )}

          {operatingCompanies.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
                Pessoas Jurídicas vinculadas ou operadoras ({operatingCompanies.length})
              </span>
              <ul className="space-y-2">
                {operatingCompanies.map((comp) => {
                  const isOwner = ownerCompany?.id === comp.id;
                  return (
                    <li key={comp.id}>
                      <Link
                        to={`/empresa/${comp.slug || comp.id}`}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {comp.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isOwner ? "Detentora principal" : "Operadora vinculada"} · {comp.cityName}/{comp.state}
                            {comp.cnpj ? ` · CNPJ ${comp.cnpj}` : ""}
                          </p>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-base font-black text-slate-900 dark:text-slate-50">
            Escopo Econômico e Linhas de Produto
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Setor econômico</span>
              <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {brand.economicTaxonomy?.sector || group?.economicSectors.join(", ") || "Não classificado"}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Segmento</span>
              <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {brand.economicTaxonomy?.segment || brand.segment}
              </p>
            </div>
            {brand.economicTaxonomy?.specialty && (
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">Especialidade</span>
                <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {brand.economicTaxonomy.specialty}
                </p>
              </div>
            )}
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Última conferência</span>
              <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                {brand.lastVerifiedAt}
              </p>
            </div>
          </div>

          {brand.productsOrServices && brand.productsOrServices.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block mb-1.5">
                Produtos, serviços e linhas associadas
              </span>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {brand.productsOrServices.join(" · ")}
              </p>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <span>
              Esta página separa explicitamente <strong>unidades próprias</strong> operadas pelo grupo/empresa detentora de <strong>franquias, revendedores e parceiros comerciais</strong> vinculados à marca.
            </span>
          </div>
        </div>
      </section>

      {/* Units Filter Bar & Partitioned Display (§3.3 & Teste 4) */}
      <section className="space-y-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Store className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Estabelecimentos que operam a marca {brand.name}</span>
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {filteredEstablishments.length} unidade(s) neste filtro ({brandEstablishments.length} total)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={unitQuery}
                onChange={(e) => setUnitQuery(e.target.value)}
                placeholder="Buscar cidade, unidade ou PJ..."
                aria-label="Buscar estabelecimentos desta marca"
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value as UFState | "")}
              aria-label="Filtrar por estado"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              <option value="">Todos os Estados ({availableStates.length})</option>
              {availableStates.map((uf) => (
                <option key={uf} value={uf}>
                  {getStateMeta(uf)?.name || uf} ({uf})
                </option>
              ))}
            </select>

            <select
              value={ownershipFilter}
              onChange={(e) => setOwnershipFilter(e.target.value as "all" | "propria" | "terceiros")}
              aria-label="Filtrar por tipo de vínculo"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              <option value="all">Vínculo: Todos (próprias e parceiros)</option>
              <option value="propria">Apenas unidades próprias</option>
              <option value="terceiros">Apenas franquias / revendedores / parceiros</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "historical_pending")}
              aria-label="Filtrar por situação operacional"
              className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              <option value="all">Situação: Todas</option>
              <option value="active">Apenas ativas confirmadas</option>
              <option value="historical_pending">Históricas ou pendentes</option>
            </select>
          </div>
        </div>

        {/* Own Units Partition */}
        {(ownershipFilter === "all" || ownershipFilter === "propria") && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Unidades próprias (grupo / empresa detentora)</span>
              </h3>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {ownUnits.length} unidade(s)
              </span>
            </div>

            {ownUnits.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ownUnits.map(renderUnitCard)}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-xs text-slate-600 dark:text-slate-400">
                Nenhuma unidade própria mapeada para esta marca com os filtros selecionados.
              </div>
            )}
          </div>
        )}

        {/* Franchises / Partners / Resellers Partition */}
        {(ownershipFilter === "all" || ownershipFilter === "terceiros") && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Store className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>Franquias, revendedores, distribuidores e parceiros</span>
              </h3>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {partnerOrFranchiseUnits.length} unidade(s)
              </span>
            </div>

            {partnerOrFranchiseUnits.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {partnerOrFranchiseUnits.map(renderUnitCard)}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-xs text-slate-600 dark:text-slate-400">
                Nenhuma franquia, revendedor ou unidade terceirizada vinculada a esta marca com os filtros atuais.
              </div>
            )}
          </div>
        )}
      </section>

      {/* Sources & History */}
      {(brandSources.length > 0 || brandHistory.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {brandSources.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="text-base font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Fontes Consultadas ({brandSources.length})</span>
              </h2>
              <ul className="space-y-2.5 text-xs">
                {brandSources.map((src) => {
                  const url = safeExternalUrl(src.url || undefined);
                  return (
                    <li
                      key={src.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">{src.name}</span>
                        <span className="text-slate-500 tabular-nums">{src.consultedAt}</span>
                      </div>
                      {src.confirmedSummary && (
                        <p className="text-slate-600 dark:text-slate-300">{src.confirmedSummary}</p>
                      )}
                      {url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          <span>Acessar fonte</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {brandHistory.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="text-base font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <History className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Histórico da Marca e Unidades ({brandHistory.length})</span>
              </h2>
              <ul className="space-y-2.5 text-xs">
                {brandHistory.map((ev) => (
                  <li
                    key={ev.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                        {ev.eventType}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {ev.eventDate || ev.recordedAt.slice(0, 10)}
                      </span>
                    </div>
                    {ev.notes && <p className="text-slate-700 dark:text-slate-300">{ev.notes}</p>}
                    {ev.sourceLabel && (
                      <p className="text-slate-500 dark:text-slate-400">Fonte: {ev.sourceLabel}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
