import { Review } from "../types";

/**
 * Avaliações reais verificadas e publicadas diretamente pela comunidade no Empregômetro.
 * Apenas relatos reais enviados por trabalhadores permanecem na base inicial.
 */
export const WHIRLPOOL_VIP_REVIEW: Review = {
  id: "rev-whirlpool-vip-1",
  companyId: "comp-12",
  companyName: "Whirlpool S.A.",
  userId: "vip-worker-whirlpool-t4",
  userDisplayName: "Ex-colaborador T4",
  isVip: true,
  vipLabel: "VIP",
  userRole: "Operador de Produção",
  department: "Logística interna",
  employeeStatus: "former",
  contractType: "CLT",
  workSchedule: "5x2",
  workShift: "Revezamento",
  workShiftDetail: "T4",
  workYears: "< 1 ano",
  experienceYear: 2026,
  employmentPeriod: {
    admissionLabel: "Maio de 2026",
    terminationLabel: "Dezembro de 2026",
  },
  generalRating: 1.5,
  categoryRatings: {
    salario: 4,
    beneficios: 4,
    ambiente: 2,
    lideranca: 1,
    crescimento: 0,
    seguranca: 0,
  },
  unratedPillars: ["seguranca"],
  title: "Poucas oportunidades de crescimento e uma gestão que deixa a desejar",
  pros: "Remuneração e benefícios razoáveis para o custo de vida de Joinville, incluindo vale-assiduidade de R$ 400 (condicionado à assiduidade) e atividades logisticamente simples.",
  cons: "Poucas perspectivas de evolução profissional, liderança da logística pouco presente com promessas não cumpridas, conflitos e fofocas no ambiente, desorganização entre facilitadores, RH distante após a contratação e tarefas manuais repetitivas.",
  freeComment:
    "O trabalho na logística é relativamente simples, mas bastante repetitivo e pouco dinâmico, com atividades que continuam sendo realizadas manualmente porque ainda não foram automatizadas. A impressão durante a passagem pela empresa é de que o funcionário recebe pouca valorização, parecendo que a operação e os equipamentos têm mais importância do que as próprias pessoas.\n\nPercebi poucas perspectivas de crescimento profissional: o tempo de casa parece ter mais peso do que o desempenho individual, e existem funcionários com muitos anos de casa que continuam sem oportunidades de evolução.\n\nA liderança da logística se mostrou pouco presente na operação, faltando diálogo, acompanhamento das atividades e transparência sobre promoções, com expectativas de melhorias e oportunidades que não se concretizam.\n\nO ambiente apresenta conversas paralelas, fofocas e conflitos entre funcionários, além de desorganização na distribuição das responsabilidades, com facilitadores de diferentes áreas orientando os mesmos trabalhadores. Também senti falta de acompanhamento do RH após a contratação, de proximidade com a equipe e de iniciativas para aproveitar profissionais em outras áreas.\n\nEmbora as atividades não sejam necessariamente pesadas, geram desgaste físico pela repetitividade, exigindo atenção à ergonomia, aos EPIs e à segurança. Ainda assim, a remuneração é razoável para o custo de vida de Joinville. Consideraria retornar apenas em áreas estratégicas, como supervisão, manutenção ou TI.",
  reportedCompensation: {
    periodLabel: "Maio a Dezembro de 2026 (Turno T4)",
    hourlyRateLabel: "R$ 10,09/hora",
    monthlyApproxLabel: "R$ 2.200",
    attendanceBonusLabel: "R$ 400 (vale-assiduidade condicionado à assiduidade)",
    deductions: [
      "Vale-transporte (desconto em folha de aproximadamente R$ 130/mês)",
      "Refeição na empresa (desconto em folha de R$ 2,06 a R$ 11,00 conforme cardápio)",
      "Seguro de vida Bradesco (desconto em folha de pouco mais de R$ 20/mês)",
    ],
    optionalBenefits: [
      "Grêmio recreativo (adesão opcional, cerca de R$ 8/mês, com descontos em cinemas e restaurantes)",
    ],
    disclaimer:
      "Valores históricos relatados pelo ex-colaborador referentes exclusivamente ao período de Maio a Dezembro de 2026 (Turno T4). Descontos em folha e adesões opcionais não constituem benefícios gratuitos, e os valores não representam garantia atual da empresa.",
  },
  helpfulCount: 18,
  unhelpfulCount: 0,
  reportsCount: 0,
  status: "approved",
  createdAt: "2026-12-08T12:00:00Z",
};

export const CATALOG_EXTRA_REVIEWS: Review[] = [WHIRLPOOL_VIP_REVIEW];
