import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom/vitest";
import { LanguageProvider } from "../../context/LanguageContext";
import { ThemeProvider } from "../../context/ThemeContext";
import { HomePage } from "../HomePage";
import { CompanyCard } from "../../components/CompanyCard";
import { CompanySalariesTab } from "../../components/company/CompanySalariesTab";
import { getCompanyDisplayScore } from "../../lib/companyMetrics";
import {
  AdminMarketTrendsWidget,
  buildMonthlyMarketSeries,
} from "../../components/admin/AdminMarketTrendsWidget";
import {
  INITIAL_COMPANIES,
  INITIAL_PLATFORM_STATS,
  INITIAL_REVIEWS,
  INITIAL_SALARIES,
} from "../../data/initialData";
import {
  EXCLUDED_OR_AUDITED_ENTITIES,
  JOINVILLE_MUNICIPAL_INDICATORS,
} from "../../data/municipalIndicators";
import { REMOVED_FICTIONAL_COMPANY_IDS } from "../../data/joinvilleResearch";
import type { Review, SalaryReport } from "../../types";

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    currentUser: null,
    openAuthModal: vi.fn(),
    showToast: vi.fn(),
  }),
}));

vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../hooks/useUserVotes", () => ({
  useUserVotes: () => ({
    votes: {},
    setVotes: vi.fn(),
  }),
}));

vi.mock("../../components/BrazilMapExplorer", () => ({
  BrazilMapExplorer: () => <div data-testid="mock-brazil-map" />,
}));

describe("Geolocation Search, Recharts Market Trends & Joinville Blueprint Catalog", () => {
  const originalGeolocation = navigator.geolocation;

  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  afterEach(() => {
    Object.defineProperty(navigator, "geolocation", {
      value: originalGeolocation,
      configurable: true,
    });
  });

  it("HomePage locates nearest Joinville companies using browser geolocation API", () => {
    const mockGetCurrentPosition = vi.fn((success: PositionCallback) => {
      success({
        coords: {
          latitude: -26.3044,
          longitude: -48.8464,
          accuracy: 25,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          toJSON: () => ({}),
        },
        timestamp: Date.now(),
        toJSON: () => ({}),
      } as GeolocationPosition);
    });

    Object.defineProperty(navigator, "geolocation", {
      value: { getCurrentPosition: mockGetCurrentPosition },
      configurable: true,
    });

    render(
      <MemoryRouter>
        <LanguageProvider>
          <HomePage
            companies={INITIAL_COMPANIES}
            reviews={INITIAL_REVIEWS}
            stats={INITIAL_PLATFORM_STATS}
            onSelectCompany={vi.fn()}
            onOpenNewReview={vi.fn()}
            onNavigateToSearch={vi.fn()}
            onOpenReportModal={vi.fn()}
          />
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /Buscar Perto de Mim/i }));

    expect(mockGetCurrentPosition).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Coordenadas detectadas \(-26\.304, -48\.846\)/i)).toBeInTheDocument();
    expect(screen.getByText(/6 empregador\(es\) encontrado\(s\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Atualizar Localização/i })).toBeInTheDocument();
  });

  it("HomePage displays error alert and Joinville shortcut when geolocation permission is denied", () => {
    const onNavigateToSearch = vi.fn();
    const mockGetCurrentPosition = vi.fn(
      (_success: PositionCallback, error?: PositionErrorCallback) => {
        error?.({
          code: 1,
          message: "User denied Geolocation",
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        });
      }
    );

    Object.defineProperty(navigator, "geolocation", {
      value: { getCurrentPosition: mockGetCurrentPosition },
      configurable: true,
    });

    render(
      <MemoryRouter>
        <LanguageProvider>
          <HomePage
            companies={INITIAL_COMPANIES}
            reviews={INITIAL_REVIEWS}
            stats={INITIAL_PLATFORM_STATS}
            onSelectCompany={vi.fn()}
            onOpenNewReview={vi.fn()}
            onNavigateToSearch={onNavigateToSearch}
            onOpenReportModal={vi.fn()}
          />
        </LanguageProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /Buscar Perto de Mim/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/Permissão de localização recusada/i);

    fireEvent.click(screen.getByRole("button", { name: /Ver empresas em Joinville \(SC\)/i }));
    expect(onNavigateToSearch).toHaveBeenCalledWith({ state: "SC", city: "Joinville" });
  });

  it("AdminMarketTrendsWidget aggregates monthly reviews/salaries and supports period switching", () => {
    const reviewsFixture: Review[] = [
      {
        ...INITIAL_REVIEWS[0],
        id: "r-jan",
        status: "approved",
        createdAt: "2026-01-10T00:00:00Z",
      },
      {
        ...INITIAL_REVIEWS[0],
        id: "r-mar",
        status: "approved",
        createdAt: "2026-03-12T00:00:00Z",
      },
      {
        ...INITIAL_REVIEWS[0],
        id: "r-rej",
        status: "rejected",
        createdAt: "2026-03-15T00:00:00Z",
      },
    ];
    const salariesFixture: SalaryReport[] = [
      {
        ...INITIAL_SALARIES[0],
        id: "s-mar",
        status: "approved",
        monthlySalary: 4500,
        createdAt: "2026-03-18T00:00:00Z",
      },
    ];

    const series = buildMonthlyMarketSeries(reviewsFixture, salariesFixture, "all");
    expect(series.map((p) => p.monthKey)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(series[0]).toMatchObject({ avaliacoes: 1, salarios: 0, acumulado: 1 });
    expect(series[1]).toMatchObject({ avaliacoes: 0, salarios: 0, acumulado: 1 });
    expect(series[2]).toMatchObject({ avaliacoes: 1, salarios: 1, acumulado: 3 });

    render(
      <ThemeProvider>
        <AdminMarketTrendsWidget reviews={reviewsFixture} salaries={salariesFixture} />
      </ThemeProvider>
    );

    expect(
      screen.getByRole("heading", { name: /Tendências de Mercado — Evolução Mensal/i })
    ).toBeInTheDocument();
    expect(screen.getByTestId("admin-market-trends-chart")).toBeInTheDocument();
    expect(screen.getByText(/Mar\/26 \(2\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /6 meses/i }));
    expect(screen.getByTestId("admin-market-trends-chart")).toBeInTheDocument();
  });

  it("maintains Joinville + Region 63-employer catalog integrity and verified external ratings coverage", () => {
    expect(INITIAL_COMPANIES).toHaveLength(63);
    const ids = new Set(INITIAL_COMPANIES.map((c) => c.id));

    for (const removedId of REMOVED_FICTIONAL_COMPANY_IDS) {
      expect(ids.has(removedId)).toBe(false);
    }

    const joinvilleCore = INITIAL_COMPANIES.filter((c) => c.regionScope === "joinville");
    const regionExpand = INITIAL_COMPANIES.filter(
      (c) => c.regionScope === "regiao_de_joinville"
    );
    expect(joinvilleCore).toHaveLength(57);
    expect(regionExpand).toHaveLength(6);

    const documentedNoScoreIds = new Set([
      "comp-futura",
      "comp-impa-moldes",
      "comp-bma-sistemas",
      "comp-porto-sfs",
      "comp-clif-garuva",
    ]);

    for (const comp of INITIAL_COMPANIES) {
      expect(comp.state).toBe("SC");
      if (comp.regionScope === "joinville") {
        expect(comp.cityName).toBe("Joinville");
      } else {
        expect([
          "Araquari",
          "São Francisco do Sul",
          "Garuva",
          "Itapoá",
          "Jaraguá do Sul",
          "Barra Velha",
          "Guaramirim",
          "Schroeder",
          "Corupá",
        ]).toContain(comp.cityName);
      }
      expect(comp.logoUrl).toBeTruthy();
      expect(comp.coordinates?.lat).toBeGreaterThan(-27.2);
      expect(comp.coordinates?.lat).toBeLessThan(-25.8);
      expect(comp.coordinates?.lng).toBeGreaterThan(-49.5);
      expect(comp.coordinates?.lng).toBeLessThan(-48.3);

      const ds = getCompanyDisplayScore(comp);
      if (documentedNoScoreIds.has(comp.id)) {
        expect(ds.sourceType).toBe("none");
        expect(ds.score).toBeNull();
      } else {
        expect(ds.score).not.toBeNull();
        expect(ds.score).toBeGreaterThan(0);
      }
    }

    const futura = INITIAL_COMPANIES.find((c) => c.id === "comp-futura");
    expect((futura?.laborProceedings || []).length).toBeGreaterThanOrEqual(1);

    const jointech = INITIAL_COMPANIES.find((c) => c.id === "comp-jointech");
    expect((jointech?.researchedSalaries || []).length).toBeGreaterThanOrEqual(8);
    expect((jointech?.formalBenefits || []).length).toBeGreaterThanOrEqual(3);

    expect(
      EXCLUDED_OR_AUDITED_ENTITIES.some(
        (e) =>
          e.requestedName.includes("CHR Empreendimentos") &&
          e.decision === "excluida_sem_dados_trabalhistas"
      )
    ).toBe(true);

    expect(JOINVILLE_MUNICIPAL_INDICATORS.length).toBeGreaterThanOrEqual(4);
    expect(INITIAL_REVIEWS.every((r) => !REMOVED_FICTIONAL_COMPANY_IDS.has(r.companyId))).toBe(
      true
    );
  });

  it("renders external score on CompanyCard and researched salaries on CompanySalariesTab without 0.0 empty fallbacks", () => {
    const schulz = INITIAL_COMPANIES.find((c) => c.id === "comp-schulz")!;
    const futura = INITIAL_COMPANIES.find((c) => c.id === "comp-futura")!;

    render(
      <MemoryRouter>
        <LanguageProvider>
          <CompanyCard company={schulz} />
          <CompanyCard company={futura} />
          <CompanySalariesTab
            company={schulz}
            publicSalaries={[]}
            allSalaries={[]}
            comparableCompanies={[]}
            votedIds={new Set()}
            onOpenNewSalary={vi.fn()}
            onVoteSalary={vi.fn()}
          />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getAllByText(/Média externa/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("S/N")).toBeInTheDocument();
    expect(
      screen.getByText(/Referências Salariais Pesquisadas em Portais Públicos/i)
    ).toBeInTheDocument();
  });
});

