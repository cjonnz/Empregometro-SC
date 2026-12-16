import type {
  Brand,
  BrazilRegion,
  BusinessGroup,
  Company,
  Establishment,
  EstablishmentActivity,
  EstablishmentCategoryGroup,
  EstablishmentOperationalStatus,
  NationalDirectoryDataset,
  OperationRelationshipType,
  UFState,
} from "../types";
import { BRAZIL_STATES, getStateMeta } from "../data/brazilLocations";
import { normalizeLocationName } from "./companyMetrics";

export interface DirectoryCityResult {
  key: string;
  city: string;
  state: UFState;
  stateName: string;
  groupsCount: number;
  companiesCount: number;
  establishmentsCount: number;
  sampleNames: string[];
}

export interface DirectorySearchResults {
  groups: BusinessGroup[];
  companies: Company[];
  brands: Array<{ brand: Brand; group?: BusinessGroup }>;
  establishments: Array<{
    establishment: Establishment;
    group?: BusinessGroup;
    company?: Company;
  }>;
  cities: DirectoryCityResult[];
  totalCount: number;
}

export interface EstablishmentCategoryMeta {
  label: string;
  shortLabel: string;
  markerFill: string;
  badgeClass: string;
}

export const ESTABLISHMENT_CATEGORY_META: Record<
  EstablishmentCategoryGroup,
  EstablishmentCategoryMeta
> = {
  industrial: {
    label: "Industrial e produtivo",
    shortLabel: "Fábrica",
    markerFill: "#1D4ED8",
    badgeClass:
      "bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  },
  comercial: {
    label: "Comercial e varejo",
    shortLabel: "Loja",
    markerFill: "#0D9488",
    badgeClass:
      "bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800",
  },
  administrativo: {
    label: "Administrativo e corporativo",
    shortLabel: "Escritório",
    markerFill: "#475569",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700",
  },
  logistica: {
    label: "Logística e armazenagem",
    shortLabel: "CD / Logística",
    markerFill: "#D97706",
    badgeClass:
      "bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  },
  tecnologia_pesquisa: {
    label: "Tecnologia e engenharia",
    shortLabel: "Centro técnico",
    markerFill: "#4F46E5",
    badgeClass:
      "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800",
  },
  servicos: {
    label: "Serviços e atendimento",
    shortLabel: "Serviços",
    markerFill: "#0369A1",
    badgeClass:
      "bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800",
  },
  saude_educacao: {
    label: "Saúde e educação",
    shortLabel: "Saúde / Educ.",
    markerFill: "#059669",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  outro: {
    label: "Outros estabelecimentos",
    shortLabel: "Unidade",
    markerFill: "#64748B",
    badgeClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  },
};

export function getEstablishmentCategoryMeta(
  group: EstablishmentCategoryGroup
): EstablishmentCategoryMeta {
  return ESTABLISHMENT_CATEGORY_META[group] || ESTABLISHMENT_CATEGORY_META.outro;
}

export function getLocationAccuracyLabel(accuracy: Establishment["locationAccuracy"]): string {
  if (accuracy === "exata") return "Localização exata confirmada";
  if (accuracy === "aproximada") return "Localização aproximada no município";
  return "Localização no mapa pendente";
}

export function resolveBusinessGroupBySlugOrId(
  groups: BusinessGroup[],
  slugOrId: string
): BusinessGroup | undefined {
  const normalizedTarget = normalizeLocationName(slugOrId);
  return (
    groups.find((g) => g.slug === slugOrId || g.id === slugOrId) ||
    groups.find(
      (g) =>
        normalizeLocationName(g.slug) === normalizedTarget ||
        normalizeLocationName(g.tradeName) === normalizedTarget
    )
  );
}

export function resolveEstablishmentBySlugOrId(
  establishments: Establishment[],
  slugOrId: string
): Establishment | undefined {
  return establishments.find((e) => e.slug === slugOrId || e.id === slugOrId);
}

export function resolveBrandBySlugOrId(
  brands: Brand[],
  slugOrId: string
): Brand | undefined {
  const normalizedTarget = normalizeLocationName(slugOrId);
  return (
    brands.find((b) => b.slug === slugOrId || b.id === slugOrId) ||
    brands.find(
      (b) =>
        normalizeLocationName(b.slug) === normalizedTarget ||
        normalizeLocationName(b.name) === normalizedTarget
    )
  );
}

function normalizeQueryText(val: string): string {
  return normalizeLocationName(val)
    .replace(/[./\\\-_,;:()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesSmartQuery(
  fields: Array<string | undefined | null>,
  normalizedQuery: string,
  tokens: string[],
  digitsQuery: string
): { matched: boolean; score: number } {
  const joined = normalizeQueryText(fields.filter(Boolean).join(" "));
  if (!joined && !digitsQuery) return { matched: false, score: 0 };

  if (digitsQuery.length >= 4) {
    const rawDigits = fields
      .filter(Boolean)
      .join("")
      .replace(/\D/g, "");
    if (rawDigits.includes(digitsQuery)) {
      return { matched: true, score: 120 };
    }
  }

  if (!normalizedQuery) return { matched: false, score: 0 };

  // Verifica nome principal primeiro para pontuação de relevância
  const primary = normalizeQueryText(fields[0] || "");
  if (primary === normalizedQuery) return { matched: true, score: 150 };
  if (primary.startsWith(normalizedQuery)) return { matched: true, score: 110 };
  if (primary.includes(normalizedQuery)) return { matched: true, score: 85 };
  if (joined.includes(normalizedQuery)) return { matched: true, score: 65 };

  // Busca por múltiplos tokens sem criar correspondência falsa para palavras isoladas comuns
  if (tokens.length > 1 && tokens.every((t) => joined.includes(t))) {
    return { matched: true, score: 50 };
  }

  return { matched: false, score: 0 };
}

/**
 * Pesquisa global categorizada (§11) em Grupos Empresariais, Empresas, Marcas, Unidades e Cidades.
 */
export function searchNationalDirectory(
  dataset: NationalDirectoryDataset,
  rawQuery: string,
  options?: {
    stateFilter?: string;
    maxPerCategory?: number;
  }
): DirectorySearchResults {
  const normalizedQuery = normalizeQueryText(rawQuery);
  const tokens = normalizedQuery.split(" ").filter((t) => t.length >= 2);
  const digitsQuery = rawQuery.replace(/\D/g, "");
  const stateFilter = (options?.stateFilter || "").toUpperCase();
  const limitPerCat = options?.maxPerCategory ?? 6;

  if (normalizedQuery.length < 2 && digitsQuery.length < 4) {
    return {
      groups: [],
      companies: [],
      brands: [],
      establishments: [],
      cities: [],
      totalCount: 0,
    };
  }

  const groupById = new Map(dataset.groups.map((g) => [g.id, g]));
  const companyById = new Map(dataset.companies.map((c) => [c.id, c]));

  const activitiesByEstId = new Map<string, string[]>();
  for (const act of dataset.activities) {
    const list = activitiesByEstId.get(act.establishmentId) || [];
    list.push(act.activityName);
    if (act.operationalFunction) list.push(act.operationalFunction);
    if (act.productsOrServices?.length) list.push(...act.productsOrServices);
    activitiesByEstId.set(act.establishmentId, list);
  }

  // 1. Grupos Empresariais
  const matchedGroups = dataset.groups
    .map((g) => {
      if (stateFilter) {
        const hasEstInState = dataset.establishments.some(
          (e) => e.businessGroupId === g.id && e.state === stateFilter
        );
        const hasCompInState = dataset.companies.some(
          (c) => c.businessGroupId === g.id && c.state === stateFilter
        );
        if (!hasEstInState && !hasCompInState) return null;
      }
      const res = matchesSmartQuery(
        [
          g.tradeName,
          g.officialName,
          g.originCountry,
          ...g.economicSectors,
          ...g.segments,
          ...(g.mainProductsOrServices || []),
        ],
        normalizedQuery,
        tokens,
        digitsQuery
      );
      return res.matched ? { item: g, score: res.score } : null;
    })
    .filter((x): x is { item: BusinessGroup; score: number } => Boolean(x))
    .sort((a, b) => b.score - a.score || a.item.tradeName.localeCompare(b.item.tradeName, "pt-BR"))
    .slice(0, limitPerCat)
    .map((x) => x.item);

  // 2. Empresas (PJ)
  const matchedCompanies = dataset.companies
    .map((c) => {
      if (c.status && c.status !== "approved") return null;
      if (stateFilter && c.state !== stateFilter) return null;
      const res = matchesSmartQuery(
        [
          c.name,
          c.commercialName,
          c.legalName,
          ...(c.previousNames || []),
          c.cnpj,
          c.segment,
          c.economicSector,
          ...(c.economicSegments || []),
          c.economicSpecialty,
          c.cityName,
        ],
        normalizedQuery,
        tokens,
        digitsQuery
      );
      return res.matched ? { item: c, score: res.score + (c.ratingsCount > 0 ? 10 : 0) } : null;
    })
    .filter((x): x is { item: Company; score: number } => Boolean(x))
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name, "pt-BR"))
    .slice(0, limitPerCat)
    .map((x) => x.item);

  // 3. Marcas
  type BrandMatch = { brand: Brand; group?: BusinessGroup; score: number };
  const matchedBrands = dataset.brands
    .map((b): BrandMatch | null => {
      if (stateFilter) {
        const hasEstInState = dataset.establishments.some(
          (e) =>
            e.state === stateFilter &&
            (e.brandIds.includes(b.id) || e.primaryBrandId === b.id)
        );
        const grp = b.businessGroupId ? groupById.get(b.businessGroupId) : undefined;
        const comp = b.ownerCompanyId ? companyById.get(b.ownerCompanyId) : undefined;
        if (!hasEstInState && (!comp || comp.state !== stateFilter) && !grp) return null;
      }
      const res = matchesSmartQuery(
        [b.name, b.segment, ...(b.productsOrServices || []), b.description],
        normalizedQuery,
        tokens,
        digitsQuery
      );
      return res.matched
        ? {
            brand: b,
            group: b.businessGroupId ? groupById.get(b.businessGroupId) : undefined,
            score: res.score,
          }
        : null;
    })
    .filter((x): x is BrandMatch => x !== null)
    .sort((a, b) => b.score - a.score || a.brand.name.localeCompare(b.brand.name, "pt-BR"))
    .slice(0, limitPerCat)
    .map(({ brand, group }) => ({ brand, group }));

  // 4. Estabelecimentos (Unidades físicas)
  type EstablishmentMatch = {
    establishment: Establishment;
    group?: BusinessGroup;
    company?: Company;
    score: number;
  };
  const matchedEstablishments = dataset.establishments
    .map((e): EstablishmentMatch | null => {
      if (stateFilter && e.state !== stateFilter) return null;
      const grp = e.businessGroupId ? groupById.get(e.businessGroupId) : undefined;
      const comp = companyById.get(e.companyId);
      const actTexts = activitiesByEstId.get(e.id) || [];
      const res = matchesSmartQuery(
        [
          e.unitName,
          grp?.tradeName,
          comp?.name,
          e.establishmentType,
          ...(e.secondaryTypes || []),
          e.city,
          e.state,
          e.neighborhood,
          e.address,
          e.economicTaxonomy.sector,
          e.economicTaxonomy.segment,
          e.economicTaxonomy.specialty,
          ...(e.economicTaxonomy.productsOrServices || []),
          ...actTexts,
        ],
        normalizedQuery,
        tokens,
        digitsQuery
      );
      return res.matched
        ? {
            establishment: e,
            group: grp,
            company: comp,
            score: res.score + (e.operationalStatus === "ativo" ? 5 : 0),
          }
        : null;
    })
    .filter((x): x is EstablishmentMatch => x !== null)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.establishment.unitName.localeCompare(b.establishment.unitName, "pt-BR")
    )
    .slice(0, limitPerCat)
    .map(({ establishment, group, company }) => ({ establishment, group, company }));

  // 5. Cidades e Regiões
  const cityBuckets = new Map<
    string,
    {
      city: string;
      state: UFState;
      groupIds: Set<string>;
      companyIds: Set<string>;
      estIds: Set<string>;
      sampleNames: string[];
    }
  >();

  for (const est of dataset.establishments) {
    if (stateFilter && est.state !== stateFilter) continue;
    const key = `${normalizeLocationName(est.city)}::${est.state}`;
    const bucket = cityBuckets.get(key) || {
      city: est.city,
      state: est.state,
      groupIds: new Set<string>(),
      companyIds: new Set<string>(),
      estIds: new Set<string>(),
      sampleNames: [],
    };
    if (est.businessGroupId) bucket.groupIds.add(est.businessGroupId);
    bucket.companyIds.add(est.companyId);
    bucket.estIds.add(est.id);
    const grpName = est.businessGroupId ? groupById.get(est.businessGroupId)?.tradeName : undefined;
    if (grpName && !bucket.sampleNames.includes(grpName) && bucket.sampleNames.length < 3) {
      bucket.sampleNames.push(grpName);
    }
    cityBuckets.set(key, bucket);
  }

  for (const comp of dataset.companies) {
    if (comp.status && comp.status !== "approved") continue;
    if (stateFilter && comp.state !== stateFilter) continue;
    if (!comp.cityName) continue;
    const key = `${normalizeLocationName(comp.cityName)}::${comp.state}`;
    const bucket = cityBuckets.get(key) || {
      city: comp.cityName,
      state: comp.state,
      groupIds: new Set<string>(),
      companyIds: new Set<string>(),
      estIds: new Set<string>(),
      sampleNames: [],
    };
    if (comp.businessGroupId) bucket.groupIds.add(comp.businessGroupId);
    bucket.companyIds.add(comp.id);
    if (!bucket.sampleNames.includes(comp.name) && bucket.sampleNames.length < 3) {
      bucket.sampleNames.push(comp.name);
    }
    cityBuckets.set(key, bucket);
  }

  const matchedCities: DirectoryCityResult[] = [];
  for (const [key, bucket] of cityBuckets.entries()) {
    const stateMeta = getStateMeta(bucket.state);
    const stateName = stateMeta?.name || bucket.state;
    const res = matchesSmartQuery(
      [bucket.city, `${bucket.city} ${bucket.state}`, stateName],
      normalizedQuery,
      tokens,
      digitsQuery
    );
    if (res.matched) {
      matchedCities.push({
        key,
        city: bucket.city,
        state: bucket.state,
        stateName,
        groupsCount: bucket.groupIds.size,
        companiesCount: bucket.companyIds.size,
        establishmentsCount: bucket.estIds.size,
        sampleNames: bucket.sampleNames,
      });
    }
  }

  matchedCities.sort(
    (a, b) =>
      b.establishmentsCount + b.companiesCount - (a.establishmentsCount + a.companiesCount) ||
      a.city.localeCompare(b.city, "pt-BR")
  );

  const slicedCities = matchedCities.slice(0, limitPerCat);

  const totalCount =
    matchedGroups.length +
    matchedCompanies.length +
    matchedBrands.length +
    matchedEstablishments.length +
    slicedCities.length;

  return {
    groups: matchedGroups,
    companies: matchedCompanies,
    brands: matchedBrands,
    establishments: matchedEstablishments,
    cities: slicedCities,
    totalCount,
  };
}

export interface StateUnitsTreeNode {
  state: UFState;
  stateName: string;
  unitsCount: number;
  cities: Array<{
    city: string;
    units: Establishment[];
  }>;
}

/**
 * Organiza estabelecimentos de um grupo por Estado -> Município -> Unidades (§8.4 & §9).
 */
export function groupUnitsByStateAndCity(
  establishments: Establishment[],
  excludeEstablishmentId?: string
): StateUnitsTreeNode[] {
  const stateMap = new Map<UFState, Map<string, Establishment[]>>();

  for (const est of establishments) {
    if (excludeEstablishmentId && est.id === excludeEstablishmentId) continue;
    let cityMap = stateMap.get(est.state);
    if (!cityMap) {
      cityMap = new Map<string, Establishment[]>();
      stateMap.set(est.state, cityMap);
    }
    const existingList = cityMap.get(est.city) || [];
    existingList.push(est);
    cityMap.set(est.city, existingList);
  }

  const tree: StateUnitsTreeNode[] = [];
  for (const [uf, cityMap] of stateMap.entries()) {
    const stateMeta = getStateMeta(uf);
    const cities: Array<{ city: string; units: Establishment[] }> = [];
    let unitsCount = 0;

    for (const [city, list] of cityMap.entries()) {
      const sortedUnits = [...list].sort((a, b) =>
        a.unitName.localeCompare(b.unitName, "pt-BR")
      );
      unitsCount += sortedUnits.length;
      cities.push({ city, units: sortedUnits });
    }

    cities.sort((a, b) => a.city.localeCompare(b.city, "pt-BR"));
    tree.push({
      state: uf,
      stateName: stateMeta?.name || uf,
      unitsCount,
      cities,
    });
  }

  return tree.sort((a, b) => a.stateName.localeCompare(b.stateName, "pt-BR"));
}

export interface DirectoryFilterCriteria {
  query?: string;
  businessGroupId?: string;
  companyId?: string;
  brandId?: string;
  region?: BrazilRegion | "all";
  state?: UFState | "";
  city?: string;
  sector?: string;
  segment?: string;
  specialty?: string;
  categoryGroup?: EstablishmentCategoryGroup | "";
  establishmentType?: string;
  relationshipType?: OperationRelationshipType | "";
  operationalStatus?: EstablishmentOperationalStatus | "";
  includeHistorical?: boolean;
  locationAccuracy?: Establishment["locationAccuracy"] | "";
}

export interface EnrichedEstablishmentEntry {
  establishment: Establishment;
  group?: BusinessGroup;
  company?: Company;
  brands: Brand[];
  principalActivity?: EstablishmentActivity;
}

export interface DirectoryAvailableFilterOptions {
  groups: BusinessGroup[];
  companies: Company[];
  brands: Brand[];
  states: UFState[];
  cities: string[];
  sectors: string[];
  segments: string[];
  specialties: string[];
  categoryGroups: EstablishmentCategoryGroup[];
  establishmentTypes: string[];
  relationshipTypes: OperationRelationshipType[];
  operationalStatuses: EstablishmentOperationalStatus[];
}

export interface FilteredDirectoryResult {
  establishments: EnrichedEstablishmentEntry[];
  geocodedEstablishments: EnrichedEstablishmentEntry[];
  pendingLocationEstablishments: EnrichedEstablishmentEntry[];
  matchedGroups: BusinessGroup[];
  matchedCompanies: Company[];
  availableOptions: DirectoryAvailableFilterOptions;
  historicalHiddenCount: number;
}

const REGION_UFS_MAP = new Map<BrazilRegion, Set<UFState>>();
for (const st of BRAZIL_STATES) {
  const s = REGION_UFS_MAP.get(st.region) || new Set<UFState>();
  s.add(st.uf);
  REGION_UFS_MAP.set(st.region, s);
}

/**
 * Filtra estabelecimentos do Diretório Nacional combinando critérios geográficos,
 * societários, de marca, taxonomia econômica, vínculo e situação operacional (§16).
 */
export function filterDirectoryEstablishments(
  dataset: NationalDirectoryDataset,
  criteria: DirectoryFilterCriteria = {}
): FilteredDirectoryResult {
  const groupById = new Map(dataset.groups.map((g) => [g.id, g]));
  const companyById = new Map(dataset.companies.map((c) => [c.id, c]));
  const brandById = new Map(dataset.brands.map((b) => [b.id, b]));

  const activitiesByEstId = new Map<string, EstablishmentActivity[]>();
  for (const act of dataset.activities) {
    const list = activitiesByEstId.get(act.establishmentId) || [];
    list.push(act);
    activitiesByEstId.set(act.establishmentId, list);
  }

  // Opções disponíveis derivadas EXCLUSIVAMENTE dos dados reais cadastrados
  const presentGroupIds = new Set<string>();
  const presentCompanyIds = new Set<string>();
  const presentBrandIds = new Set<string>();
  const presentStates = new Set<UFState>();
  const presentCities = new Set<string>();
  const presentSectors = new Set<string>();
  const presentSegments = new Set<string>();
  const presentSpecialties = new Set<string>();
  const presentCategories = new Set<EstablishmentCategoryGroup>();
  const presentTypes = new Set<string>();
  const presentRelationships = new Set<OperationRelationshipType>();
  const presentStatuses = new Set<EstablishmentOperationalStatus>();

  for (const est of dataset.establishments) {
    if (est.businessGroupId) presentGroupIds.add(est.businessGroupId);
    if (est.companyId) presentCompanyIds.add(est.companyId);
    for (const bid of est.brandIds) presentBrandIds.add(bid);
    presentStates.add(est.state);
    if (!criteria.state || est.state === criteria.state) {
      presentCities.add(est.city);
    }
    if (est.economicTaxonomy.sector) presentSectors.add(est.economicTaxonomy.sector);
    if (
      est.economicTaxonomy.segment &&
      (!criteria.sector || est.economicTaxonomy.sector === criteria.sector)
    ) {
      presentSegments.add(est.economicTaxonomy.segment);
    }
    if (
      est.economicTaxonomy.specialty &&
      (!criteria.segment || est.economicTaxonomy.segment === criteria.segment)
    ) {
      presentSpecialties.add(est.economicTaxonomy.specialty);
    }
    presentCategories.add(est.categoryGroup);
    if (est.establishmentType) presentTypes.add(est.establishmentType);
    presentRelationships.add(est.relationshipType);
    presentStatuses.add(est.operationalStatus);
  }

  const availableOptions: DirectoryAvailableFilterOptions = {
    groups: Array.from(presentGroupIds)
      .map((id) => groupById.get(id))
      .filter((g): g is BusinessGroup => Boolean(g))
      .sort((a, b) => a.tradeName.localeCompare(b.tradeName, "pt-BR")),
    companies: Array.from(presentCompanyIds)
      .map((id) => companyById.get(id))
      .filter((c): c is Company => Boolean(c))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    brands: Array.from(presentBrandIds)
      .map((id) => brandById.get(id))
      .filter((b): b is Brand => Boolean(b))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    states: Array.from(presentStates).sort((a, b) => a.localeCompare(b, "pt-BR")),
    cities: Array.from(presentCities).sort((a, b) => a.localeCompare(b, "pt-BR")),
    sectors: Array.from(presentSectors).sort((a, b) => a.localeCompare(b, "pt-BR")),
    segments: Array.from(presentSegments).sort((a, b) => a.localeCompare(b, "pt-BR")),
    specialties: Array.from(presentSpecialties).sort((a, b) => a.localeCompare(b, "pt-BR")),
    categoryGroups: Array.from(presentCategories).sort(),
    establishmentTypes: Array.from(presentTypes).sort((a, b) => a.localeCompare(b, "pt-BR")),
    relationshipTypes: Array.from(presentRelationships).sort(),
    operationalStatuses: Array.from(presentStatuses).sort(),
  };

  const regionUfs =
    criteria.region && criteria.region !== "all"
      ? REGION_UFS_MAP.get(criteria.region) || null
      : null;

  const normQuery = normalizeQueryText(criteria.query || "");
  const queryTokens = normQuery.split(" ").filter((t) => t.length >= 2);
  const digitsQuery = (criteria.query || "").replace(/\D/g, "");
  const normCityFilter = normalizeLocationName(criteria.city || "");

  let historicalHiddenCount = 0;
  const matchedEntries: EnrichedEstablishmentEntry[] = [];
  const matchedGroupMap = new Map<string, BusinessGroup>();
  const matchedCompanyMap = new Map<string, Company>();

  for (const est of dataset.establishments) {
    const grp = est.businessGroupId ? groupById.get(est.businessGroupId) : undefined;
    const comp = companyById.get(est.companyId);
    const estBrands = est.brandIds
      .map((id) => brandById.get(id))
      .filter((b): b is Brand => Boolean(b));
    const estActs = activitiesByEstId.get(est.id) || [];
    const principalActivity =
      estActs.find((a) => a.role === "principal") || estActs[0];

    if (criteria.businessGroupId && est.businessGroupId !== criteria.businessGroupId) {
      continue;
    }
    if (criteria.companyId && est.companyId !== criteria.companyId) {
      continue;
    }
    if (criteria.brandId && !est.brandIds.includes(criteria.brandId) && est.primaryBrandId !== criteria.brandId) {
      continue;
    }
    if (criteria.state) {
      if (est.state !== criteria.state) continue;
    } else if (regionUfs && !regionUfs.has(est.state)) {
      continue;
    }
    if (normCityFilter && normalizeLocationName(est.city) !== normCityFilter) {
      continue;
    }
    if (criteria.sector && est.economicTaxonomy.sector !== criteria.sector) {
      continue;
    }
    if (criteria.segment && est.economicTaxonomy.segment !== criteria.segment) {
      continue;
    }
    if (criteria.specialty && est.economicTaxonomy.specialty !== criteria.specialty) {
      continue;
    }
    if (criteria.categoryGroup && est.categoryGroup !== criteria.categoryGroup) {
      continue;
    }
    if (criteria.establishmentType && est.establishmentType !== criteria.establishmentType) {
      continue;
    }
    if (criteria.relationshipType && est.relationshipType !== criteria.relationshipType) {
      continue;
    }
    if (criteria.locationAccuracy && est.locationAccuracy !== criteria.locationAccuracy) {
      continue;
    }

    if (normQuery.length >= 2 || digitsQuery.length >= 4) {
      const actStrings = estActs.flatMap((a) => [
        a.activityName,
        a.operationalFunction,
        ...(a.productsOrServices || []),
      ]);
      const matchRes = matchesSmartQuery(
        [
          est.unitName,
          grp?.tradeName,
          grp?.officialName,
          comp?.name,
          comp?.cnpj,
          ...estBrands.map((b) => b.name),
          est.city,
          est.state,
          est.neighborhood,
          est.address,
          est.establishmentType,
          ...(est.secondaryTypes || []),
          est.economicTaxonomy.sector,
          est.economicTaxonomy.segment,
          est.economicTaxonomy.specialty,
          ...(est.economicTaxonomy.productsOrServices || []),
          ...(est.cnaes?.map((c) => `${c.code} ${c.description}`) || []),
          ...actStrings,
        ],
        normQuery,
        queryTokens,
        digitsQuery
      );
      if (!matchRes.matched) continue;
    }

    // Unidades encerradas/desativadas ficam ocultas na visão ativa padrão salvo solicitação explícita (§18 & Teste 7)
    const isHistorical =
      est.operationalStatus === "encerrado" || est.operationalStatus === "desativado";

    if (criteria.operationalStatus) {
      if (est.operationalStatus !== criteria.operationalStatus) continue;
    } else if (!criteria.includeHistorical && isHistorical) {
      historicalHiddenCount += 1;
      continue;
    }

    const entry: EnrichedEstablishmentEntry = {
      establishment: est,
      group: grp,
      company: comp,
      brands: estBrands,
      principalActivity,
    };
    matchedEntries.push(entry);
    if (grp) matchedGroupMap.set(grp.id, grp);
    if (comp) matchedCompanyMap.set(comp.id, comp);
  }

  matchedEntries.sort((a, b) => {
    const aAccRank = a.establishment.locationAccuracy === "exata" ? 2 : a.establishment.locationAccuracy === "aproximada" ? 1 : 0;
    const bAccRank = b.establishment.locationAccuracy === "exata" ? 2 : b.establishment.locationAccuracy === "aproximada" ? 1 : 0;
    if (aAccRank !== bAccRank) return bAccRank - aAccRank;
    return a.establishment.unitName.localeCompare(b.establishment.unitName, "pt-BR");
  });

  const geocodedEstablishments = matchedEntries.filter(
    (item) =>
      Boolean(item.establishment.coordinates) &&
      item.establishment.locationAccuracy !== "pendente"
  );
  const pendingLocationEstablishments = matchedEntries.filter(
    (item) =>
      !item.establishment.coordinates ||
      item.establishment.locationAccuracy === "pendente"
  );

  return {
    establishments: matchedEntries,
    geocodedEstablishments,
    pendingLocationEstablishments,
    matchedGroups: Array.from(matchedGroupMap.values()).sort((a, b) =>
      a.tradeName.localeCompare(b.tradeName, "pt-BR")
    ),
    matchedCompanies: Array.from(matchedCompanyMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR")
    ),
    availableOptions,
    historicalHiddenCount,
  };
}

export interface ProjectedEstablishmentPoint {
  entry: EnrichedEstablishmentEntry;
  x: number;
  y: number;
  lng: number;
  lat: number;
}

export type MapEstablishmentMarkerItem =
  | {
      kind: "single";
      id: string;
      x: number;
      y: number;
      entry: EnrichedEstablishmentEntry;
    }
  | {
      kind: "cluster";
      id: string;
      x: number;
      y: number;
      entries: EnrichedEstablishmentEntry[];
      minLng: number;
      maxLng: number;
      minLat: number;
      maxLat: number;
    };

/**
 * Agrupa marcadores próximos na projeção atual do mapa (§26 — agrupamento de marcadores).
 */
export function clusterProjectedEstablishments(
  points: ProjectedEstablishmentPoint[],
  radiusPx: number,
  disableClustering = false
): MapEstablishmentMarkerItem[] {
  if (points.length === 0) return [];
  if (disableClustering || radiusPx <= 0) {
    return points.map((pt) => ({
      kind: "single",
      id: pt.entry.establishment.id,
      x: pt.x,
      y: pt.y,
      entry: pt.entry,
    }));
  }

  const visited = new Array<boolean>(points.length).fill(false);
  const items: MapEstablishmentMarkerItem[] = [];
  const radiusSq = radiusPx * radiusPx;

  for (let i = 0; i < points.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const seed = points[i];
    const clusterGroup = [seed];

    for (let j = i + 1; j < points.length; j++) {
      if (visited[j]) continue;
      const dx = points[j].x - seed.x;
      const dy = points[j].y - seed.y;
      if (dx * dx + dy * dy <= radiusSq) {
        visited[j] = true;
        clusterGroup.push(points[j]);
      }
    }

    if (clusterGroup.length === 1) {
      items.push({
        kind: "single",
        id: seed.entry.establishment.id,
        x: seed.x,
        y: seed.y,
        entry: seed.entry,
      });
    } else {
      let sumX = 0;
      let sumY = 0;
      let minLng = Infinity;
      let maxLng = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;

      for (const item of clusterGroup) {
        sumX += item.x;
        sumY += item.y;
        if (item.lng < minLng) minLng = item.lng;
        if (item.lng > maxLng) maxLng = item.lng;
        if (item.lat < minLat) minLat = item.lat;
        if (item.lat > maxLat) maxLat = item.lat;
      }

      items.push({
        kind: "cluster",
        id: `cluster-${clusterGroup[0].entry.establishment.id}-${clusterGroup.length}`,
        x: sumX / clusterGroup.length,
        y: sumY / clusterGroup.length,
        entries: clusterGroup.map((g) => g.entry),
        minLng,
        maxLng,
        minLat,
        maxLat,
      });
    }
  }

  return items;
}
