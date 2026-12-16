import type {
  Brand,
  BusinessGroup,
  Company,
  DirectorySource,
  DuplicateCandidate,
  Establishment,
  EstablishmentActivity,
  EstablishmentCategoryGroup,
  EstablishmentHistoryEvent,
  GroupComputedMetrics,
  InterviewReport,
  NationalDirectoryDataset,
  Review,
  SalaryReport,
} from "../types";
import {
  NATIONAL_DIRECTORY_SOURCES,
  SEED_BRANDS,
  SEED_BUSINESS_GROUPS,
  SEED_DIRECTORY_COMPANIES,
  SEED_ESTABLISHMENTS,
  SEED_ESTABLISHMENT_ACTIVITIES,
  SEED_HISTORY_EVENTS,
} from "../data/nationalDirectoryData";
import { inferTaxonomyFromLegacyCompanySegment } from "../data/economicTaxonomy";
import { normalizeLocationName, slugifyCompanyName } from "./companyMetrics";

function mapLegacyUnitTypeToCategoryGroup(
  unitType: string,
  companySegment: Company["segment"]
): { categoryGroup: EstablishmentCategoryGroup; label: string } {
  const lower = unitType.toLowerCase();
  if (lower.includes("fabril") || lower.includes("fábrica") || lower.includes("fabrica")) {
    return { categoryGroup: "industrial", label: "Fábrica" };
  }
  if (lower.includes("distribuição") || lower.includes("distribuicao") || lower.includes("armaz") || lower.includes("porto")) {
    return { categoryGroup: "logistica", label: "Centro de distribuição" };
  }
  if (lower.includes("matriz") || lower.includes("escritório") || lower.includes("escritorio") || lower.includes("sede")) {
    return { categoryGroup: "administrativo", label: unitType };
  }
  if (companySegment === "Varejo & E-Commerce") {
    return { categoryGroup: "comercial", label: "Loja própria" };
  }
  if (companySegment === "Saúde" || companySegment === "Educação") {
    return { categoryGroup: "saude_educacao", label: unitType };
  }
  if (companySegment === "Tecnologia") {
    return { categoryGroup: "tecnologia_pesquisa", label: unitType };
  }
  return { categoryGroup: "servicos", label: unitType || "Unidade operacional" };
}

/**
 * Converte/projeta os cadastros atuais de Company (sem destruí-los nem inventar endereços)
 * para a arquitetura relacional de 5 entidades: Grupo -> Empresa -> Marca -> Unidade -> Atividades.
 */
export function buildNationalDirectoryCatalog(
  existingCompanies: Company[],
  customOverrides?: Partial<NationalDirectoryDataset>
): NationalDirectoryDataset {
  const groupsMap = new Map<string, BusinessGroup>();
  const companiesMap = new Map<string, Company>();
  const brandsMap = new Map<string, Brand>();
  const establishmentsMap = new Map<string, Establishment>();
  const activitiesMap = new Map<string, EstablishmentActivity>();
  const sourcesMap = new Map<string, DirectorySource>();

  for (const s of NATIONAL_DIRECTORY_SOURCES) sourcesMap.set(s.id, s);
  for (const s of customOverrides?.sources || []) sourcesMap.set(s.id, s);

  for (const g of SEED_BUSINESS_GROUPS) groupsMap.set(g.id, g);
  for (const g of customOverrides?.groups || []) groupsMap.set(g.id, g);

  const groupIdByNormalizedName = new Map<string, string>();
  for (const g of groupsMap.values()) {
    groupIdByNormalizedName.set(normalizeLocationName(g.tradeName), g.id);
    groupIdByNormalizedName.set(normalizeLocationName(g.officialName), g.id);
  }

  for (const b of SEED_BRANDS) brandsMap.set(b.id, b);
  for (const b of customOverrides?.brands || []) brandsMap.set(b.id, b);

  // Primeiro carrega empresas seed do diretório + empresas existentes preservadas
  const mergedInputCompanies = [...existingCompanies];
  for (const dc of SEED_DIRECTORY_COMPANIES) {
    if (!mergedInputCompanies.some((c) => c.id === dc.id || c.slug === dc.slug)) {
      mergedInputCompanies.push(dc);
    }
  }

  const KNOWN_COMPANY_GROUP_MAP: Record<string, string> = {
    "comp-12": "grp-whirlpool",
    "comp-13": "grp-tupy",
    "comp-14": "grp-cristal-master",
    "comp-nidec": "grp-nidec",
    "comp-tigre": "grp-tigre",
    "comp-schulz": "grp-schulz",
    "comp-clamed": "grp-clamed",
    "comp-britania": "grp-britania",
    "comp-krona": "grp-krona",
    "comp-viqua": "grp-krona",
    "comp-fort-atacadista": "grp-pereira",
    "comp-weg": "grp-weg",
  };

  for (const comp of mergedInputCompanies) {
    const inferredTax = inferTaxonomyFromLegacyCompanySegment(comp.segment, comp.cnae);
    let resolvedGroupId = comp.businessGroupId || KNOWN_COMPANY_GROUP_MAP[comp.id] || null;

    if (!resolvedGroupId && comp.economicGroup) {
      const key = normalizeLocationName(comp.economicGroup);
      const found = groupIdByNormalizedName.get(key);
      if (found) {
        resolvedGroupId = found;
      } else {
        const autoGroupId = `grp-auto-${slugifyCompanyName(comp.economicGroup)}`;
        if (!groupsMap.has(autoGroupId)) {
          groupsMap.set(autoGroupId, {
            id: autoGroupId,
            slug: slugifyCompanyName(comp.economicGroup),
            officialName: comp.economicGroup,
            tradeName: comp.economicGroup,
            institutionalDescription: `Grupo empresarial vinculado a ${comp.name} conforme levantamento documental do diretório.`,
            originCountry: "Brasil",
            operatingCountries: ["Brasil"],
            officialWebsite: comp.websiteUrl || null,
            officialLogoUrl: comp.logoUrl || null,
            logoPending: !comp.logoUrl,
            economicSectors: [inferredTax.sector],
            segments: [inferredTax.segment],
            operationalStatus: "ativo",
            verificationStatus: comp.confidenceLevel === "alto" ? "confirmado_registro_publico" : "parcialmente_confirmado",
            sourceIds: comp.sourceIds || [],
            lastVerifiedAt: comp.lastAuditDate || "2026-12-09",
            createdAt: comp.createdAt || "2026-12-09T00:00:00Z",
          });
        }
        groupIdByNormalizedName.set(key, autoGroupId);
        resolvedGroupId = autoGroupId;
      }
    }

    const normalizedCompany: Company = {
      ...comp,
      businessGroupId: resolvedGroupId,
      operatingCountry: comp.operatingCountry || "Brasil",
      economicSector: comp.economicSector || inferredTax.sector,
      economicSegments: comp.economicSegments || [inferredTax.segment],
      economicSpecialty: comp.economicSpecialty || inferredTax.specialty,
      verificationStatus:
        comp.verificationStatus ||
        (comp.confidenceLevel === "alto"
          ? "confirmado_registro_publico"
          : comp.confidenceLevel === "baixo"
          ? "pendente_verificacao"
          : "parcialmente_confirmado"),
    };
    companiesMap.set(comp.id, normalizedCompany);

    // Converte marcas listadas em Company.brands em registros Brand se ainda não existirem
    if (Array.isArray(comp.brands)) {
      for (const brandName of comp.brands) {
        const cleanBrand = brandName.trim();
        if (!cleanBrand) continue;
        const brandSlug = slugifyCompanyName(cleanBrand);
        const already = Array.from(brandsMap.values()).find(
          (b) => normalizeLocationName(b.name) === normalizeLocationName(cleanBrand)
        );
        if (!already) {
          brandsMap.set(`brand-auto-${brandSlug}`, {
            id: `brand-auto-${brandSlug}`,
            slug: brandSlug,
            name: cleanBrand,
            logoPending: true,
            description: `Marca comercial associada a ${comp.name}.`,
            businessGroupId: resolvedGroupId,
            ownerCompanyId: comp.id,
            segment: inferredTax.segment,
            productsOrServices: [],
            officialWebsite: comp.websiteUrl || null,
            operatingCountries: ["Brasil"],
            status: "ativa",
            verificationStatus: "parcialmente_confirmado",
            sourceIds: [],
            lastVerifiedAt: comp.lastAuditDate || "2026-12-09",
            createdAt: comp.createdAt || "2026-12-09T00:00:00Z",
          });
        }
      }
    }

    // Projeta Company.units existentes para Establishments individuais (sem duplicar caso SEED_ESTABLISHMENTS já tenha)
    const hasExplicitSeedUnits = SEED_ESTABLISHMENTS.some((e) => e.companyId === comp.id);
    if (!hasExplicitSeedUnits) {
      const legacyUnits = Array.isArray(comp.units) && comp.units.length > 0 ? comp.units : [];
      if (legacyUnits.length > 0) {
        legacyUnits.forEach((u, idx) => {
          const estId = `est-leg-${comp.id}-${u.id || idx}`;
          if (establishmentsMap.has(estId)) return;
          const mappedType = mapLegacyUnitTypeToCategoryGroup(u.unitType, comp.segment);
          const isHeadquarters = u.unitType === "Matriz" || idx === 0;
          const sameCityAsCompany =
            normalizeLocationName(u.city) === normalizeLocationName(comp.cityName) && u.state === comp.state;
          const coords = isHeadquarters && sameCityAsCompany && comp.coordinates ? comp.coordinates : null;
          const accuracy =
            coords?.precision === "unidade"
              ? "exata"
              : coords
              ? "aproximada"
              : "pendente";

          establishmentsMap.set(estId, {
            id: estId,
            slug: slugifyCompanyName(`${comp.name}-${u.name}-${u.city}`),
            unitName: u.name,
            businessGroupId: resolvedGroupId,
            companyId: comp.id,
            brandIds: Array.from(brandsMap.values())
              .filter((b) => b.ownerCompanyId === comp.id)
              .map((b) => b.id),
            relationshipType: "propria",
            categoryGroup: mappedType.categoryGroup,
            establishmentType: mappedType.label,
            economicTaxonomy: {
              sector: inferredTax.sector,
              segment: inferredTax.segment,
              specialty: inferredTax.specialty,
              productsOrServices: [],
              cnaes: comp.cnae ? [{ code: comp.cnae.split(" ")[0] || comp.cnae, description: comp.cnae, isPrimary: true }] : undefined,
            },
            country: "Brasil",
            countryCode: "BR",
            state: u.state,
            city: u.city,
            cityIbgeId: sameCityAsCompany ? comp.cityIbgeId : undefined,
            neighborhood: u.neighborhood || (isHeadquarters ? comp.neighborhood : undefined),
            address: u.address || null,
            coordinates: coords,
            locationAccuracy: accuracy,
            officialUrl: comp.websiteUrl || null,
            operationalStatus: u.status?.toLowerCase().includes("encerrad") ? "encerrado" : "ativo",
            verificationStatus:
              u.address && u.address !== "Não confirmado"
                ? "confirmado_registro_publico"
                : "parcialmente_confirmado",
            sourceIds: [],
            pendingFields: !coords ? ["coordinates"] : [],
            lastVerifiedAt: comp.lastAuditDate || "2026-12-09",
            createdAt: comp.createdAt || "2026-12-09T00:00:00Z",
          });
        });
      } else {
        // Empresa sem array de unidades explícitas recebe 1 estabelecimento representativo da sede documentada
        const estId = `est-sede-${comp.id}`;
        const mappedType = mapLegacyUnitTypeToCategoryGroup("Matriz", comp.segment);
        const accuracy =
          comp.coordinates?.precision === "unidade"
            ? "exata"
            : comp.coordinates
            ? "aproximada"
            : "pendente";
        establishmentsMap.set(estId, {
          id: estId,
          slug: slugifyCompanyName(`${comp.name}-${comp.cityName}`),
          unitName: `${comp.name} — Unidade Principal (${comp.cityName})`,
          businessGroupId: resolvedGroupId,
          companyId: comp.id,
          brandIds: [],
          relationshipType: "propria",
          categoryGroup:
            comp.segment === "Indústria & Energia" ? "industrial" : mappedType.categoryGroup,
          establishmentType:
            comp.segment === "Indústria & Energia" ? "Unidade operacional / Matriz" : "Matriz",
          economicTaxonomy: {
            sector: inferredTax.sector,
            segment: inferredTax.segment,
            specialty: inferredTax.specialty,
            productsOrServices: [],
            cnaes: comp.cnae ? [{ code: comp.cnae.split(" ")[0] || comp.cnae, description: comp.cnae, isPrimary: true }] : undefined,
          },
          country: "Brasil",
          countryCode: "BR",
          state: comp.state,
          city: comp.cityName,
          cityIbgeId: comp.cityIbgeId,
          neighborhood: comp.neighborhood,
          address: comp.mainAddress || null,
          coordinates: comp.coordinates || null,
          locationAccuracy: accuracy,
          officialUrl: comp.websiteUrl || null,
          operationalStatus: "ativo",
          verificationStatus: comp.confidenceLevel === "alto" ? "confirmado_registro_publico" : "parcialmente_confirmado",
          sourceIds: [],
          pendingFields: !comp.mainAddress ? ["address"] : [],
          lastVerifiedAt: comp.lastAuditDate || "2026-12-09",
          createdAt: comp.createdAt || "2026-12-09T00:00:00Z",
        });
      }
    }
  }

  for (const se of SEED_ESTABLISHMENTS) establishmentsMap.set(se.id, se);
  for (const ce of customOverrides?.establishments || []) establishmentsMap.set(ce.id, ce);

  for (const act of SEED_ESTABLISHMENT_ACTIVITIES) activitiesMap.set(act.id, act);
  for (const ca of customOverrides?.activities || []) activitiesMap.set(ca.id, ca);

  const historyMap = new Map<string, EstablishmentHistoryEvent>();
  for (const h of SEED_HISTORY_EVENTS) historyMap.set(h.id, h);
  for (const h of customOverrides?.history || []) historyMap.set(h.id, h);

  const baseDataset: NationalDirectoryDataset = {
    groups: Array.from(groupsMap.values()),
    companies: Array.from(companiesMap.values()),
    brands: Array.from(brandsMap.values()),
    establishments: Array.from(establishmentsMap.values()),
    activities: Array.from(activitiesMap.values()),
    sources: Array.from(sourcesMap.values()),
    history: Array.from(historyMap.values()),
    duplicates: [],
  };

  const detectedDuplicates = detectDirectoryDuplicates(baseDataset);
  const overrideDuplicatesById = new Map<string, DuplicateCandidate>();
  for (const d of customOverrides?.duplicates || []) {
    overrideDuplicatesById.set(d.id, d);
  }
  const mergedDuplicatesMap = new Map<string, DuplicateCandidate>();
  for (const cand of detectedDuplicates) {
    const saved = overrideDuplicatesById.get(cand.id);
    mergedDuplicatesMap.set(cand.id, saved ? { ...cand, ...saved } : cand);
  }
  for (const saved of overrideDuplicatesById.values()) {
    if (!mergedDuplicatesMap.has(saved.id)) {
      mergedDuplicatesMap.set(saved.id, saved);
    }
  }
  baseDataset.duplicates = Array.from(mergedDuplicatesMap.values());
  return baseDataset;
}

/**
 * Calcula indicadores do Grupo Empresarial (§7.2):
 * - Nunca duplica o mesmo estabelecimento;
 * - Nunca conta unidades `pendente_confirmacao` ou `encerrado` / `desativado` como confirmadas ativas;
 * - Separa explicitamente registros históricos/encerrados e pendentes.
 */
export function computeGroupMetrics(
  groupId: string,
  dataset: NationalDirectoryDataset
): GroupComputedMetrics {
  const companies = dataset.companies.filter((c) => c.businessGroupId === groupId);
  const companyIds = new Set(companies.map((c) => c.id));
  const brands = dataset.brands.filter(
    (b) => b.businessGroupId === groupId || (b.ownerCompanyId && companyIds.has(b.ownerCompanyId))
  );

  // Deduplica por ID para garantir contagem única mesmo se houver múltiplos vínculos
  const uniqueEstMap = new Map<string, Establishment>();
  for (const est of dataset.establishments) {
    if (est.businessGroupId === groupId || companyIds.has(est.companyId)) {
      uniqueEstMap.set(est.id, est);
    }
  }
  const allGroupEst = Array.from(uniqueEstMap.values());

  const historicalStatuses = new Set(["encerrado", "desativado", "informacao_historica"]);
  const pendingStatuses = new Set(["pendente_confirmacao", "situacao_desconhecida"]);

  let historicalOrClosedCount = 0;
  let pendingConfirmationCount = 0;
  const confirmedActive: Establishment[] = [];

  for (const est of allGroupEst) {
    if (historicalStatuses.has(est.operationalStatus) || est.verificationStatus === "informacao_historica") {
      historicalOrClosedCount++;
    } else if (pendingStatuses.has(est.operationalStatus)) {
      pendingConfirmationCount++;
    } else {
      confirmedActive.push(est);
    }
  }

  let totalFactories = 0;
  let totalStores = 0;
  let totalOwnStores = 0;
  let totalFranchiseOrPartnerStores = 0;
  let totalDistributionCenters = 0;
  let totalAdministrativeUnits = 0;
  let totalTechnicalUnits = 0;
  let totalServiceUnits = 0;
  let totalHealthEducationUnits = 0;

  const statesSet = new Set<Establishment["state"]>();
  const municipalitiesSet = new Set<string>();

  for (const est of confirmedActive) {
    statesSet.add(est.state);
    municipalitiesSet.add(`${est.state}:${normalizeLocationName(est.city)}`);

    if (est.categoryGroup === "industrial") totalFactories++;
    else if (est.categoryGroup === "comercial") {
      totalStores++;
      if (est.relationshipType === "propria") totalOwnStores++;
      else totalFranchiseOrPartnerStores++;
    } else if (est.categoryGroup === "logistica") totalDistributionCenters++;
    else if (est.categoryGroup === "administrativo") totalAdministrativeUnits++;
    else if (est.categoryGroup === "tecnologia_pesquisa") totalTechnicalUnits++;
    else if (est.categoryGroup === "servicos") totalServiceUnits++;
    else if (est.categoryGroup === "saude_educacao") totalHealthEducationUnits++;
  }

  return {
    totalCompanies: companies.length,
    totalBrands: brands.length,
    totalConfirmedEstablishments: confirmedActive.length,
    totalFactories,
    totalStores,
    totalOwnStores,
    totalFranchiseOrPartnerStores,
    totalDistributionCenters,
    totalAdministrativeUnits,
    totalTechnicalUnits,
    totalServiceUnits,
    totalHealthEducationUnits,
    statesWithPresence: Array.from(statesSet).sort(),
    municipalitiesCount: municipalitiesSet.size,
    historicalOrClosedCount,
    pendingConfirmationCount,
  };
}

/**
 * §23 Controle de Duplicidade — nunca realiza fusão automática; apenas sinaliza para revisão humana.
 */
export function detectDirectoryDuplicates(dataset: NationalDirectoryDataset): DuplicateCandidate[] {
  const candidates: DuplicateCandidate[] = [];
  const seenPairs = new Set<string>();
  const now = new Date().toISOString().slice(0, 10);

  const pushCandidate = (cand: DuplicateCandidate) => {
    const key = [cand.entityType, cand.primaryId, cand.candidateId].sort().join("::");
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    candidates.push(cand);
  };

  // 1. Empresas com mesmo CNPJ ou nomes muito semelhantes no mesmo estado
  for (let i = 0; i < dataset.companies.length; i++) {
    for (let j = i + 1; j < dataset.companies.length; j++) {
      const a = dataset.companies[i];
      const b = dataset.companies[j];
      const cnpjA = (a.cnpj || "").replace(/\D/g, "");
      const cnpjB = (b.cnpj || "").replace(/\D/g, "");

      if (cnpjA.length >= 8 && cnpjB.length >= 8 && cnpjA.slice(0, 8) === cnpjB.slice(0, 8)) {
        pushCandidate({
          id: `dup-comp-${a.id}-${b.id}`,
          entityType: "company",
          primaryId: a.id,
          primaryLabel: a.name,
          candidateId: b.id,
          candidateLabel: b.name,
          matchReasons: [cnpjA === cnpjB ? "cnpj" : "filial_pj"],
          confidence: cnpjA === cnpjB ? "alto" : "medio",
          status: "pendente_revisao",
          notes:
            cnpjA === cnpjB
              ? "Mesmo CNPJ completo detectado. Validar antes de qualquer unificação."
              : "Mesma raiz de CNPJ (matriz/filial). Manter separadas se forem estabelecimentos distintos.",
          detectedAt: now,
        });
      } else if (
        a.state === b.state &&
        normalizeLocationName(a.name).length >= 5 &&
        normalizeLocationName(a.name) === normalizeLocationName(b.name)
      ) {
        pushCandidate({
          id: `dup-comp-name-${a.id}-${b.id}`,
          entityType: "company",
          primaryId: a.id,
          primaryLabel: a.name,
          candidateId: b.id,
          candidateLabel: b.name,
          matchReasons: ["nome_semelhante"],
          confidence: "medio",
          status: "pendente_revisao",
          notes: "Nomes idênticos na mesma UF; revisar razão social e CNPJ.",
          detectedAt: now,
        });
      }
    }
  }

  // 2. Estabelecimentos duplicados no mesmo endereço+município ou nome muito próximo na mesma cidade
  for (let i = 0; i < dataset.establishments.length; i++) {
    for (let j = i + 1; j < dataset.establishments.length; j++) {
      const a = dataset.establishments[i];
      const b = dataset.establishments[j];
      if (a.state !== b.state || normalizeLocationName(a.city) !== normalizeLocationName(b.city)) {
        continue;
      }
      const normAddrA = normalizeLocationName(a.address || "");
      const normAddrB = normalizeLocationName(b.address || "");
      if (normAddrA.length >= 10 && normAddrA === normAddrB) {
        pushCandidate({
          id: `dup-est-addr-${a.id}-${b.id}`,
          entityType: "establishment",
          primaryId: a.id,
          primaryLabel: `${a.unitName} (${a.city}/${a.state})`,
          candidateId: b.id,
          candidateLabel: `${b.unitName} (${b.city}/${b.state})`,
          matchReasons: ["endereco"],
          confidence: "alto",
          status: "pendente_revisao",
          notes: "Mesmo endereço confirmado na mesma cidade; verificar se são unidades distintas no mesmo complexo ou duplicidade.",
          detectedAt: now,
        });
      } else if (normalizeLocationName(a.unitName) === normalizeLocationName(b.unitName)) {
        pushCandidate({
          id: `dup-est-name-${a.id}-${b.id}`,
          entityType: "establishment",
          primaryId: a.id,
          primaryLabel: `${a.unitName} (${a.city}/${a.state})`,
          candidateId: b.id,
          candidateLabel: `${b.unitName} (${b.city}/${b.state})`,
          matchReasons: ["nome_semelhante"],
          confidence: "medio",
          status: "pendente_revisao",
          notes: "Mesmo nome de unidade no mesmo município.",
          detectedAt: now,
        });
      }
    }
  }

  // 3. Marcas com nomes idênticos ou muito próximos
  for (let i = 0; i < dataset.brands.length; i++) {
    for (let j = i + 1; j < dataset.brands.length; j++) {
      const a = dataset.brands[i];
      const b = dataset.brands[j];
      const normA = normalizeLocationName(a.name);
      const normB = normalizeLocationName(b.name);
      if (normA.length >= 3 && normA === normB) {
        pushCandidate({
          id: `dup-brand-${a.id}-${b.id}`,
          entityType: "brand",
          primaryId: a.id,
          primaryLabel: a.name,
          candidateId: b.id,
          candidateLabel: b.name,
          matchReasons: ["marca_igual"],
          confidence: "alto",
          status: "pendente_revisao",
          notes: "Marcas com o mesmo nome normalizado; validar titularidade e vínculo de grupo antes de unificar.",
          detectedAt: now,
        });
      }
    }
  }

  return candidates;
}

/**
 * §2.2 Preservação dos dados — gera snapshot completo pré-migração para auditoria e garantia de zero perdas.
 */
export function createDirectoryMigrationSnapshot(params: {
  companies: Company[];
  reviews: Review[];
  salaries: SalaryReport[];
  interviews: InterviewReport[];
  directory: NationalDirectoryDataset;
}) {
  return {
    version: "empregometro-directory-v2.0",
    createdAt: new Date().toISOString(),
    legacyCounts: {
      companies: params.companies.length,
      reviews: params.reviews.length,
      salaries: params.salaries.length,
      interviews: params.interviews.length,
    },
    directoryCounts: {
      groups: params.directory.groups.length,
      companies: params.directory.companies.length,
      brands: params.directory.brands.length,
      establishments: params.directory.establishments.length,
      activities: params.directory.activities.length,
      sources: params.directory.sources.length,
      history: params.directory.history.length,
      duplicateCandidates: params.directory.duplicates.length,
    },
    preservedExistingCompanyIds: params.companies.map((c) => c.id),
    preservedAllLegacyCompanies: params.companies.every((c) =>
      params.directory.companies.some((dc) => dc.id === c.id)
    ),
  };
}
