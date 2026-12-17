import { describe, it, expect } from "vitest";
import {
  slugifyCompanyName,
  safeExternalUrl,
  computeCompanyMetrics,
  resolveCompanyBySlugOrId,
  normalizeLocationName,
  resolveCompanyBadgeColor,
  compareSegmentedSalaries,
  getCompanyDisplayScore,
  MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE,
  getResearchedSalarySpan,
  getRealReviewsOnly,
  getEligibleReviews,
  calculateAverage,
  evaluateSampleSufficiency,
  computeExtendedCriteriaAverages,
  compareCompanyTwoYears,
} from "../companyMetrics";
import type { Company, Review } from "../../types";

const makeReview = (overrides: Partial<Review>): Review => ({
  id: "rev-1",
  companyId: "comp-1",
  companyName: "Empresa Teste",
  userId: "user-1",
  userDisplayName: "J*** S***",
  userRole: "Analista",
  department: "Tecnologia / TI",
  employeeStatus: "current",
  contractType: "CLT",
  workSchedule: "5x2",
  workShift: "Diurno / Comercial",
  workYears: "1 a 2 anos",
  experienceYear: 2025,
  generalRating: 4,
  categoryRatings: {
    salario: 4,
    beneficios: 4,
    ambiente: 4,
    lideranca: 4,
    crescimento: 4,
    seguranca: 4,
  },
  title: "Boa experiência profissional",
  pros: "Cultura respeitosa e benefícios justos para a categoria.",
  cons: "Poderia ter plano de carreira mais transparente por área.",
  helpfulCount: 2,
  unhelpfulCount: 0,
  reportsCount: 0,
  createdAt: "2025-05-01T00:00:00.000Z",
  status: "approved",
  ...overrides,
});

describe("companyMetrics helpers", () => {
  it("slugifies Brazilian company names removing accents and symbols", () => {
    expect(slugifyCompanyName("Magazine Luíza S.A.")).toBe("magazine-luiza-s-a");
    expect(slugifyCompanyName("  Nubank Brasil!  ")).toBe("nubank-brasil");
    expect(slugifyCompanyName("---")).toBe("empresa");
  });

  it("normalizes municipality and search strings removing accents and extra spaces", () => {
    expect(normalizeLocationName("  São   José dos Campos ")).toBe("sao jose dos campos");
    expect(normalizeLocationName("BRASÍLIA")).toBe("brasilia");
  });

  it("validates external URLs and rejects javascript:/data:/vbscript: schemes", () => {
    expect(safeExternalUrl("https://www.empresa.com.br")).toBe("https://www.empresa.com.br/");
    expect(safeExternalUrl("empresa.com.br/carreiras")).toBe("https://empresa.com.br/carreiras");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeExternalUrl("")).toBeNull();
  });

  it("computes company metrics accurately for approved reviews and empty list", () => {
    const empty = computeCompanyMetrics([]);
    expect(empty.overallRating).toBe(0);
    expect(empty.ratingsCount).toBe(0);
    expect(empty.recommendationPercentage).toBe(0);

    const metrics = computeCompanyMetrics([
      makeReview({ id: "r1", generalRating: 5, experienceYear: 2024 }),
      makeReview({
        id: "r2",
        generalRating: 3,
        experienceYear: 2025,
        categoryRatings: {
          salario: 2,
          beneficios: 4,
          ambiente: 3,
          lideranca: 2,
          crescimento: 3,
          seguranca: 4,
        },
      }),
    ]);

    expect(metrics.overallRating).toBe(4);
    expect(metrics.ratingsCount).toBe(2);
    expect(metrics.recommendationPercentage).toBe(50);
    expect(metrics.categoryRatings.salario).toBe(3);
    expect(metrics.ratingHistory).toEqual([
      { year: "2024", rating: 5 },
      { year: "2025", rating: 3 },
    ]);
  });

  it("maps legacy gradient tokens and direct bg-* classes consistently", () => {
    expect(resolveCompanyBadgeColor(undefined)).toBe("bg-blue-600");
    expect(resolveCompanyBadgeColor("bg-emerald-700")).toBe("bg-emerald-700");
    expect(resolveCompanyBadgeColor("from-purple-600 to-indigo-700")).toBe("bg-indigo-700");
    expect(resolveCompanyBadgeColor("from-slate-700 to-zinc-900")).toBe("bg-slate-800");
  });

  it("compares salaries strictly separated by role, seniority, and CLT vs PJ contract", () => {
    const rows = compareSegmentedSalaries("comp-a", "comp-b", [
      {
        companyId: "comp-a",
        role: "Desenvolvedor",
        seniority: "Pleno",
        contractType: "CLT",
        monthlySalary: 8000,
        status: "approved",
      },
      {
        companyId: "comp-b",
        role: "Desenvolvedor",
        seniority: "Pleno",
        contractType: "CLT",
        monthlySalary: 9000,
        status: "approved",
      },
      {
        companyId: "comp-b",
        role: "Desenvolvedor",
        seniority: "Pleno",
        contractType: "PJ",
        monthlySalary: 14000,
        status: "approved",
      },
      {
        companyId: "comp-a",
        role: "Desenvolvedor",
        seniority: "Pleno",
        contractType: "CLT",
        monthlySalary: 99999,
        status: "pending",
      },
    ]);

    const cltRow = rows.find((r) => r.contractType === "CLT");
    const pjRow = rows.find((r) => r.contractType === "PJ");

    expect(cltRow?.isComparable).toBe(true);
    expect(cltRow?.companyAAvg).toBe(8000);
    expect(cltRow?.companyBAvg).toBe(9000);

    expect(pjRow?.isComparable).toBe(false);
    expect(pjRow?.companyAAvg).toBeNull();
    expect(pjRow?.companyBAvg).toBe(14000);
  });

  it("resolves companies by slug (case-insensitive) or legacy ID fallback", () => {
    const companies = [
      { id: "comp-1", slug: "mercado-livre", name: "Mercado Livre" },
      { id: "comp-2", slug: "nubank", name: "Nubank" },
    ] as Company[];

    expect(resolveCompanyBySlugOrId(companies, "MERCADO-LIVRE")?.id).toBe("comp-1");
    expect(resolveCompanyBySlugOrId(companies, "comp-2")?.slug).toBe("nubank");
    expect(resolveCompanyBySlugOrId(companies, "inexistente")).toBeUndefined();
  });

  it("preserves Whirlpool genuine VIP review (with external display priority below min sample) and resets Tupy/Cristal Master to clean external baselines", async () => {
    const { INITIAL_COMPANIES, INITIAL_REVIEWS } = await import("../../data/initialData");
    const { isValidCNPJ } = await import("../../data/brazilLocations");
    const { runDeterministicContentModeration } = await import("../moderation");

    const whirlpool = INITIAL_COMPANIES.find((c) => c.id === "comp-12");
    const tupy = INITIAL_COMPANIES.find((c) => c.id === "comp-13");
    const cristal = INITIAL_COMPANIES.find((c) => c.id === "comp-14");

    expect(whirlpool).toBeDefined();
    expect(tupy).toBeDefined();
    expect(cristal).toBeDefined();

    for (const comp of [whirlpool!, tupy!, cristal!]) {
      expect(comp.state).toBe("SC");
      expect(comp.cityName).toBe("Joinville");
      expect(comp.cityIbgeId).toBe("4209102");
      expect(comp.slug).toBe(slugifyCompanyName(comp.name));
      expect(isValidCNPJ(comp.cnpj || "")).toBe(true);
      expect(safeExternalUrl(comp.websiteUrl)).not.toBeNull();

      const compReviews = INITIAL_REVIEWS.filter((r) => r.companyId === comp.id);
      const metrics = computeCompanyMetrics(compReviews);
      expect(comp.overallRating).toBe(metrics.overallRating);
      expect(comp.ratingsCount).toBe(metrics.ratingsCount);
      expect(comp.recommendationPercentage).toBe(metrics.recommendationPercentage);
      expect(comp.categoryRatings).toEqual(metrics.categoryRatings);
      expect(comp.ratingHistory).toEqual(metrics.ratingHistory);

      for (const rev of compReviews) {
        expect(rev.title.length).toBeGreaterThanOrEqual(5);
        expect(rev.title.length).toBeLessThanOrEqual(180);
        if (rev.prosOptOut) {
          expect(rev.pros).toBe("Prefiro não opinar");
        } else {
          expect(rev.pros.length).toBeGreaterThanOrEqual(25);
          expect(rev.pros.length).toBeLessThanOrEqual(2500);
        }
        if (rev.consOptOut) {
          expect(rev.cons).toBe("Prefiro não opinar");
        } else {
          expect(rev.cons.length).toBeGreaterThanOrEqual(25);
          expect(rev.cons.length).toBeLessThanOrEqual(2500);
        }
        expect(Number.isInteger(rev.generalRating * 2)).toBe(true);
        expect(
          runDeterministicContentModeration({
            title: rev.title,
            pros: rev.pros,
            cons: rev.cons,
          }).approved
        ).toBe(true);
      }
    }

    expect(whirlpool!.ratingsCount).toBe(1);
    expect(whirlpool!.overallRating).toBe(1.5);
    expect(getCompanyDisplayScore(whirlpool!)).toMatchObject({
      sourceType: "external",
      score: 3.7,
      label: "Média externa",
    });

    expect(tupy!.ratingsCount).toBe(0);
    expect(tupy!.overallRating).toBe(0);
    expect(getCompanyDisplayScore(tupy!).sourceType).toBe("external");

    expect(cristal!.ratingsCount).toBe(0);
    expect(cristal!.overallRating).toBe(0);
    expect(getCompanyDisplayScore(cristal!).sourceType).toBe("external");
  });

  it("ships only genuine worker seed reviews with zero synthetic or simulated filler reviews", async () => {
    const { INITIAL_COMPANIES, INITIAL_REVIEWS, INITIAL_PLATFORM_STATS } = await import(
      "../../data/initialData"
    );
    const { WORK_SHIFTS } = await import("../../data/brazilLocations");
    const { runDeterministicContentModeration } = await import("../moderation");

    const validShifts = new Set(WORK_SHIFTS.map((s) => s.value));
    const realSeedReviews = getRealReviewsOnly(INITIAL_REVIEWS);
    const simulatedSeedReviews = INITIAL_REVIEWS.filter(
      (r) => Boolean(r.isSimulated || r.excludedFromMetrics)
    );
    expect(INITIAL_PLATFORM_STATS.totalReviews).toBe(realSeedReviews.length);
    expect(realSeedReviews.length).toBe(1);
    expect(realSeedReviews[0].id).toBe("rev-whirlpool-vip-1");
    expect(simulatedSeedReviews.length).toBe(0);
    expect(INITIAL_COMPANIES.length).toBe(63);

    for (const comp of INITIAL_COMPANIES) {
      const compRealReviews = realSeedReviews.filter(
        (r) => r.companyId === comp.id && r.status === "approved"
      );
      if (comp.id === "comp-12") {
        expect(compRealReviews.length).toBe(1);
      } else {
        expect(compRealReviews.length).toBe(0);
      }
    }

    for (const rev of INITIAL_REVIEWS) {
      expect(typeof rev.department).toBe("string");
      expect(rev.department.trim().length).toBeGreaterThanOrEqual(2);
      expect(rev.department.trim().length).toBeLessThanOrEqual(100);
      expect(validShifts.has(rev.workShift)).toBe(true);
      expect(rev.title.length).toBeGreaterThanOrEqual(5);
      expect(rev.title.length).toBeLessThanOrEqual(180);

      if (rev.prosOptOut) {
        expect(rev.pros).toBe("Prefiro não opinar");
      } else {
        expect(rev.pros.length).toBeGreaterThanOrEqual(25);
        expect(rev.pros.length).toBeLessThanOrEqual(2500);
      }

      if (rev.consOptOut) {
        expect(rev.cons).toBe("Prefiro não opinar");
      } else {
        expect(rev.cons.length).toBeGreaterThanOrEqual(25);
        expect(rev.cons.length).toBeLessThanOrEqual(2500);
      }

      expect(Number.isInteger(rev.generalRating * 2)).toBe(true);
      expect(rev.generalRating).toBeGreaterThanOrEqual(0);
      expect(rev.generalRating).toBeLessThanOrEqual(5);

      expect(
        runDeterministicContentModeration({
          title: rev.title,
          pros: rev.freeComment ? `${rev.pros} ${rev.freeComment}` : rev.pros,
          cons: rev.cons,
        }).approved
      ).toBe(true);
    }
  });

  it("keeps seed replies and interviews empty and validates corrected initial operational salaries", async () => {
    const { INITIAL_REVIEW_REPLIES, INITIAL_INTERVIEWS, INITIAL_SALARIES } = await import(
      "../../data/initialData"
    );

    expect(INITIAL_REVIEW_REPLIES).toEqual([]);
    expect(INITIAL_INTERVIEWS).toEqual([]);
    expect(INITIAL_SALARIES).toHaveLength(2);
    expect(INITIAL_SALARIES.find((s) => s.id === "sal-010")?.monthlySalary).toBe(2200);
    expect(INITIAL_SALARIES.find((s) => s.id === "sal-011")?.monthlySalary).toBe(2750);
  });

  it("derives getCompanyDisplayScore respecting MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE across internal, external, low-sample, and undocumented companies", () => {
    expect(MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE).toBe(3);

    const internalComp = {
      id: "c1",
      overallRating: 4.3,
      ratingsCount: 12,
      externalBenchmarks: [{ source: "Indeed", rating: 4.1, scaleMax: 5, profileScope: "SC", summary: "ok" }],
    } as Company;
    expect(getCompanyDisplayScore(internalComp)).toEqual({
      score: 4.3,
      sourceType: "internal",
      label: "Bem avaliada",
      sourcesLabel: "Empregômetro",
      count: 12,
    });

    const lowSampleExternalPriority = {
      id: "c-low-ext",
      overallRating: 1.5,
      ratingsCount: 1,
      externalBenchmarks: [
        { source: "Indeed", rating: 3.7, scaleMax: 5, profileScope: "SC", summary: "ok" },
        { source: "Glassdoor", rating: 3.7, scaleMax: 5, profileScope: "SC", summary: "ok" },
      ],
    } as Company;
    expect(getCompanyDisplayScore(lowSampleExternalPriority)).toEqual({
      score: 3.7,
      sourceType: "external",
      label: "Média externa",
      sourcesLabel: "Indeed · Glassdoor",
      count: 2,
    });

    const lowSampleNoExternal = {
      id: "c-low-only",
      overallRating: 1.5,
      ratingsCount: 1,
      externalBenchmarks: [],
    } as Company;
    expect(getCompanyDisplayScore(lowSampleNoExternal)).toEqual({
      score: 1.5,
      sourceType: "internal",
      label: "Amostra inicial",
      sourcesLabel: "Empregômetro",
      count: 1,
    });

    const externalComp = {
      id: "c2",
      overallRating: 0,
      ratingsCount: 0,
      externalBenchmarks: [
        { source: "Indeed", rating: 4.1, scaleMax: 5, profileScope: "SC", summary: "ok" },
        { source: "InfoJobs", rating: 4.5, scaleMax: 5, profileScope: "SC", summary: "ok" },
      ],
      researchedSalaries: [
        { role: "Auxiliar", salaryMin: 1850, salaryMax: 2100, sourceName: "InfoJobs" },
        { role: "Analista", monthlySalary: 3800, sourceName: "Indeed" },
      ],
    } as Company;
    expect(getCompanyDisplayScore(externalComp)).toEqual({
      score: 4.3,
      sourceType: "external",
      label: "Média externa",
      sourcesLabel: "Indeed · InfoJobs",
      count: 2,
    });
    expect(getResearchedSalarySpan(externalComp)).toEqual({
      min: 1850,
      max: 3800,
      count: 2,
    });

    const noneComp = {
      id: "c3",
      overallRating: 0,
      ratingsCount: 0,
      externalBenchmarks: [],
      researchedSalaries: [],
    } as Company;
    expect(getCompanyDisplayScore(noneComp)).toEqual({
      score: null,
      sourceType: "none",
      label: "Sem notas",
      sourcesLabel: "",
      count: 0,
    });
    expect(getResearchedSalarySpan(noneComp)).toBeNull();
  });

  it("ensures all 63 companies include researched salary references and multi-source benchmarks where publicly rated", async () => {
    const { INITIAL_COMPANIES } = await import("../../data/initialData");

    expect(INITIAL_COMPANIES.length).toBe(63);
    for (const comp of INITIAL_COMPANIES) {
      expect(comp.researchedSalaries && comp.researchedSalaries.length).toBeGreaterThanOrEqual(1);
    }

    for (const id of ["comp-schulz", "comp-wetzel", "comp-khronos", "comp-jointech"]) {
      const target = INITIAL_COMPANIES.find((c) => c.id === id);
      expect(target).toBeDefined();
      const distinctSources = new Set(
        (target!.externalBenchmarks || []).map((b) => b.source)
      );
      expect(distinctSources.size).toBeGreaterThanOrEqual(2);
    }

    const futura = INITIAL_COMPANIES.find((c) => c.id === "comp-futura");
    expect(futura).toBeDefined();
    expect(futura!.externalBenchmarks).toEqual([]);
    expect(getCompanyDisplayScore(futura!).score).toBeNull();
    expect(futura!.researchedSalaries!.length).toBeGreaterThanOrEqual(3);
  });

  it("repairs stale Firestore company records with empty arrays and placeholder summaries via enrichCompanyWithJoinvilleDossier", async () => {
    const { INITIAL_COMPANIES } = await import("../../data/initialData");
    const { enrichCompanyWithJoinvilleDossier } = await import("../../data/joinvilleResearch");

    const baseSchulz = INITIAL_COMPANIES.find((c) => c.id === "comp-schulz")!;
    const staleDoc: Company = {
      ...baseSchulz,
      pros: [],
      cons: [],
      consolidatedSummary:
        "Resumo editorial em formação conforme novos relatos aprovados são publicados pela comunidade.",
      externalBenchmarks: [],
      researchedSalaries: [],
      formalBenefits: [],
      publicSources: [],
    };

    const repaired = enrichCompanyWithJoinvilleDossier(staleDoc);
    expect(repaired.pros.length).toBeGreaterThan(0);
    expect(repaired.cons.length).toBeGreaterThan(0);
    expect(repaired.consolidatedSummary).not.toContain("Resumo editorial em formação");
    expect(repaired.externalBenchmarks!.length).toBeGreaterThanOrEqual(2);
    expect(repaired.researchedSalaries!.length).toBeGreaterThanOrEqual(4);
    expect(repaired.formalBenefits!.length).toBeGreaterThanOrEqual(1);
    expect(repaired.publicSources!.length).toBeGreaterThanOrEqual(2);
  });

  it("isolates simulated reviews from computeCompanyMetrics, computeExtendedCriteriaAverages and compareCompanyTwoYears", () => {
    const real2025 = makeReview({
      id: "r-2025",
      experienceYear: 2025,
      generalRating: 4,
      extendedRatings: { estabilidade: 4.5, comunicacaoInterna: 3.5 },
    });
    const real2026 = makeReview({
      id: "r-2026",
      experienceYear: 2026,
      generalRating: 2,
      extendedRatings: { estabilidade: 2.5 },
    });
    const fakeSim = makeReview({
      id: "r-sim",
      experienceYear: 2026,
      generalRating: 5,
      isSimulated: true,
      excludedFromMetrics: true,
      extendedRatings: { estabilidade: 5, treinamento: 5 },
    });

    const metrics = computeCompanyMetrics([real2025, real2026, fakeSim]);
    expect(metrics.ratingsCount).toBe(2);
    expect(metrics.overallRating).toBe(3);

    const ext = computeExtendedCriteriaAverages([real2025, real2026, fakeSim]);
    const estCrit = ext.find((c) => c.key === "estabilidade")!;
    const trCrit = ext.find((c) => c.key === "treinamento")!;
    expect(estCrit.sampleCount).toBe(2);
    expect(estCrit.average).toBe(3.5);
    expect(trCrit.sampleCount).toBe(0);
    expect(trCrit.average).toBeNull();

    const cmp = compareCompanyTwoYears([real2025, real2026, fakeSim], 2025, 2026);
    expect(cmp.countA).toBe(1);
    expect(cmp.countB).toBe(1);
    expect(cmp.avgA).toBe(4);
    expect(cmp.avgB).toBe(2);
    expect(cmp.delta).toBe(-2);
    expect(cmp.insufficientData).toBe(false);
  });

  it("enforces calculateAverage null-on-empty, getEligibleReviews fail-closed filtering, and evaluateSampleSufficiency", () => {
    expect(calculateAverage([])).toBeNull();
    expect(calculateAverage([Number.NaN, -1, 6])).toBeNull();
    expect(calculateAverage([4, 5, 3])).toBe(4);

    const mixed = [
      makeReview({ id: "ok-1", status: "approved", experienceYear: 2024 }),
      makeReview({ id: "ok-2", status: "approved", experienceYear: 2026 }),
      makeReview({ id: "pend-1", status: "pending", experienceYear: 2026 }),
      makeReview({ id: "flag-1", status: "flagged", experienceYear: 2026 }),
      makeReview({ id: "sim-1", status: "approved", isSimulated: true }),
      makeReview({ id: "excl-1", status: "approved", excludedFromMetrics: true }),
    ];

    const eligible = getEligibleReviews(mixed);
    expect(eligible.map((r) => r.id)).toEqual(["ok-1", "ok-2"]);

    const sufficiency = evaluateSampleSufficiency(mixed);
    expect(sufficiency.sampleCount).toBe(2);
    expect(sufficiency.minRequired).toBe(3);
    expect(sufficiency.periodLabel).toBe("2024–2026");
    expect(sufficiency.isMinimalSample).toBe(true);
    expect(sufficiency.limitationNotice).toContain("Amostra inicial reduzida");
  });
});



