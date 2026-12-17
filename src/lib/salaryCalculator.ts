export const INSS_2026_CONSTANTS = {
  minimumWage: 1621.0,
  ceiling: 8475.55,
  maxContribution: 988.09,
  brackets: [
    { limit: 1621.0, rate: 0.075 },
    { limit: 2902.84, rate: 0.09 },
    { limit: 4354.27, rate: 0.12 },
    { limit: 8475.55, rate: 0.14 },
  ],
} as const;

export const IRPF_2026_CONSTANTS = {
  dependentDeduction: 189.59,
  simplifiedMonthlyDiscount: 607.2,
  exemptGrossLimit: 5000.0,
  maxExemptionReducer: 312.89,
  transitionUpperLimit: 7350.0,
  transitionConstant: 978.62,
  transitionSlope: 0.133145,
  brackets: [
    { limit: 2428.8, rate: 0, deduction: 0 },
    { limit: 2826.65, rate: 0.075, deduction: 182.16 },
    { limit: 3751.05, rate: 0.15, deduction: 394.16 },
    { limit: 4664.68, rate: 0.225, deduction: 675.49 },
    { limit: Number.POSITIVE_INFINITY, rate: 0.275, deduction: 908.73 },
  ],
} as const;

function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Calcula o desconto progressivo oficial do INSS para 2026
 * (Portaria Interministerial MPS/MF nº 13/2026).
 */
export function calculateINSS2026(grossSalary: number): number {
  if (!Number.isFinite(grossSalary) || grossSalary <= 0) return 0;

  const cappedSalary = Math.min(grossSalary, INSS_2026_CONSTANTS.ceiling);
  let previousLimit = 0;
  let total = 0;

  for (const bracket of INSS_2026_CONSTANTS.brackets) {
    if (cappedSalary <= previousLimit) break;
    const taxableSlice = Math.min(cappedSalary, bracket.limit) - previousLimit;
    total += taxableSlice * bracket.rate;
    previousLimit = bracket.limit;
  }

  return roundCents(Math.min(total, INSS_2026_CONSTANTS.maxContribution));
}

export interface Irpf2026Breakdown {
  deductionUsed: number;
  usedSimplifiedDiscount: boolean;
  calculationBase: number;
  grossTaxBeforeReducer: number;
  lei15270Reducer: number;
  finalTax: number;
  effectiveRatePercent: number;
}

/**
 * Calcula o IRPF mensal vigente em 2026 considerando:
 * - Escolha automática entre deduções legais (INSS + dependentes) e desconto simplificado mensal (R$ 607,20)
 * - Tabela progressiva mensal 2026
 * - Redutor mensal da Lei nº 15.270/2025 (isenção até R$ 5.000,00 e redução gradual até R$ 7.350,00)
 */
export function calculateIRPF2026(
  grossSalary: number,
  inssDiscount: number,
  dependents: number = 0,
  alimonyDeduction: number = 0
): Irpf2026Breakdown {
  if (!Number.isFinite(grossSalary) || grossSalary <= 0) {
    return {
      deductionUsed: 0,
      usedSimplifiedDiscount: false,
      calculationBase: 0,
      grossTaxBeforeReducer: 0,
      lei15270Reducer: 0,
      finalTax: 0,
      effectiveRatePercent: 0,
    };
  }

  const safeDependents = Math.max(0, Math.floor(dependents || 0));
  const legalDeductions =
    Math.max(0, inssDiscount) +
    safeDependents * IRPF_2026_CONSTANTS.dependentDeduction +
    Math.max(0, alimonyDeduction);

  const usedSimplifiedDiscount =
    IRPF_2026_CONSTANTS.simplifiedMonthlyDiscount > legalDeductions;
  const deductionUsed = roundCents(
    Math.max(legalDeductions, IRPF_2026_CONSTANTS.simplifiedMonthlyDiscount)
  );
  const calculationBase = roundCents(Math.max(0, grossSalary - deductionUsed));

  const bracket =
    IRPF_2026_CONSTANTS.brackets.find((b) => calculationBase <= b.limit) ||
    IRPF_2026_CONSTANTS.brackets[IRPF_2026_CONSTANTS.brackets.length - 1];

  const grossTaxBeforeReducer = roundCents(
    Math.max(0, calculationBase * bracket.rate - bracket.deduction)
  );

  let lei15270Reducer = 0;
  if (grossSalary <= IRPF_2026_CONSTANTS.exemptGrossLimit) {
    lei15270Reducer = Math.min(
      grossTaxBeforeReducer,
      IRPF_2026_CONSTANTS.maxExemptionReducer
    );
  } else if (grossSalary <= IRPF_2026_CONSTANTS.transitionUpperLimit) {
    const rawReducer =
      IRPF_2026_CONSTANTS.transitionConstant -
      IRPF_2026_CONSTANTS.transitionSlope * grossSalary;
    lei15270Reducer = Math.min(
      grossTaxBeforeReducer,
      Math.max(0, roundCents(rawReducer))
    );
  }

  const finalTax = roundCents(Math.max(0, grossTaxBeforeReducer - lei15270Reducer));
  const effectiveRatePercent =
    grossSalary > 0 ? roundCents((finalTax / grossSalary) * 100) : 0;

  return {
    deductionUsed,
    usedSimplifiedDiscount,
    calculationBase,
    grossTaxBeforeReducer,
    lei15270Reducer: roundCents(lei15270Reducer),
    finalTax,
    effectiveRatePercent,
  };
}

export interface CltVsPjInput {
  grossSalary: number;
  dependents?: number;
  otherDiscounts?: number;
  mealAllowance?: number;
  healthPlanValue?: number;
  pjTaxRatePercent?: number;
  pjAccountingMonthlyCost?: number;
  pjIncludeInssMinimum?: boolean;
  includeFgtsInCltValue?: boolean;
}

export interface CltVsPjResult {
  clt: {
    grossSalary: number;
    inssDiscount: number;
    irpf: Irpf2026Breakdown;
    otherDiscounts: number;
    netMonthlyCash: number;
    mealAllowance: number;
    healthPlanValue: number;
    monthlyNetWithBenefits: number;
    monthlyProRated13thAndVacationThird: number;
    monthlyFgtsDeposit: number;
    totalMonthlyCompensationValue: number;
  };
  pj: {
    taxRatePercent: number;
    accountingMonthlyCost: number;
    inssProLaboreCost: number;
    equivalentMonthlyBilling: number;
    estimatedTaxesAmount: number;
    estimatedNetAfterCosts: number;
    equivalenceRatio: number;
  };
}

/**
 * Comparador transparente CLT vs PJ com parâmetros configuráveis (2026).
 * Calcula a equivalência financeira mensal incluindo 13º, adicional de 1/3 de férias,
 * FGTS (8%), benefícios isentos e custos típicos de pessoa jurídica.
 */
export function calculateCLTvsPJ2026(input: CltVsPjInput): CltVsPjResult {
  const grossSalary = Math.max(0, Number(input.grossSalary) || 0);
  const dependents = Math.max(0, Math.floor(Number(input.dependents) || 0));
  const otherDiscounts = Math.max(0, Number(input.otherDiscounts) || 0);
  const mealAllowance = Math.max(0, Number(input.mealAllowance) || 0);
  const healthPlanValue = Math.max(0, Number(input.healthPlanValue) || 0);
  const pjTaxRatePercent = Math.min(35, Math.max(0, Number(input.pjTaxRatePercent ?? 6)));
  const pjAccountingMonthlyCost = Math.max(0, Number(input.pjAccountingMonthlyCost ?? 350));
  const pjIncludeInssMinimum = input.pjIncludeInssMinimum ?? true;
  const includeFgtsInCltValue = input.includeFgtsInCltValue ?? true;

  const inssDiscount = calculateINSS2026(grossSalary);
  const irpf = calculateIRPF2026(grossSalary, inssDiscount, dependents);

  const netMonthlyCash = roundCents(
    Math.max(0, grossSalary - inssDiscount - irpf.finalTax - otherDiscounts)
  );
  const monthlyNetWithBenefits = roundCents(netMonthlyCash + mealAllowance);

  // 13º salário (1/12 líquido aproximado) + 1/3 constitucional de férias (1/36 líquido aproximado)
  // Calculado sobre o líquido típico mensal para refletir poder de compra real após descontos
  const monthlyProRated13thAndVacationThird = roundCents(netMonthlyCash * (1 / 12 + 1 / 36));
  const monthlyFgtsDeposit = includeFgtsInCltValue ? roundCents(grossSalary * 0.08) : 0;

  const totalMonthlyCompensationValue = roundCents(
    monthlyNetWithBenefits +
      healthPlanValue +
      monthlyProRated13thAndVacationThird +
      monthlyFgtsDeposit
  );

  // Pró-labore 11% sobre o salário mínimo 2026 (R$ 1.621,00 * 0.11 = R$ 178,31)
  const inssProLaboreCost = pjIncludeInssMinimum
    ? roundCents(INSS_2026_CONSTANTS.minimumWage * 0.11)
    : 0;

  const taxFactor = Math.max(0.1, 1 - pjTaxRatePercent / 100);
  const equivalentMonthlyBilling =
    grossSalary === 0
      ? 0
      : roundCents(
          (totalMonthlyCompensationValue + pjAccountingMonthlyCost + inssProLaboreCost) /
            taxFactor
        );

  const estimatedTaxesAmount = roundCents(
    equivalentMonthlyBilling * (pjTaxRatePercent / 100)
  );
  const estimatedNetAfterCosts = roundCents(
    Math.max(
      0,
      equivalentMonthlyBilling -
        estimatedTaxesAmount -
        pjAccountingMonthlyCost -
        inssProLaboreCost
    )
  );
  const equivalenceRatio =
    grossSalary > 0 ? roundCents(equivalentMonthlyBilling / grossSalary) : 0;

  return {
    clt: {
      grossSalary,
      inssDiscount,
      irpf,
      otherDiscounts,
      netMonthlyCash,
      mealAllowance,
      healthPlanValue,
      monthlyNetWithBenefits,
      monthlyProRated13thAndVacationThird,
      monthlyFgtsDeposit,
      totalMonthlyCompensationValue,
    },
    pj: {
      taxRatePercent: pjTaxRatePercent,
      accountingMonthlyCost: pjAccountingMonthlyCost,
      inssProLaboreCost,
      equivalentMonthlyBilling,
      estimatedTaxesAmount,
      estimatedNetAfterCosts,
      equivalenceRatio,
    },
  };
}

export const TAX_RULES_VERSION =
  "2026-01 (INSS Portaria MPS/MF 13/2026 + IRPF Lei 15.270/2025)";

export type TaxRegimeType =
  | "simples_anexo_iii"
  | "simples_anexo_v"
  | "lucro_presumido"
  | "custom";

export interface PjTaxRegimePreset {
  id: TaxRegimeType;
  label: string;
  defaultTaxRatePercent: number;
  summary: string;
}

export const PJ_TAX_REGIMES: Record<TaxRegimeType, PjTaxRegimePreset> = {
  simples_anexo_iii: {
    id: "simples_anexo_iii",
    label: "Simples Nacional — Anexo III (alíquota inicial 6,0%)",
    defaultTaxRatePercent: 6,
    summary: "Atividades elegíveis ou com Fator R >= 28% (pró-labore sobre faturamento).",
  },
  simples_anexo_v: {
    id: "simples_anexo_v",
    label: "Simples Nacional — Anexo V (alíquota inicial 15,5%)",
    defaultTaxRatePercent: 15.5,
    summary: "Serviços intelectuais/técnicos sem atingimento do Fator R mínimo de 28%.",
  },
  lucro_presumido: {
    id: "lucro_presumido",
    label: "Lucro Presumido — Serviços (~14,33% ref.)",
    defaultTaxRatePercent: 14.33,
    summary: "IRPJ + CSLL + PIS + COFINS (11,33%) + ISS municipal (referência de 3%).",
  },
  custom: {
    id: "custom",
    label: "Personalizado (alíquota informada manualmente)",
    defaultTaxRatePercent: 6,
    summary: "Permite ajustar diretamente a alíquota efetiva informada pela sua contabilidade.",
  },
};

export interface CompensationEstimateInput {
  grossSalary: number;
  overtimeMonthly?: number;
  overtimeHours?: number;
  overtimeMultiplier?: number;
  nightShiftMonthly?: number;
  additionalsMonthly?: number;
  yearlyBonus?: number;
  dependents?: number;
  otherDiscounts?: number;
  mealAllowance?: number;
  healthPlanValue?: number;
  taxRegime?: TaxRegimeType;
  pjTaxRatePercent?: number;
  pjAccountingMonthlyCost?: number;
  pjIncludeInssMinimum?: boolean;
  includeFgtsInCltValue?: boolean;
  calculationDate?: string;
}

export interface CompensationEstimate {
  rulesVersion: string;
  calculationDate: string;
  taxRegime: TaxRegimeType;
  taxRegimeLabel: string;
  clt: {
    baseSalary: number;
    overtimePay: number;
    nightShiftPay: number;
    additionalsMonthly: number;
    monthlyYearlyBonusProRated: number;
    grossTaxableMonthly: number;
    inssDiscount: number;
    irpf: Irpf2026Breakdown;
    otherDiscounts: number;
    netMonthlyCash: number;
    mealAllowance: number;
    healthPlanValue: number;
    monthlyNetWithBenefits: number;
    monthlyProRated13thAndVacationThird: number;
    monthlyFgtsDeposit: number;
    totalMonthlyCompensationValue: number;
  };
  pj: {
    taxRegime: TaxRegimeType;
    effectiveTaxRatePercent: number;
    accountingMonthlyCost: number;
    inssProLaboreCost: number;
    equivalentMonthlyBilling: number;
    estimatedTaxesAmount: number;
    estimatedNetAfterCosts: number;
    equivalenceRatio: number;
    proLaboreSuggestedForFatorR: number;
  };
  assumptions: string[];
  warnings: string[];
}

/**
 * Estimador completo CLT vs PJ (Vigência 2026) com adicionais variáveis, regimes tributários PJ,
 * versionamento de tabela e rastreabilidade explícita de premissas e alertas fiscais.
 */
export function estimateCompensation2026(
  input: CompensationEstimateInput
): CompensationEstimate {
  const baseSalary = Math.max(0, Number(input.grossSalary) || 0);
  const overtimeMultiplier = Math.max(1, Number(input.overtimeMultiplier ?? 1.5) || 1.5);
  const computedOvertimeFromHours =
    input.overtimeHours && input.overtimeHours > 0 && baseSalary > 0
      ? roundCents((baseSalary / 220) * Math.max(0, Number(input.overtimeHours)) * overtimeMultiplier)
      : 0;
  const overtimePay = roundCents(
    Math.max(0, Number(input.overtimeMonthly ?? computedOvertimeFromHours) || 0)
  );
  const nightShiftPay = roundCents(Math.max(0, Number(input.nightShiftMonthly) || 0));
  const additionalsMonthly = roundCents(Math.max(0, Number(input.additionalsMonthly) || 0));
  const yearlyBonus = Math.max(0, Number(input.yearlyBonus) || 0);
  const monthlyYearlyBonusProRated = roundCents(yearlyBonus / 12);

  const grossTaxableMonthly = roundCents(
    baseSalary + overtimePay + nightShiftPay + additionalsMonthly
  );

  const taxRegime: TaxRegimeType =
    input.taxRegime && input.taxRegime in PJ_TAX_REGIMES
      ? input.taxRegime
      : "simples_anexo_iii";
  const preset = PJ_TAX_REGIMES[taxRegime];
  const pjTaxRatePercent =
    taxRegime === "custom"
      ? Math.min(35, Math.max(0, Number(input.pjTaxRatePercent ?? preset.defaultTaxRatePercent)))
      : input.pjTaxRatePercent !== undefined && taxRegime === "lucro_presumido"
      ? Math.min(35, Math.max(0, Number(input.pjTaxRatePercent)))
      : preset.defaultTaxRatePercent;

  const baseCltVsPj = calculateCLTvsPJ2026({
    grossSalary: grossTaxableMonthly,
    dependents: input.dependents,
    otherDiscounts: input.otherDiscounts,
    mealAllowance: input.mealAllowance,
    healthPlanValue: input.healthPlanValue,
    pjTaxRatePercent,
    pjAccountingMonthlyCost: input.pjAccountingMonthlyCost,
    pjIncludeInssMinimum: input.pjIncludeInssMinimum,
    includeFgtsInCltValue: input.includeFgtsInCltValue,
  });

  // Incorpora rateio mensal líquido estimado de bônus/PLR no pacote total comparável
  const totalMonthlyCompensationValue = roundCents(
    baseCltVsPj.clt.totalMonthlyCompensationValue + monthlyYearlyBonusProRated
  );

  const taxFactor = Math.max(0.1, 1 - pjTaxRatePercent / 100);
  const pjAccountingMonthlyCost = baseCltVsPj.pj.accountingMonthlyCost;
  const inssProLaboreCost = baseCltVsPj.pj.inssProLaboreCost;

  const equivalentMonthlyBilling =
    grossTaxableMonthly === 0 && yearlyBonus === 0
      ? 0
      : roundCents(
          (totalMonthlyCompensationValue + pjAccountingMonthlyCost + inssProLaboreCost) /
            taxFactor
        );
  const estimatedTaxesAmount = roundCents(
    equivalentMonthlyBilling * (pjTaxRatePercent / 100)
  );
  const estimatedNetAfterCosts = roundCents(
    Math.max(
      0,
      equivalentMonthlyBilling -
        estimatedTaxesAmount -
        pjAccountingMonthlyCost -
        inssProLaboreCost
    )
  );
  const equivalenceRatio =
    grossTaxableMonthly > 0
      ? roundCents(equivalentMonthlyBilling / grossTaxableMonthly)
      : 0;
  const proLaboreSuggestedForFatorR = roundCents(equivalentMonthlyBilling * 0.28);

  const calculationDate =
    input.calculationDate && /^\d{4}-\d{2}-\d{2}$/.test(input.calculationDate)
      ? input.calculationDate
      : new Date().toISOString().slice(0, 10);

  const assumptions: string[] = [
    `Regras de cálculo aplicadas: ${TAX_RULES_VERSION}.`,
    `INSS 2026 calculado progressivamente até o teto de R$ ${INSS_2026_CONSTANTS.ceiling.toFixed(2).replace(".", ",")} (máximo de R$ ${INSS_2026_CONSTANTS.maxContribution.toFixed(2).replace(".", ",")}).`,
    `IRPF 2026 aplica automaticamente o mais vantajoso entre deduções legais (INSS + dependentes) e desconto simplificado mensal (R$ ${IRPF_2026_CONSTANTS.simplifiedMonthlyDiscount.toFixed(2).replace(".", ",")}), mais redutor da Lei nº 15.270/2025.`,
    `Provisão CLT inclui 13º salário (1/12) e adicional de 1/3 de férias (1/36)${input.includeFgtsInCltValue ?? true ? ", além de 8% mensais de FGTS" : ""}.`,
    `Regime PJ selecionado: ${preset.label} (alíquota nominal de ${pjTaxRatePercent.toFixed(2).replace(".", ",")}%).`,
  ];

  const warnings: string[] = [];
  if (grossTaxableMonthly === 0) {
    warnings.push("Informe um salário bruto CLT maior que zero para calcular a equivalência líquida.");
  }
  if (taxRegime === "simples_anexo_v") {
    warnings.push(
      `No Anexo V (15,5%), verifique com seu contador o Fator R: se seu pró-labore for igual ou superior a 28% do faturamento (~R$ ${proLaboreSuggestedForFatorR.toFixed(2).replace(".", ",")}/mês), a empresa pode enquadrar no Anexo III (6%), incidindo porém INSS/IRPF sobre o pró-labore maior.`
    );
  } else if (taxRegime === "simples_anexo_iii" && equivalentMonthlyBilling > 0) {
    warnings.push(
      "A alíquota inicial de 6% no Anexo III pressupõe faturamento em 12 meses de até R$ 180 mil e, para profissões intelectuais/tecnologia, manutenção do Fator R >= 28%."
    );
  } else if (taxRegime === "lucro_presumido") {
    warnings.push(
      "No Lucro Presumido, PIS/COFINS/IRPJ/CSLL somam ~11,33% e o ISS varia entre 2% e 5% conforme o município (simulado com 3%)."
    );
  }
  if (yearlyBonus > 0) {
    warnings.push(
      "Bônus anual/PLR foi rateado por 12 para comparação mensal; se pago como PLR legal, possui tabela própria de IR na fonte distinta da folha mensal."
    );
  }

  return {
    rulesVersion: TAX_RULES_VERSION,
    calculationDate,
    taxRegime,
    taxRegimeLabel: preset.label,
    clt: {
      baseSalary,
      overtimePay,
      nightShiftPay,
      additionalsMonthly,
      monthlyYearlyBonusProRated,
      grossTaxableMonthly,
      inssDiscount: baseCltVsPj.clt.inssDiscount,
      irpf: baseCltVsPj.clt.irpf,
      otherDiscounts: baseCltVsPj.clt.otherDiscounts,
      netMonthlyCash: baseCltVsPj.clt.netMonthlyCash,
      mealAllowance: baseCltVsPj.clt.mealAllowance,
      healthPlanValue: baseCltVsPj.clt.healthPlanValue,
      monthlyNetWithBenefits: baseCltVsPj.clt.monthlyNetWithBenefits,
      monthlyProRated13thAndVacationThird:
        baseCltVsPj.clt.monthlyProRated13thAndVacationThird,
      monthlyFgtsDeposit: baseCltVsPj.clt.monthlyFgtsDeposit,
      totalMonthlyCompensationValue,
    },
    pj: {
      taxRegime,
      effectiveTaxRatePercent: pjTaxRatePercent,
      accountingMonthlyCost: pjAccountingMonthlyCost,
      inssProLaboreCost,
      equivalentMonthlyBilling,
      estimatedTaxesAmount,
      estimatedNetAfterCosts,
      equivalenceRatio,
      proLaboreSuggestedForFatorR,
    },
    assumptions,
    warnings,
  };
}

