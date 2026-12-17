import { describe, it, expect } from "vitest";
import {
  INSS_2026_CONSTANTS,
  IRPF_2026_CONSTANTS,
  calculateINSS2026,
  calculateIRPF2026,
  calculateCLTvsPJ2026,
  estimateCompensation2026,
  TAX_RULES_VERSION,
  PJ_TAX_REGIMES,
} from "../salaryCalculator";

describe("salaryCalculator (2026 Official Tables & Lei 15.270/2025)", () => {
  it("computes progressive INSS 2026 accurately for minimum wage, mid-range, and ceiling", () => {
    // 1 salário mínimo (R$ 1.621,00 * 7.5% = R$ 121,575 -> R$ 121,57)
    expect(calculateINSS2026(1621)).toBeCloseTo(121.57, 2);

    // R$ 3.500,00:
    // Faixa 1: 1621 * 0.075 = 121.575
    // Faixa 2: (2902.84 - 1621) * 0.09 = 115.3656
    // Faixa 3: (3500 - 2902.84) * 0.12 = 71.6592
    // Total = 308.60
    expect(calculateINSS2026(3500)).toBeCloseTo(308.6, 2);

    // Acima do teto (R$ 8.475,55) limita na contribuição máxima (R$ 988,09)
    expect(calculateINSS2026(8475.55)).toBeCloseTo(INSS_2026_CONSTANTS.maxContribution, 2);
    expect(calculateINSS2026(20000)).toBeCloseTo(INSS_2026_CONSTANTS.maxContribution, 2);
    expect(calculateINSS2026(0)).toBe(0);
    expect(calculateINSS2026(-500)).toBe(0);
  });

  it("applies Lei 15.270/2025 zero-tax exemption up to R$ 5.000,00 gross", () => {
    const inss1621 = calculateINSS2026(1621);
    const irpf1621 = calculateIRPF2026(1621, inss1621, 0);
    expect(irpf1621.finalTax).toBe(0);

    const inss3500 = calculateINSS2026(3500);
    const irpf3500 = calculateIRPF2026(3500, inss3500, 0);
    expect(irpf3500.finalTax).toBe(0);

    const inss5000 = calculateINSS2026(5000);
    const irpf5000 = calculateIRPF2026(5000, inss5000, 0);
    expect(irpf5000.usedSimplifiedDiscount).toBe(true); // 607.20 > INSS(5000)
    expect(irpf5000.finalTax).toBe(0);
  });

  it("applies gradual transition reducer between R$ 5.000,01 and R$ 7.350,00", () => {
    const gross = 6000;
    const inss = calculateINSS2026(gross);
    const irpf = calculateIRPF2026(gross, inss, 0);

    expect(irpf.lei15270Reducer).toBeGreaterThan(0);
    expect(irpf.finalTax).toBeLessThan(irpf.grossTaxBeforeReducer);
    expect(irpf.finalTax).toBeGreaterThan(0);
  });

  it("applies full progressive rate above R$ 7.350,00 and respects dependent deductions", () => {
    const gross10k = 10000;
    const inss10k = calculateINSS2026(gross10k);
    const irpfNoDeps = calculateIRPF2026(gross10k, inss10k, 0);
    const irpfTwoDeps = calculateIRPF2026(gross10k, inss10k, 2);

    expect(irpfNoDeps.lei15270Reducer).toBe(0);
    expect(irpfNoDeps.usedSimplifiedDiscount).toBe(false); // INSS 988.09 > 607.20
    expect(irpfTwoDeps.deductionUsed).toBeCloseTo(
      inss10k + 2 * IRPF_2026_CONSTANTS.dependentDeduction,
      2
    );
    expect(irpfTwoDeps.finalTax).toBeLessThan(irpfNoDeps.finalTax);

    const gross20k = 20000;
    const inss20k = calculateINSS2026(gross20k);
    const irpf20k = calculateIRPF2026(gross20k, inss20k, 0);
    expect(irpf20k.finalTax).toBeGreaterThan(3500);
    expect(irpf20k.effectiveRatePercent).toBeGreaterThan(15);
  });

  it("calculates full CLT vs PJ 2026 equivalence including configurable tax and benefits", () => {
    const result = calculateCLTvsPJ2026({
      grossSalary: 10000,
      dependents: 1,
      mealAllowance: 1000,
      healthPlanValue: 600,
      pjTaxRatePercent: 6,
      pjAccountingMonthlyCost: 350,
      pjIncludeInssMinimum: true,
      includeFgtsInCltValue: true,
    });

    expect(result.clt.inssDiscount).toBeCloseTo(988.09, 2);
    expect(result.clt.monthlyFgtsDeposit).toBe(800);
    expect(result.clt.netMonthlyCash).toBeGreaterThan(6000);
    expect(result.clt.totalMonthlyCompensationValue).toBeGreaterThan(result.clt.netMonthlyCash);
    expect(result.pj.inssProLaboreCost).toBeCloseTo(178.31, 2);
    expect(result.pj.equivalentMonthlyBilling).toBeGreaterThan(result.clt.totalMonthlyCompensationValue);
    expect(result.pj.equivalenceRatio).toBeGreaterThan(1.1);
  });

  it("supports estimateCompensation2026 tax regimes, variable pay (overtime, night shift, additionals, bonus), and warnings", () => {
    expect(TAX_RULES_VERSION).toContain("2026");

    const zeroGross = estimateCompensation2026({
      grossSalary: 0,
      taxRegime: "simples_anexo_iii",
    });
    expect(zeroGross.pj.equivalentMonthlyBilling).toBe(0);
    expect(zeroGross.warnings.length).toBeGreaterThan(0);

    const anexoIII = estimateCompensation2026({
      grossSalary: 6000,
      overtimeHours: 10,
      nightShiftMonthly: 400,
      additionalsMonthly: 300,
      yearlyBonus: 6000,
      taxRegime: "simples_anexo_iii",
      calculationDate: "2026-06-01",
    });
    expect(anexoIII.calculationDate).toBe("2026-06-01");
    expect(anexoIII.clt.overtimePay).toBeCloseTo((6000 / 220) * 10 * 1.5, 2);
    expect(anexoIII.clt.monthlyYearlyBonusProRated).toBe(500);
    expect(anexoIII.clt.grossTaxableMonthly).toBeGreaterThan(6700);
    expect(anexoIII.assumptions.length).toBeGreaterThanOrEqual(4);
    expect(anexoIII.warnings.some((w) => w.includes("PLR"))).toBe(true);

    const anexoV = estimateCompensation2026({
      grossSalary: 6000,
      taxRegime: "simples_anexo_v",
    });
    expect(anexoV.pj.effectiveTaxRatePercent).toBe(
      PJ_TAX_REGIMES.simples_anexo_v.defaultTaxRatePercent
    );
    expect(anexoV.pj.equivalentMonthlyBilling).toBeGreaterThan(
      estimateCompensation2026({ grossSalary: 6000, taxRegime: "simples_anexo_iii" }).pj
        .equivalentMonthlyBilling
    );
    expect(anexoV.warnings.some((w) => w.includes("Fator R"))).toBe(true);

    const presumido = estimateCompensation2026({
      grossSalary: 8000,
      taxRegime: "lucro_presumido",
    });
    expect(presumido.pj.effectiveTaxRatePercent).toBeCloseTo(14.33, 2);
    expect(presumido.warnings.some((w) => w.includes("Lucro Presumido"))).toBe(true);
  });
});

