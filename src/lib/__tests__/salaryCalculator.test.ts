import { describe, it, expect } from "vitest";
import {
  INSS_2026_CONSTANTS,
  IRPF_2026_CONSTANTS,
  calculateINSS2026,
  calculateIRPF2026,
  calculateCLTvsPJ2026,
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
});
