import { describe, it, expect } from "vitest";
import {
  BRAZIL_STATES,
  ALL_UFS,
  IBGE_UF_CODE_MAP,
  IBGE_REGION_CODES,
  isValidIbgeCode,
  normalizeGeographyText,
  matchesGeography,
} from "../../data/brazilLocations";

describe("National IBGE geography coverage (27 UFs & 5 macro-regions)", () => {
  it("covers all 27 Brazilian federative units including DF and maps IBGE codes consistently", () => {
    expect(BRAZIL_STATES).toHaveLength(27);
    expect(ALL_UFS).toHaveLength(27);
    expect(ALL_UFS).toContain("DF");
    expect(ALL_UFS).toContain("SP");
    expect(ALL_UFS).toContain("AM");
    expect(ALL_UFS).toContain("BA");
    expect(ALL_UFS).toContain("SC");
    expect(Object.keys(IBGE_UF_CODE_MAP)).toHaveLength(27);
    expect(Object.keys(IBGE_REGION_CODES)).toHaveLength(5);
  });

  it("validates 2-digit UF IBGE codes and 7-digit municipality IBGE codes", () => {
    expect(isValidIbgeCode("35", "uf")).toBe(true); // SP
    expect(isValidIbgeCode("53", "uf")).toBe(true); // DF
    expect(isValidIbgeCode("99", "uf")).toBe(false);

    expect(isValidIbgeCode("3550308", "municipality")).toBe(true); // São Paulo
    expect(isValidIbgeCode("4209102", "municipality")).toBe(true); // Joinville
    expect(isValidIbgeCode("5300108", "municipality")).toBe(true); // Brasília
    expect(isValidIbgeCode("9900001", "municipality")).toBe(false);
    expect(isValidIbgeCode("1234", "municipality")).toBe(false);
    expect(isValidIbgeCode("abc")).toBe(false);
  });

  it("normalizes accents and filters companies cleanly without regional bias", () => {
    expect(normalizeGeographyText("  São   Paulo  ")).toBe("sao paulo");

    const spCompany = {
      state: "SP",
      cityName: "São Paulo",
      cityIbgeId: "3550308",
    };
    const amCompany = {
      state: "AM",
      cityName: "Manaus",
      cityIbgeId: "1302603",
    };
    const dfCompany = {
      state: "DF",
      cityName: "Brasília",
      cityIbgeId: "5300108",
    };

    expect(matchesGeography(spCompany, { region: "Sudeste" })).toBe(true);
    expect(matchesGeography(spCompany, { region: "Sul" })).toBe(false);
    expect(matchesGeography(amCompany, { region: "Norte", uf: "AM" })).toBe(true);
    expect(matchesGeography(dfCompany, { region: "Centro-Oeste", uf: "DF" })).toBe(true);
    expect(
      matchesGeography(spCompany, { uf: "SP", cityIbgeId: "3550308" })
    ).toBe(true);
    expect(
      matchesGeography(spCompany, { uf: "SP", cityName: "Sao Paulo" })
    ).toBe(true);
    expect(
      matchesGeography(spCompany, { uf: "SP", cityIbgeId: "3509502" })
    ).toBe(false);
  });
});
