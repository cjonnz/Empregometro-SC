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
