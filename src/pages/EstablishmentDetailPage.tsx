import React, { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Factory,
  FileSearch,
  History,
  ImageOff,
  Layers,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
  Warehouse,
} from "lucide-react";
import type { NationalDirectoryDataset } from "../types";
import { SEO } from "../components/SEO";
import { NotFoundPage } from "./NotFoundPage";
import { GroupUnitsSwitcher } from "../components/directory/GroupUnitsSwitcher";
import {
  getEstablishmentCategoryMeta,
  getLocationAccuracyLabel,
  resolveEstablishmentBySlugOrId,
} from "../lib/directorySearch";
import {
  getOperationalStatusLabel,
  getRelationshipTypeLabel,
  getVerificationStatusLabel,
} from "../data/economicTaxonomy";
import { safeExternalUrl } from "../lib/companyMetrics";

interface EstablishmentDetailPageProps {
  dataset: NationalDirectoryDataset;
  isLoading?: boolean;
}

const PENDING_FIELD_LABELS: Record<string, string> = {
  address: "Endereço completo",
  postalCode: "CEP",
  coordinates: "Coordenadas exatas",
  unidade_exact_coordinates: "Coordenadas exatas da planta",
  cnpj: "CNPJ específico da filial",
  operationalStatus: "Situação operacional atualizada",
};

export const EstablishmentDetailPage: React.FC<EstablishmentDetailPageProps> = ({
  dataset,
  isLoading = false,
}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const establishment = useMemo(
    () => (id ? resolveEstablishmentBySlugOrId(dataset.establishments, id) : undefined),
    [dataset.establishments, id]
  );

  const company = useMemo(
    () =>
      establishment
        ? dataset.companies.find((c) => c.id === establishment.companyId)
        : undefined,
    [dataset.companies, establishment]
  );

  const group = useMemo(() => {
    if (!establishment) return undefined;
    const gId = establishment.businessGroupId || company?.businessGroupId;
    return gId ? dataset.groups.find((g) => g.id === gId) : undefined;
  }, [dataset.groups, establishment, company]);

  const groupCompanies = useMemo(
    () => (group ? dataset.companies.filter((c) => c.businessGroupId === group.id) : []),
    [dataset.companies, group]
  );

  const groupCompanyIds = useMemo(
    () => new Set(groupCompanies.map((c) => c.id)),
    [groupCompanies]
  );

  const siblingEstablishments = useMemo(() => {
    if (!establishment) return [];
    if (group) {
      return dataset.establishments.filter(
        (e) => e.businessGroupId === group.id || groupCompanyIds.has(e.companyId)
      );
    }
    return dataset.establishments.filter((e) => e.companyId === establishment.companyId);
  }, [dataset.establishments, establishment, group, groupCompanyIds]);

  const groupBrands = useMemo(() => {
    if (!group) return [];
    return dataset.brands.filter(
      (b) => b.businessGroupId === group.id || (b.ownerCompanyId && groupCompanyIds.has(b.ownerCompanyId))
    );
  }, [dataset.brands, group, groupCompanyIds]);

  const linkedBrands = useMemo(() => {
    if (!establishment) return [];
    return dataset.brands.filter((b) => establishment.brandIds.includes(b.id));
  }, [dataset.brands, establishment]);

  const unitActivities = useMemo(() => {
    if (!establishment) return [];
    const list = dataset.activities.filter((a) => a.establishmentId === establishment.id);
    return [...list].sort((a, b) => (a.role === "principal" ? -1 : b.role === "principal" ? 1 : 0));
  }, [dataset.activities, establishment]);

  const unitHistory = useMemo(
    () =>
      establishment
        ? dataset.history.filter(
            (h) => h.entityType === "establishment" && h.entityId === establishment.id
          )
        : [],
    [dataset.history, establishment]
  );

  const unitSources = useMemo(() => {
    if (!establishment) return [];
    const ids = new Set(establishment.sourceIds || []);
    return dataset.sources.filter((s) => ids.has(s.id));
  }, [dataset.sources, establishment]);

  if (isLoading && !establishment) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!establishment) {
    return <NotFoundPage />;
  }

  const catMeta = getEstablishmentCategoryMeta(establishment.categoryGroup);
  const principalActivities = unitActivities.filter((a) => a.role === "principal");
  const secondaryActivities = unitActivities.filter((a) => a.role === "secundaria");
  const officialSite = safeExternalUrl(establishment.officialUrl || company?.websiteUrl || undefined);
  const externalMapHref =
    establishment.coordinates && establishment.locationAccuracy !== "pendente"
      ? `https://www.openstreetmap.org/?mlat=${establishment.coordinates.lat}&mlon=${establishment.coordinates.lng}#map=${
          establishment.locationAccuracy === "exata" ? 16 : 12
        }/${establishment.coordinates.lat}/${establishment.coordinates.lng}`
      : null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-20 lg:pb-10 space-y-6 text-slate-900 dark:text-slate-100">
      <SEO
        title={`${establishment.unitName} (${establishment.city}/${establishment.state}) | Empregômetro`}
        description={`${establishment.establishmentType} em ${establishment.city} - ${establishment.state}. Atividade: ${
          establishment.economicTaxonomy.specialty || establishment.economicTaxonomy.segment
        }.`}
        canonicalUrl={
          typeof window !== "undefined"
            ? `${window.location.origin}/unidade/${establishment.slug || establishment.id}`
            : undefined
        }
      />

      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
          {group ? (
            <Link
              to={`/grupo/${group.slug}`}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar para {group.tradeName}</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
          )}
          <span aria-hidden="true">/</span>
          <span>
            {establishment.city} - {establishment.state}
          </span>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 dark:text-slate-100 truncate max-w-[260px]">
            {establishment.unitName}
          </span>
        </div>

        {company && (
          <Link
            to={`/empresa/${company.slug || company.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 transition-colors"
          >
            <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Avaliações e perfil de {company.name}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {/* Main Grid: Content + Switcher Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* §8.1 Unit Header */}
          <header className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className={`px-2.5 py-0.5 rounded border ${catMeta.badgeClass}`}>
                {establishment.establishmentType}
              </span>
              {establishment.secondaryTypes &&
                establishment.secondaryTypes.map((st) => (
                  <span
                    key={st}
                    className="px-2.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  >
                    {st}
                  </span>
                ))}
              <span className="px-2.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                {getRelationshipTypeLabel(establishment.relationshipType)}
              </span>
            </div>

            <div className="space-y-1">
              {group && (
                <Link
                  to={`/grupo/${group.slug}`}
                  className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400 hover:underline inline-block"
                >
                  {group.tradeName}
                </Link>
              )}
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-slate-50">
                {establishment.unitName}
              </h1>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  {establishment.city}, {establishment.state} — {establishment.country}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Empresa responsável</span>
                {company ? (
                  <Link
                    to={`/empresa/${company.slug || company.id}`}
                    className="font-bold text-blue-700 dark:text-blue-400 hover:underline mt-0.5 inline-block"
                  >
                    {company.name}
                  </Link>
                ) : (
                  <span className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 block">
                    {establishment.companyId}
                  </span>
                )}
              </div>

              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Situação operacional</span>
                <span
                  className={`font-bold mt-0.5 inline-block ${
                    establishment.operationalStatus === "ativo"
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-amber-700 dark:text-amber-400"
                  }`}
                >
                  {getOperationalStatusLabel(establishment.operationalStatus)}
                </span>
              </div>

              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Verificação cadastral</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{getVerificationStatusLabel(establishment.verificationStatus)}</span>
                </span>
              </div>
            </div>

            {linkedBrands.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span>Marcas vinculadas nesta unidade:</span>
                {linkedBrands.map((b, idx) => (
                  <React.Fragment key={b.id}>
                    {idx > 0 && <span aria-hidden="true" className="text-slate-400">·</span>}
                    <Link
                      to={`/marca/${b.slug || b.id}`}
                      className="font-bold text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      {b.name}
                    </Link>
                  </React.Fragment>
                ))}
              </div>
            )}
          </header>

          {/* §8.3 "O que esta unidade faz?" */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <Layers className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>O que esta unidade faz?</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Atividades principais, secundárias e especialidade operacional específica deste endereço.
              </p>
            </div>

            {unitActivities.length > 0 ? (
              <div className="space-y-4">
                {principalActivities.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                      Atividade principal
                    </h3>
                    {principalActivities.map((act) => (
                      <div
                        key={act.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-black text-slate-900 dark:text-slate-100">
                            {act.activityName}
                          </p>
                          {act.cnaeCode && (
                            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                              CNAE {act.cnaeCode}
                            </span>
                          )}
                        </div>
                        {act.operationalFunction && (
                          <p className="text-xs text-slate-700 dark:text-slate-300">
                            Função operacional: {act.operationalFunction}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {act.sector} · {act.segment}
                          {act.specialty ? ` · ${act.specialty}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {secondaryActivities.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Atividades secundárias nesta mesma unidade ({secondaryActivities.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {secondaryActivities.map((act) => (
                        <div
                          key={act.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/30 space-y-1"
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {act.activityName}
                          </p>
                          {act.operationalFunction && (
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {act.operationalFunction}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {act.sector} · {act.segment}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {establishment.economicTaxonomy.specialty || establishment.economicTaxonomy.segment}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Tipo de operação: {establishment.establishmentType} ({catMeta.label})
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Setor econômico</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {establishment.economicTaxonomy.sector}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Segmento</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {establishment.economicTaxonomy.segment}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Especialidade</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {establishment.economicTaxonomy.specialty || "Conforme operação"}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">Produtos / Serviços</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {establishment.economicTaxonomy.productsOrServices?.join(", ") || "—"}
                </span>
              </div>
            </div>

            {establishment.economicTaxonomy.cnaes &&
              establishment.economicTaxonomy.cnaes.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                  Classificação oficial CNAE:{" "}
                  {establishment.economicTaxonomy.cnaes
                    .map((c) => `${c.code} — ${c.description}`)
                    .join("; ")}
                </div>
              )}
          </section>

          {/* §8.2 Location & Accuracy */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>Localização e Precisão Cartográfica</span>
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                  establishment.locationAccuracy === "exata"
                    ? "text-emerald-700 dark:text-emerald-400"
                    : establishment.locationAccuracy === "aproximada"
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {establishment.locationAccuracy === "exata" ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : establishment.locationAccuracy === "aproximada" ? (
                  <Clock className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                <span>{getLocationAccuracyLabel(establishment.locationAccuracy)}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs sm:text-sm">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">Endereço</span>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {establishment.address || "Endereço detalhado em verificação"}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">Bairro / Município</span>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {establishment.neighborhood ? `${establishment.neighborhood} · ` : ""}
                  {establishment.city} - {establishment.state}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">CEP</span>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                  {establishment.postalCode || "Não confirmado"}
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">Coordenadas</span>
                {establishment.coordinates ? (
                  <p className="font-mono text-xs text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                    {establishment.coordinates.lat.toFixed(4)}, {establishment.coordinates.lng.toFixed(4)}{" "}
                    ({establishment.coordinates.precision})
                  </p>
                ) : (
                  <p className="font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    Coordenadas geográficas pendentes
                  </p>
                )}
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">Telefone público</span>
                <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{establishment.publicPhone || "Não divulgado"}</span>
                </p>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">Links oficiais</span>
                <div className="flex flex-wrap items-center gap-3 mt-0.5 text-xs font-bold">
                  {officialSite && (
                    <a
                      href={officialSite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Site oficial</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {externalMapHref && (
                    <a
                      href={externalMapHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Abrir mapa</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {!officialSite && !externalMapHref && (
                    <span className="font-normal text-slate-500">Sem links confirmados</span>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* §8.5 Official Photos (strictly if verified) or neutral state */}
          {establishment.photos && establishment.photos.length > 0 ? (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h2 className="text-base font-black text-slate-900 dark:text-slate-50">
                Registros Fotográficos Autorizados
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {establishment.photos.map((ph) => (
                  <figure
                    key={ph.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-800/40"
                  >
                    <img
                      src={ph.url}
                      alt={ph.description || establishment.unitName}
                      className="w-full h-44 object-cover"
                    />
                    {(ph.description || ph.sourceName) && (
                      <figcaption className="p-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {ph.description} {ph.sourceName ? `· Fonte: ${ph.sourceName}` : ""}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                <ImageOff className="w-5 h-5 text-slate-400" />
              </div>
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  Sem fotografia oficial verificada da fachada ou planta
                </p>
                <p>
                  O Empregômetro exibe apenas fotografias reais autorizadas desta unidade e não substitui por imagens genéricas.
                </p>
              </div>
            </section>
          )}

          {/* §8.5 History, Sources & Pending Fields */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <FileSearch className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Fontes, Histórico e Lacunas Documentais</span>
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Atualização: {establishment.lastVerifiedAt}
                {establishment.openedAt ? ` · Abertura: ${establishment.openedAt}` : ""}
              </span>
            </div>

            {unitHistory.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  <span>Histórico desta unidade</span>
                </h3>
                {unitHistory.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <strong className="uppercase text-blue-700 dark:text-blue-400">
                        {ev.eventType}
                      </strong>
                      <span className="text-slate-500 tabular-nums">
                        {ev.eventDate || ev.recordedAt.slice(0, 10)}
                      </span>
                    </div>
                    {ev.notes && <p className="text-slate-700 dark:text-slate-300">{ev.notes}</p>}
                  </div>
                ))}
              </div>
            )}

            {unitSources.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Fontes consultadas
                </h3>
                <ul className="space-y-2 text-xs">
                  {unitSources.map((src) => {
                    const url = safeExternalUrl(src.url || undefined);
                    return (
                      <li
                        key={src.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-slate-900 dark:text-slate-100">{src.name}</p>
                          <p className="text-slate-500 dark:text-slate-400">{src.confirmedSummary}</p>
                        </div>
                        {url && (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-700 dark:text-blue-400 font-bold hover:underline shrink-0"
                          >
                            Fonte
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {establishment.pendingFields && establishment.pendingFields.length > 0 && (
              <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                <span className="font-bold block mb-1">Informações pendentes de confirmação:</span>
                <span>
                  {establishment.pendingFields
                    .map((f) => PENDING_FIELD_LABELS[f] || f)
                    .join(", ")}
                </span>
              </div>
            )}
          </section>
        </div>

        {/* §8.4 & §9 Outras unidades deste grupo */}
        <div className="lg:col-span-4">
          {group && siblingEstablishments.length > 0 && (
            <GroupUnitsSwitcher
              group={group}
              establishments={siblingEstablishments}
              brands={groupBrands}
              currentEstablishmentId={establishment.id}
            />
          )}
        </div>
      </div>
    </div>
  );
};
