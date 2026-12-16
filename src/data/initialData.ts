import { Company, Review, SalaryReport, InterviewReport, PlatformStats } from "../types";
import { CATALOG_EXTRA_REVIEWS } from "./catalogSeedReviews";
import {
  ADDITIONAL_JOINVILLE_COMPANIES,
  enrichCompanyWithJoinvilleDossier,
} from "./joinvilleResearch";
import { EXPANSION_VERIFIED_COMPANIES } from "./joinvilleExpansionCompanies";
export { INITIAL_REVIEW_REPLIES } from "./catalogSeedReplies";

const ZERO_CATEGORY_RATINGS = {
  salario: 0,
  beneficios: 0,
  ambiente: 0,
  lideranca: 0,
  crescimento: 0,
  seguranca: 0,
  qualidadeVida: 0,
};

const CORE_REVIEWED_JOINVILLE_COMPANIES: Company[] = [
  {
    id: "comp-12",
    name: "Whirlpool S.A.",
    slug: "whirlpool-s-a",
    cnpj: "59.105.999/0039-59",
    websiteUrl: "https://www.whirlpool.com.br",
    badgeBgColor: "from-blue-700 to-indigo-800",
    state: "SC",
    cityName: "Joinville",
    cityIbgeId: "4209102",
    regionScope: "joinville",
    segment: "Indústria & Energia",
    description:
      "Complexo fabril de eletrodomésticos das marcas Brastemp e Consul e centro de engenharia industrial localizado na Zona Industrial Norte de Joinville (SC).",
    verifiedStatus: true,
    overallRating: 1.5,
    ratingsCount: 1,
    recommendationPercentage: 0,
    featured: false,
    mostSearched: true,
    categoryRatings: {
      salario: 4,
      beneficios: 4,
      ambiente: 2,
      lideranca: 1,
      crescimento: 0,
      seguranca: 0,
      qualidadeVida: 2,
    },
    ratingHistory: [{ year: "2026", rating: 1.5 }],
    pros: [
      "Rotas de ônibus fretado, refeitório interno e vale-assiduidade em linhas e logística",
      "Pontualidade salarial, PLR e clube de descontos em eletrodomésticos Brastemp e Consul",
    ],
    cons: [
      "Divergência entre média externa corporativa (~3,7/5) e críticas operacionais em linhas e turnos",
      "Atividades repetitivas, cobrança intensa por produtividade e poucas oportunidades de evolução citadas no chão de fábrica",
    ],
    consolidatedSummary:
      "Referência industrial de Joinville com média externa consolidada de 3,7/5 (Indeed e Glassdoor), somada a 1 relato real interno recente (1,5/5 na logística/turno T4) apontando desafios de liderança e crescimento.",
  },
  {
    id: "comp-13",
    name: "Tupy S.A.",
    slug: "tupy-s-a",
    cnpj: "84.683.374/0001-49",
    websiteUrl: "https://www.tupy.com.br",
    badgeBgColor: "from-slate-700 to-zinc-900",
    state: "SC",
    cityName: "Joinville",
    cityIbgeId: "4209102",
    regionScope: "joinville",
    segment: "Indústria & Energia",
    description:
      "Metalúrgica e fundição de blocos, cabeçotes e componentes estruturais de ferro fundido de alta complexidade, com planta histórica no bairro Boa Vista em Joinville (SC).",
    verifiedStatus: true,
    overallRating: 0,
    ratingsCount: 0,
    recommendationPercentage: 0,
    featured: false,
    mostSearched: true,
    categoryRatings: { ...ZERO_CATEGORY_RATINGS },
    ratingHistory: [{ year: "2026", rating: 0 }],
    pros: [
      "Aprendizado técnico sólido em fundição e usinagem, adicional de insalubridade e linhas de fretado",
      "Benefícios estruturados (plano de saúde, refeitório, VA e PLR conforme resultados)",
    ],
    cons: [
      "Calor intenso próximo aos fornos, ruído e desgaste físico no ambiente pesado de fundição",
      "Turnos alternados e pressão por volume em linhas de produção relatados em portais públicos",
    ],
    consolidatedSummary:
      "Metalúrgica tradicional de Joinville com médias externas de 4,1/5 (Indeed) e 3,8/5 (Glassdoor), aguardando os primeiros relatos enviados diretamente pela comunidade no Empregômetro.",
  },
  {
    id: "comp-14",
    name: "Cristal Master",
    slug: "cristal-master",
    cnpj: "05.378.317/0001-80",
    websiteUrl: "https://www.cristalmaster.com.br",
    badgeBgColor: "from-emerald-600 to-teal-700",
    state: "SC",
    cityName: "Joinville",
    cityIbgeId: "4209102",
    regionScope: "joinville",
    segment: "Indústria & Energia",
    description:
      "Cristal Master Indústria e Comércio Ltda., fabricante nacional de masterbatches, concentrados de cor e aditivos para termoplásticos instalada no Distrito Industrial de Joinville (SC).",
    verifiedStatus: true,
    overallRating: 0,
    ratingsCount: 0,
    recommendationPercentage: 0,
    featured: false,
    mostSearched: true,
    categoryRatings: { ...ZERO_CATEGORY_RATINGS },
    ratingHistory: [{ year: "2026", rating: 0 }],
    pros: [
      "Remuneração e pacote de benefícios competitivos para a região em avaliações públicas",
      "Pagamento pontual, vale-alimentação, refeitório e atuação técnica especializada em polímeros",
    ],
    cons: [
      "Relatos públicos externos apontam esforço físico intenso e rotinas exigentes na produção",
      "Críticas pontuais em portais externos à comunicação de liderança e rigidez operacional",
    ],
    consolidatedSummary:
      "Fabricante de masterbatches e aditivos no Distrito Industrial de Joinville com notas externas entre 4,0/5 (Indeed) e 4,5/5 (InfoJobs), aguardando avaliações diretas de trabalhadores no Empregômetro.",
  },
];

export const INITIAL_COMPANIES: Company[] = [
  ...CORE_REVIEWED_JOINVILLE_COMPANIES,
  ...ADDITIONAL_JOINVILLE_COMPANIES,
  ...EXPANSION_VERIFIED_COMPANIES,
].map(enrichCompanyWithJoinvilleDossier);

export const INITIAL_REVIEWS: Review[] = [...CATALOG_EXTRA_REVIEWS];

const INITIAL_REAL_REVIEWS = INITIAL_REVIEWS.filter(
  (r) => !r.isSimulated && !r.excludedFromMetrics
);

export const INITIAL_PLATFORM_STATS: PlatformStats = {
  totalCompanies: INITIAL_COMPANIES.length,
  evaluatedCompanies: INITIAL_COMPANIES.filter((c) => c.ratingsCount > 0).length,
  totalCities: 5570,
  municipalitiesWithCompanies: new Set(INITIAL_COMPANIES.map((c) => `${c.cityName}-${c.state}`)).size,
  municipalitiesWithApprovedReviews: new Set(
    INITIAL_COMPANIES.filter((c) => c.ratingsCount > 0).map((c) => `${c.cityName}-${c.state}`)
  ).size,
  totalMunicipalitiesBrazil: 5570,
  totalReviews: INITIAL_REAL_REVIEWS.length,
  totalStates: 27,
  statesWithRecords: new Set(INITIAL_COMPANIES.map((c) => c.state)).size,
};

export const INITIAL_SALARIES: SalaryReport[] = [
  {
    id: "sal-010",
    companyId: "comp-12",
    companyName: "Whirlpool S.A.",
    role: "Operador(a) de Linha de Montagem",
    seniority: "Júnior",
    contractType: "CLT",
    workSchedule: "6x1",
    monthlySalary: 2200,
    yearlyBonus: 1800,
    benefits: ["Transporte Fretado", "Refeitório no Local", "Plano de Saúde", "Vale Alimentação"],
    workModel: "Presencial",
    city: "Joinville",
    state: "SC",
    createdAt: "2026-01-18T11:30:00Z",
    userDisplayName: "Trabalhador Anônimo",
    helpfulCount: 18,
    status: "approved",
  },
  {
    id: "sal-011",
    companyId: "comp-13",
    companyName: "Tupy S.A.",
    role: "Operador(a) de Fundição",
    seniority: "Pleno",
    contractType: "CLT",
    workSchedule: "6x1",
    monthlySalary: 2750,
    yearlyBonus: 2200,
    benefits: ["Adicional de Insalubridade", "Transporte Fretado", "Refeitório", "Plano de Saúde"],
    workModel: "Presencial",
    city: "Joinville",
    state: "SC",
    createdAt: "2026-01-25T14:20:00Z",
    userDisplayName: "Trabalhador Anônimo",
    helpfulCount: 23,
    status: "approved",
  },
];

export const INITIAL_INTERVIEWS: InterviewReport[] = [];
