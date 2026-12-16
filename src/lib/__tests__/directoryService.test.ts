import { describe, expect, it } from "vitest";
import {
  INITIAL_COMPANIES,
  INITIAL_INTERVIEWS,
  INITIAL_REVIEWS,
  INITIAL_SALARIES,
} from "../../data/initialData";
import {
  getAllTaxonomySectors,
  getSegmentsForSector,
  registerCustomTaxonomyNode,
} from "../../data/economicTaxonomy";
import {
  buildNationalDirectoryCatalog,
  computeGroupMetrics,
  createDirectoryMigrationSnapshot,
  detectDirectoryDuplicates,
} from "../directoryService";

describe("Diretório Empresarial Nacional — Etapa 2 (Modelagem, Taxonomia, Preservação e Regras)", () => {
  it("preserva integralmente todas as 63 empresas existentes, avaliações, salários e entrevistas", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const snapshot = createDirectoryMigrationSnapshot({
      companies: INITIAL_COMPANIES,
      reviews: INITIAL_REVIEWS,
      salaries: INITIAL_SALARIES,
      interviews: INITIAL_INTERVIEWS,
      directory: dataset,
    });

    expect(snapshot.legacyCounts.companies).toBe(63);
    expect(snapshot.legacyCounts.reviews).toBe(INITIAL_REVIEWS.length);
    expect(snapshot.legacyCounts.salaries).toBe(INITIAL_SALARIES.length);
    expect(snapshot.legacyCounts.interviews).toBe(INITIAL_INTERVIEWS.length);
    expect(snapshot.preservedAllLegacyCompanies).toBe(true);
    expect(dataset.companies.length).toBeGreaterThanOrEqual(63 + 7);
    expect(dataset.groups.length).toBeGreaterThanOrEqual(7);
    expect(dataset.establishments.length).toBeGreaterThan(20);
  });

  it("modela Grupo Dass em múltiplos estados, separa unidade histórica/pendente de confirmadas e preserva precisão de localização", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const dassMetrics = computeGroupMetrics("grp-dass", dataset);

    // 8 unidades confirmadas ativas (BA, SC, SP, CE) + 1 histórica em Ivoti/RS (pendente_confirmacao)
    expect(dassMetrics.totalCompanies).toBe(3);
    expect(dassMetrics.totalBrands).toBeGreaterThanOrEqual(3);
    expect(dassMetrics.totalConfirmedEstablishments).toBe(8);
    expect(dassMetrics.historicalOrClosedCount).toBe(1);
    expect(dassMetrics.statesWithPresence).toEqual(expect.arrayContaining(["BA", "CE", "SC", "SP"]));
    expect(dassMetrics.statesWithPresence).not.toContain("RS");

    const caninde = dataset.establishments.find((e) => e.id === "est-dass-caninde");
    expect(caninde?.coordinates).toBeNull();
    expect(caninde?.locationAccuracy).toBe("pendente");

    const saj = dataset.establishments.find((e) => e.id === "est-dass-saj");
    expect(saj?.locationAccuracy).toBe("aproximada");
    const sajActivities = dataset.activities.filter((a) => a.establishmentId === "est-dass-saj");
    expect(sajActivities.length).toBe(3);
  });

  it("modela Whirlpool com marcas Brastemp/Consul distintas, matriz SP e fábrica Joinville multi-atividade sem duplicar unidade", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const metrics = computeGroupMetrics("grp-whirlpool", dataset);

    expect(metrics.totalConfirmedEstablishments).toBe(4);
    expect(metrics.totalFactories).toBe(3);
    expect(metrics.totalAdministrativeUnits).toBe(1);

    const brandNames = dataset.brands
      .filter((b) => b.businessGroupId === "grp-whirlpool")
      .map((b) => b.name);
    expect(brandNames).toEqual(expect.arrayContaining(["Brastemp", "Consul"]));

    const joinvillePlant = dataset.establishments.find(
      (e) => e.id === "est-whirlpool-joinville-fabrica"
    );
    expect(joinvillePlant?.locationAccuracy).toBe("exata");
    expect(joinvillePlant?.companyId).toBe("comp-12");

    const joinvilleActivities = dataset.activities.filter(
      (a) => a.establishmentId === "est-whirlpool-joinville-fabrica"
    );
    expect(joinvilleActivities.length).toBe(3);
    expect(joinvilleActivities.some((a) => a.role === "principal")).toBe(true);
    expect(joinvilleActivities.filter((a) => a.role === "secundaria").length).toBe(2);
  });

  it("distingue unidades próprias e lojas franqueadas no Grupo Boticário sem confundir CNPJs", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const metrics = computeGroupMetrics("grp-boticario", dataset);

    expect(metrics.totalFactories).toBe(2);
    expect(metrics.totalDistributionCenters).toBe(1);
    expect(metrics.totalStores).toBe(1);
    expect(metrics.totalOwnStores).toBe(0);
    expect(metrics.totalFranchiseOrPartnerStores).toBe(1);

    const franchise = dataset.establishments.find(
      (e) => e.id === "est-boticario-franquia-joinville"
    );
    expect(franchise?.relationshipType).toBe("franquia");
    expect(franchise?.companyId).toBe("comp-dir-boticario-franquia-sc");
    expect(franchise?.locationAccuracy).toBe("pendente");
  });

  it("separa marcas Friboi e Seara em unidades distintas da JBS sem atribuir todas as marcas a cada planta", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    const linsFriboi = dataset.establishments.find((e) => e.id === "est-jbs-friboi-lins");
    const searaItajai = dataset.establishments.find((e) => e.id === "est-jbs-seara-itajai");

    expect(linsFriboi?.brandIds).toEqual(["brand-friboi"]);
    expect(searaItajai?.brandIds).toEqual(["brand-seara"]);
    expect(linsFriboi?.companyId).not.toBe(searaItajai?.companyId);
  });

  it("detecta possíveis duplicidades para revisão humana sem fundir registros automaticamente", () => {
    const compA = { ...INITIAL_COMPANIES[0], id: "comp-dup-a" };
    const compB = { ...INITIAL_COMPANIES[0], id: "comp-dup-b" };
    const base = buildNationalDirectoryCatalog([compA, compB]);
    const dups = detectDirectoryDuplicates(base);

    expect(dups.some((d) => d.entityType === "company" && d.status === "pendente_revisao")).toBe(
      true
    );
    expect(base.companies.some((c) => c.id === "comp-dup-a")).toBe(true);
    expect(base.companies.some((c) => c.id === "comp-dup-b")).toBe(true);
  });

  it("permite expansão dinâmica da taxonomia econômica em 4 níveis", () => {
    registerCustomTaxonomyNode({
      level: "sector",
      name: "Economia Circular e Reciclagem",
    });
    registerCustomTaxonomyNode({
      level: "segment",
      name: "Logística Reversa Industrial",
      parentId: "Economia Circular e Reciclagem",
    });

    expect(getAllTaxonomySectors()).toContain("Economia Circular e Reciclagem");
    expect(getSegmentsForSector("Economia Circular e Reciclagem")).toContain(
      "Logística Reversa Industrial"
    );
  });

  it("corrige comp-14 (Cristal Master) vs comp-nidec (Nidec Embraco), cobre todas as 5 regiões e respeita padrões de ID/slug das Firestore Rules", () => {
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

    // 1. Integridade comp-14 (Cristal Master) vs comp-nidec (Nidec Global Appliance / Embraco)
    const cristalMaster = dataset.companies.find((c) => c.id === "comp-14");
    const nidecComp = dataset.companies.find((c) => c.id === "comp-nidec");
    const embracoBrand = dataset.brands.find((b) => b.id === "brand-embraco");
    const nidecHistory = dataset.history.find((h) => h.id === "hist-nidec-embraco-1");

    expect(cristalMaster?.businessGroupId).toBe("grp-cristal-master");
    expect(nidecComp?.businessGroupId).toBe("grp-nidec");
    expect(embracoBrand?.ownerCompanyId).toBe("comp-nidec");
    expect(nidecHistory?.entityId).toBe("comp-nidec");

    // 2. Cobertura nacional das 5 macrorregiões brasileiras em estabelecimentos ativos
    const regionUfs = {
      Norte: ["AM", "PA", "AC", "RO", "RR", "AP", "TO"],
      Nordeste: ["BA", "PE", "CE", "MA", "PB", "RN", "AL", "SE", "PI"],
      CentroOeste: ["DF", "GO", "MT", "MS"],
      Sudeste: ["SP", "RJ", "MG", "ES"],
      Sul: ["SC", "PR", "RS"],
    };
    const activeStates = new Set(
      dataset.establishments
        .filter((e) => e.operationalStatus === "ativo")
        .map((e) => e.state)
    );
    for (const ufs of Object.values(regionUfs)) {
      expect(ufs.some((uf) => activeStates.has(uf as never))).toBe(true);
    }

    // 3. Presença Joinville e grandes âncoras setoriais nacionais
    expect(dataset.groups.some((g) => g.id === "grp-tigre")).toBe(true);
    expect(dataset.groups.some((g) => g.id === "grp-ambev")).toBe(true);
    expect(dataset.groups.some((g) => g.id === "grp-petrobras")).toBe(true);
    expect(dataset.groups.some((g) => g.id === "grp-mercadolivre")).toBe(true);
    expect(dataset.groups.some((g) => g.id === "grp-itau")).toBe(true);
    expect(dataset.groups.some((g) => g.id === "grp-totvs")).toBe(true);

    // 4. Conformidade estrita com firestore.rules: isValidId ^[a-zA-Z0-9_\-]+$ (<=128) e slug ^[a-z0-9\-]+$ e IDs únicos
    const idRegex = /^[a-zA-Z0-9_-]{1,128}$/;
    const slugRegex = /^[a-z0-9-]+$/;

    const checkUniqueIds = (collection: Array<{ id: string }>) => {
      const seen = new Set<string>();
      for (const item of collection) {
        expect(item.id).toMatch(idRegex);
        expect(seen.has(item.id)).toBe(false);
        seen.add(item.id);
      }
    };

    checkUniqueIds(dataset.groups);
    checkUniqueIds(dataset.companies);
    checkUniqueIds(dataset.brands);
    checkUniqueIds(dataset.establishments);
    checkUniqueIds(dataset.activities);
    checkUniqueIds(dataset.sources);
    checkUniqueIds(dataset.history);

    for (const grp of dataset.groups) {
      expect(grp.slug).toMatch(slugRegex);
      expect(grp.institutionalDescription.length).toBeGreaterThanOrEqual(5);
    }
    for (const br of dataset.brands) {
      expect(br.slug).toMatch(slugRegex);
      expect(br.description.length).toBeGreaterThanOrEqual(5);
    }
    for (const est of dataset.establishments) {
      expect(est.slug).toMatch(slugRegex);
    }
    for (const comp of dataset.companies) {
      expect(comp.slug).toMatch(slugRegex);
      expect(comp.description.length).toBeGreaterThanOrEqual(10);
    }
  });
});
