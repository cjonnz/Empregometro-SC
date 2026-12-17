import {
  AllCriterionKey,
  CategoryRatings,
  Company,
  ExtendedCriterionKey,
  Review,
} from "../types";

export interface WorkPillarMeta {
  key: "salario" | "beneficios" | "ambiente" | "lideranca" | "crescimento" | "seguranca";
  label: string;
  shortLabel: string;
  description: string;
}

export const WORK_PILLARS: readonly WorkPillarMeta[] = [
  {
    key: "salario",
    label: "Salário e Remuneração",
    shortLabel: "Salário",
    description: "Compatibilidade do salário-base, reajustes, PLR e bônus com o mercado.",
  },
  {
    key: "beneficios",
    label: "Benefícios",
    shortLabel: "Benefícios",
    description: "VR/VA, plano de saúde, auxílios e vantagens além do salário.",
  },
  {
    key: "ambiente",
    label: "Ambiente de Trabalho",
    shortLabel: "Ambiente",
    description: "Clima entre colegas, respeito, inclusão e nível de pressão diária.",
  },
  {
    key: "lideranca",
    label: "Liderança e Gestão",
    shortLabel: "Liderança",
    description: "Postura da supervisão, feedbacks, justiça e organização das metas.",
  },
  {
    key: "crescimento",
    label: "Plano de Carreira",
    shortLabel: "Carreira",
    description: "Oportunidades reais de promoção, treinamentos e aprendizagem.",
  },
  {
    key: "seguranca",
    label: "Segurança e Estrutura",
    shortLabel: "Segurança",
    description: "EPIs, ergonomia, ferramentas adequadas e cumprimento de normas.",
  },
] as const;

export interface StandardCriterionMeta {
  key: AllCriterionKey;
  label: string;
  shortLabel: string;
  description: string;
  isCore: boolean;
}

export const STANDARD_13_CRITERIA: readonly StandardCriterionMeta[] = [
  {
    key: "salario",
    label: "1. Remuneração",
    shortLabel: "Remuneração",
    description: "Compatibilidade do salário-base, reajustes e adicionais com o mercado.",
    isCore: true,
  },
  {
    key: "beneficios",
    label: "2. Benefícios",
    shortLabel: "Benefícios",
    description: "Alimentação, saúde, transporte, PPR/PLR e transparência nos descontos.",
    isCore: true,
  },
  {
    key: "ambiente",
    label: "3. Ambiente de Trabalho",
    shortLabel: "Ambiente",
    description: "Respeito cotidiano, clima entre equipes e equilíbrio emocional no setor.",
    isCore: true,
  },
  {
    key: "crescimento",
    label: "4. Crescimento Profissional",
    shortLabel: "Crescimento",
    description: "Oportunidades reais de promoção, mérito e desenvolvimento de carreira.",
    isCore: true,
  },
  {
    key: "lideranca",
    label: "5. Liderança",
    shortLabel: "Liderança",
    description: "Qualidade da supervisão direta, diálogo, clareza de metas e feedbacks.",
    isCore: true,
  },
  {
    key: "gestaoOrganizacao",
    label: "6. Gestão e Organização Interna",
    shortLabel: "Organização",
    description: "Clareza de processos, divisão de responsabilidades e planejamento.",
    isCore: false,
  },
  {
    key: "reconhecimento",
    label: "7. Reconhecimento / Valorização",
    shortLabel: "Valorização",
    description: "Reconhecimento por desempenho individual e valorização do trabalhador.",
    isCore: false,
  },
  {
    key: "estruturaEquipamentos",
    label: "8. Estrutura Física e Equipamentos",
    shortLabel: "Estrutura",
    description: "Condições de máquinas, ferramentas, software, vestiários e refeitório.",
    isCore: false,
  },
  {
    key: "seguranca",
    label: "9. Segurança no Trabalho",
    shortLabel: "Segurança",
    description: "Inspeção de EPIs, prevenção de acidentes, ergonomia e conformidade SST.",
    isCore: true,
  },
  {
    key: "equilibrioVida",
    label: "10. Equilíbrio Vida Pessoal x Trabalho",
    shortLabel: "Equilíbrio",
    description: "Carga horária, previsibilidade de turnos, folgas e banco de horas.",
    isCore: false,
  },
  {
    key: "treinamento",
    label: "11. Treinamento e Integração",
    shortLabel: "Treinamento",
    description: "Onboarding inicial, capacitação técnica e reciclagem periódica.",
    isCore: false,
  },
  {
    key: "comunicacaoInterna",
    label: "12. Comunicação Interna / Transparência",
    shortLabel: "Comunicação",
    description: "Proximidade do RH, clareza sobre regras e transparência de decisões.",
    isCore: false,
  },
  {
    key: "estabilidade",
    label: "13. Estabilidade / Segurança no Emprego",
    shortLabel: "Estabilidade",
    description: "Previsibilidade contratual, rotatividade da equipe e solidez da unidade.",
    isCore: false,
  },
] as const;

export function getRealReviewsOnly(reviews: Review[]): Review[] {
  return reviews.filter((r) => !r.isSimulated && !r.excludedFromMetrics);
}

/**
 * Retorna exclusivamente avaliações reais explicitamente aprovadas para cálculo de métricas.
 * Exclui avaliações pendentes, rejeitadas, simuladas ou marcadas como excludedFromMetrics.
 */
export function getEligibleReviews(reviews: Review[]): Review[] {
  return reviews.filter(
    (r) =>
      r.status === "approved" &&
      !r.isSimulated &&
      !r.excludedFromMetrics
  );
}

/**
 * Calcula média aritmética retornando null quando não há amostras numéricas válidas [0, 5]
 * para jamais confundir ausência de dados com nota 0.
 */
export function calculateAverage(values: number[]): number | null {
  const valid = values.filter(
    (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 5
  );
  if (valid.length === 0) return null;
  return Number((valid.reduce((sum, v) => sum + v, 0) / valid.length).toFixed(1));
}

export function slugifyCompanyName(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 150) || "empresa"
  );
}

/**
 * Valida URL externa evitando esquemas perigosos (javascript:, data:, vbscript:).
 */
export function safeExternalUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface ComputedCompanyMetrics {
  overallRating: number;
  ratingsCount: number;
  recommendationPercentage: number;
  categoryRatings: CategoryRatings;
  ratingHistory: Array<{ year: string; rating: number }>;
}

/**
 * Recalcula métricas agregadas de uma empresa estritamente a partir das avaliações reais aprovadas.
 * Relatos simulados (isSimulated / excludedFromMetrics) jamais entram nos cálculos.
 */
export function computeCompanyMetrics(approvedReviews: Review[]): ComputedCompanyMetrics {
  const realReviews = getEligibleReviews(approvedReviews);

  if (realReviews.length === 0) {
    return {
      overallRating: 0,
      ratingsCount: 0,
      recommendationPercentage: 0,
      categoryRatings: {
        salario: 0,
        beneficios: 0,
        ambiente: 0,
        lideranca: 0,
        crescimento: 0,
        seguranca: 0,
        qualidadeVida: 0,
      },
      ratingHistory: [{ year: String(new Date().getFullYear()), rating: 0 }],
    };
  }

  const avg = (fn: (r: Review) => number) =>
    calculateAverage(realReviews.map(fn)) ?? 0;

  const avgPillar = (key: keyof Review["categoryRatings"]) => {
    const values = realReviews
      .filter(
        (r) =>
          !r.unratedPillars?.includes(key) &&
          typeof r.categoryRatings?.[key] === "number" &&
          Number.isFinite(r.categoryRatings[key])
      )
      .map((r) => r.categoryRatings[key] as number);
    return calculateAverage(values) ?? 0;
  };

  const overallRating = avg((r) => r.generalRating);
  const recommendationPercentage = Math.round(
    (realReviews.filter((r) => r.generalRating >= 3.5).length / realReviews.length) * 100
  );

  const byYear = new Map<number, number[]>();
  for (const r of realReviews) {
    const yr = Number(r.experienceYear) || new Date(r.createdAt).getFullYear() || 2026;
    const arr = byYear.get(yr) || [];
    arr.push(r.generalRating);
    byYear.set(yr, arr);
  }

  const ratingHistory = Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(-11)
    .map(([year, values]) => ({
      year: String(year),
      rating: Number((values.reduce((s, v) => s + v, 0) / values.length).toFixed(1)),
    }));

  const qualidadeVidaValues = realReviews.map((r) => {
    const hasAmbiente = !r.unratedPillars?.includes("ambiente");
    const hasSeguranca = !r.unratedPillars?.includes("seguranca");
    if (hasAmbiente && hasSeguranca) {
      return (r.categoryRatings.ambiente + r.categoryRatings.seguranca) / 2;
    }
    if (hasAmbiente) return r.categoryRatings.ambiente;
    if (hasSeguranca) return r.categoryRatings.seguranca;
    return r.generalRating;
  });
  const qualidadeVida = Number(
    (qualidadeVidaValues.reduce((acc, v) => acc + v, 0) / qualidadeVidaValues.length).toFixed(1)
  );

  return {
    overallRating,
    ratingsCount: realReviews.length,
    recommendationPercentage,
    categoryRatings: {
      salario: avgPillar("salario"),
      beneficios: avgPillar("beneficios"),
      ambiente: avgPillar("ambiente"),
      lideranca: avgPillar("lideranca"),
      crescimento: avgPillar("crescimento"),
      seguranca: avgPillar("seguranca"),
      qualidadeVida,
    },
    ratingHistory,
  };
}

export interface CriterionAverageResult {
  key: AllCriterionKey;
  label: string;
  shortLabel: string;
  description: string;
  isCore: boolean;
  average: number | null;
  sampleCount: number;
}

/**
 * Calcula médias dos 13 critérios padronizados usando apenas avaliações reais aprovadas.
 * Critérios marcados em unratedPillars ("Não sei avaliar / Não se aplica") ou ausentes não viram 0.
 */
export function computeExtendedCriteriaAverages(
  reviews: Review[]
): CriterionAverageResult[] {
  const realReviews = getEligibleReviews(reviews);

  return STANDARD_13_CRITERIA.map((criterion) => {
    const values: number[] = [];
    for (const rev of realReviews) {
      if (rev.unratedPillars?.includes(criterion.key)) continue;
      const raw = criterion.isCore
        ? rev.categoryRatings?.[criterion.key as keyof Review["categoryRatings"]]
        : rev.extendedRatings?.[criterion.key as ExtendedCriterionKey];
      if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0 && raw <= 5) {
        values.push(raw);
      }
    }
    const average = calculateAverage(values);
    return {
      key: criterion.key,
      label: criterion.label,
      shortLabel: criterion.shortLabel,
      description: criterion.description,
      isCore: criterion.isCore,
      average,
      sampleCount: values.length,
    };
  });
}

export interface TwoYearComparisonResult {
  yearA: number;
  yearB: number;
  countA: number;
  countB: number;
  avgA: number | null;
  avgB: number | null;
  delta: number | null;
  insufficientData: boolean;
}

/**
 * Compara dois anos selecionados pelo usuário usando somente avaliações reais, sem interpolação.
 */
export function compareCompanyTwoYears(
  reviews: Review[],
  yearA: number,
  yearB: number
): TwoYearComparisonResult {
  const realApproved = getEligibleReviews(reviews);
  const forA = realApproved.filter((r) => Number(r.experienceYear) === yearA);
  const forB = realApproved.filter((r) => Number(r.experienceYear) === yearB);
  const avgA = calculateAverage(forA.map((r) => r.generalRating));
  const avgB = calculateAverage(forB.map((r) => r.generalRating));
  const insufficientData = avgA === null || avgB === null;
  const delta =
    !insufficientData && avgA !== null && avgB !== null
      ? Number((avgB - avgA).toFixed(1))
      : null;

  return {
    yearA,
    yearB,
    countA: forA.length,
    countB: forB.length,
    avgA,
    avgB,
    delta,
    insufficientData,
  };
}

export interface SampleSufficiencySummary {
  sampleCount: number;
  minRequired: number;
  isMinimalSample: boolean;
  periodLabel: string;
  activeCriteriaCount: number;
  totalCriteriaCount: number;
  limitationNotice: string | null;
}

/**
 * Avalia suficiência estatística e metadados de amostra das avaliações reais aprovadas.
 */
export function evaluateSampleSufficiency(
  reviews: Review[],
  criteriaAverages?: CriterionAverageResult[]
): SampleSufficiencySummary {
  const eligible = getEligibleReviews(reviews);
  const sampleCount = eligible.length;
  const minRequired = MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE;
  const isMinimalSample = sampleCount < minRequired;

  const years = eligible
    .map((r) => Number(r.experienceYear) || new Date(r.createdAt).getFullYear())
    .filter((y) => Number.isFinite(y) && y >= 2000 && y <= 2100);

  let periodLabel = "Sem período registrado";
  if (years.length > 0) {
    const minY = Math.min(...years);
    const maxY = Math.max(...years);
    periodLabel = minY === maxY ? String(minY) : `${minY}–${maxY}`;
  }

  const resolvedCriteria = criteriaAverages ?? computeExtendedCriteriaAverages(eligible);
  const activeCriteriaCount = resolvedCriteria.filter((c) => c.sampleCount > 0 && c.average !== null).length;

  let limitationNotice: string | null = null;
  if (sampleCount === 0) {
    limitationNotice =
      "Sem avaliações reais aprovadas suficientes para calcular uma média interna confiável.";
  } else if (isMinimalSample) {
    limitationNotice = `Amostra inicial reduzida (${sampleCount} de ${minRequired} relatos mínimos): a nota interna ainda não possui representatividade estatística consolidada.`;
  }

  return {
    sampleCount,
    minRequired,
    isMinimalSample,
    periodLabel,
    activeCriteriaCount,
    totalCriteriaCount: STANDARD_13_CRITERIA.length,
    limitationNotice,
  };
}

export function resolveCompanyBySlugOrId(companies: Company[], slugOrId: string): Company | undefined {
  const normalized = (slugOrId || "").trim().toLowerCase();
  return (
    companies.find((c) => c.slug.toLowerCase() === normalized) ||
    companies.find((c) => c.id === slugOrId)
  );
}

/**
 * Normaliza nomes de municípios e termos de busca removendo acentos, espaços extras e diferenças de caixa.
 */
export function normalizeLocationName(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const SOLID_BADGE_MAP: Record<string, string> = {
  "from-blue-600 to-indigo-700": "bg-blue-600",
  "from-cyan-600 to-blue-700": "bg-cyan-700",
  "from-amber-600 to-orange-700": "bg-amber-600",
  "from-emerald-600 to-teal-700": "bg-emerald-600",
  "from-rose-600 to-pink-700": "bg-rose-600",
  "from-blue-700 to-indigo-800": "bg-blue-700",
  "from-yellow-600 to-amber-700": "bg-amber-600",
  "from-purple-600 to-indigo-700": "bg-indigo-700",
  "from-slate-700 to-zinc-900": "bg-slate-800",
  "from-emerald-700 to-cyan-800": "bg-teal-700",
  "from-lime-700 to-emerald-800": "bg-emerald-700",
};

/**
 * Mapa único de cores institucionais para badges de empresas (usado em cards e detalhes).
 */
export function resolveCompanyBadgeColor(badgeBgColor?: string): string {
  if (!badgeBgColor) return "bg-blue-600";
  if (badgeBgColor.startsWith("bg-")) return badgeBgColor;
  return SOLID_BADGE_MAP[badgeBgColor] || "bg-blue-600";
}

export interface SegmentedSalaryComparisonRow {
  key: string;
  role: string;
  seniority: string;
  contractType: string;
  companyAAvg: number | null;
  companyACount: number;
  companyBAvg: number | null;
  companyBCount: number;
  isComparable: boolean;
}

/**
 * Agrupa e compara salários estritamente por cargo normalizado + senioridade + regime (CLT vs PJ).
 * Nunca mistura regimes distintos ou senioridades diferentes na mesma média.
 */
export function compareSegmentedSalaries(
  companyAId: string,
  companyBId: string,
  salaries: Array<{
    companyId: string;
    role: string;
    seniority: string;
    contractType: string;
    monthlySalary: number;
    status?: string;
  }>
): SegmentedSalaryComparisonRow[] {
  const approved = salaries.filter((s) => !s.status || s.status === "approved");
  const buckets = new Map<
    string,
    {
      role: string;
      seniority: string;
      contractType: string;
      aValues: number[];
      bValues: number[];
    }
  >();

  for (const item of approved) {
    if (item.companyId !== companyAId && item.companyId !== companyBId) continue;
    const normRole = normalizeLocationName(item.role);
    const key = `${normRole}::${item.seniority}::${item.contractType}`;
    const existing = buckets.get(key) || {
      role: item.role.trim(),
      seniority: item.seniority,
      contractType: item.contractType,
      aValues: [],
      bValues: [],
    };
    if (item.companyId === companyAId) existing.aValues.push(item.monthlySalary);
    if (item.companyId === companyBId) existing.bValues.push(item.monthlySalary);
    buckets.set(key, existing);
  }

  return Array.from(buckets.entries())
    .map(([key, b]) => {
      const avg = (vals: number[]) =>
        vals.length > 0
          ? Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length)
          : null;
      return {
        key,
        role: b.role,
        seniority: b.seniority,
        contractType: b.contractType,
        companyAAvg: avg(b.aValues),
        companyACount: b.aValues.length,
        companyBAvg: avg(b.bValues),
        companyBCount: b.bValues.length,
        isComparable: b.aValues.length > 0 && b.bValues.length > 0,
      };
    })
    .sort((x, y) => {
      if (x.isComparable !== y.isComparable) return x.isComparable ? -1 : 1;
      return y.companyACount + y.companyBCount - (x.companyACount + x.companyBCount);
    });
}

export interface CompanyDisplayScore {
  score: number | null;
  sourceType: "internal" | "external" | "none";
  label: string;
  sourcesLabel: string;
  count: number;
}

export const MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE = 3;

/**
 * Calcula a nota exibida da empresa respeitando a origem real dos dados:
 * 1) Avaliações internas da comunidade Empregômetro quando há amostra mínima (>= 3)
 * 2) Média consolidada dos portais externos pesquisados (Indeed, InfoJobs, Glassdoor, GPTW)
 * 3) Fallback transparente para amostra interna inicial (1–2 relatos) quando não há portais externos
 * 4) Ausência transparente de nota pública ("S/N")
 */
export function getCompanyDisplayScore(company: Company): CompanyDisplayScore {
  const validBenchmarks = (company.externalBenchmarks || []).filter(
    (
      b
    ): b is NonNullable<Company["externalBenchmarks"]>[number] & {
      rating: number;
    } =>
      typeof b.rating === "number" && Number.isFinite(b.rating) && b.rating > 0
  );

  if (company.ratingsCount >= MIN_INTERNAL_REVIEWS_FOR_PRIMARY_SCORE) {
    const score = company.overallRating;
    const label =
      score >= 4.0 ? "Bem avaliada" : score >= 2.8 ? "Mista" : "Crítica";
    return {
      score,
      sourceType: "internal",
      label,
      sourcesLabel: "Empregômetro",
      count: company.ratingsCount,
    };
  }

  if (validBenchmarks.length > 0) {
    const avg = Number(
      (
        validBenchmarks.reduce((sum, b) => sum + b.rating, 0) /
        validBenchmarks.length
      ).toFixed(1)
    );
    return {
      score: avg,
      sourceType: "external",
      label: "Média externa",
      sourcesLabel: validBenchmarks.map((b) => b.source).join(" · "),
      count: validBenchmarks.length,
    };
  }

  if (company.ratingsCount > 0) {
    return {
      score: company.overallRating,
      sourceType: "internal",
      label: "Amostra inicial",
      sourcesLabel: "Empregômetro",
      count: company.ratingsCount,
    };
  }

  return {
    score: null,
    sourceType: "none",
    label: "Sem notas",
    sourcesLabel: "",
    count: 0,
  };
}

export interface ResearchedSalarySpan {
  min: number;
  max: number;
  count: number;
}

/**
 * Retorna menor e maior referência salarial pesquisada em fontes públicas para a empresa.
 */
export function getResearchedSalarySpan(
  company: Company
): ResearchedSalarySpan | null {
  const items = company.researchedSalaries || [];
  if (items.length === 0) return null;

  const mins: number[] = [];
  const maxs: number[] = [];

  for (const item of items) {
    if (
      typeof item.salaryMin === "number" &&
      Number.isFinite(item.salaryMin) &&
      item.salaryMin > 0
    ) {
      mins.push(item.salaryMin);
    } else if (
      typeof item.monthlySalary === "number" &&
      Number.isFinite(item.monthlySalary) &&
      item.monthlySalary > 0
    ) {
      mins.push(item.monthlySalary);
    }

    if (
      typeof item.salaryMax === "number" &&
      Number.isFinite(item.salaryMax) &&
      item.salaryMax > 0
    ) {
      maxs.push(item.salaryMax);
    } else if (
      typeof item.monthlySalary === "number" &&
      Number.isFinite(item.monthlySalary) &&
      item.monthlySalary > 0
    ) {
      maxs.push(item.monthlySalary);
    }
  }

  if (mins.length === 0 || maxs.length === 0) return null;

  return {
    min: Math.min(...mins),
    max: Math.max(...maxs),
    count: items.length,
  };
}


