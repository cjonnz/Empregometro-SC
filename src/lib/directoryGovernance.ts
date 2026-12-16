import type {
  Brand,
  BusinessGroup,
  Company,
  CompanySegment,
  DirectorySource,
  DirectorySourceType,
  DuplicateCandidate,
  Establishment,
  EstablishmentActivity,
  EstablishmentCategoryGroup,
  EstablishmentHistoryEvent,
  EstablishmentHistoryEventType,
  EstablishmentOperationalStatus,
  EstablishmentPhoto,
  LocationAccuracy,
  NationalDirectoryDataset,
  OfficialCnaeEntry,
  OperationRelationshipType,
  UFState,
  VerificationStatus,
} from "../types";
import { ESTABLISHMENT_TYPE_CATALOG } from "../data/economicTaxonomy";
import { normalizeLocationName, safeExternalUrl, slugifyCompanyName } from "./companyMetrics";

export const VALID_UF_STATES: readonly UFState[] = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
  "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

const HISTORICAL_STATUSES = new Set<string>(["encerrado", "desativado"]);
const UNKNOWN_STATUSES = new Set<string>(["situacao_desconhecida", "pendente_confirmacao"]);

const VALID_RELATIONSHIP_TYPES: readonly OperationRelationshipType[] = [
  "propria",
  "franquia",
  "revendedor",
  "distribuidor",
  "concessionario",
  "parceiro_comercial",
  "operador_independente",
  "terceirizada",
];

const VALID_CATEGORY_GROUPS: readonly EstablishmentCategoryGroup[] = [
  "industrial",
  "comercial",
  "administrativo",
  "logistica",
  "tecnologia_pesquisa",
  "servicos",
  "saude_educacao",
  "outro",
];

const VALID_OPERATIONAL_STATUSES: readonly EstablishmentOperationalStatus[] = [
  "ativo",
  "em_implantacao",
  "temporariamente_fechado",
  "encerrado",
  "desativado",
  "situacao_desconhecida",
  "pendente_confirmacao",
];

const VALID_VERIFICATION_STATUSES: readonly VerificationStatus[] = [
  "confirmado_fonte_oficial",
  "confirmado_registro_publico",
  "confirmado_fontes_independentes",
  "parcialmente_confirmado",
  "pendente_verificacao",
  "informacao_historica",
  "informacao_divergente",
];

// Limites geográficos aproximados do território brasileiro (inclui ilhas oceânicas até Fernando de Noronha)
export function validateBrazilCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined
): { valid: boolean; reason?: string } {
  if (lat === null || lat === undefined || lng === null || lng === undefined) {
    return { valid: true };
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { valid: false, reason: "Latitude/longitude inválidas (NaN)." };
  }
  if (Math.abs(lat) < 0.001 && Math.abs(lng) < 0.001) {
    return { valid: false, reason: "Coordenada (0, 0) não permitida; deixe pendente se não confirmada." };
  }
  if (lat < -33.8 || lat > 5.35 || lng < -74.1 || lng > -32.2) {
    return {
      valid: false,
      reason: `Coordenadas (${lat}, ${lng}) fora dos limites geográficos do Brasil.`,
    };
  }
  return { valid: true };
}

/**
 * §27 Guardrail de Privacidade: detecta CPF ou e-mails/telefones pessoais em textos corporativos
 */
export function containsDisallowedPersonalPii(text: string): { hasPii: boolean; reason?: string } {
  const clean = (text || "").trim();
  if (!clean) return { hasPii: false };
  if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.test(clean)) {
    return { hasPii: true, reason: "Detectado padrão de CPF pessoal; remova dados de pessoas físicas." };
  }
  if (/@(gmail|hotmail|outlook|yahoo|icloud|uol|bol)\.com(\.br)?\b/i.test(clean)) {
    return {
      hasPii: true,
      reason: "Detectado e-mail pessoal em registro público do diretório; use apenas canais institucionais.",
    };
  }
  return { hasPii: false };
}

export function validateAndFormatCnpj(raw?: string | null): {
  valid: boolean;
  cnpj?: string;
  digits: string;
  error?: string;
} {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { valid: true, cnpj: undefined, digits: "" };
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length !== 14) {
    return {
      valid: false,
      digits,
      error: "CNPJ deve conter exatamente 14 dígitos numéricos.",
    };
  }
  if (/^(\d)\1{13}$/.test(digits)) {
    return {
      valid: false,
      digits,
      error: "CNPJ inválido (sequência repetida não permitida).",
    };
  }

  const calcDigit = (base: string, weights: number[]): number => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += Number(base[i]) * weights[i];
    }
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const d1 = calcDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calcDigit(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (Number(digits[12]) !== d1 || Number(digits[13]) !== d2) {
    return {
      valid: false,
      digits,
      error: "Dígitos verificadores do CNPJ inválidos.",
    };
  }

  const formatted = `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  return { valid: true, cnpj: formatted, digits };
}

// ============================================================================
// §24 INDICADORES INTERNOS E FILTROS DE QUALIDADE DO DIRETÓRIO
// ============================================================================

export type DirectoryQualityFilter =
  | "all"
  | "complete"
  | "incomplete"
  | "pending_address"
  | "pending_coordinates"
  | "pending_logos"
  | "pending_sources"
  | "duplicates"
  | "unknown_status"
  | "historical"
  | "outdated";

export interface DirectoryAdminIndicators {
  totalGroups: number;
  totalCompanies: number;
  totalBrands: number;
  totalEstablishments: number;
  completeEstablishmentsCount: number;
  incompleteEstablishmentsCount: number;
  pendingAddressCount: number;
  pendingCoordinatesCount: number;
  pendingLogosCount: number;
  pendingSourcesCount: number;
  pendingDuplicatesCount: number;
  unknownStatusCount: number;
  historicalCount: number;
  outdatedCount: number;
  pendingDuplicateEntityIds: Set<string>;
}

export function isEstablishmentPendingAddress(est: Establishment): boolean {
  return (
    !est.address ||
    est.address.trim().length < 5 ||
    est.address.toLowerCase().includes("não confirmado") ||
    Boolean(est.pendingFields?.includes("address"))
  );
}

export function isEstablishmentPendingCoordinates(est: Establishment): boolean {
  return (
    !est.coordinates ||
    est.locationAccuracy === "pendente" ||
    Boolean(est.pendingFields?.includes("coordinates"))
  );
}

export function isEstablishmentOutdated(
  est: Establishment,
  maxAgeDays = 180,
  referenceDateIso = new Date().toISOString().slice(0, 10)
): boolean {
  const verifiedMs = Date.parse(est.lastVerifiedAt || "");
  const refMs = Date.parse(referenceDateIso);
  if (Number.isNaN(verifiedMs) || Number.isNaN(refMs)) return true;
  const diffDays = (refMs - verifiedMs) / (1000 * 60 * 60 * 24);
  return diffDays > maxAgeDays;
}

export function isEstablishmentComplete(est: Establishment): boolean {
  return (
    !isEstablishmentPendingAddress(est) &&
    !isEstablishmentPendingCoordinates(est) &&
    est.sourceIds.length > 0 &&
    (est.pendingFields?.length || 0) === 0 &&
    est.verificationStatus !== "pendente_verificacao" &&
    !UNKNOWN_STATUSES.has(est.operationalStatus)
  );
}

export function computeDirectoryAdminIndicators(
  dataset: NationalDirectoryDataset,
  options?: { maxAgeDays?: number; referenceDateIso?: string }
): DirectoryAdminIndicators {
  const maxAgeDays = options?.maxAgeDays ?? 180;
  const referenceDateIso = options?.referenceDateIso ?? new Date().toISOString().slice(0, 10);

  const pendingDuplicates = dataset.duplicates.filter((d) => d.status === "pendente_revisao");
  const pendingDuplicateEntityIds = new Set<string>();
  for (const dup of pendingDuplicates) {
    pendingDuplicateEntityIds.add(dup.primaryId);
    pendingDuplicateEntityIds.add(dup.candidateId);
  }

  let completeEstablishmentsCount = 0;
  let incompleteEstablishmentsCount = 0;
  let pendingAddressCount = 0;
  let pendingCoordinatesCount = 0;
  let pendingSourcesCount = 0;
  let unknownStatusCount = 0;
  let historicalCount = 0;
  let outdatedCount = 0;

  for (const est of dataset.establishments) {
    if (isEstablishmentPendingAddress(est)) pendingAddressCount++;
    if (isEstablishmentPendingCoordinates(est)) pendingCoordinatesCount++;
    if (est.sourceIds.length === 0) pendingSourcesCount++;
    if (UNKNOWN_STATUSES.has(est.operationalStatus)) unknownStatusCount++;
    if (HISTORICAL_STATUSES.has(est.operationalStatus) || est.verificationStatus === "informacao_historica") {
      historicalCount++;
    }
    if (isEstablishmentOutdated(est, maxAgeDays, referenceDateIso)) outdatedCount++;

    if (isEstablishmentComplete(est)) completeEstablishmentsCount++;
    else incompleteEstablishmentsCount++;
  }

  const pendingLogosCount =
    dataset.groups.filter((g) => g.logoPending || !g.officialLogoUrl).length +
    dataset.brands.filter((b) => b.logoPending || !b.logoUrl).length +
    dataset.companies.filter((c) => !c.logoUrl).length;

  return {
    totalGroups: dataset.groups.length,
    totalCompanies: dataset.companies.length,
    totalBrands: dataset.brands.length,
    totalEstablishments: dataset.establishments.length,
    completeEstablishmentsCount,
    incompleteEstablishmentsCount,
    pendingAddressCount,
    pendingCoordinatesCount,
    pendingLogosCount,
    pendingSourcesCount,
    pendingDuplicatesCount: pendingDuplicates.length,
    unknownStatusCount,
    historicalCount,
    outdatedCount,
    pendingDuplicateEntityIds,
  };
}

export function filterDirectoryAdminEstablishments(
  dataset: NationalDirectoryDataset,
  filter: DirectoryQualityFilter,
  searchTerm = "",
  options?: { maxAgeDays?: number; referenceDateIso?: string }
): Establishment[] {
  const maxAgeDays = options?.maxAgeDays ?? 180;
  const referenceDateIso = options?.referenceDateIso ?? new Date().toISOString().slice(0, 10);
  const indicators = computeDirectoryAdminIndicators(dataset, { maxAgeDays, referenceDateIso });
  const companiesById = new Map(dataset.companies.map((c) => [c.id, c]));
  const groupsById = new Map(dataset.groups.map((g) => [g.id, g]));
  const q = normalizeLocationName(searchTerm);

  return dataset.establishments.filter((est) => {
    const company = companiesById.get(est.companyId);
    const group = est.businessGroupId ? groupsById.get(est.businessGroupId) : undefined;
    const companyLogoPending = !company?.logoUrl;
    const groupLogoPending = Boolean(group && (group.logoPending || !group.officialLogoUrl));

    if (filter === "complete" && !isEstablishmentComplete(est)) return false;
    if (filter === "incomplete" && isEstablishmentComplete(est)) return false;
    if (filter === "pending_address" && !isEstablishmentPendingAddress(est)) return false;
    if (filter === "pending_coordinates" && !isEstablishmentPendingCoordinates(est)) return false;
    if (filter === "pending_logos" && !companyLogoPending && !groupLogoPending) return false;
    if (filter === "pending_sources" && est.sourceIds.length > 0) return false;
    if (
      filter === "duplicates" &&
      !indicators.pendingDuplicateEntityIds.has(est.id) &&
      !indicators.pendingDuplicateEntityIds.has(est.companyId)
    ) {
      return false;
    }
    if (filter === "unknown_status" && !UNKNOWN_STATUSES.has(est.operationalStatus)) return false;
    if (
      filter === "historical" &&
      !HISTORICAL_STATUSES.has(est.operationalStatus) &&
      est.verificationStatus !== "informacao_historica"
    ) {
      return false;
    }
    if (filter === "outdated" && !isEstablishmentOutdated(est, maxAgeDays, referenceDateIso)) {
      return false;
    }

    if (q) {
      const hay = normalizeLocationName(
        [
          est.unitName,
          est.city,
          est.state,
          est.address || "",
          est.establishmentType,
          company?.name || "",
          company?.cnpj || "",
          group?.tradeName || "",
        ].join(" ")
      );
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// ============================================================================
// §23 RESOLUÇÃO MANUAL DE DUPLICIDADE (NUNCA AUTOMÁTICA)
// ============================================================================

export function resolveDuplicateCandidate(
  candidate: DuplicateCandidate,
  decision: "separados_confirmado" | "fundido_manual",
  options: {
    notes: string;
    sourceLabel?: string;
    recordedAt?: string;
  }
): {
  updatedCandidate: DuplicateCandidate;
  historyEvent: EstablishmentHistoryEvent;
} {
  const cleanNotes = options.notes.trim() || (
    decision === "separados_confirmado"
      ? "Validado manualmente: tratam-se de entidades ou unidades distintas."
      : "Unificação manual confirmada após verificação de CNPJ, endereço e fontes."
  );
  const nowIso = options.recordedAt || new Date().toISOString();

  const updatedCandidate: DuplicateCandidate = {
    ...candidate,
    status: decision,
    notes: cleanNotes,
  };

  const historyEvent: EstablishmentHistoryEvent = {
    id: `hist-dup-${candidate.id.replace(/[^a-zA-Z0-9_-]/g, "")}-${Date.now().toString(36)}`,
    entityType: candidate.entityType === "company" ? "company" : candidate.entityType === "brand" ? "brand" : "establishment",
    entityId: candidate.primaryId,
    eventType: decision === "fundido_manual" ? "incorporacao" : "correcao_cadastral",
    fieldChanged: "duplicateResolution",
    previousValue: `${candidate.primaryLabel} <> ${candidate.candidateLabel} (pendente_revisao)`,
    newValue: decision,
    eventDate: nowIso.slice(0, 10),
    recordedAt: nowIso,
    sourceLabel: options.sourceLabel || "Auditoria administrativa de duplicidades",
    notes: cleanNotes,
  };

  return { updatedCandidate, historyEvent };
}

export function executeManualDuplicateMerge(
  candidate: DuplicateCandidate,
  options: {
    keepId: string;
    mergeId: string;
    notes: string;
    sourceLabel?: string;
    dataset: NationalDirectoryDataset;
    recordedAt?: string;
  }
): {
  error?: string;
  delta?: {
    groups?: BusinessGroup[];
    companies?: Company[];
    brands?: Brand[];
    establishments?: Establishment[];
    activities?: EstablishmentActivity[];
    duplicates: DuplicateCandidate[];
    history: EstablishmentHistoryEvent[];
  };
  nextDataset?: NationalDirectoryDataset;
  summary?: string;
} {
  const cleanNotes = (options.notes || "").trim();
  if (cleanNotes.length < 8) {
    return {
      error:
        "Para executar unificação manual, informe justificativa detalhada (mín. 8 caracteres) confirmando documentos e fontes.",
    };
  }

  const { keepId, mergeId, dataset } = options;
  const pairMatches =
    keepId !== mergeId &&
    ((keepId === candidate.primaryId && mergeId === candidate.candidateId) ||
      (keepId === candidate.candidateId && mergeId === candidate.primaryId));

  if (!pairMatches) {
    return {
      error: "Os IDs selecionados para manter e incorporar não correspondem ao par sinalizado.",
    };
  }

  const nowIso = options.recordedAt || new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const sourceLabel = options.sourceLabel?.trim() || "Unificação manual auditada no console administrativo";
  const uniq = <T>(arr: T[]) => Array.from(new Set(arr));

  const deltaCompanies: Company[] = [];
  const deltaBrands: Brand[] = [];
  const deltaEstablishments: Establishment[] = [];
  const deltaActivities: EstablishmentActivity[] = [];
  const extraHistory: EstablishmentHistoryEvent[] = [];
  let summary = "";

  if (candidate.entityType === "establishment") {
    const keepEst = dataset.establishments.find((e) => e.id === keepId);
    const mergeEst = dataset.establishments.find((e) => e.id === mergeId);
    if (!keepEst || !mergeEst) {
      return { error: "Um dos estabelecimentos da duplicidade não foi localizado no catálogo." };
    }

    const repointedActivities = dataset.activities
      .filter((a) => a.establishmentId === mergeEst.id)
      .map((a) => ({
        ...a,
        establishmentId: keepEst.id,
        role: "secundaria" as const,
      }));
    deltaActivities.push(...repointedActivities);

    const mergedSecondaryTypes = uniq([
      ...(keepEst.secondaryTypes || []),
      ...(mergeEst.secondaryTypes || []),
      ...(mergeEst.establishmentType !== keepEst.establishmentType ? [mergeEst.establishmentType] : []),
    ]);

    const mergedAddress = keepEst.address || mergeEst.address || null;
    const mergedCoordinates = keepEst.coordinates || mergeEst.coordinates || null;
    const mergedLocationAccuracy: LocationAccuracy = mergedCoordinates
      ? keepEst.coordinates
        ? keepEst.locationAccuracy
        : mergeEst.locationAccuracy
      : "pendente";
    const mergedSources = uniq([...keepEst.sourceIds, ...mergeEst.sourceIds]);
    const pendingFields: string[] = [];
    if (!mergedAddress) pendingFields.push("address");
    if (!mergedCoordinates) pendingFields.push("coordinates");
    if (mergedSources.length === 0) pendingFields.push("sources");

    const updatedKeep: Establishment = {
      ...keepEst,
      brandIds: uniq([...keepEst.brandIds, ...mergeEst.brandIds]),
      sourceIds: mergedSources,
      secondaryTypes: mergedSecondaryTypes.length ? mergedSecondaryTypes : undefined,
      secondaryActivityIds: uniq([
        ...(keepEst.secondaryActivityIds || []),
        ...repointedActivities.map((a) => a.id),
      ]),
      address: mergedAddress,
      postalCode: keepEst.postalCode || mergeEst.postalCode || null,
      coordinates: mergedCoordinates,
      locationAccuracy: mergedLocationAccuracy,
      officialUrl: keepEst.officialUrl || mergeEst.officialUrl || null,
      photos: [...(keepEst.photos || []), ...(mergeEst.photos || [])].slice(0, 20),
      pendingFields,
      lastVerifiedAt: todayIso,
      updatedAt: nowIso,
    };

    const updatedMerged: Establishment = {
      ...mergeEst,
      operationalStatus: "desativado",
      closedAt: mergeEst.closedAt || todayIso,
      verificationStatus: "informacao_historica",
      lastVerifiedAt: todayIso,
      updatedAt: nowIso,
    };

    deltaEstablishments.push(updatedKeep, updatedMerged);
    extraHistory.push({
      id: `hist-merge-est-${keepEst.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-${Date.now().toString(36)}`,
      entityType: "establishment",
      entityId: keepEst.id,
      eventType: "incorporacao",
      fieldChanged: "mergedFrom",
      previousValue: mergeEst.unitName,
      newValue: keepEst.unitName,
      eventDate: todayIso,
      recordedAt: nowIso,
      sourceLabel,
      notes: `Unidade incorporada manualmente a partir de ${mergeEst.id}. ${cleanNotes}`,
    });
    summary = `Estabelecimento "${mergeEst.unitName}" desativado com histórico preservado e consolidado em "${keepEst.unitName}".`;
  } else if (candidate.entityType === "company") {
    const keepComp = dataset.companies.find((c) => c.id === keepId);
    const mergeComp = dataset.companies.find((c) => c.id === mergeId);
    if (!keepComp || !mergeComp) {
      return { error: "Uma das empresas PJ da duplicidade não foi localizada no catálogo." };
    }

    const updatedKeep: Company = {
      ...keepComp,
      cnpj: keepComp.cnpj || mergeComp.cnpj,
      websiteUrl: keepComp.websiteUrl || mergeComp.websiteUrl,
      logoUrl: keepComp.logoUrl || mergeComp.logoUrl,
      businessGroupId: keepComp.businessGroupId ?? mergeComp.businessGroupId ?? null,
      economicSector: keepComp.economicSector || mergeComp.economicSector,
      economicSegments: uniq([
        ...(keepComp.economicSegments || []),
        ...(mergeComp.economicSegments || []),
      ]),
      sourceIds: uniq([...(keepComp.sourceIds || []), ...(mergeComp.sourceIds || [])]),
    };
    deltaCompanies.push(updatedKeep);

    for (const est of dataset.establishments) {
      if (est.companyId === mergeComp.id) {
        deltaEstablishments.push({
          ...est,
          companyId: keepComp.id,
          updatedAt: nowIso,
        });
      }
    }

    for (const br of dataset.brands) {
      const touchesOwner = br.ownerCompanyId === mergeComp.id;
      const touchesOperating = Boolean(br.operatingCompanyIds?.includes(mergeComp.id));
      if (touchesOwner || touchesOperating) {
        deltaBrands.push({
          ...br,
          ownerCompanyId: touchesOwner ? keepComp.id : br.ownerCompanyId,
          operatingCompanyIds: uniq(
            (br.operatingCompanyIds || []).map((cid) => (cid === mergeComp.id ? keepComp.id : cid))
          ),
          updatedAt: nowIso,
        });
      }
    }

    extraHistory.push({
      id: `hist-merge-comp-${keepComp.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-${Date.now().toString(36)}`,
      entityType: "company",
      entityId: keepComp.id,
      eventType: "incorporacao",
      fieldChanged: "companyMerge",
      previousValue: `${mergeComp.name} (${mergeComp.id})`,
      newValue: `${keepComp.name} (${keepComp.id})`,
      eventDate: todayIso,
      recordedAt: nowIso,
      sourceLabel,
      notes: cleanNotes,
    });
    summary = `Empresa "${mergeComp.name}" consolidada em "${keepComp.name}" com ${deltaEstablishments.length} estabelecimento(s) e ${deltaBrands.length} marca(s) reatribuído(s).`;
  } else {
    const keepBrand = dataset.brands.find((b) => b.id === keepId);
    const mergeBrand = dataset.brands.find((b) => b.id === mergeId);
    if (!keepBrand || !mergeBrand) {
      return { error: "Uma das marcas da duplicidade não foi localizada no catálogo." };
    }

    const updatedKeep: Brand = {
      ...keepBrand,
      logoUrl: keepBrand.logoUrl || mergeBrand.logoUrl || null,
      logoPending: !(keepBrand.logoUrl || mergeBrand.logoUrl),
      officialWebsite: keepBrand.officialWebsite || mergeBrand.officialWebsite || null,
      productsOrServices: uniq([
        ...keepBrand.productsOrServices,
        ...mergeBrand.productsOrServices,
      ]),
      operatingCountries: uniq([
        ...keepBrand.operatingCountries,
        ...mergeBrand.operatingCountries,
      ]),
      operatingCompanyIds: uniq([
        ...(keepBrand.operatingCompanyIds || []),
        ...(mergeBrand.operatingCompanyIds || []),
        ...(mergeBrand.ownerCompanyId ? [mergeBrand.ownerCompanyId] : []),
      ]),
      sourceIds: uniq([...keepBrand.sourceIds, ...mergeBrand.sourceIds]),
      lastVerifiedAt: todayIso,
      updatedAt: nowIso,
    };

    const updatedMerged: Brand = {
      ...mergeBrand,
      status: "descontinuada",
      verificationStatus: "informacao_historica",
      lastVerifiedAt: todayIso,
      updatedAt: nowIso,
    };
    deltaBrands.push(updatedKeep, updatedMerged);

    for (const est of dataset.establishments) {
      if (est.primaryBrandId === mergeBrand.id || est.brandIds.includes(mergeBrand.id)) {
        deltaEstablishments.push({
          ...est,
          primaryBrandId:
            est.primaryBrandId === mergeBrand.id ? keepBrand.id : est.primaryBrandId,
          brandIds: uniq(est.brandIds.map((bid) => (bid === mergeBrand.id ? keepBrand.id : bid))),
          updatedAt: nowIso,
        });
      }
    }

    extraHistory.push({
      id: `hist-merge-brand-${keepBrand.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-${Date.now().toString(36)}`,
      entityType: "brand",
      entityId: keepBrand.id,
      eventType: "incorporacao",
      fieldChanged: "brandMerge",
      previousValue: `${mergeBrand.name} (${mergeBrand.id})`,
      newValue: `${keepBrand.name} (${keepBrand.id})`,
      eventDate: todayIso,
      recordedAt: nowIso,
      sourceLabel,
      notes: cleanNotes,
    });
    summary = `Marca "${mergeBrand.name}" descontinuada e consolidada em "${keepBrand.name}".`;
  }

  const { updatedCandidate, historyEvent } = resolveDuplicateCandidate(
    candidate,
    "fundido_manual",
    { notes: cleanNotes, sourceLabel, recordedAt: nowIso }
  );

  const upsertById = <T extends { id: string }>(base: T[], incoming: T[]): T[] => {
    const map = new Map<string, T>();
    base.forEach((item) => map.set(item.id, item));
    incoming.forEach((item) => map.set(item.id, item));
    return Array.from(map.values());
  };

  const allHistory = [historyEvent, ...extraHistory];
  const nextDataset: NationalDirectoryDataset = {
    ...dataset,
    companies: upsertById(dataset.companies, deltaCompanies),
    brands: upsertById(dataset.brands, deltaBrands),
    establishments: upsertById(dataset.establishments, deltaEstablishments),
    activities: upsertById(dataset.activities, deltaActivities),
    duplicates: upsertById(dataset.duplicates, [updatedCandidate]),
    history: [...dataset.history, ...allHistory],
  };

  return {
    delta: {
      ...(deltaCompanies.length ? { companies: deltaCompanies } : {}),
      ...(deltaBrands.length ? { brands: deltaBrands } : {}),
      ...(deltaEstablishments.length ? { establishments: deltaEstablishments } : {}),
      ...(deltaActivities.length ? { activities: deltaActivities } : {}),
      duplicates: [updatedCandidate],
      history: allHistory,
    },
    nextDataset,
    summary,
  };
}

// ============================================================================
// §24 CONSTRUTORES CRUD COM VALIDAÇÃO + HISTÓRICO AUTOMÁTICO
// ============================================================================

export function buildBusinessGroupRecord(
  input: {
    id?: string;
    officialName: string;
    tradeName: string;
    institutionalDescription: string;
    historySummary?: string;
    originCountry?: string;
    operatingCountries?: string[];
    officialWebsite?: string | null;
    officialLogoUrl?: string | null;
    logoSourceUrl?: string | null;
    logoConsultedAt?: string | null;
    economicSectors: string[];
    segments: string[];
    mainProductsOrServices?: string[];
    foundedDate?: string | null;
    operationalStatus?: BusinessGroup["operationalStatus"];
    verificationStatus?: VerificationStatus;
    sourceIds?: string[];
  },
  existing?: BusinessGroup
): BusinessGroup {
  const now = new Date().toISOString();
  const tradeName = input.tradeName.trim();
  const officialName = (input.officialName || tradeName).trim();
  const id =
    input.id?.trim() ||
    existing?.id ||
    `grp-${slugifyCompanyName(tradeName)}-${Date.now().toString(36)}`;
  const logoUrl =
    input.officialLogoUrl !== undefined
      ? input.officialLogoUrl?.trim() || null
      : existing?.officialLogoUrl ?? null;

  return {
    id,
    slug: existing?.slug || slugifyCompanyName(tradeName),
    officialName,
    tradeName,
    institutionalDescription: input.institutionalDescription.trim(),
    ...(input.historySummary !== undefined
      ? input.historySummary.trim()
        ? { historySummary: input.historySummary.trim() }
        : {}
      : existing?.historySummary
        ? { historySummary: existing.historySummary }
        : {}),
    originCountry: (input.originCountry || existing?.originCountry || "Brasil").trim(),
    operatingCountries: input.operatingCountries?.length
      ? input.operatingCountries
      : existing?.operatingCountries?.length
        ? existing.operatingCountries
        : ["Brasil"],
    officialWebsite:
      input.officialWebsite !== undefined
        ? input.officialWebsite?.trim() || null
        : existing?.officialWebsite ?? null,
    officialLogoUrl: logoUrl,
    ...(input.logoSourceUrl !== undefined
      ? { logoSourceUrl: input.logoSourceUrl?.trim() || null }
      : existing?.logoSourceUrl !== undefined
        ? { logoSourceUrl: existing.logoSourceUrl }
        : {}),
    ...(input.logoConsultedAt !== undefined
      ? { logoConsultedAt: input.logoConsultedAt || null }
      : existing?.logoConsultedAt !== undefined
        ? { logoConsultedAt: existing.logoConsultedAt }
        : {}),
    logoPending: !logoUrl,
    economicSectors: input.economicSectors.length ? input.economicSectors : ["Serviços"],
    segments: input.segments.length ? input.segments : ["Serviços Corporativos"],
    ...(input.mainProductsOrServices !== undefined
      ? { mainProductsOrServices: input.mainProductsOrServices }
      : existing?.mainProductsOrServices !== undefined
        ? { mainProductsOrServices: existing.mainProductsOrServices }
        : {}),
    ...(input.foundedDate !== undefined
      ? { foundedDate: input.foundedDate?.trim() || null }
      : existing?.foundedDate !== undefined
        ? { foundedDate: existing.foundedDate }
        : {}),
    operationalStatus: input.operationalStatus || existing?.operationalStatus || "ativo",
    verificationStatus:
      input.verificationStatus || existing?.verificationStatus || "pendente_verificacao",
    sourceIds: input.sourceIds ?? existing?.sourceIds ?? [],
    lastVerifiedAt: now.slice(0, 10),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

export function buildGroupChangeHistory(
  previous: BusinessGroup,
  next: BusinessGroup,
  sourceLabel = "Atualização cadastral de grupo econômico"
): EstablishmentHistoryEvent[] {
  const nowIso = new Date().toISOString();
  const events: EstablishmentHistoryEvent[] = [];

  const pushEvent = (
    eventType: EstablishmentHistoryEventType,
    fieldChanged: string,
    previousValue: string | null | undefined,
    newValue: string | null | undefined
  ) => {
    events.push({
      id: `hist-grp-${next.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-${fieldChanged}-${Date.now().toString(36)}-${events.length}`,
      entityType: "group",
      entityId: next.id,
      eventType,
      fieldChanged,
      previousValue: previousValue ?? null,
      newValue: newValue ?? null,
      eventDate: nowIso.slice(0, 10),
      recordedAt: nowIso,
      sourceLabel,
      notes: `Alteração registrada em ${fieldChanged} do grupo ${next.tradeName}.`,
    });
  };

  if (previous.operationalStatus !== next.operationalStatus) {
    pushEvent(
      next.operationalStatus === "incorporado"
        ? "incorporacao"
        : next.operationalStatus === "encerrado"
          ? "encerramento"
          : next.operationalStatus === "em_reestruturacao"
            ? "reestruturacao"
            : "correcao_cadastral",
      "operationalStatus",
      previous.operationalStatus,
      next.operationalStatus
    );
  }
  if (previous.tradeName !== next.tradeName || previous.officialName !== next.officialName) {
    pushEvent(
      "correcao_cadastral",
      "groupName",
      `${previous.tradeName} (${previous.officialName})`,
      `${next.tradeName} (${next.officialName})`
    );
  }
  if ((previous.officialWebsite || "") !== (next.officialWebsite || "")) {
    pushEvent(
      "correcao_cadastral",
      "officialWebsite",
      previous.officialWebsite || null,
      next.officialWebsite || null
    );
  }

  return events;
}

export function buildBrandRecord(
  input: {
    id?: string;
    name: string;
    description: string;
    businessGroupId?: string | null;
    ownerCompanyId?: string | null;
    operatingCompanyIds?: string[];
    segment: string;
    productsOrServices?: string[];
    officialWebsite?: string | null;
    logoUrl?: string | null;
    logoSourceUrl?: string | null;
    logoConsultedAt?: string | null;
    operatingCountries?: string[];
    status?: Brand["status"];
    verificationStatus?: VerificationStatus;
    sourceIds?: string[];
  },
  existing?: Brand
): Brand {
  const now = new Date().toISOString();
  const name = input.name.trim();
  const id =
    input.id?.trim() ||
    existing?.id ||
    `brand-${slugifyCompanyName(name)}-${Date.now().toString(36)}`;
  const logoUrl =
    input.logoUrl !== undefined ? input.logoUrl?.trim() || null : existing?.logoUrl ?? null;

  return {
    id,
    slug: existing?.slug || slugifyCompanyName(name),
    name,
    logoUrl,
    ...(input.logoSourceUrl !== undefined
      ? { logoSourceUrl: input.logoSourceUrl?.trim() || null }
      : existing?.logoSourceUrl !== undefined
        ? { logoSourceUrl: existing.logoSourceUrl }
        : {}),
    ...(input.logoConsultedAt !== undefined
      ? { logoConsultedAt: input.logoConsultedAt || null }
      : existing?.logoConsultedAt !== undefined
        ? { logoConsultedAt: existing.logoConsultedAt }
        : {}),
    logoPending: !logoUrl,
    description: input.description.trim(),
    businessGroupId:
      input.businessGroupId !== undefined
        ? input.businessGroupId || null
        : existing?.businessGroupId ?? null,
    ownerCompanyId:
      input.ownerCompanyId !== undefined
        ? input.ownerCompanyId || null
        : existing?.ownerCompanyId ?? null,
    ...(input.operatingCompanyIds !== undefined
      ? { operatingCompanyIds: input.operatingCompanyIds }
      : existing?.operatingCompanyIds !== undefined
        ? { operatingCompanyIds: existing.operatingCompanyIds }
        : {}),
    segment: input.segment.trim(),
    ...(existing?.economicTaxonomy ? { economicTaxonomy: existing.economicTaxonomy } : {}),
    productsOrServices: input.productsOrServices ?? existing?.productsOrServices ?? [],
    officialWebsite:
      input.officialWebsite !== undefined
        ? input.officialWebsite?.trim() || null
        : existing?.officialWebsite ?? null,
    operatingCountries: input.operatingCountries?.length
      ? input.operatingCountries
      : existing?.operatingCountries?.length
        ? existing.operatingCountries
        : ["Brasil"],
    status: input.status || existing?.status || "ativa",
    verificationStatus:
      input.verificationStatus || existing?.verificationStatus || "pendente_verificacao",
    sourceIds: input.sourceIds ?? existing?.sourceIds ?? [],
    lastVerifiedAt: now.slice(0, 10),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
}

export function buildBrandChangeHistory(
  previous: Brand,
  next: Brand,
  sourceLabel = "Atualização cadastral de marca"
): EstablishmentHistoryEvent[] {
  const nowIso = new Date().toISOString();
  const events: EstablishmentHistoryEvent[] = [];

  const pushEvent = (
    eventType: EstablishmentHistoryEventType,
    fieldChanged: string,
    previousValue: string | null | undefined,
    newValue: string | null | undefined
  ) => {
    events.push({
      id: `hist-brand-${next.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-${fieldChanged}-${Date.now().toString(36)}-${events.length}`,
      entityType: "brand",
      entityId: next.id,
      eventType,
      fieldChanged,
      previousValue: previousValue ?? null,
      newValue: newValue ?? null,
      eventDate: nowIso.slice(0, 10),
      recordedAt: nowIso,
      sourceLabel,
      notes: `Alteração registrada em ${fieldChanged} da marca ${next.name}.`,
    });
  };

  if (previous.status !== next.status) {
    pushEvent(
      next.status === "descontinuada" ? "encerramento" : "correcao_cadastral",
      "status",
      previous.status,
      next.status
    );
  }
  if ((previous.businessGroupId || "") !== (next.businessGroupId || "")) {
    pushEvent(
      "reestruturacao",
      "businessGroupId",
      previous.businessGroupId || null,
      next.businessGroupId || null
    );
  }
  if ((previous.ownerCompanyId || "") !== (next.ownerCompanyId || "")) {
    pushEvent(
      "alteracao_empresa",
      "ownerCompanyId",
      previous.ownerCompanyId || null,
      next.ownerCompanyId || null
    );
  }
  if (previous.name !== next.name) {
    pushEvent("mudanca_marca", "name", previous.name, next.name);
  }

  return events;
}

export function buildDirectoryCompanyRecord(
  input: {
    id?: string;
    name: string;
    commercialName?: string;
    legalName?: string;
    cnpj?: string;
    websiteUrl?: string;
    logoUrl?: string;
    state: UFState;
    cityName: string;
    businessGroupId?: string | null;
    economicSector?: string;
    economicSegments?: string[];
    economicSpecialty?: string;
    segment?: CompanySegment;
    description?: string;
    cnaes?: OfficialCnaeEntry[];
    operatingCountry?: string;
    verificationStatus?: VerificationStatus;
    sourceIds?: string[];
  },
  existing?: Company
): {
  company?: Company;
  historyEvents: EstablishmentHistoryEvent[];
  error?: string;
} {
  const name = input.name.trim();
  const cityName = input.cityName.trim();
  if (name.length < 2) {
    return { historyEvents: [], error: "Nome da empresa (PJ) deve ter ao menos 2 caracteres." };
  }
  if (!VALID_UF_STATES.includes(input.state)) {
    return { historyEvents: [], error: "Selecione uma UF válida." };
  }
  if (cityName.length < 2) {
    return { historyEvents: [], error: "Informe o município sede da empresa (mín. 2 caracteres)." };
  }

  const piiCheck = containsDisallowedPersonalPii(
    `${name} ${input.commercialName || ""} ${input.legalName || ""} ${input.description || ""}`
  );
  if (piiCheck.hasPii) {
    return { historyEvents: [], error: piiCheck.reason };
  }

  const cnpjCheck = validateAndFormatCnpj(input.cnpj);
  if (!cnpjCheck.valid) {
    return { historyEvents: [], error: cnpjCheck.error };
  }

  let safeWebsite: string | undefined;
  if (input.websiteUrl?.trim()) {
    const parsed = safeExternalUrl(input.websiteUrl);
    if (!parsed) {
      return { historyEvents: [], error: "URL do site oficial inválida." };
    }
    safeWebsite = parsed;
  }

  let safeLogo: string | undefined;
  if (input.logoUrl?.trim()) {
    const parsed = safeExternalUrl(input.logoUrl);
    if (!parsed) {
      return { historyEvents: [], error: "URL do logo da empresa inválida." };
    }
    safeLogo = parsed;
  }

  const sector = input.economicSector?.trim() || existing?.economicSector || "Serviços";
  const now = new Date().toISOString();
  const id =
    input.id?.trim() ||
    existing?.id ||
    `comp-dir-${slugifyCompanyName(name)}-${Date.now().toString(36)}`;

  const company: Company = {
    id,
    name,
    slug: existing?.slug || slugifyCompanyName(name),
    ...(cnpjCheck.cnpj ? { cnpj: cnpjCheck.cnpj } : {}),
    ...(safeWebsite ? { websiteUrl: safeWebsite } : {}),
    ...(safeLogo ? { logoUrl: safeLogo } : {}),
    status: existing?.status || "approved",
    badgeBgColor: existing?.badgeBgColor || "bg-slate-800",
    state: input.state,
    cityName,
    ...(existing?.cityIbgeId ? { cityIbgeId: existing.cityIbgeId } : {}),
    segment: input.segment || existing?.segment || mapLegacyCompanySegmentFromSector(sector),
    description:
      input.description?.trim() ||
      existing?.description ||
      `${name} (${cityName}/${input.state}).`,
    verifiedStatus: existing?.verifiedStatus ?? false,
    overallRating: existing?.overallRating ?? 0,
    ratingsCount: existing?.ratingsCount ?? 0,
    recommendationPercentage: existing?.recommendationPercentage ?? 0,
    categoryRatings: existing?.categoryRatings ?? {
      salario: 0,
      beneficios: 0,
      ambiente: 0,
      lideranca: 0,
      crescimento: 0,
      seguranca: 0,
    },
    ratingHistory: existing?.ratingHistory ?? [],
    pros: existing?.pros ?? [],
    cons: existing?.cons ?? [],
    consolidatedSummary: existing?.consolidatedSummary ?? "",
    ...(existing?.featured !== undefined ? { featured: existing.featured } : {}),
    ...(existing?.mostSearched !== undefined ? { mostSearched: existing.mostSearched } : {}),
    ...(existing?.regionScope ? { regionScope: existing.regionScope } : {}),
    ...(existing?.createdBy ? { createdBy: existing.createdBy } : {}),
    ...(existing?.createdAt ? { createdAt: existing.createdAt } : {}),
    ...(input.legalName?.trim()
      ? { legalName: input.legalName.trim() }
      : existing?.legalName
        ? { legalName: existing.legalName }
        : {}),
    businessGroupId:
      input.businessGroupId !== undefined
        ? input.businessGroupId || null
        : existing?.businessGroupId ?? null,
    commercialName: input.commercialName?.trim() || existing?.commercialName || name,
    operatingCountry: input.operatingCountry?.trim() || existing?.operatingCountry || "Brasil",
    economicSector: sector,
    economicSegments:
      input.economicSegments?.length
        ? input.economicSegments
        : existing?.economicSegments || [],
    ...(input.economicSpecialty?.trim()
      ? { economicSpecialty: input.economicSpecialty.trim() }
      : existing?.economicSpecialty
        ? { economicSpecialty: existing.economicSpecialty }
        : {}),
    ...(input.cnaes !== undefined
      ? { cnaes: input.cnaes }
      : existing?.cnaes
        ? { cnaes: existing.cnaes }
        : {}),
    verificationStatus:
      input.verificationStatus || existing?.verificationStatus || "pendente_verificacao",
    sourceIds: input.sourceIds ?? existing?.sourceIds ?? [],
  };

  const historyEvents: EstablishmentHistoryEvent[] = [];
  if (existing) {
    if ((existing.businessGroupId || "") !== (company.businessGroupId || "")) {
      historyEvents.push({
        id: `hist-comp-${company.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-grp-${Date.now().toString(36)}`,
        entityType: "company",
        entityId: company.id,
        eventType: "reestruturacao",
        fieldChanged: "businessGroupId",
        previousValue: existing.businessGroupId || null,
        newValue: company.businessGroupId || null,
        eventDate: now.slice(0, 10),
        recordedAt: now,
        sourceLabel: "Atualização cadastral de empresa (PJ)",
        notes: `Vínculo de grupo econômico atualizado em ${company.name}.`,
      });
    }
    if ((existing.cnpj || "") !== (company.cnpj || "") || existing.name !== company.name) {
      historyEvents.push({
        id: `hist-comp-${company.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-id-${Date.now().toString(36)}-${historyEvents.length}`,
        entityType: "company",
        entityId: company.id,
        eventType: "correcao_cadastral",
        fieldChanged: "legalIdentity",
        previousValue: `${existing.name}${existing.cnpj ? ` (${existing.cnpj})` : ""}`,
        newValue: `${company.name}${company.cnpj ? ` (${company.cnpj})` : ""}`,
        eventDate: now.slice(0, 10),
        recordedAt: now,
        sourceLabel: "Atualização cadastral de empresa (PJ)",
        notes: "Identidade jurídica ou CNPJ atualizados manualmente.",
      });
    }
  }

  return { company, historyEvents };
}

export function buildEstablishmentPhotoRecord(input: {
  id?: string;
  establishmentId: string;
  category: EstablishmentPhoto["category"];
  url: string;
  description: string;
  sourceName: string;
  authorizationNote?: string;
  capturedAt?: string;
  verificationStatus?: VerificationStatus;
}): { photo?: EstablishmentPhoto; error?: string } {
  const safeUrl = safeExternalUrl(input.url);
  if (!safeUrl || !safeUrl.startsWith("https://")) {
    return {
      error: "Informe uma URL HTTPS pública e verificável para a fotografia do estabelecimento.",
    };
  }
  const lower = safeUrl.toLowerCase();
  if (
    lower.includes("placeholder") ||
    lower.includes("example.com") ||
    lower.includes("picsum") ||
    lower.includes("favicon")
  ) {
    return {
      error: "URLs genéricas, favicons ou placeholders não são permitidos como fotografia real.",
    };
  }
  if (input.description.trim().length < 5) {
    return { error: "Descreva brevemente o que a fotografia retrata (mín. 5 caracteres)." };
  }
  if (input.sourceName.trim().length < 2) {
    return { error: "Informe a fonte ou autoria institucional da fotografia." };
  }
  const piiCheck = containsDisallowedPersonalPii(
    `${input.description} ${input.sourceName} ${input.authorizationNote || ""}`
  );
  if (piiCheck.hasPii) {
    return { error: piiCheck.reason };
  }

  const photo: EstablishmentPhoto = {
    id:
      input.id?.trim() ||
      `photo-${input.establishmentId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-${Date.now().toString(36)}`,
    establishmentId: input.establishmentId,
    category: input.category,
    url: safeUrl,
    description: input.description.trim(),
    sourceName: input.sourceName.trim(),
    capturedAt: input.capturedAt?.trim() || new Date().toISOString().slice(0, 10),
    ...(input.authorizationNote?.trim()
      ? { authorizationNote: input.authorizationNote.trim() }
      : {}),
    verificationStatus: input.verificationStatus || "confirmado_fonte_oficial",
  };
  return { photo };
}

export function buildManualHistoryEvent(input: {
  entityType: EstablishmentHistoryEvent["entityType"];
  entityId: string;
  eventType: EstablishmentHistoryEventType;
  eventDate?: string | null;
  fieldChanged?: string;
  previousValue?: string | null;
  newValue?: string | null;
  sourceLabel: string;
  sourceId?: string | null;
  notes: string;
}): { event?: EstablishmentHistoryEvent; error?: string } {
  if (input.notes.trim().length < 5) {
    return { error: "Descreva o evento histórico com ao menos 5 caracteres." };
  }
  if (input.sourceLabel.trim().length < 2) {
    return { error: "Informe a fonte de verificação do evento histórico." };
  }
  const piiCheck = containsDisallowedPersonalPii(`${input.notes} ${input.sourceLabel}`);
  if (piiCheck.hasPii) {
    return { error: piiCheck.reason };
  }
  const nowIso = new Date().toISOString();
  return {
    event: {
      id: `hist-manual-${input.entityId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20)}-${Date.now().toString(36)}`,
      entityType: input.entityType,
      entityId: input.entityId,
      eventType: input.eventType,
      ...(input.fieldChanged?.trim() ? { fieldChanged: input.fieldChanged.trim() } : {}),
      ...(input.previousValue !== undefined ? { previousValue: input.previousValue } : {}),
      ...(input.newValue !== undefined ? { newValue: input.newValue } : {}),
      eventDate: input.eventDate?.trim() || nowIso.slice(0, 10),
      recordedAt: nowIso,
      ...(input.sourceId ? { sourceId: input.sourceId } : {}),
      sourceLabel: input.sourceLabel.trim(),
      notes: input.notes.trim(),
    },
  };
}

export function buildEstablishmentChangeHistory(
  previous: Establishment,
  next: Establishment,
  sourceLabel = "Atualização cadastral administrativa"
): EstablishmentHistoryEvent[] {
  const nowIso = new Date().toISOString();
  const events: EstablishmentHistoryEvent[] = [];

  const pushEvent = (
    eventType: EstablishmentHistoryEventType,
    fieldChanged: string,
    previousValue: string | null | undefined,
    newValue: string | null | undefined
  ) => {
    events.push({
      id: `hist-${next.id.replace(/[^a-zA-Z0-9_-]/g, "")}-${fieldChanged}-${Date.now().toString(36)}-${events.length}`,
      entityType: "establishment",
      entityId: next.id,
      eventType,
      fieldChanged,
      previousValue: previousValue ?? null,
      newValue: newValue ?? null,
      eventDate: nowIso.slice(0, 10),
      recordedAt: nowIso,
      sourceLabel,
      notes: `Alteração registrada em ${fieldChanged}.`,
    });
  };

  if (previous.operationalStatus !== next.operationalStatus) {
    pushEvent(
      next.operationalStatus === "encerrado" || next.operationalStatus === "desativado"
        ? "encerramento"
        : "correcao_cadastral",
      "operationalStatus",
      previous.operationalStatus,
      next.operationalStatus
    );
  }
  if ((previous.address || "") !== (next.address || "")) {
    pushEvent("mudanca_endereco", "address", previous.address || null, next.address || null);
  }
  if (previous.companyId !== next.companyId) {
    pushEvent("alteracao_empresa", "companyId", previous.companyId, next.companyId);
  }
  if ((previous.primaryBrandId || "") !== (next.primaryBrandId || "")) {
    pushEvent("mudanca_marca", "primaryBrandId", previous.primaryBrandId || null, next.primaryBrandId || null);
  }
  if (
    previous.economicTaxonomy.sector !== next.economicTaxonomy.sector ||
    previous.economicTaxonomy.segment !== next.economicTaxonomy.segment ||
    (previous.economicTaxonomy.specialty || "") !== (next.economicTaxonomy.specialty || "")
  ) {
    pushEvent(
      "mudanca_atividade",
      "economicTaxonomy",
      `${previous.economicTaxonomy.sector} > ${previous.economicTaxonomy.segment}`,
      `${next.economicTaxonomy.sector} > ${next.economicTaxonomy.segment}`
    );
  }

  return events;
}

export function buildEstablishmentRecord(
  input: {
    id?: string;
    unitName: string;
    businessGroupId?: string | null;
    companyId: string;
    brandIds?: string[];
    primaryBrandId?: string | null;
    relationshipType: OperationRelationshipType;
    categoryGroup: EstablishmentCategoryGroup;
    establishmentType: string;
    secondaryTypes?: string[];
    sector: string;
    segment: string;
    specialty?: string;
    productsOrServices?: string[];
    cnaes?: OfficialCnaeEntry[];
    state: UFState;
    city: string;
    neighborhood?: string;
    address?: string | null;
    postalCode?: string | null;
    lat?: number | null;
    lng?: number | null;
    locationAccuracy?: LocationAccuracy;
    officialUrl?: string | null;
    operationalStatus: EstablishmentOperationalStatus;
    openedAt?: string | null;
    closedAt?: string | null;
    verificationStatus: VerificationStatus;
    sourceIds?: string[];
    photos?: EstablishmentPhoto[];
  },
  existing?: Establishment
): {
  establishment: Establishment;
  historyEvents: EstablishmentHistoryEvent[];
  error?: string;
} {
  const piiCheck = containsDisallowedPersonalPii(
    `${input.unitName} ${input.address || ""}`
  );
  if (piiCheck.hasPii) {
    return {
      establishment: existing as Establishment,
      historyEvents: [],
      error: piiCheck.reason,
    };
  }

  const hasLat = input.lat !== undefined && input.lat !== null && !Number.isNaN(input.lat);
  const hasLng = input.lng !== undefined && input.lng !== null && !Number.isNaN(input.lng);
  if (hasLat !== hasLng) {
    return {
      establishment: existing as Establishment,
      historyEvents: [],
      error: "Informe latitude e longitude juntas ou deixe ambas em branco (pendente).",
    };
  }

  const coordCheck = validateBrazilCoordinates(
    hasLat ? input.lat : null,
    hasLng ? input.lng : null
  );
  if (!coordCheck.valid) {
    return {
      establishment: existing as Establishment,
      historyEvents: [],
      error: coordCheck.reason,
    };
  }

  const now = new Date().toISOString();
  const unitName = input.unitName.trim();
  const city = input.city.trim();
  const id =
    input.id?.trim() ||
    existing?.id ||
    `est-${slugifyCompanyName(`${unitName}-${city}-${input.state}`)}-${Date.now().toString(36)}`;
  const cleanAddress = input.address?.trim() || null;

  const coordinates =
    hasLat && hasLng
      ? {
          lat: Number(input.lat),
          lng: Number(input.lng),
          precision:
            input.locationAccuracy === "exata"
              ? ("unidade" as const)
              : ("municipio" as const),
        }
      : null;

  const locationAccuracy: LocationAccuracy = coordinates
    ? input.locationAccuracy === "pendente"
      ? "aproximada"
      : input.locationAccuracy || "aproximada"
    : "pendente";

  const pendingFields: string[] = [];
  if (!cleanAddress) pendingFields.push("address");
  if (!coordinates) pendingFields.push("coordinates");
  if (!input.sourceIds || input.sourceIds.length === 0) pendingFields.push("sources");

  const resolvedSecondaryTypes =
    input.secondaryTypes !== undefined
      ? input.secondaryTypes.map((s) => s.trim()).filter(Boolean).slice(0, 15)
      : existing?.secondaryTypes;

  const resolvedOpenedAt =
    input.openedAt !== undefined
      ? input.openedAt?.trim() || null
      : existing?.openedAt ?? null;

  const resolvedClosedAt =
    input.closedAt !== undefined
      ? input.closedAt?.trim() || null
      : HISTORICAL_STATUSES.has(input.operationalStatus)
        ? existing?.closedAt || now.slice(0, 10)
        : existing?.closedAt ?? null;

  const resolvedPhotos =
    input.photos !== undefined ? input.photos.slice(0, 20) : existing?.photos;

  const establishment: Establishment = {
    id,
    slug: existing?.slug || slugifyCompanyName(`${unitName}-${city}-${input.state}`),
    unitName,
    businessGroupId: input.businessGroupId ?? null,
    companyId: input.companyId,
    brandIds: input.brandIds || (input.primaryBrandId ? [input.primaryBrandId] : []),
    primaryBrandId: input.primaryBrandId || null,
    relationshipType: input.relationshipType,
    categoryGroup: input.categoryGroup,
    establishmentType: input.establishmentType.trim(),
    ...(resolvedSecondaryTypes && resolvedSecondaryTypes.length > 0
      ? { secondaryTypes: resolvedSecondaryTypes }
      : {}),
    primaryActivityId: existing?.primaryActivityId,
    secondaryActivityIds: existing?.secondaryActivityIds,
    economicTaxonomy: {
      sector: input.sector.trim(),
      segment: input.segment.trim(),
      ...(input.specialty?.trim() ? { specialty: input.specialty.trim() } : {}),
      productsOrServices: input.productsOrServices || [],
    },
    ...(input.cnaes !== undefined
      ? { cnaes: input.cnaes }
      : existing?.cnaes
        ? { cnaes: existing.cnaes }
        : {}),
    country: "Brasil",
    countryCode: "BR",
    state: input.state,
    city,
    neighborhood: input.neighborhood?.trim() || undefined,
    address: cleanAddress,
    postalCode: input.postalCode?.trim() || null,
    coordinates,
    locationAccuracy,
    officialUrl: input.officialUrl?.trim() || null,
    operationalStatus: input.operationalStatus,
    openedAt: resolvedOpenedAt,
    closedAt: resolvedClosedAt,
    verificationStatus: input.verificationStatus,
    sourceIds: input.sourceIds || [],
    pendingFields,
    ...(resolvedPhotos ? { photos: resolvedPhotos } : {}),
    lastVerifiedAt: now.slice(0, 10),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const historyEvents = existing
    ? buildEstablishmentChangeHistory(existing, establishment)
    : [];

  return { establishment, historyEvents };
}

export function buildDirectorySourceRecord(input: {
  id?: string;
  sourceType: DirectorySourceType;
  name: string;
  url?: string | null;
  confirmedSummary?: string;
}): DirectorySource {
  const nowDate = new Date().toISOString().slice(0, 10);
  const name = input.name.trim();
  const id = input.id?.trim() || `src-${slugifyCompanyName(name).slice(0, 40)}-${Date.now().toString(36)}`;
  return {
    id,
    sourceType: input.sourceType,
    name,
    url: input.url?.trim() || null,
    consultedAt: nowDate,
    infoDate: nowDate,
    confirmedSummary: input.confirmedSummary?.trim() || undefined,
  };
}

export function buildEstablishmentActivityRecord(input: {
  id?: string;
  establishmentId: string;
  role: "principal" | "secundaria";
  activityName: string;
  operationalFunction: string;
  sector: string;
  segment: string;
  specialty?: string;
  productsOrServices?: string[];
  cnaeCode?: string | null;
  sourceIds?: string[];
  verificationStatus?: VerificationStatus;
}): EstablishmentActivity {
  const id =
    input.id?.trim() ||
    `act-${input.establishmentId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24)}-${Date.now().toString(36)}`;
  return {
    id,
    establishmentId: input.establishmentId,
    role: input.role,
    activityName: input.activityName.trim(),
    operationalFunction: input.operationalFunction.trim(),
    sector: input.sector.trim(),
    segment: input.segment.trim(),
    specialty: input.specialty?.trim() || undefined,
    productsOrServices: input.productsOrServices || [],
    cnaeCode: input.cnaeCode?.trim() || null,
    sourceIds: input.sourceIds || [],
    verificationStatus: input.verificationStatus || "pendente_verificacao",
  };
}

// ============================================================================
// §25 IMPORTAÇÃO EM LOTE ESTRUTURADA (JSON & CSV) COM PREVIEW E DRY-RUN
// ============================================================================

export interface BatchImportIssue {
  line: number;
  entityType: "group" | "company" | "brand" | "establishment" | "source" | "batch";
  recordLabel: string;
  severity: "error" | "warning";
  code: string;
  message: string;
}

export interface BatchImportPreviewChange {
  action: "create" | "update";
  entityType: "group" | "company" | "brand" | "establishment" | "source";
  id: string;
  label: string;
  changedFields: string[];
  pendingFields: string[];
}

export interface BatchImportValidationResult {
  format: "json" | "csv";
  canCommit: boolean;
  summary: {
    totalRows: number;
    validRows: number;
    newRecords: number;
    updatedRecords: number;
    errorsCount: number;
    warningsCount: number;
    duplicatesDetected: number;
    incompleteCount: number;
    ambiguousLinksCount: number;
  };
  issues: BatchImportIssue[];
  previewChanges: BatchImportPreviewChange[];
  detectedDuplicates: DuplicateCandidate[];
  stagedDelta: {
    groups: BusinessGroup[];
    brands: Brand[];
    companies: Company[];
    establishments: Establishment[];
    activities: EstablishmentActivity[];
    sources: DirectorySource[];
    history: EstablishmentHistoryEvent[];
    duplicates: DuplicateCandidate[];
  };
}

export interface BatchImportExecutionReport {
  executedAt: string;
  createdCount: number;
  updatedCount: number;
  historyEventsGenerated: number;
  duplicateAlertsCreated: number;
  incompleteRecordsCount: number;
  createdIds: string[];
  updatedIds: string[];
}

export const BATCH_IMPORT_CSV_TEMPLATE = [
  "id,unit_name,company_id,business_group_id,brand_id,relationship_type,category_group,establishment_type,sector,segment,specialty,products_or_services,state,city,neighborhood,address,lat,lng,location_accuracy,operational_status,verification_status,source_name,source_type,source_url",
  'est-lote-joinville-1,"Whirlpool Centro Logístico Norte",comp-12,grp-whirlpool,brand-consul,propria,logistica,"Centro de distribuição",Transporte e Logística,Armazenagem e Distribuição,Armazenagem e expedição de produtos acabados,"Refrigeradores|Lavadoras",SC,Joinville,Distrito Industrial,"Rua Dona Francisca, 7200 - Joinville - SC",-26.2564,-48.8548,aproximada,ativo,confirmado_registro_publico,"Página Institucional Whirlpool",site_oficial,https://www.whirlpool.com.br',
].join("\n");

export const BATCH_IMPORT_JSON_TEMPLATE = JSON.stringify(
  {
    establishments: [
      {
        id: "est-lote-joinville-1",
        unitName: "Whirlpool Centro Logístico Norte",
        companyId: "comp-12",
        businessGroupId: "grp-whirlpool",
        primaryBrandId: "brand-consul",
        relationshipType: "propria",
        categoryGroup: "logistica",
        establishmentType: "Centro de distribuição",
        sector: "Transporte e Logística",
        segment: "Armazenagem e Distribuição",
        specialty: "Armazenagem e expedição de produtos acabados",
        productsOrServices: ["Refrigeradores", "Lavadoras"],
        state: "SC",
        city: "Joinville",
        address: "Rua Dona Francisca, 7200 - Joinville - SC",
        lat: -26.2564,
        lng: -48.8548,
        locationAccuracy: "aproximada",
        operationalStatus: "ativo",
        verificationStatus: "confirmado_registro_publico",
        sourceName: "Página Institucional Whirlpool",
        sourceType: "site_oficial",
        sourceUrl: "https://www.whirlpool.com.br",
      },
    ],
  },
  null,
  2
);

function parseCsvRows(csvText: string): Array<{ line: number; record: Record<string, string> }> {
  const rows: string[][] = [];
  let currentField = "";
  let currentRow: string[] = [];
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        currentField += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      currentRow.push(currentField);
      currentField = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }
  currentRow.push(currentField);
  if (currentRow.some((cell) => cell.trim() !== "")) {
    rows.push(currentRow);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const out: Array<{ line: number; record: Record<string, string> }> = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (row[idx] ?? "").trim();
    });
    out.push({ line: r + 1, record: obj });
  }
  return out;
}

function isKnownEstablishmentType(categoryGroup: EstablishmentCategoryGroup, label: string): boolean {
  const group = ESTABLISHMENT_TYPE_CATALOG.find((g) => g.categoryGroup === categoryGroup);
  if (!group) return false;
  const norm = normalizeLocationName(label);
  return group.types.some((t) => normalizeLocationName(t) === norm);
}

function mapLegacyCompanySegmentFromSector(sector: string): CompanySegment {
  const s = normalizeLocationName(sector);
  if (s.includes("industria")) return "Indústria & Energia";
  if (s.includes("comercio") || s.includes("varejo")) return "Varejo & E-Commerce";
  if (s.includes("logistica") || s.includes("transporte")) return "Logística";
  if (s.includes("tecnologia")) return "Tecnologia";
  if (s.includes("saude")) return "Saúde";
  if (s.includes("educacao")) return "Educação";
  if (s.includes("alimenta") || s.includes("agro")) return "Agronegócio";
  if (s.includes("construcao") || s.includes("engenharia")) return "Construção & Engenharia";
  if (s.includes("financ")) return "Financeiro";
  return "Serviços";
}

export function parseAndValidateBatchImport(
  rawInput: string,
  format: "json" | "csv",
  currentDataset: NationalDirectoryDataset
): BatchImportValidationResult {
  const issues: BatchImportIssue[] = [];
  const previewChanges: BatchImportPreviewChange[] = [];
  const detectedDuplicates: DuplicateCandidate[] = [];

  const stagedGroups: BusinessGroup[] = [];
  const stagedBrands: Brand[] = [];
  const stagedCompanies: Company[] = [];
  const stagedEstablishments: Establishment[] = [];
  const stagedActivities: EstablishmentActivity[] = [];
  const stagedSources: DirectorySource[] = [];
  const stagedHistory: EstablishmentHistoryEvent[] = [];

  const existingGroupIds = new Set(currentDataset.groups.map((g) => g.id));
  const existingCompanyById = new Map(currentDataset.companies.map((c) => [c.id, c]));
  const existingBrandIds = new Set(currentDataset.brands.map((b) => b.id));
  const existingEstById = new Map(currentDataset.establishments.map((e) => [e.id, e]));
  const existingEstBySlug = new Map(currentDataset.establishments.map((e) => [e.slug, e]));

  const batchGroupIds = new Set<string>();
  const batchCompanyById = new Map<string, Company>();
  const batchBrandIds = new Set<string>();

  let totalRows = 0;

  let rawEstablishments: Array<{ line: number; data: Record<string, any> }> = [];
  let rawGroups: Array<{ line: number; data: Record<string, any> }> = [];
  let rawCompanies: Array<{ line: number; data: Record<string, any> }> = [];
  let rawBrands: Array<{ line: number; data: Record<string, any> }> = [];
  let rawSources: Array<{ line: number; data: Record<string, any> }> = [];

  if (!rawInput.trim()) {
    issues.push({
      line: 1,
      entityType: "batch",
      recordLabel: "Entrada vazia",
      severity: "error",
      code: "EMPTY_INPUT",
      message: "Cole ou selecione um arquivo JSON ou CSV estruturado antes de validar.",
    });
  } else if (format === "json") {
    try {
      const parsed = JSON.parse(rawInput);
      if (Array.isArray(parsed)) {
        rawEstablishments = parsed.map((item, idx) => ({ line: idx + 1, data: item || {} }));
      } else if (parsed && typeof parsed === "object") {
        if (Array.isArray(parsed.sources)) {
          rawSources = parsed.sources.map((s: any, idx: number) => ({ line: idx + 1, data: s || {} }));
        }
        if (Array.isArray(parsed.groups)) {
          rawGroups = parsed.groups.map((g: any, idx: number) => ({ line: idx + 1, data: g || {} }));
        }
        if (Array.isArray(parsed.companies)) {
          rawCompanies = parsed.companies.map((c: any, idx: number) => ({ line: idx + 1, data: c || {} }));
        }
        if (Array.isArray(parsed.brands)) {
          rawBrands = parsed.brands.map((b: any, idx: number) => ({ line: idx + 1, data: b || {} }));
        }
        if (Array.isArray(parsed.establishments)) {
          rawEstablishments = parsed.establishments.map((e: any, idx: number) => ({ line: idx + 1, data: e || {} }));
        }
        if (
          rawSources.length === 0 &&
          rawGroups.length === 0 &&
          rawCompanies.length === 0 &&
          rawBrands.length === 0 &&
          rawEstablishments.length === 0
        ) {
          issues.push({
            line: 1,
            entityType: "batch",
            recordLabel: "JSON sem coleções",
            severity: "error",
            code: "NO_RECORDS",
            message:
              "O JSON precisa conter uma lista de estabelecimentos ou chaves (groups, companies, brands, establishments, sources).",
          });
        }
      } else {
        issues.push({
          line: 1,
          entityType: "batch",
          recordLabel: "Formato inválido",
          severity: "error",
          code: "INVALID_JSON_ROOT",
          message: "A raiz do JSON deve ser um objeto ou array.",
        });
      }
    } catch (err: any) {
      issues.push({
        line: 1,
        entityType: "batch",
        recordLabel: "Erro de sintaxe JSON",
        severity: "error",
        code: "JSON_SYNTAX_ERROR",
        message: err?.message || "JSON inválido.",
      });
    }
  } else {
    const csvRows = parseCsvRows(rawInput);
    if (csvRows.length === 0) {
      issues.push({
        line: 1,
        entityType: "batch",
        recordLabel: "CSV inválido ou vazio",
        severity: "error",
        code: "INVALID_CSV",
        message: "O CSV precisa incluir cabeçalho e ao menos 1 linha de dados.",
      });
    } else {
      rawEstablishments = csvRows.map((row) => {
        const r = row.record;
        return {
          line: row.line,
          data: {
            id: r.id || undefined,
            unitName: r.unit_name || r.unitname || "",
            companyId: r.company_id || r.companyid || "",
            companyName: r.company_name || r.companyname || "",
            businessGroupId: r.business_group_id || r.businessgroupid || null,
            primaryBrandId: r.brand_id || r.primary_brand_id || r.primarybrandid || null,
            relationshipType: r.relationship_type || r.relationshiptype || "",
            categoryGroup: r.category_group || r.categorygroup || "",
            establishmentType: r.establishment_type || r.establishmenttype || "",
            sector: r.sector || "",
            segment: r.segment || "",
            specialty: r.specialty || "",
            productsOrServices: r.products_or_services
              ? r.products_or_services.split("|").map((p) => p.trim()).filter(Boolean)
              : [],
            state: r.state || "",
            city: r.city || "",
            neighborhood: r.neighborhood || "",
            address: r.address || null,
            postalCode: r.postal_code || r.postalcode || null,
            lat: r.lat !== "" && r.lat !== undefined ? Number(r.lat) : null,
            lng: r.lng !== "" && r.lng !== undefined ? Number(r.lng) : null,
            locationAccuracy: r.location_accuracy || r.locationaccuracy || undefined,
            operationalStatus: r.operational_status || r.operationalstatus || "",
            verificationStatus: r.verification_status || r.verificationstatus || "",
            sourceName: r.source_name || r.sourcename || "",
            sourceType: r.source_type || r.sourcetype || "",
            sourceUrl: r.source_url || r.sourceurl || "",
          },
        };
      });
    }
  }

  totalRows =
    rawSources.length +
    rawGroups.length +
    rawCompanies.length +
    rawBrands.length +
    rawEstablishments.length;

  // 1. Fontes
  for (const { line, data } of rawSources) {
    const name = String(data.name || "").trim();
    if (name.length < 2) {
      issues.push({
        line,
        entityType: "source",
        recordLabel: name || `Fonte #${line}`,
        severity: "error",
        code: "MISSING_SOURCE_NAME",
        message: "Nome da fonte obrigatório (mín. 2 caracteres).",
      });
      continue;
    }
    const src = buildDirectorySourceRecord({
      id: data.id,
      sourceType: (data.sourceType || "outra_fonte_verificavel") as DirectorySourceType,
      name,
      url: data.url,
      confirmedSummary: data.confirmedSummary,
    });
    stagedSources.push(src);
    previewChanges.push({
      action: currentDataset.sources.some((s) => s.id === src.id) ? "update" : "create",
      entityType: "source",
      id: src.id,
      label: src.name,
      changedFields: ["source"],
      pendingFields: [],
    });
  }

  // 2. Grupos
  for (const { line, data } of rawGroups) {
    const tradeName = String(data.tradeName || data.officialName || "").trim();
    const desc = String(data.institutionalDescription || "").trim();
    if (tradeName.length < 2 || desc.length < 5) {
      issues.push({
        line,
        entityType: "group",
        recordLabel: tradeName || `Grupo #${line}`,
        severity: "error",
        code: "INVALID_GROUP_FIELDS",
        message: "Grupo exige tradeName/officialName e institutionalDescription (>= 5 caracteres).",
      });
      continue;
    }
    const grp = buildBusinessGroupRecord({
      id: data.id,
      officialName: data.officialName || tradeName,
      tradeName,
      institutionalDescription: desc,
      originCountry: data.originCountry,
      operatingCountries: data.operatingCountries,
      officialWebsite: data.officialWebsite,
      officialLogoUrl: data.officialLogoUrl,
      economicSectors: Array.isArray(data.economicSectors) ? data.economicSectors : ["Serviços"],
      segments: Array.isArray(data.segments) ? data.segments : ["Serviços Corporativos"],
      operationalStatus: data.operationalStatus,
      verificationStatus: data.verificationStatus,
      sourceIds: data.sourceIds,
    });
    batchGroupIds.add(grp.id);
    stagedGroups.push(grp);
    previewChanges.push({
      action: existingGroupIds.has(grp.id) ? "update" : "create",
      entityType: "group",
      id: grp.id,
      label: grp.tradeName,
      changedFields: existingGroupIds.has(grp.id) ? ["dados cadastrais"] : [],
      pendingFields: grp.logoPending ? ["logo"] : [],
    });
  }

  // 3. Empresas PJ
  for (const { line, data } of rawCompanies) {
    const name = String(data.name || "").trim();
    const state = String(data.state || "").trim().toUpperCase() as UFState;
    const cityName = String(data.cityName || "").trim();
    if (name.length < 2 || !VALID_UF_STATES.includes(state) || cityName.length < 2) {
      issues.push({
        line,
        entityType: "company",
        recordLabel: name || `Empresa #${line}`,
        severity: "error",
        code: "INVALID_COMPANY_FIELDS",
        message: "Empresa exige name, state (UF válida) e cityName.",
      });
      continue;
    }
    if (
      data.businessGroupId &&
      !existingGroupIds.has(data.businessGroupId) &&
      !batchGroupIds.has(data.businessGroupId)
    ) {
      issues.push({
        line,
        entityType: "company",
        recordLabel: name,
        severity: "error",
        code: "AMBIGUOUS_GROUP_LINK",
        message: `Grupo econômico "${data.businessGroupId}" não encontrado no catálogo nem no lote.`,
      });
      continue;
    }
    const id = data.id || `comp-dir-${slugifyCompanyName(name)}`;
    const existing = existingCompanyById.get(id);
    const comp: Company = {
      id,
      name,
      slug: existing?.slug || slugifyCompanyName(name),
      cnpj: data.cnpj || existing?.cnpj,
      websiteUrl: data.websiteUrl ?? existing?.websiteUrl,
      status: "approved",
      logoUrl: data.logoUrl ?? existing?.logoUrl,
      badgeBgColor: existing?.badgeBgColor || "bg-slate-800",
      state,
      cityName,
      segment: data.segment || mapLegacyCompanySegmentFromSector(data.economicSector || "Serviços"),
      description: data.description || existing?.description || `${name} (${cityName}/${state}).`,
      verifiedStatus: Boolean(existing?.verifiedStatus),
      overallRating: existing?.overallRating ?? 0,
      ratingsCount: existing?.ratingsCount ?? 0,
      recommendationPercentage: existing?.recommendationPercentage ?? 0,
      categoryRatings: existing?.categoryRatings ?? {
        salario: 0,
        beneficios: 0,
        ambiente: 0,
        lideranca: 0,
        crescimento: 0,
        seguranca: 0,
      },
      ratingHistory: existing?.ratingHistory ?? [],
      pros: existing?.pros ?? [],
      cons: existing?.cons ?? [],
      consolidatedSummary: existing?.consolidatedSummary ?? "",
      businessGroupId: data.businessGroupId ?? existing?.businessGroupId ?? null,
      economicSector: data.economicSector || existing?.economicSector,
      economicSegments: data.economicSegments || existing?.economicSegments,
      economicSpecialty: data.economicSpecialty || existing?.economicSpecialty,
      verificationStatus: data.verificationStatus || existing?.verificationStatus || "pendente_verificacao",
      sourceIds: data.sourceIds || existing?.sourceIds || [],
    };
    batchCompanyById.set(comp.id, comp);
    stagedCompanies.push(comp);
    previewChanges.push({
      action: existing ? "update" : "create",
      entityType: "company",
      id: comp.id,
      label: comp.name,
      changedFields: existing ? ["dados cadastrais"] : [],
      pendingFields: !comp.logoUrl ? ["logo"] : [],
    });
  }

  // 4. Marcas
  for (const { line, data } of rawBrands) {
    const name = String(data.name || "").trim();
    if (name.length < 2) {
      issues.push({
        line,
        entityType: "brand",
        recordLabel: name || `Marca #${line}`,
        severity: "error",
        code: "INVALID_BRAND_FIELDS",
        message: "Marca exige name (mín. 2 caracteres).",
      });
      continue;
    }
    const brand = buildBrandRecord({
      id: data.id,
      name,
      description: data.description || `Marca ${name}`,
      businessGroupId: data.businessGroupId || null,
      ownerCompanyId: data.ownerCompanyId || null,
      segment: data.segment || "Comércio",
      productsOrServices: data.productsOrServices || [],
      officialWebsite: data.officialWebsite,
      logoUrl: data.logoUrl,
      status: data.status,
      verificationStatus: data.verificationStatus,
      sourceIds: data.sourceIds,
    });
    batchBrandIds.add(brand.id);
    stagedBrands.push(brand);
    previewChanges.push({
      action: existingBrandIds.has(brand.id) ? "update" : "create",
      entityType: "brand",
      id: brand.id,
      label: brand.name,
      changedFields: existingBrandIds.has(brand.id) ? ["dados da marca"] : [],
      pendingFields: brand.logoPending ? ["logo"] : [],
    });
  }

  // 5. Estabelecimentos (Passos 1–5 do §25)
  const batchSeenAddresses = new Map<string, Establishment>();
  const batchSeenNames = new Map<string, Establishment>();

  for (const { line, data } of rawEstablishments) {
    const unitName = String(data.unitName || "").trim();
    const state = String(data.state || "").trim().toUpperCase() as UFState;
    const city = String(data.city || "").trim();
    const label = unitName || `Linha ${line}`;

    // Passo 1: campos obrigatórios e UF
    if (unitName.length < 2 || !VALID_UF_STATES.includes(state) || city.length < 2) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "MISSING_REQUIRED_FIELDS",
        message: "Estabelecimento exige unitName (>= 2 caracteres), state (UF válida) e city.",
      });
      continue;
    }

    const pii = containsDisallowedPersonalPii(`${unitName} ${data.address || ""}`);
    if (pii.hasPii) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "DISALLOWED_PII",
        message: pii.reason || "Dados pessoais não permitidos.",
      });
      continue;
    }

    const relationshipType = (data.relationshipType || "propria") as OperationRelationshipType;
    if (!VALID_RELATIONSHIP_TYPES.includes(relationshipType)) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "INVALID_RELATIONSHIP_TYPE",
        message: `relationshipType inválido: "${relationshipType}".`,
      });
      continue;
    }

    const categoryGroup = (data.categoryGroup || "outro") as EstablishmentCategoryGroup;
    if (!VALID_CATEGORY_GROUPS.includes(categoryGroup)) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "INVALID_CATEGORY_GROUP",
        message: `categoryGroup inválido: "${categoryGroup}".`,
      });
      continue;
    }

    const operationalStatus = (data.operationalStatus || "pendente_confirmacao") as EstablishmentOperationalStatus;
    if (!VALID_OPERATIONAL_STATUSES.includes(operationalStatus)) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "INVALID_OPERATIONAL_STATUS",
        message: `operationalStatus inválido: "${operationalStatus}".`,
      });
      continue;
    }

    const verificationStatus = (data.verificationStatus || "pendente_verificacao") as VerificationStatus;
    if (!VALID_VERIFICATION_STATUSES.includes(verificationStatus)) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "INVALID_VERIFICATION_STATUS",
        message: `verificationStatus inválido: "${verificationStatus}".`,
      });
      continue;
    }

    // Passo 2: verificar relação com empresa, grupo e marca (rejeitar vínculos ambíguos/inexistentes)
    let resolvedCompanyId = String(data.companyId || "").trim();
    if (!resolvedCompanyId && data.companyName) {
      const targetName = normalizeLocationName(String(data.companyName));
      const allCompanies = [...currentDataset.companies, ...stagedCompanies];
      const matches = allCompanies.filter((c) => normalizeLocationName(c.name) === targetName);
      if (matches.length === 1) {
        resolvedCompanyId = matches[0].id;
      } else if (matches.length > 1) {
        issues.push({
          line,
          entityType: "establishment",
          recordLabel: label,
          severity: "error",
          code: "AMBIGUOUS_COMPANY_RELATIONSHIP",
          message: `Vínculo ambíguo: múltiplas empresas encontradas para "${data.companyName}". Informe companyId exato.`,
        });
        continue;
      }
    }

    if (
      !resolvedCompanyId ||
      (!existingCompanyById.has(resolvedCompanyId) && !batchCompanyById.has(resolvedCompanyId))
    ) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "UNKNOWN_COMPANY_ID",
        message: `Empresa operadora "${resolvedCompanyId || "(vazio)"}" não existe no catálogo nem no lote.`,
      });
      continue;
    }

    const groupId = data.businessGroupId ? String(data.businessGroupId).trim() : null;
    if (groupId && !existingGroupIds.has(groupId) && !batchGroupIds.has(groupId)) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "UNKNOWN_GROUP_ID",
        message: `Grupo empresarial "${groupId}" não encontrado no catálogo nem no lote.`,
      });
      continue;
    }

    const primaryBrandId = data.primaryBrandId ? String(data.primaryBrandId).trim() : null;
    if (primaryBrandId && !existingBrandIds.has(primaryBrandId) && !batchBrandIds.has(primaryBrandId)) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "UNKNOWN_BRAND_ID",
        message: `Marca "${primaryBrandId}" não encontrada no catálogo nem no lote.`,
      });
      continue;
    }

    // Passo 4: tipo do estabelecimento e classificação econômica
    const establishmentType = String(data.establishmentType || "").trim() || "Outro estabelecimento";
    if (!isKnownEstablishmentType(categoryGroup, establishmentType)) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "warning",
        code: "CUSTOM_ESTABLISHMENT_TYPE",
        message: `Tipo "${establishmentType}" fora do padrão de "${categoryGroup}"; revisar classificação.`,
      });
    }

    // Fonte inline opcional
    const sourceIds: string[] = Array.isArray(data.sourceIds) ? [...data.sourceIds] : [];
    if (data.sourceName && String(data.sourceName).trim().length >= 2) {
      const inlineSource = buildDirectorySourceRecord({
        sourceType: (data.sourceType || "outra_fonte_verificavel") as DirectorySourceType,
        name: String(data.sourceName),
        url: data.sourceUrl || null,
      });
      stagedSources.push(inlineSource);
      sourceIds.push(inlineSource.id);
    }

    // Determinar se é criação ou atualização idempotente (por ID ou slug)
    const computedSlug = slugifyCompanyName(`${unitName}-${city}-${state}`);
    const existing =
      (data.id ? existingEstById.get(String(data.id)) : undefined) ||
      existingEstBySlug.get(computedSlug);

    const built = buildEstablishmentRecord(
      {
        id: data.id || existing?.id,
        unitName,
        businessGroupId: groupId ?? existing?.businessGroupId ?? null,
        companyId: resolvedCompanyId,
        brandIds: primaryBrandId ? [primaryBrandId] : existing?.brandIds || [],
        primaryBrandId,
        relationshipType,
        categoryGroup,
        establishmentType,
        sector: String(data.sector || "Serviços"),
        segment: String(data.segment || "Operação Empresarial"),
        specialty: data.specialty ? String(data.specialty) : undefined,
        productsOrServices: Array.isArray(data.productsOrServices) ? data.productsOrServices : [],
        state,
        city,
        neighborhood: data.neighborhood ? String(data.neighborhood) : undefined,
        address: data.address ? String(data.address) : null,
        postalCode: data.postalCode ? String(data.postalCode) : null,
        lat: data.lat,
        lng: data.lng,
        locationAccuracy: data.locationAccuracy,
        officialUrl: data.officialUrl,
        operationalStatus,
        verificationStatus,
        sourceIds,
      },
      existing
    );

    if (built.error) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "error",
        code: "INVALID_ESTABLISHMENT_DATA",
        message: built.error,
      });
      continue;
    }

    const est = built.establishment;

    // Passo 5: identificar registros incompletos (alerta não bloqueante)
    if ((est.pendingFields?.length || 0) > 0) {
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "warning",
        code: "INCOMPLETE_FIELDS",
        message: `Registro com pendências explícitas: ${est.pendingFields!.join(", ")} (será publicado sem dados inventados).`,
      });
    }

    // Passo 3: verificar possível duplicidade no catálogo e no próprio lote (nunca funde automaticamente)
    const normAddr = normalizeLocationName(est.address || "");
    const normName = normalizeLocationName(est.unitName);
    const normCity = normalizeLocationName(est.city);
    const addrKey = normAddr.length >= 8 ? `${est.state}:${normCity}:${normAddr}` : "";
    const nameKey = `${est.state}:${normCity}:${normName}`;

    const duplicateTarget =
      (addrKey ? batchSeenAddresses.get(addrKey) : undefined) ||
      batchSeenNames.get(nameKey) ||
      currentDataset.establishments.find(
        (cur) =>
          cur.id !== est.id &&
          cur.state === est.state &&
          normalizeLocationName(cur.city) === normCity &&
          ((normAddr.length >= 8 && normalizeLocationName(cur.address || "") === normAddr) ||
            normalizeLocationName(cur.unitName) === normName)
      );

    if (duplicateTarget) {
      const dupCand: DuplicateCandidate = {
        id: `dup-batch-${duplicateTarget.id}-${est.id}`,
        entityType: "establishment",
        primaryId: duplicateTarget.id,
        primaryLabel: `${duplicateTarget.unitName} (${duplicateTarget.city}/${duplicateTarget.state})`,
        candidateId: est.id,
        candidateLabel: `${est.unitName} (${est.city}/${est.state})`,
        matchReasons: [
          normAddr && normalizeLocationName(duplicateTarget.address || "") === normAddr
            ? "endereco"
            : "nome_semelhante",
        ],
        confidence: normAddr ? "alto" : "medio",
        status: "pendente_revisao",
        notes: "Possível duplicidade detectada na importação em lote; revisão manual necessária (sem fusão automática).",
        detectedAt: new Date().toISOString().slice(0, 10),
      };
      detectedDuplicates.push(dupCand);
      issues.push({
        line,
        entityType: "establishment",
        recordLabel: label,
        severity: "warning",
        code: "POSSIBLE_DUPLICATE",
        message: `Possível duplicidade com "${duplicateTarget.unitName}". Mantido separado para revisão humana.`,
      });
    }

    if (addrKey) batchSeenAddresses.set(addrKey, est);
    batchSeenNames.set(nameKey, est);

    stagedEstablishments.push(est);
    stagedHistory.push(...built.historyEvents);

    const changedFields: string[] = [];
    if (existing) {
      if (existing.operationalStatus !== est.operationalStatus) changedFields.push("operationalStatus");
      if ((existing.address || "") !== (est.address || "")) changedFields.push("address");
      if (existing.unitName !== est.unitName) changedFields.push("unitName");
      if (existing.establishmentType !== est.establishmentType) changedFields.push("establishmentType");
      if (changedFields.length === 0) changedFields.push("verificação / metadados");
    }

    previewChanges.push({
      action: existing ? "update" : "create",
      entityType: "establishment",
      id: est.id,
      label: `${est.unitName} (${est.city}/${est.state})`,
      changedFields,
      pendingFields: est.pendingFields || [],
    });
  }

  const errorsCount = issues.filter((i) => i.severity === "error").length;
  const warningsCount = issues.filter((i) => i.severity === "warning").length;
  const newRecords = previewChanges.filter((c) => c.action === "create").length;
  const updatedRecords = previewChanges.filter((c) => c.action === "update").length;
  const incompleteCount = previewChanges.filter((c) => c.pendingFields.length > 0).length;
  const ambiguousLinksCount = issues.filter((i) =>
    ["AMBIGUOUS_COMPANY_RELATIONSHIP", "AMBIGUOUS_GROUP_LINK", "UNKNOWN_COMPANY_ID", "UNKNOWN_GROUP_ID", "UNKNOWN_BRAND_ID"].includes(i.code)
  ).length;

  return {
    format,
    canCommit: errorsCount === 0 && previewChanges.length > 0,
    summary: {
      totalRows,
      validRows: previewChanges.length,
      newRecords,
      updatedRecords,
      errorsCount,
      warningsCount,
      duplicatesDetected: detectedDuplicates.length,
      incompleteCount,
      ambiguousLinksCount,
    },
    issues,
    previewChanges,
    detectedDuplicates,
    stagedDelta: {
      groups: stagedGroups,
      brands: stagedBrands,
      companies: stagedCompanies,
      establishments: stagedEstablishments,
      activities: stagedActivities,
      sources: stagedSources,
      history: stagedHistory,
      duplicates: detectedDuplicates,
    },
  };
}

export function applyBatchImportPlan(
  currentDataset: NationalDirectoryDataset,
  plan: BatchImportValidationResult
): {
  nextDataset: NationalDirectoryDataset;
  report: BatchImportExecutionReport;
} {
  const upsertById = <T extends { id: string }>(base: T[], incoming: T[]): T[] => {
    const map = new Map<string, T>();
    base.forEach((item) => map.set(item.id, item));
    incoming.forEach((item) => map.set(item.id, item));
    return Array.from(map.values());
  };

  const nextDataset: NationalDirectoryDataset = {
    groups: upsertById(currentDataset.groups, plan.stagedDelta.groups),
    companies: upsertById(currentDataset.companies, plan.stagedDelta.companies),
    brands: upsertById(currentDataset.brands, plan.stagedDelta.brands),
    establishments: upsertById(currentDataset.establishments, plan.stagedDelta.establishments),
    activities: upsertById(currentDataset.activities, plan.stagedDelta.activities),
    sources: upsertById(currentDataset.sources, plan.stagedDelta.sources),
    history: upsertById(currentDataset.history, plan.stagedDelta.history),
    duplicates: upsertById(currentDataset.duplicates, plan.stagedDelta.duplicates),
  };

  const createdIds = plan.previewChanges
    .filter((c) => c.action === "create")
    .map((c) => c.id);
  const updatedIds = plan.previewChanges
    .filter((c) => c.action === "update")
    .map((c) => c.id);

  return {
    nextDataset,
    report: {
      executedAt: new Date().toISOString(),
      createdCount: createdIds.length,
      updatedCount: updatedIds.length,
      historyEventsGenerated: plan.stagedDelta.history.length,
      duplicateAlertsCreated: plan.stagedDelta.duplicates.length,
      incompleteRecordsCount: plan.summary.incompleteCount,
      createdIds,
      updatedIds,
    },
  };
}
