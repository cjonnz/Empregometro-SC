import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "../../context/ThemeContext";
import { LanguageProvider } from "../../context/LanguageContext";
import { AdminPage } from "../AdminPage";
import { BrandProfilePage } from "../BrandProfilePage";
import { BusinessGroupPage } from "../BusinessGroupPage";
import { CompaniesPage } from "../CompaniesPage";
import { EstablishmentDetailPage } from "../EstablishmentDetailPage";
import { NationalEstablishmentsMap } from "../../components/directory/NationalEstablishmentsMap";
import {
  INITIAL_COMPANIES,
  INITIAL_REVIEWS,
  INITIAL_SALARIES,
  INITIAL_INTERVIEWS,
} from "../../data/initialData";
import { SIMULATED_SHOWCASE_REVIEWS } from "../../data/simulatedShowcaseReviews";
import {
  buildNationalDirectoryCatalog,
  computeGroupMetrics,
  createDirectoryMigrationSnapshot,
} from "../../lib/directoryService";
import {
  applyBatchImportPlan,
  BATCH_IMPORT_CSV_TEMPLATE,
  BATCH_IMPORT_JSON_TEMPLATE,
  buildDirectoryCompanyRecord,
  buildEstablishmentPhotoRecord,
  buildEstablishmentRecord,
  buildManualHistoryEvent,
  computeDirectoryAdminIndicators,
  executeManualDuplicateMerge,
  filterDirectoryAdminEstablishments,
  parseAndValidateBatchImport,
  resolveDuplicateCandidate,
  validateAndFormatCnpj,
  validateBrazilCoordinates,
} from "../../lib/directoryGovernance";
import { filterDirectoryEstablishments, resolveBrandBySlugOrId } from "../../lib/directorySearch";
import type { DuplicateCandidate, User } from "../../types";

const { mockShowToast, mockSaveBatchDirectoryChanges } = vi.hoisted(() => ({
  mockShowToast: vi.fn(),
  mockSaveBatchDirectoryChanges: vi.fn().mockResolvedValue(2),
}));

const ADMIN_USER: User = {
  id: "admin-stage5",
  realName: "Auditor Nacional",
  internalEmail: "auditor@empregometro.example",
  role: "admin",
  reputationPoints: 900,
  reputationTier: "Embaixador",
  reviewsCount: 10,
  helpfulVotesReceived: 40,
  isSuspended: false,
  createdAt: "2026-01-01T00:00:00Z",
  isEmailVerified: true,
  lgpdConsentVersion: "LGPD-v2026.3",
  lgpdConsentDate: "2026-01-01T00:00:00Z",
  granularConsents: {
    essential: true,
    analytics: true,
    benchmarkSharing: true,
    marketing: false,
  },
};

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    currentUser: ADMIN_USER,
    openAuthModal: vi.fn(),
    showToast: mockShowToast,
  }),
}));

vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../lib/firebase", () => ({
  fetchAdminReports: vi.fn().mockResolvedValue([]),
  fetchAdminUsers: vi.fn().mockResolvedValue([]),
  fetchAdminRoles: vi.fn().mockResolvedValue({ roles: [], bootstrapEmails: [] }),
  grantAdminRole: vi.fn(),
  revokeAdminRole: vi.fn(),
  adminSetUserSuspension: vi.fn(),
  adminUpdateCompanyStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateReviewStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateSalaryStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateInterviewStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateReportStatus: vi.fn().mockResolvedValue(undefined),
  seedInitialCatalogIfAdminEmpty: vi.fn().mockResolvedValue(false),
  saveBatchDirectoryChangesInFirestore: mockSaveBatchDirectoryChanges,
  saveBusinessGroupInFirestore: vi.fn().mockResolvedValue(undefined),
  saveBrandInFirestore: vi.fn().mockResolvedValue(undefined),
  saveEstablishmentInFirestore: vi.fn().mockResolvedValue(undefined),
  saveCustomTaxonomyNodeInFirestore: vi.fn().mockResolvedValue(undefined),
  seedNationalDirectoryInFirestore: vi.fn().mockResolvedValue(42),
}));

describe("Stage 5: Directory Governance, Batch Import & §29 Mandatory Acceptance Tests 1–11", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  // ==========================================================================
  // 1. GOVERNANCE, QUALITY KPIS, VALIDATION & BATCH IMPORT (§23, §24, §25, §27)
  // ==========================================================================
  it("validates Brazil coordinate bounds, rejects PII, logs history automatically, and filters quality KPIs (§24 & §27)", () => {
    expect(validateBrazilCoordinates(0, 0).valid).toBe(false);
    expect(validateBrazilCoordinates(52.5, 13.4).valid).toBe(false);
    expect(validateBrazilCoordinates(-26.3045, -48.8487).valid).toBe(true);
    expect(validateBrazilCoordinates(null, null).valid).toBe(true);

    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const indicators = computeDirectoryAdminIndicators(dataset, {
      maxAgeDays: 180,
      referenceDateIso: "2026-12-10",
    });

    expect(indicators.totalGroups).toBeGreaterThanOrEqual(7);
    expect(indicators.totalEstablishments).toBeGreaterThanOrEqual(45);
    expect(indicators.pendingAddressCount).toBeGreaterThan(0);
    expect(indicators.pendingCoordinatesCount).toBeGreaterThan(0);

    const pendingAddrList = filterDirectoryAdminEstablishments(dataset, "pending_address");
    expect(pendingAddrList.length).toBe(indicators.pendingAddressCount);

    // Build with CPF PII must fail
    const piiAttempt = buildEstablishmentRecord({
      unitName: "Unidade Teste 123.456.789-00",
      companyId: "comp-12",
      relationshipType: "propria",
      categoryGroup: "industrial",
      establishmentType: "Fábrica",
      sector: "Indústria",
      segment: "Eletroeletrônicos e Eletrodomésticos",
      state: "SC",
      city: "Joinville",
      operationalStatus: "ativo",
      verificationStatus: "pendente_verificacao",
    });
    expect(piiAttempt.error).toMatch(/CPF/i);

    // Edit existing unit -> encerrado generates automatic history event
    const target = dataset.establishments.find((e) => e.operationalStatus === "ativo")!;
    const updated = buildEstablishmentRecord(
      {
        id: target.id,
        unitName: target.unitName,
        businessGroupId: target.businessGroupId,
        companyId: target.companyId,
        brandIds: target.brandIds,
        primaryBrandId: target.primaryBrandId,
        relationshipType: target.relationshipType,
        categoryGroup: target.categoryGroup,
        establishmentType: target.establishmentType,
        sector: target.economicTaxonomy.sector,
        segment: target.economicTaxonomy.segment,
        state: target.state,
        city: target.city,
        address: target.address || null,
        lat: target.coordinates?.lat ?? null,
        lng: target.coordinates?.lng ?? null,
        operationalStatus: "encerrado",
        verificationStatus: "informacao_historica",
        sourceIds: target.sourceIds,
      },
      target
    );
    expect(updated.error).toBeUndefined();
    expect(updated.historyEvents.length).toBeGreaterThanOrEqual(1);
    expect(updated.historyEvents[0].eventType).toBe("encerramento");
    expect(updated.historyEvents[0].previousValue).toBe("ativo");
    expect(updated.historyEvents[0].newValue).toBe("encerrado");
  });

  it("executes 10-step JSON and CSV batch dry-run validation, rejects ambiguous links, detects duplicates, and applies updates idempotently (§25)", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

    // 1. Valid JSON template dry-run + execution
    const jsonPlan = parseAndValidateBatchImport(BATCH_IMPORT_JSON_TEMPLATE, "json", dataset);
    expect(jsonPlan.canCommit).toBe(true);
    expect(jsonPlan.summary.newRecords).toBe(1);
    expect(jsonPlan.summary.errorsCount).toBe(0);

    const { nextDataset, report } = applyBatchImportPlan(dataset, jsonPlan);
    expect(report.createdCount).toBe(1);
    expect(nextDataset.establishments.some((e) => e.id === "est-lote-joinville-1")).toBe(true);

    // Re-importing the same ID must classify as update (idempotent, no duplicate created)
    const reimportPlan = parseAndValidateBatchImport(BATCH_IMPORT_JSON_TEMPLATE, "json", nextDataset);
    expect(reimportPlan.canCommit).toBe(true);
    expect(reimportPlan.summary.newRecords).toBe(0);
    expect(reimportPlan.summary.updatedRecords).toBe(1);

    // 2. Valid CSV template dry-run
    const csvPlan = parseAndValidateBatchImport(BATCH_IMPORT_CSV_TEMPLATE, "csv", dataset);
    expect(csvPlan.canCommit).toBe(true);
    expect(csvPlan.summary.validRows).toBe(1);

    // 3. Rejects missing company / invalid coordinates / flags duplicate address without auto-merging
    const badBatch = JSON.stringify({
      establishments: [
        {
          unitName: "Unidade Inválida",
          companyId: "empresa-inexistente-999",
          relationshipType: "propria",
          categoryGroup: "industrial",
          establishmentType: "Fábrica",
          state: "SC",
          city: "Joinville",
          lat: 48.85,
          lng: 2.35,
          operationalStatus: "ativo",
          verificationStatus: "pendente_verificacao",
        },
      ],
    });
    const badPlan = parseAndValidateBatchImport(badBatch, "json", dataset);
    expect(badPlan.canCommit).toBe(false);
    expect(badPlan.summary.ambiguousLinksCount).toBe(1);
  });

  it("renders AdminPage Diretório Nacional tab with dry-run batch importer and duplicate review queue", async () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    render(
      <ThemeProvider>
        <AdminPage
          companies={INITIAL_COMPANIES}
          reviews={INITIAL_REVIEWS}
          salaries={[]}
          interviews={[]}
          directoryDataset={dataset}
          onRefreshData={vi.fn()}
        />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Diretório Nacional/i }));
    expect(screen.getByText(/Governança do Diretório Empresarial Nacional/i)).toBeInTheDocument();

    // Test Batch Import UI flow
    fireEvent.click(screen.getByRole("button", { name: /^Importação em Lote$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Carregar Modelo JSON/i }));
    fireEvent.click(screen.getByRole("button", { name: /Validar Lote e Gerar Prévia/i }));

    expect(screen.getByText(/Diagnóstico Linha a Linha|1 novos \/ 0 atualiz\./i)).toBeInTheDocument();
    const confirmBtn = screen.getByRole("button", { name: /Confirmar e Executar Importação/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(mockSaveBatchDirectoryChanges).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Relatório Final de Importação Executada/i)).toBeInTheDocument();
  });

  // ==========================================================================
  // 2. §29 MANDATORY ACCEPTANCE TESTS (TESTES 1 A 11)
  // ==========================================================================

  it("Teste 1 — Empresa com múltiplas fábricas (Grupo Dass: BA, SC e histórico RS)", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

    render(
      <MemoryRouter initialEntries={["/grupo/grupo-dass?aba=unidades"]}>
        <ThemeProvider>
          <Routes>
            <Route path="/grupo/:slug" element={<BusinessGroupPage dataset={dataset} />} />
          </Routes>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: /Grupo Dass/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Santo Antônio de Jesus/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Campo Erê/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Ivoti/i).length).toBeGreaterThanOrEqual(1);

    // Individual establishment pages link back to the same group
    const sajEst = dataset.establishments.find(
      (e) => e.businessGroupId === "grp-dass" && e.city === "Santo Antônio de Jesus" && e.state === "BA"
    )!;
    const campoEreEst = dataset.establishments.find(
      (e) => e.businessGroupId === "grp-dass" && e.city === "Campo Erê" && e.state === "SC"
    )!;
    expect(sajEst.businessGroupId).toBe("grp-dass");
    expect(campoEreEst.businessGroupId).toBe("grp-dass");
  });

  it("Teste 2 — Grupo com fábrica, escritório administrativo, CD, loja própria e loja franqueada com classificação independente", () => {
    const base = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const mixedCustomEstablishments = [
      ...base.establishments,
      buildEstablishmentRecord({
        id: "est-t2-escritorio",
        unitName: "Escritório Central Grupo Boticário",
        businessGroupId: "grp-boticario",
        companyId: "comp-dir-boticario-ind",
        relationshipType: "propria",
        categoryGroup: "administrativo",
        establishmentType: "Sede administrativa",
        sector: "Serviços",
        segment: "Gestão Corporativa",
        state: "PR",
        city: "Curitiba",
        operationalStatus: "ativo",
        verificationStatus: "confirmado_fonte_oficial",
      }).establishment!,
      buildEstablishmentRecord({
        id: "est-t2-loja-propria",
        unitName: "Loja Conceito Própria O Boticário Curitiba",
        businessGroupId: "grp-boticario",
        companyId: "comp-dir-boticario-ind",
        brandIds: ["brand-boticario"],
        relationshipType: "propria",
        categoryGroup: "comercial",
        establishmentType: "Loja própria",
        sector: "Comércio",
        segment: "Varejo de Cosméticos e Perfumaria",
        state: "PR",
        city: "Curitiba",
        operationalStatus: "ativo",
        verificationStatus: "confirmado_fonte_oficial",
      }).establishment!,
    ];
    const mixedDataset = { ...base, establishments: mixedCustomEstablishments };
    const metrics = computeGroupMetrics("grp-boticario", mixedDataset);

    expect(metrics.totalFactories).toBeGreaterThanOrEqual(2);
    expect(metrics.totalAdministrativeUnits).toBeGreaterThanOrEqual(1);
    expect(metrics.totalDistributionCenters).toBeGreaterThanOrEqual(1);
    expect(metrics.totalOwnStores).toBeGreaterThanOrEqual(1);
    expect(metrics.totalFranchiseOrPartnerStores).toBeGreaterThanOrEqual(1);
  });

  it("Teste 3 — Unidade com várias atividades (1 estabelecimento, 1 atividade principal e várias secundárias)", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const whirlpoolUnit = dataset.establishments.find((e) => e.id === "est-whirlpool-joinville-fabrica")!;

    render(
      <MemoryRouter initialEntries={[`/unidade/${whirlpoolUnit.slug}`]}>
        <ThemeProvider>
          <Routes>
            <Route path="/unidade/:id" element={<EstablishmentDetailPage dataset={dataset} />} />
          </Routes>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Atividade principal/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Atividades secundárias/i).length).toBeGreaterThanOrEqual(1);

    const acts = dataset.activities.filter((a) => a.establishmentId === whirlpoolUnit.id);
    expect(acts.filter((a) => a.role === "principal")).toHaveLength(1);
    expect(acts.filter((a) => a.role === "secundaria").length).toBeGreaterThanOrEqual(2);
  });

  it("Teste 4 — Marca com diferentes operações sem misturar franquia com loja própria", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

    render(
      <MemoryRouter initialEntries={["/grupo/grupo-boticario"]}>
        <ThemeProvider>
          <Routes>
            <Route path="/grupo/:slug" element={<BusinessGroupPage dataset={dataset} />} />
          </Routes>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getAllByText(/O Boticário/i).length).toBeGreaterThanOrEqual(1);
    const boticarioUnits = filterDirectoryEstablishments(dataset, {
      brandId: "brand-boticario",
    });
    expect(boticarioUnits.establishments.length).toBeGreaterThanOrEqual(3);
    const franchise = boticarioUnits.establishments.find(
      (e) => e.establishment.id === "est-boticario-franquia-joinville"
    )!;
    const ownStoreOrUnit = boticarioUnits.establishments.find(
      (e) => e.establishment.relationshipType === "propria"
    )!;
    expect(franchise.establishment.relationshipType).toBe("franquia");
    expect(franchise.establishment.companyId).not.toBe("comp-dir-boticario-ind");
    expect(ownStoreOrUnit.establishment.companyId).not.toBe(franchise.establishment.companyId);
  });

  it("Teste 5 — Pesquisa geográfica Joinville/SC com filtros por indústria, comércio e logística", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

    const joinvilleAll = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
    });
    expect(joinvilleAll.establishments.length).toBeGreaterThanOrEqual(5);

    const industryOnly = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
      categoryGroup: "industrial",
    });
    expect(industryOnly.establishments.every((e) => e.establishment.categoryGroup === "industrial")).toBe(true);
    expect(industryOnly.establishments.length).toBeGreaterThanOrEqual(1);

    const commerceOnly = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
      categoryGroup: "comercial",
    });
    expect(commerceOnly.establishments.every((e) => e.establishment.categoryGroup === "comercial")).toBe(true);
    expect(commerceOnly.establishments.length).toBeGreaterThanOrEqual(1);

    const logisticsOnly = filterDirectoryEstablishments(dataset, {
      state: "SC",
      city: "Joinville",
      categoryGroup: "logistica",
    });
    expect(logisticsOnly.establishments.every((e) => e.establishment.categoryGroup === "logistica")).toBe(true);
  });

  it("Teste 6 — Mapa nacional filtra por grupo, lista centraliza localização e marcador navega para página", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    render(
      <MemoryRouter>
        <ThemeProvider>
          <NationalEstablishmentsMap
            dataset={dataset}
            initialCriteria={{ businessGroupId: "grp-whirlpool" }}
          />
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole("region", { name: /Mapa Nacional de Estabelecimentos/i })).toBeInTheDocument();
    const drawer = screen.getByRole("complementary", { name: /Unidades filtradas no mapa nacional/i });
    const firstListItem = within(drawer).getAllByRole("button", { name: /Whirlpool/i })[0];
    fireEvent.click(firstListItem);
    const canvas = screen.getByRole("img", {
      name: /Mapa nacional interativo de estabelecimentos empresariais do Brasil/i,
    });
    expect(Number(canvas.getAttribute("data-zoom"))).toBeGreaterThan(1);
    expect(screen.getByRole("link", { name: /Abrir página da unidade/i })).toBeInTheDocument();
  });

  it("Teste 7 — Unidade encerrada permanece no histórico, mas não entra em unidades ativas por padrão", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const closedUnit = buildEstablishmentRecord({
      id: "est-historica-encerrada",
      unitName: "Antiga Filial Fabril Histórica",
      businessGroupId: "grp-whirlpool",
      companyId: "comp-12",
      relationshipType: "propria",
      categoryGroup: "industrial",
      establishmentType: "Fábrica",
      sector: "Indústria",
      segment: "Eletroeletrônicos e Eletrodomésticos",
      state: "SC",
      city: "Joinville",
      operationalStatus: "encerrado",
      verificationStatus: "informacao_historica",
    }).establishment;

    const testDataset = {
      ...dataset,
      establishments: [...dataset.establishments, closedUnit],
    };

    const defaultActive = filterDirectoryEstablishments(testDataset, { state: "SC" });
    expect(defaultActive.establishments.some((e) => e.establishment.id === closedUnit.id)).toBe(false);
    expect(defaultActive.historicalHiddenCount).toBeGreaterThanOrEqual(1);

    const groupMetrics = computeGroupMetrics("grp-whirlpool", testDataset);
    expect(groupMetrics.historicalOrClosedCount).toBeGreaterThanOrEqual(1);
    expect(testDataset.establishments.some((e) => e.id === closedUnit.id)).toBe(true);
  });

  it("Teste 8 — Dados pendentes ficam explícitos como pendentes e não inventam coordenada no mapa", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const incompleteEst = buildEstablishmentRecord({
      id: "est-endereco-pendente-teste",
      unitName: "Unidade Sem Endereço Confirmado",
      companyId: "comp-12",
      relationshipType: "propria",
      categoryGroup: "logistica",
      establishmentType: "Depósito",
      sector: "Transporte e Logística",
      segment: "Armazenagem e Distribuição",
      state: "PR",
      city: "Londrina",
      address: null,
      lat: null,
      lng: null,
      operationalStatus: "pendente_confirmacao",
      verificationStatus: "pendente_verificacao",
    }).establishment;

    expect(incompleteEst.verificationStatus).toBe("pendente_verificacao");
    expect(incompleteEst.coordinates).toBeNull();
    expect(incompleteEst.locationAccuracy).toBe("pendente");
    expect(incompleteEst.pendingFields).toEqual(expect.arrayContaining(["address", "coordinates"]));

    const testDataset = {
      ...dataset,
      establishments: [...dataset.establishments, incompleteEst],
    };
    const filtered = filterDirectoryEstablishments(testDataset, {
      state: "PR",
      city: "Londrina",
      operationalStatus: "pendente_confirmacao",
    });
    expect(filtered.pendingLocationEstablishments.some((e) => e.establishment.id === incompleteEst.id)).toBe(true);
    expect(filtered.geocodedEstablishments.some((e) => e.establishment.id === incompleteEst.id)).toBe(false);
  });

  it("Teste 9 — Cadastro duplicado gera alerta sem realizar fusão automática", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const existing = dataset.establishments.find((e) => e.address && e.address.length > 10)!;

    const duplicateInput = JSON.stringify({
      establishments: [
        {
          id: "est-duplicado-manual-teste",
          unitName: existing.unitName,
          companyId: existing.companyId,
          relationshipType: existing.relationshipType,
          categoryGroup: existing.categoryGroup,
          establishmentType: existing.establishmentType,
          sector: existing.economicTaxonomy.sector,
          segment: existing.economicTaxonomy.segment,
          state: existing.state,
          city: existing.city,
          address: existing.address,
          operationalStatus: "ativo",
          verificationStatus: "pendente_verificacao",
        },
      ],
    });

    const plan = parseAndValidateBatchImport(duplicateInput, "json", dataset);
    expect(plan.detectedDuplicates.length).toBeGreaterThanOrEqual(1);
    expect(plan.detectedDuplicates[0].status).toBe("pendente_revisao");

    const { nextDataset } = applyBatchImportPlan(dataset, plan);
    expect(nextDataset.establishments.some((e) => e.id === existing.id)).toBe(true);
    expect(nextDataset.establishments.some((e) => e.id === "est-duplicado-manual-teste")).toBe(true);

    const resolved = resolveDuplicateCandidate(plan.detectedDuplicates[0], "separados_confirmado", {
      notes: "Duas operações distintas no mesmo complexo.",
    });
    expect(resolved.updatedCandidate.status).toBe("separados_confirmado");
    expect(resolved.historyEvent.newValue).toBe("separados_confirmado");
  });

  it("Teste 10 — Responsividade garantida por classes responsivas em mapa, filtros, listas e ficha", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const { container } = render(
      <MemoryRouter>
        <ThemeProvider>
          <NationalEstablishmentsMap dataset={dataset} />
        </ThemeProvider>
      </MemoryRouter>
    );

    const html = container.innerHTML;
    expect(html).toMatch(/sm:|md:|lg:/);
    expect(screen.getByRole("button", { name: /^Lista$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Mapa$/i })).toBeInTheDocument();
  });

  it("Teste 11 — Preservação integral dos 63 registros legados, 1 relato real VIP Whirlpool e eliminação de avaliações simuladas", () => {
    expect(INITIAL_COMPANIES.length).toBe(63);
    const realInitialReviews = INITIAL_REVIEWS.filter((r) => !r.isSimulated && !r.excludedFromMetrics);
    expect(realInitialReviews.length).toBe(1);
    expect(INITIAL_REVIEWS.some((r) => r.id === "rev-whirlpool-vip-1" && r.isVip === true)).toBe(true);
    expect(SIMULATED_SHOWCASE_REVIEWS.length).toBe(0);
    expect(INITIAL_INTERVIEWS.length).toBe(0);
    expect(INITIAL_SALARIES.length).toBe(2);

    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const snapshot = createDirectoryMigrationSnapshot({
      companies: INITIAL_COMPANIES,
      reviews: INITIAL_REVIEWS,
      salaries: INITIAL_SALARIES,
      interviews: INITIAL_INTERVIEWS,
      directory: dataset,
    });

    expect(snapshot.preservedAllLegacyCompanies).toBe(true);
    expect(snapshot.legacyCounts.companies).toBe(63);
    expect(snapshot.legacyCounts.reviews).toBe(1);
    expect(snapshot.directoryCounts.establishments).toBeGreaterThanOrEqual(63);
  });

  // ==========================================================================
  // 3. REGRESSÃO DAS ETAPAS 1–3 (MARCA, MAPA EM EMPRESAS, GOVERNANÇA E MERGE)
  // ==========================================================================

  it("Etapa 1 — BrandProfilePage separa unidades próprias de franquias/parceiros via /marca/:slug", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const boticarioBrand = resolveBrandBySlugOrId(dataset.brands, "o-boticario");
    expect(boticarioBrand?.id).toBe("brand-boticario");

    render(
      <MemoryRouter initialEntries={["/marca/o-boticario"]}>
        <ThemeProvider>
          <Routes>
            <Route path="/marca/:slug" element={<BrandProfilePage dataset={dataset} />} />
          </Routes>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { level: 1, name: /^O Boticário$/i })).toBeInTheDocument();
    expect(screen.getByText(/Unidades próprias \(grupo \/ empresa detentora\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Franquias, revendedores, distribuidores e parceiros/i)).toBeInTheDocument();
    expect(screen.getByText(/Loja Franqueada O Boticário — Centro Joinville/i)).toBeInTheDocument();
  });

  it("Etapa 2 — CompaniesPage alterna entre Lista e Mapa inline sincronizado com ?visualizacao=mapa", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

    render(
      <MemoryRouter initialEntries={["/empresas"]}>
        <ThemeProvider>
          <LanguageProvider>
            <CompaniesPage
              companies={dataset.companies}
              directoryDataset={dataset}
              reviews={INITIAL_REVIEWS}
              salaries={[]}
              onSelectCompany={vi.fn()}
              onOpenNewReview={vi.fn()}
            />
          </LanguageProvider>
        </ThemeProvider>
      </MemoryRouter>
    );

    expect(screen.queryByRole("region", { name: /Mapa Nacional de Estabelecimentos/i })).not.toBeInTheDocument();
    const toggleGroup = screen.getByRole("group", { name: /Modo de exibição do diretório de empresas/i });
    fireEvent.click(within(toggleGroup).getByRole("button", { name: /^Mapa$/i }));
    expect(screen.getByRole("region", { name: /Mapa Nacional de Estabelecimentos/i })).toBeInTheDocument();

    fireEvent.click(within(toggleGroup).getByRole("button", { name: /^Lista$/i }));
    expect(screen.queryByRole("region", { name: /Mapa Nacional de Estabelecimentos/i })).not.toBeInTheDocument();
  });

  it("Etapa 3 — Valida CNPJ, cria PJ, foto institucional, evento histórico manual e executa unificações manuais auditadas", () => {
    expect(validateAndFormatCnpj("84429695000111")).toMatchObject({
      valid: true,
      cnpj: "84.429.695/0001-11",
      digits: "84429695000111",
    });
    expect(validateAndFormatCnpj("11111111111111").valid).toBe(false);
    expect(validateAndFormatCnpj("84429695000112").valid).toBe(false);

    const newCompanyRes = buildDirectoryCompanyRecord({
      id: "comp-dir-teste-cnpj",
      name: "Empresa Teste Governança Ltda",
      legalName: "Empresa Teste Governança Ltda",
      cnpj: "84429695000111",
      state: "SC",
      cityName: "Joinville",
      economicSector: "Indústria",
      verificationStatus: "confirmado_registro_publico",
    });
    expect(newCompanyRes.error).toBeUndefined();
    expect(newCompanyRes.company?.cnpj).toBe("84.429.695/0001-11");

    const photoRes = buildEstablishmentPhotoRecord({
      establishmentId: "est-whirlpool-joinville-fabrica",
      category: "fachada",
      url: "https://www.whirlpool.com.br/fachada-joinville.jpg",
      description: "Fachada principal da planta industrial em Joinville",
      sourceName: "Portal Institucional Whirlpool",
    });
    expect(photoRes.error).toBeUndefined();
    expect(photoRes.photo?.category).toBe("fachada");

    const badPhoto = buildEstablishmentPhotoRecord({
      establishmentId: "est-whirlpool-joinville-fabrica",
      category: "fachada",
      url: "https://picsum.photos/400/300",
      description: "Foto genérica",
      sourceName: "Teste",
    });
    expect(badPhoto.error).toBeTruthy();

    const manualHistory = buildManualHistoryEvent({
      entityType: "establishment",
      entityId: "est-whirlpool-joinville-fabrica",
      eventType: "mudanca_atividade",
      sourceLabel: "Relatório Anual Institucional",
      notes: "Ampliação da linha de produção documentada em comunicado público.",
    });
    expect(manualHistory.error).toBeUndefined();
    expect(manualHistory.event?.eventType).toBe("mudanca_atividade");

    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

    // Merge de estabelecimentos: preserva atividades secundárias e arquiva unidade incorporada como desativada
    const estDup: DuplicateCandidate = {
      id: "dup-est-merge-test",
      entityType: "establishment",
      primaryId: "est-whirlpool-joinville-fabrica",
      candidateId: "est-whirlpool-rio-claro",
      primaryLabel: "Unidade A",
      candidateLabel: "Unidade B",
      confidence: "medio",
      matchReasons: ["nome_semelhante"],
      status: "pendente_revisao",
      detectedAt: "2026-12-10T00:00:00Z",
      notes: "Teste de fusão manual",
    };
    const estMerge = executeManualDuplicateMerge(estDup, {
      keepId: "est-whirlpool-joinville-fabrica",
      mergeId: "est-whirlpool-rio-claro",
      dataset,
      notes: "Unificação confirmada em registro oficial para teste de governança.",
    });
    expect(estMerge.error).toBeUndefined();
    const mergedEst = estMerge.nextDataset?.establishments.find(
      (e) => e.id === "est-whirlpool-rio-claro"
    );
    expect(mergedEst?.operationalStatus).toBe("desativado");
    expect(mergedEst?.verificationStatus).toBe("informacao_historica");
    expect(estMerge.delta?.history.some((h) => h.eventType === "incorporacao")).toBe(true);

    // Merge de marcas: descontinua marca incorporada e reatribui estabelecimentos
    const brandDup: DuplicateCandidate = {
      id: "dup-brand-merge-test",
      entityType: "brand",
      primaryId: "brand-brastemp",
      candidateId: "brand-consul",
      primaryLabel: "Brastemp",
      candidateLabel: "Consul",
      confidence: "baixo",
      matchReasons: ["marca_igual"],
      status: "pendente_revisao",
      detectedAt: "2026-12-10T00:00:00Z",
      notes: "Teste de fusão manual de marcas",
    };
    const brandMerge = executeManualDuplicateMerge(brandDup, {
      keepId: "brand-brastemp",
      mergeId: "brand-consul",
      dataset,
      notes: "Consolidação manual auditada de marcas para validação do fluxo.",
    });
    expect(brandMerge.error).toBeUndefined();
    const retiredBrand = brandMerge.nextDataset?.brands.find((b) => b.id === "brand-consul");
    expect(retiredBrand?.status).toBe("descontinuada");
    expect(retiredBrand?.verificationStatus).toBe("informacao_historica");

    // Merge de empresas PJ: reatribui estabelecimentos da empresa incorporada
    const compDup: DuplicateCandidate = {
      id: "dup-comp-merge-test",
      entityType: "company",
      primaryId: "comp-tigre",
      candidateId: "comp-dir-tigre-operacional",
      primaryLabel: "Tigre S.A.",
      candidateLabel: "Tigre Materiais e Soluções para Construção Ltda.",
      confidence: "medio",
      matchReasons: ["filial_pj"],
      status: "pendente_revisao",
      detectedAt: "2026-12-10T00:00:00Z",
      notes: "Teste de fusão manual de PJ",
    };
    const compMerge = executeManualDuplicateMerge(compDup, {
      keepId: "comp-tigre",
      mergeId: "comp-dir-tigre-operacional",
      dataset,
      notes: "Consolidação societária confirmada em documento público para teste.",
    });
    expect(compMerge.error).toBeUndefined();
    expect(
      compMerge.nextDataset?.establishments.some((e) => e.companyId === "comp-dir-tigre-operacional")
    ).toBe(false);
  });
});
