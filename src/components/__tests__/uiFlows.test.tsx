import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "../../context/LanguageContext";
import { ThemeProvider } from "../../context/ThemeContext";
import { AuthModal } from "../AuthModal";
import { Header } from "../Header";
import { CompareCompaniesPage } from "../../pages/CompareCompaniesPage";
import { BrazilMapExplorer } from "../BrazilMapExplorer";
import { NewReviewModal } from "../NewReviewModal";
import { Footer } from "../Footer";
import { ContactPage } from "../../pages/ContactPage";
import { CompanyDetailPage } from "../../pages/CompanyDetailPage";
import { ProfilePage } from "../../pages/ProfilePage";
import { SalariesPage } from "../../pages/SalariesPage";
import { InterviewsPage } from "../../pages/InterviewsPage";
import { HomePage } from "../../pages/HomePage";
import { NationalEstablishmentsMap } from "../directory/NationalEstablishmentsMap";
import { ReviewCard } from "../ReviewCard";
import { BrazilVectorSvgMap } from "../BrazilVectorSvgMap";
import { TermsPrivacyModal } from "../TermsPrivacyModal";
import { AdSenseBanner } from "../AdSenseBanner";
import { PrivacyPolicyPage } from "../../pages/PrivacyPolicyPage";
import { TermsOfUsePage } from "../../pages/TermsOfUsePage";
import { AboutPage } from "../../pages/AboutPage";
import { buildContributorIndex } from "../../lib/contributorBadges";
import { buildNationalDirectoryCatalog } from "../../lib/directoryService";
import { INITIAL_COMPANIES, INITIAL_PLATFORM_STATS } from "../../data/initialData";
import type { Company, Review, ReviewReply, SalaryReport, InterviewReport, User } from "../../types";

const mockAuthState: {
  currentUser: User | null;
  signInWithGoogle: ReturnType<typeof vi.fn>;
  signInWithGoogleRedirect: ReturnType<typeof vi.fn>;
  closeAuthModal: ReturnType<typeof vi.fn>;
  openAuthModal: ReturnType<typeof vi.fn>;
  logout: ReturnType<typeof vi.fn>;
  showToast: ReturnType<typeof vi.fn>;
  isAuthModalOpen: boolean;
  isAdmin: boolean;
  getAuthHeaders: ReturnType<typeof vi.fn>;
} = {
  currentUser: null,
  signInWithGoogle: vi.fn().mockResolvedValue({ success: true }),
  signInWithGoogleRedirect: vi.fn().mockResolvedValue({ success: true }),
  closeAuthModal: vi.fn(),
  openAuthModal: vi.fn(),
  logout: vi.fn(),
  showToast: vi.fn(),
  isAuthModalOpen: true,
  isAdmin: false,
  getAuthHeaders: vi.fn(async () => ({})),
};

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

vi.mock("maplibre-gl", () => {
  const mockMapInstance = {
    addControl: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    remove: vi.fn(),
    resize: vi.fn(),
    setMinZoom: vi.fn(),
    cameraForBounds: vi.fn(() => ({ zoom: 3.5 })),
    getZoom: vi.fn(() => 3.5),
    easeTo: vi.fn(),
    project: vi.fn(() => ({ x: 120, y: 120 })),
    addSource: vi.fn(),
    addLayer: vi.fn(),
    getSource: vi.fn(() => null),
    getLayer: vi.fn(() => null),
    setFilter: vi.fn(),
    setPaintProperty: vi.fn(),
    removeLayer: vi.fn(),
    removeSource: vi.fn(),
    setFeatureState: vi.fn(),
    fitBounds: vi.fn(),
    flyTo: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    getCanvas: vi.fn(() => ({ style: {} })),
    queryRenderedFeatures: vi.fn(() => []),
  };
  return {
    default: {
      Map: vi.fn(() => mockMapInstance),
      setWorkerUrl: vi.fn(),
      NavigationControl: vi.fn(),
      Popup: vi.fn(() => ({
        setLngLat: vi.fn().mockReturnThis(),
        setHTML: vi.fn().mockReturnThis(),
        addTo: vi.fn().mockReturnThis(),
        remove: vi.fn(),
      })),
    },
    Map: vi.fn(() => mockMapInstance),
    setWorkerUrl: vi.fn(),
    NavigationControl: vi.fn(),
    Popup: vi.fn(() => ({
      setLngLat: vi.fn().mockReturnThis(),
      setHTML: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
      remove: vi.fn(),
    })),
  };
});

const SAMPLE_COMPANIES: Company[] = [
  {
    id: "comp-sp",
    name: "Alfa Tecnologia",
    slug: "alfa-tecnologia",
    status: "approved",
    state: "SP",
    cityName: "São Paulo",
    cityIbgeId: "3550308",
    segment: "Tecnologia",
    description: "Empresa de tecnologia em São Paulo.",
    verifiedStatus: true,
    overallRating: 4.3,
    ratingsCount: 12,
    recommendationPercentage: 85,
    categoryRatings: {
      salario: 4.5,
      beneficios: 4.2,
      ambiente: 4.4,
      lideranca: 4.1,
      crescimento: 4.0,
      seguranca: 4.5,
      qualidadeVida: 4.2,
    },
    ratingHistory: [{ year: "2026", rating: 4.3 }],
    pros: ["Salário competitivo"],
    cons: ["Ritmo acelerado"],
    consolidatedSummary: "Avaliações positivas.",
  },
  {
    id: "comp-rj",
    name: "Beta Logística",
    slug: "beta-logistica",
    status: "approved",
    state: "RJ",
    cityName: "Rio de Janeiro",
    cityIbgeId: "3304557",
    segment: "Logística",
    description: "Operadora logística no Rio de Janeiro.",
    verifiedStatus: true,
    overallRating: 3.6,
    ratingsCount: 8,
    recommendationPercentage: 65,
    categoryRatings: {
      salario: 3.4,
      beneficios: 3.7,
      ambiente: 3.6,
      lideranca: 3.3,
      crescimento: 3.5,
      seguranca: 3.9,
      qualidadeVida: 3.5,
    },
    ratingHistory: [{ year: "2026", rating: 3.6 }],
    pros: ["Benefícios estáveis"],
    cons: ["Turnos longos"],
    consolidatedSummary: "Avaliações equilibradas.",
  },
];

describe("Core UI & Compliance Flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.currentUser = null;
    mockAuthState.isAuthModalOpen = true;
    global.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/geometry")) {
        return {
          ok: true,
          json: async () => ({ type: "FeatureCollection", features: [] }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          cities: ["São Paulo", "Campinas"],
          cityRecords: [
            { id: "3550308", nome: "São Paulo" },
            { id: "3509502", nome: "Campinas" },
          ],
        }),
      };
    }) as unknown as typeof fetch;
  });

  it("AuthModal starts with LGPD consent unchecked and blocks sign-in until explicitly accepted", async () => {
    render(<AuthModal />);
    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes[0]).not.toBeChecked();
    expect(checkboxes[1]).not.toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: /Continuar com conta Google/i }));
    expect(
      await screen.findByText(/Marque o consentimento dos Termos de Uso e da Política LGPD antes de prosseguir/i)
    ).toBeInTheDocument();
    expect(mockAuthState.signInWithGoogle).not.toHaveBeenCalled();

    fireEvent.click(checkboxes[0]);
    expect(checkboxes[0]).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: /Continuar com conta Google/i }));
    await waitFor(() => expect(mockAuthState.signInWithGoogle).toHaveBeenCalledTimes(1));
  });

  it("Header displays Cadastrar Empresa, Avaliar Empresa, and persistent always-visible search bar", () => {
    const onNewReview = vi.fn();
    const onNewCompany = vi.fn();
    render(
      <ThemeProvider>
        <MemoryRouter>
          <LanguageProvider>
            <Header onOpenNewReview={onNewReview} onOpenNewCompany={onNewCompany} />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByRole("search", { name: /Pesquisar empresas no Empregômetro/i })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: /Buscar grupo, empresa, marca, unidade, cidade ou CNPJ/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Buscar$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cadastrar Empresa/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Avaliar Empresa/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Abrir menu/i }));
    expect(screen.getAllByRole("button", { name: /Cadastrar Empresa/i })).toHaveLength(2);
  });

  it("CompareCompaniesPage segments CLT vs PJ salaries and avoids empty self-comparison when < 2 companies", () => {
    const { rerender } = render(
      <ThemeProvider>
        <MemoryRouter>
          <CompareCompaniesPage
            companies={[SAMPLE_COMPANIES[0]]}
            salaries={[]}
            reviews={[]}
            onSelectCompany={vi.fn()}
            onOpenNewReview={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );
    expect(
      screen.getByText(/São necessárias pelo menos 2 empresas aprovadas/i)
    ).toBeInTheDocument();

    const salaries: SalaryReport[] = [
      {
        id: "s1",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        authorUid: "u1",
        role: "Engenheiro de Software",
        seniority: "Pleno",
        contractType: "CLT",
        workSchedule: "5x2",
        monthlySalary: 9500,
        benefits: ["VR"],
        workModel: "Híbrido",
        city: "São Paulo",
        state: "SP",
        createdAt: "2026-01-01T00:00:00Z",
        userDisplayName: "J***",
        helpfulCount: 1,
        status: "approved",
      },
      {
        id: "s2",
        companyId: "comp-rj",
        companyName: "Beta Logística",
        authorUid: "u2",
        role: "Engenheiro de Software",
        seniority: "Pleno",
        contractType: "PJ",
        workSchedule: "5x2",
        monthlySalary: 12000,
        benefits: [],
        workModel: "Presencial",
        city: "Rio de Janeiro",
        state: "RJ",
        createdAt: "2026-01-01T00:00:00Z",
        userDisplayName: "M***",
        helpfulCount: 1,
        status: "approved",
      },
    ];

    rerender(
      <ThemeProvider>
        <MemoryRouter>
          <CompareCompaniesPage
            companies={SAMPLE_COMPANIES}
            salaries={salaries}
            reviews={[]}
            onSelectCompany={vi.fn()}
            onOpenNewReview={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getAllByText("Engenheiro de Software")).toHaveLength(2);
    expect(screen.getByText("CLT")).toBeInTheDocument();
    expect(screen.getByText("PJ")).toBeInTheDocument();
  });

  it("BrazilMapExplorer starts map-only in Concentração mode without Panorama Nacional or Brasil (27 UFs), supports Regiões 5-region legend, and opens lateral drawer on state click", async () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <BrazilMapExplorer
            companies={SAMPLE_COMPANIES}
            onNavigateToSearch={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );

    // Initially only the map and Concentração legend are rendered (no Panorama Nacional or Brasil (27 UFs))
    expect(screen.queryByText(/Panorama Nacional/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Brasil \(27 UFs\)/i)).not.toBeInTheDocument();

    expect(
      screen.getByRole("group", { name: /Legenda interativa de concentração de empresas/i })
    ).toBeInTheDocument();
    for (const tierLabel of ["0 emp.", "1 emp.", "2–4 emp.", "5–14 emp.", "15+ emp."]) {
      expect(screen.getByRole("button", { name: tierLabel })).toBeInTheDocument();
    }

    // Switching to Regiões shows the 5-region legend and allows toggling regions
    fireEvent.click(screen.getByRole("button", { name: "Regiões" }));
    for (const regionName of ["Norte", "Nordeste", "Centro-Oeste", "Sudeste", "Sul"]) {
      expect(screen.getByRole("button", { name: regionName })).toBeInTheDocument();
    }

    const sudesteBtn = screen.getByRole("button", { name: "Sudeste" });
    fireEvent.click(sudesteBtn);
    expect(sudesteBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Mostrar todas/i }));
    expect(sudesteBtn).toHaveAttribute("aria-pressed", "false");

    // 3D controls are removed; zoom-out starts locked at original Brazil size and only enables after zooming in
    expect(screen.queryByRole("button", { name: /Alternar para visão 2D/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Girar câmera 3D/i })).not.toBeInTheDocument();

    const zoomOutBtn = screen.getByRole("button", { name: /Afastar mapa/i });
    expect(zoomOutBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /Aproximar mapa/i }));
    expect(zoomOutBtn).not.toBeDisabled();

    fireEvent.click(zoomOutBtn);
    expect(zoomOutBtn).toBeDisabled();

    // Clicking São Paulo opens the lateral state panel and allows drilling down to Município -> Empresa
    fireEvent.click(screen.getByRole("button", { name: /Selecionar estado São Paulo \(SP\)/i }));
    await waitFor(() =>
      expect(screen.getByText(/Estado · IBGE 35/i)).toBeInTheDocument()
    );
    expect(screen.getByText(/Região Sudeste · Capital: São Paulo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /São Paulo\s*1/i }));
    await waitFor(() =>
      expect(screen.getByText(/Município Selecionado/i)).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole("button", { name: /Alfa Tecnologia/i }));
    await waitFor(() =>
      expect(screen.getByRole("link", { name: /Abrir página da empresa/i })).toBeInTheDocument()
    );

    // Closing the lateral drawer returns to the full map-only view
    fireEvent.click(screen.getByRole("button", { name: /Fechar painel do estado/i }));
    expect(screen.queryByText(/Estado · IBGE 35/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sudeste" })).toBeInTheDocument();
  });

  it("BrazilMapExplorer renders the real 27-state Brazil map even when there are zero companies", async () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <BrazilMapExplorer companies={[]} onNavigateToSearch={vi.fn()} />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(
      screen.getByRole("img", { name: /Mapa real do Brasil dividido pelos 27 estados e 5 regiões/i })
    ).toBeInTheDocument();
    const bahiaPolygonBtn = screen.getByRole("button", { name: /Selecionar estado Bahia \(BA\)/i });
    expect(bahiaPolygonBtn).toBeInTheDocument();
    fireEvent.click(bahiaPolygonBtn);

    await waitFor(() =>
      expect(screen.getByText(/Estado · IBGE 29/i)).toBeInTheDocument()
    );
    expect(screen.getByText(/Região Nordeste · Capital: Salvador/i)).toBeInTheDocument();
  });

  it("NewReviewModal blocks unauthenticated users and enforces the 365-day single-review lock", async () => {
    const { rerender } = render(
      <NewReviewModal
        isOpen
        onClose={vi.fn()}
        companies={SAMPLE_COMPANIES}
      />
    );

    expect(screen.getByText(/Autenticação necessária para publicar/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Entrar com Google/i }));
    expect(mockAuthState.openAuthModal).toHaveBeenCalledTimes(1);

    mockAuthState.currentUser = {
      id: "usr-99",
      realName: "Ana Paula",
      internalEmail: "ana@example.com",
      role: "user",
      reputationPoints: 0,
      reputationTier: "Bronze",
      reviewsCount: 1,
      helpfulVotesReceived: 0,
      isSuspended: false,
      createdAt: "2026-01-01T00:00:00Z",
      isEmailVerified: true,
      lgpdConsentVersion: "v2026.3",
      lgpdConsentDate: "2026-01-01T00:00:00Z",
      granularConsents: {
        essential: true,
        analytics: false,
        benchmarkSharing: false,
        marketing: false,
      },
    };

    const existingReviews: Review[] = [
      {
        id: "rev-existing",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        userId: "usr-99",
        userRole: "Analista",
        department: "Tecnologia / TI",
        employeeStatus: "current",
        contractType: "CLT",
        workSchedule: "5x2",
        workShift: "Diurno / Comercial",
        workYears: "1 a 2 anos",
        experienceYear: 2026,
        generalRating: 4,
        categoryRatings: {
          salario: 4,
          beneficios: 4,
          ambiente: 4,
          lideranca: 4,
          crescimento: 4,
          seguranca: 4,
        },
        title: "Experiência recente",
        pros: "Equipe organizada, transparente e pagamento em dia todos os meses.",
        cons: "Demanda alta em fechamentos trimestrais sem compensação rápida.",
        helpfulCount: 0,
        unhelpfulCount: 0,
        reportsCount: 0,
        status: "approved",
        createdAt: new Date().toISOString(),
        userDisplayName: "A*** P***",
      },
    ];

    rerender(
      <NewReviewModal
        isOpen
        onClose={vi.fn()}
        companies={SAMPLE_COMPANIES}
        existingReviews={existingReviews}
        preselectedCompanyId="comp-sp"
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: /Formulário Tradicional/i }));

    fireEvent.change(screen.getByPlaceholderText(/Ex: Analista Financeiro/i), {
      target: { value: "Analista Pleno" },
    });
    fireEvent.change(screen.getByLabelText(/Setor \/ Área/i), {
      target: { value: "Tecnologia / TI" },
    });
    fireEvent.change(screen.getByLabelText(/Turno de Trabalho/i), {
      target: { value: "Diurno / Comercial" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Ex: Bons benefícios e pagamento em dia/i), {
      target: { value: "Bom ambiente colaborativo" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Descreva benefícios, clima entre colegas/i), {
      target: { value: "Ótima equipe de trabalho, benefícios completos e boa comunicação." },
    });
    fireEvent.change(screen.getByPlaceholderText(/Desafios de jornada, metas ou processos/i), {
      target: { value: "Processos de promoção poderiam ter metas semestrais bem claras." },
    });

    fireEvent.click(screen.getByRole("button", { name: /Enviar para Moderação/i }));
    expect(
      await screen.findByText(/Você já enviou uma avaliação para esta empresa nos últimos 12 meses/i)
    ).toBeInTheDocument();
  });

  it("Footer and ContactPage display direct institutional channel notice without example emails or DPO/Remoção Legal portals", () => {
    render(
      <MemoryRouter>
        <LanguageProvider>
          <ContactPage />
          <Footer onOpenLegalModal={vi.fn()} />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getAllByText("Canal institucional direto na plataforma").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/dpo@empregometro\.com\.br/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/contato@empregometro\.com\.br/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Canal de DPO/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Remoção Legal/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Notificação Jurídica/i)).not.toBeInTheDocument();
  });

  it("CompanyDetailPage renders 6-pillar benchmark, interactive star filter, and status/sentiment filters", () => {
    const sampleReviews: Review[] = [
      {
        id: "r-pos",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        userId: "u1",
        userRole: "Dev Pleno",
        department: "Tecnologia / TI",
        employeeStatus: "current",
        contractType: "CLT",
        workSchedule: "5x2",
        workShift: "Flexível",
        workYears: "1 a 2 anos",
        experienceYear: 2026,
        generalRating: 5,
        categoryRatings: {
          salario: 5,
          beneficios: 5,
          ambiente: 5,
          lideranca: 4,
          crescimento: 5,
          seguranca: 5,
        },
        title: "Excelente estrutura técnica",
        pros: "Bons salários e autonomia no time de engenharia.",
        cons: "Sprints intensas em lançamentos.",
        helpfulCount: 10,
        unhelpfulCount: 0,
        reportsCount: 0,
        status: "approved",
        createdAt: "2026-03-01T00:00:00Z",
        userDisplayName: "L*** S***",
      },
      {
        id: "r-crit",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        userId: "u2",
        userRole: "Analista de Suporte",
        department: "Atendimento & Suporte",
        employeeStatus: "former",
        contractType: "CLT",
        workSchedule: "6x1",
        workShift: "2º Turno (Tarde)",
        workYears: "< 1 ano",
        experienceYear: 2025,
        generalRating: 2,
        categoryRatings: {
          salario: 2,
          beneficios: 3,
          ambiente: 2,
          lideranca: 1,
          crescimento: 2,
          seguranca: 3,
        },
        title: "Cobrança excessiva no suporte",
        pros: "Vale-alimentação em dia.",
        cons: "Meta irreal e pouca escuta da supervisão.",
        helpfulCount: 4,
        unhelpfulCount: 1,
        reportsCount: 0,
        status: "approved",
        createdAt: "2025-11-01T00:00:00Z",
        userDisplayName: "R*** M***",
      },
    ];

    render(
      <ThemeProvider>
        <MemoryRouter>
          <LanguageProvider>
            <CompanyDetailPage
              company={SAMPLE_COMPANIES[0]}
              reviews={sampleReviews}
              salaries={[] as SalaryReport[]}
              interviews={[] as InterviewReport[]}
              onBack={vi.fn()}
              onOpenNewReviewForCompany={vi.fn()}
              onOpenReportModal={vi.fn()}
              onRefreshData={vi.fn()}
            />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText(/Raio-X das 6 Dimensões de Trabalho/i)).toBeInTheDocument();
    expect(screen.getByText("Excelente estrutura técnica")).toBeInTheDocument();
    expect(screen.getByText("Cobrança excessiva no suporte")).toBeInTheDocument();

    // Click interactive 2-star filter bar
    fireEvent.click(screen.getByRole("button", { name: /2 ★/i }));
    expect(screen.queryByText("Excelente estrutura técnica")).not.toBeInTheDocument();
    expect(screen.getByText("Cobrança excessiva no suporte")).toBeInTheDocument();

    // Clear star filter and filter by Atuais
    fireEvent.click(screen.getByRole("button", { name: /Limpar \(2★\)/i }));
    expect(screen.getByText("Excelente estrutura técnica")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Atuais" }));
    expect(screen.getByText("Excelente estrutura técnica")).toBeInTheDocument();
    expect(screen.queryByText("Cobrança excessiva no suporte")).not.toBeInTheDocument();
  });

  it("NewReviewModal supports 0-star rating, shift selection, Prefiro não opinar opt-out, and free comment", async () => {
    mockAuthState.currentUser = {
      id: "usr-200",
      realName: "Carlos Silva",
      internalEmail: "carlos@example.com",
      role: "user",
      reputationPoints: 10,
      reputationTier: "Bronze",
      reviewsCount: 0,
      helpfulVotesReceived: 0,
      isSuspended: false,
      createdAt: "2026-01-01T00:00:00Z",
      isEmailVerified: true,
      lgpdConsentVersion: "v2026.3",
      lgpdConsentDate: "2026-01-01T00:00:00Z",
      granularConsents: {
        essential: true,
        analytics: false,
        benchmarkSharing: false,
        marketing: false,
      },
    };

    global.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/content-check")) {
        return {
          ok: true,
          json: async () => ({ approved: false, reason: "Mock moderation check reached" }),
        };
      }
      return { ok: true, json: async () => ({ cities: [] }) };
    }) as unknown as typeof fetch;

    render(
      <NewReviewModal
        isOpen
        onClose={vi.fn()}
        companies={SAMPLE_COMPANIES}
        preselectedCompanyId="comp-sp"
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: /Formulário Tradicional/i }));

    // Escala must not be displayed in the review form
    expect(screen.queryByText(/^Escala/i)).not.toBeInTheDocument();

    // Select 0 rating and Ex-trabalhador
    fireEvent.click(screen.getByRole("button", { name: /^Nota 0$/i }));
    expect(screen.getByText("0.0")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ex-trabalhador/i }));

    fireEvent.change(screen.getByPlaceholderText(/Ex: Analista Financeiro/i), {
      target: { value: "Operador de Logística" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Ex: Bons benefícios e pagamento em dia/i), {
      target: { value: "Turno noturno sem suporte" },
    });

    // Opt out of pros and cons instead of typing 25 chars
    fireEvent.click(screen.getByLabelText(/Não há pontos positivos \/ Prefiro não opinar/i));
    fireEvent.click(screen.getByLabelText(/Não há pontos negativos \/ Prefiro não opinar/i));
    fireEvent.change(screen.getByPlaceholderText(/Espaço aberto: conte sua rotina/i), {
      target: { value: "Relato livre complementar sobre o 3º turno." },
    });

    // Attempting to submit without mandatory Setor / Área and Turno de Trabalho blocks submission
    fireEvent.submit(
      screen.getByRole("button", { name: /Enviar para Moderação/i }).closest("form")!
    );
    expect(
      await screen.findByText(/Preencha o cargo, o setor \(mín\. 2 caracteres\), o turno de trabalho/i)
    ).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalledWith(
      expect.stringContaining("/api/content-check"),
      expect.anything()
    );

    // Fill mandatory department and shift, then proceed to moderation check
    fireEvent.change(screen.getByLabelText(/Setor \/ Área/i), {
      target: { value: "Logística & Almoxarifado" },
    });
    fireEvent.change(screen.getByLabelText(/Turno de Trabalho/i), {
      target: { value: "3º Turno (Noite)" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Enviar para Moderação/i }));
    expect(await screen.findByText(/Mock moderation check reached/i)).toBeInTheDocument();
  });

  it("ReviewCard omits Share button, highlights role/department/status/shift without Escala, displays edit history diff modal and community replies", () => {
    const editedReview: Review = {
      id: "rev-edit-1",
      companyId: "comp-sp",
      companyName: "Alfa Tecnologia",
      userId: "usr-author",
      userRole: "Operador de Produção",
      department: "Produção / Operações",
      employeeStatus: "former",
      contractType: "CLT",
      workSchedule: "6x1",
      workShift: "3º Turno (Noite)",
      workYears: "1 a 2 anos",
      experienceYear: 2026,
      generalRating: 0,
      categoryRatings: {
        salario: 1,
        beneficios: 2,
        ambiente: 0,
        lideranca: 0,
        crescimento: 1,
        seguranca: 2,
      },
      title: "Experiência revisada no terceiro turno",
      pros: "Prefiro não opinar",
      cons: "Pressão elevada no fechamento do turno da madrugada.",
      prosOptOut: true,
      consOptOut: false,
      freeComment: "A equipe operacional tenta ajudar, mas falta planejamento.",
      isEdited: true,
      editedAt: "2026-04-01T10:00:00Z",
      editHistory: [
        {
          editedAt: "2026-04-01T10:00:00Z",
          changes: [
            {
              field: "generalRating",
              label: "Nota Geral",
              before: "2 / 5",
              after: "0 / 5",
            },
          ],
        },
      ],
      helpfulCount: 3,
      unhelpfulCount: 0,
      reportsCount: 0,
      status: "approved",
      createdAt: "2026-03-10T10:00:00Z",
      userDisplayName: "M*** R***",
    };

    const replies: ReviewReply[] = [
      {
        id: "rpl-1",
        reviewId: "rev-edit-1",
        companyId: "comp-sp",
        authorUid: "usr-other",
        userDisplayName: "J*** P***",
        userRole: "Técnico de Manutenção",
        employeeStatus: "current",
        content: "Confirmo o que foi relatado no 3º turno.",
        status: "approved",
        createdAt: "2026-04-02T12:00:00Z",
      },
    ];

    render(
      <MemoryRouter>
        <LanguageProvider>
          <ReviewCard
            review={editedReview}
            replies={replies}
            onOpenReportModal={vi.fn()}
          />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.queryByRole("button", { name: /Compartilhar/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Escala\s+6x1/i)).not.toBeInTheDocument();
    expect(screen.getByText("Operador de Produção")).toBeInTheDocument();
    expect(screen.getByText("Produção / Operações")).toBeInTheDocument();
    expect(screen.getByText("3º Turno (Noite)")).toBeInTheDocument();
    expect(screen.getByText("Prefiro não opinar")).toBeInTheDocument();
    expect(screen.getByText(/A equipe operacional tenta ajudar/i)).toBeInTheDocument();
    expect(screen.getByText(/Avaliação editada/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Ver alterações/i }));
    expect(screen.getByText(/Histórico de Alterações da Avaliação/i)).toBeInTheDocument();
    expect(screen.getByText("2 / 5")).toBeInTheDocument();
    expect(screen.getByText("0 / 5")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Fechar histórico de alterações/i }));

    expect(screen.getByText(/Discussão nos comentários \(1\)/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Ver discussão/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Responder \(1\)/i }));
    expect(screen.getByText(/Confirmo o que foi relatado no 3º turno/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Responder comentário/i })).toBeInTheDocument();
  });

  it("CompanyDetailPage supports filtering 0-star reviews and active comment discussions", () => {
    const zeroReview: Review = {
      id: "r-zero",
      companyId: "comp-sp",
      companyName: "Alfa Tecnologia",
      userId: "u-zero",
      userRole: "Auxiliar",
      department: "Produção / Operações",
      employeeStatus: "former",
      contractType: "CLT",
      workSchedule: "6x1",
      workShift: "3º Turno (Noite)",
      workYears: "< 1 ano",
      experienceYear: 2026,
      generalRating: 0,
      categoryRatings: {
        salario: 0,
        beneficios: 0,
        ambiente: 0,
        lideranca: 0,
        crescimento: 0,
        seguranca: 0,
      },
      title: "Nota zero atribuída",
      pros: "Prefiro não opinar",
      cons: "Condições críticas relatadas.",
      prosOptOut: true,
      helpfulCount: 1,
      unhelpfulCount: 0,
      reportsCount: 0,
      status: "approved",
      createdAt: "2026-04-01T00:00:00Z",
      userDisplayName: "T*** B***",
    };

    const secondReview: Review = {
      ...zeroReview,
      id: "r-discussed",
      generalRating: 4,
      title: "Avaliação com debate ativo",
      pros: "Benefícios consistentes e liderança próxima na unidade.",
      prosOptOut: false,
    };

    const repliesMap = new Map<string, ReviewReply[]>([
      [
        "r-discussed",
        [
          {
            id: "rpl-ui-1",
            reviewId: "r-discussed",
            companyId: "comp-sp",
            authorUid: "u-2",
            userDisplayName: "M******",
            userRole: "Analista",
            employeeStatus: "current",
            content: "Concordo com os pontos levantados sobre o setor.",
            status: "approved",
            createdAt: "2026-04-02T10:00:00Z",
          },
        ],
      ],
    ]);

    render(
      <ThemeProvider>
        <MemoryRouter>
          <LanguageProvider>
            <CompanyDetailPage
              company={SAMPLE_COMPANIES[0]}
              reviews={[zeroReview, secondReview]}
              repliesByReviewId={repliesMap}
              salaries={[] as SalaryReport[]}
              interviews={[] as InterviewReport[]}
              onBack={vi.fn()}
              onOpenNewReviewForCompany={vi.fn()}
              onOpenReportModal={vi.fn()}
              onRefreshData={vi.fn()}
            />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    const discussionFilterBtn = screen.getByRole("button", { name: /Com discussão \(1\)/i });
    expect(discussionFilterBtn).toBeInTheDocument();
    fireEvent.click(discussionFilterBtn);
    expect(screen.getByText("Avaliação com debate ativo")).toBeInTheDocument();
    expect(screen.queryByText("Nota zero atribuída")).not.toBeInTheDocument();

    fireEvent.click(discussionFilterBtn);
    const zeroBtn = screen.getByRole("button", { name: /0 ★/i });
    expect(zeroBtn).toBeInTheDocument();
    fireEvent.click(zeroBtn);
    expect(screen.getByText("Nota zero atribuída")).toBeInTheDocument();
  });

  it("BrazilMapExplorer supports thematic layer switching (Nota Média / Concentração), global search jump, state companies tab, and breadcrumb navigation", async () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <BrazilMapExplorer
            companies={SAMPLE_COMPANIES}
            onNavigateToSearch={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );

    // Switch thematic layers and verify respective interactive legends appear
    fireEvent.click(screen.getByRole("button", { name: "Nota Média" }));
    expect(screen.getByRole("group", { name: /Legenda interativa de nota média/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Concentração" }));
    expect(screen.getByRole("group", { name: /Legenda interativa de concentração de empresas/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Regiões" }));
    expect(screen.getByRole("group", { name: /Legenda interativa das 5 regiões do Brasil/i })).toBeInTheDocument();

    // Global map search jumps straight to Level 4 (Company drawer)
    const searchInput = screen.getByRole("searchbox", { name: /Buscar cidade, estado ou empresa no mapa/i });
    fireEvent.change(searchInput, { target: { value: "Alfa" } });
    fireEvent.click(await screen.findByRole("button", { name: /Alfa Tecnologia/i }));

    await waitFor(() =>
      expect(screen.getByRole("link", { name: /Abrir página da empresa/i })).toBeInTheDocument()
    );

    // Click breadcrumb back to State level and test "Empresas em SP" tab
    const breadcrumbNav = screen.getByRole("navigation", { name: /Caminho territorial no mapa/i });
    const spBreadcrumb = Array.from(breadcrumbNav.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("São Paulo")
    );
    expect(spBreadcrumb).toBeDefined();
    fireEvent.click(spBreadcrumb!);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Empresas em SP \(1\)/i })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole("button", { name: /Empresas em SP \(1\)/i }));
    expect(screen.getByRole("button", { name: /Alfa Tecnologia/i })).toBeInTheDocument();
  });

  it("CompanyDetailPage supports inline radar comparison, dimension focus, faceted keyword/topic/sector filters, salary stats, and interview funnel", () => {
    const richReviews: Review[] = [
      {
        id: "r-plr",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        userId: "u1",
        userRole: "Engenheiro de Software",
        department: "Tecnologia / TI",
        employeeStatus: "current",
        contractType: "CLT",
        workSchedule: "5x2",
        workShift: "Diurno / Comercial",
        workYears: "3 a 5 anos",
        experienceYear: 2026,
        generalRating: 5,
        categoryRatings: {
          salario: 5,
          beneficios: 5,
          ambiente: 4,
          lideranca: 4,
          crescimento: 5,
          seguranca: 5,
        },
        title: "PLR forte e fretado pontual",
        pros: "Bônus e PLR acima da média além de fretado e refeitório excelente.",
        cons: "Demanda alta em fechamento trimestral.",
        helpfulCount: 8,
        unhelpfulCount: 0,
        reportsCount: 0,
        status: "approved",
        createdAt: "2026-03-01T00:00:00Z",
        userDisplayName: "A*** C***",
      },
      {
        id: "r-meta",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        userId: "u2",
        userRole: "Analista de Operações",
        department: "Logística & Almoxarifado",
        employeeStatus: "former",
        contractType: "CLT",
        workSchedule: "6x1",
        workShift: "3º Turno (Noite)",
        workYears: "1 a 2 anos",
        experienceYear: 2025,
        generalRating: 2,
        categoryRatings: {
          salario: 2,
          beneficios: 3,
          ambiente: 2,
          lideranca: 1,
          crescimento: 2,
          seguranca: 3,
        },
        title: "Pressão no turno da madrugada",
        pros: "Pagamento sem atraso.",
        cons: "Metas intensas e liderança distante no terceiro turno.",
        helpfulCount: 3,
        unhelpfulCount: 0,
        reportsCount: 0,
        status: "approved",
        createdAt: "2025-10-01T00:00:00Z",
        userDisplayName: "J*** F***",
      },
    ];

    const sampleSalaries: SalaryReport[] = [
      {
        id: "sal-1",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        authorUid: "u1",
        role: "Engenheiro de Software",
        seniority: "Pleno",
        contractType: "CLT",
        workSchedule: "5x2",
        monthlySalary: 9000,
        yearlyBonus: 18000,
        benefits: ["Plano de Saúde", "VR"],
        workModel: "Híbrido",
        city: "São Paulo",
        state: "SP",
        createdAt: "2026-01-15T00:00:00Z",
        userDisplayName: "A*** C***",
        helpfulCount: 4,
        status: "approved",
      },
      {
        id: "sal-2",
        companyId: "comp-rj",
        companyName: "Beta Logística",
        authorUid: "u9",
        role: "Analista Logístico",
        seniority: "Pleno",
        contractType: "CLT",
        workSchedule: "5x2",
        monthlySalary: 6000,
        benefits: ["VR"],
        workModel: "Presencial",
        city: "Rio de Janeiro",
        state: "RJ",
        createdAt: "2026-01-15T00:00:00Z",
        userDisplayName: "B*** M***",
        helpfulCount: 2,
        status: "approved",
      },
    ];

    const sampleInterviews: InterviewReport[] = [
      {
        id: "int-1",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        authorUid: "u1",
        role: "Engenheiro de Software",
        experience: "Positiva",
        difficulty: "Médio",
        gotOffer: "Recebeu e aceitou",
        durationWeeks: 2,
        stages: ["Triagem RH", "Teste Técnico", "Painel Técnico"],
        questionsAsked: ["Como estruturar testes de integração?"],
        advice: "Revise arquitetura limpa.",
        createdAt: "2026-02-01T00:00:00Z",
        userDisplayName: "A*** C***",
        helpfulCount: 5,
        status: "approved",
      },
    ];

    render(
      <ThemeProvider>
        <MemoryRouter>
          <LanguageProvider>
            <CompanyDetailPage
              company={SAMPLE_COMPANIES[0]}
              allCompanies={SAMPLE_COMPANIES}
              reviews={richReviews}
              salaries={sampleSalaries.filter((s) => s.companyId === "comp-sp")}
              allSalaries={sampleSalaries}
              interviews={sampleInterviews}
              onBack={vi.fn()}
              onSelectCompany={vi.fn()}
              onOpenNewReviewForCompany={vi.fn()}
              onOpenReportModal={vi.fn()}
              onRefreshData={vi.fn()}
            />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    // Inline Radar Comparison
    const compareSelect = screen.getByRole("combobox", { name: /Comparar no gráfico com outra empresa/i });
    fireEvent.change(compareSelect, { target: { value: "comp-rj" } });
    expect(screen.getByText("+1.1")).toBeInTheDocument();

    // Dynamic topic chip filter & keyword search
    const searchBox = screen.getByRole("searchbox", { name: /Buscar nos depoimentos da empresa/i });
    fireEvent.change(searchBox, { target: { value: "fretado" } });
    expect(screen.getAllByText((_, node) => node?.tagName === "MARK" && /fretado/i.test(node.textContent || "")).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Pressão no turno da madrugada")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Limpar termo buscado/i }));
    expect(screen.getByText("Pressão no turno da madrugada")).toBeInTheDocument();

    // Sector filter dropdown
    fireEvent.change(screen.getByRole("combobox", { name: /Filtrar por setor/i }), {
      target: { value: "Logística & Almoxarifado" },
    });
    expect(screen.queryByText("PLR forte e fretado pontual")).not.toBeInTheDocument();
    expect(screen.getByText("Pressão no turno da madrugada")).toBeInTheDocument();

    // Salaries tab: min/median/max & inline company comparison
    fireEvent.click(screen.getByRole("button", { name: /Salários \(1\)/i }));
    expect(screen.getByText(/Mínimo Reportado/i)).toBeInTheDocument();
    expect(screen.getByText(/Mediana Salarial/i)).toBeInTheDocument();
    const salaryCompare = screen.getByRole("combobox", { name: /Comparar média salarial com outra empresa/i });
    fireEvent.change(salaryCompare, { target: { value: "comp-rj" } });
    expect(screen.getByText(/Beta Logística: mediana/i)).toBeInTheDocument();
    expect(screen.getByText(/diferença na mediana/i)).toBeInTheDocument();

    // Interviews tab: frequent stages funnel & difficulty filter
    fireEvent.click(screen.getByRole("button", { name: /Entrevistas \(1\)/i }));
    expect(screen.getByText(/Etapas Mais Frequentes no Processo/i)).toBeInTheDocument();
    expect(screen.getByText("Triagem RH")).toBeInTheDocument();
  });

  it("ReviewCard, CompanyDetailPage SentimentThermometer, and ProfilePage surface Top Avaliador badges and sentiment filtering", () => {
    const topUser: User = {
      id: "usr-top-ui",
      realName: "Fernanda Costa",
      internalEmail: "fernanda@example.com",
      role: "user",
      reputationPoints: 340,
      reputationTier: "Ouro",
      reviewsCount: 3,
      helpfulVotesReceived: 32,
      isSuspended: false,
      createdAt: "2026-01-01T00:00:00Z",
      isEmailVerified: true,
      lgpdConsentVersion: "v2026.3",
      lgpdConsentDate: "2026-01-01T00:00:00Z",
      granularConsents: {
        essential: true,
        analytics: false,
        benchmarkSharing: false,
        marketing: false,
      },
    };

    const topReview: Review = {
      id: "r-top-ui",
      companyId: "comp-sp",
      companyName: "Alfa Tecnologia",
      userId: "usr-top-ui",
      userRole: "Tech Lead",
      department: "Tecnologia / TI",
      employeeStatus: "current",
      contractType: "CLT",
      workSchedule: "5x2",
      workShift: "Flexível",
      workYears: "3 a 5 anos",
      experienceYear: 2026,
      generalRating: 5,
      categoryRatings: {
        salario: 5,
        beneficios: 5,
        ambiente: 5,
        lideranca: 5,
        crescimento: 5,
        seguranca: 5,
      },
      title: "Excelente ambiente saudável e transparente",
      pros: "Ótima gestão, autonomia e respeito no dia a dia.",
      cons: "Demanda alta em entregas trimestrais.",
      helpfulCount: 30,
      unhelpfulCount: 0,
      reportsCount: 0,
      status: "approved",
      createdAt: "2026-04-01T00:00:00Z",
      userDisplayName: "F*** C***",
    };

    const criticalReview: Review = {
      ...topReview,
      id: "r-neg-ui",
      userId: "usr-low-ui",
      userDisplayName: "M*** S***",
      generalRating: 1,
      title: "Ambiente tóxico e pressão excessiva",
      pros: "Pagamento em dia.",
      cons: "Assédio, sobrecarga e desorganização na gestão.",
      helpfulCount: 1,
    };

    const topReply: ReviewReply = {
      id: "rpl-top-ui",
      reviewId: "r-neg-ui",
      companyId: "comp-sp",
      authorUid: "usr-top-ui",
      userDisplayName: "F*** C***",
      userRole: "Tech Lead",
      employeeStatus: "current",
      content: "O time de engenharia tem trabalhado para melhorar esse fluxo.",
      status: "approved",
      createdAt: "2026-04-03T10:00:00Z",
    };

    const contributorIndex = buildContributorIndex({
      reviews: [topReview, criticalReview],
      replies: [topReply],
      currentUser: topUser,
    });

    const repliesMap = new Map<string, ReviewReply[]>([["r-neg-ui", [topReply]]]);

    const { rerender } = render(
      <MemoryRouter>
        <LanguageProvider>
          <ReviewCard
            review={criticalReview}
            replies={[topReply]}
            authorStats={contributorIndex.getForReview(criticalReview)}
            getReplyStats={(rpl) => contributorIndex.getForReply(rpl)}
            onOpenReportModal={vi.fn()}
          />
        </LanguageProvider>
      </MemoryRouter>
    );

    // Reply author has Top Avaliador badge even when original reviewer does not
    fireEvent.click(screen.getByRole("button", { name: /Responder \(1\)/i }));
    expect(screen.getAllByText("Top Avaliador").length).toBe(1);

    rerender(
      <ThemeProvider>
        <MemoryRouter>
          <LanguageProvider>
            <CompanyDetailPage
              company={SAMPLE_COMPANIES[0]}
              reviews={[topReview, criticalReview]}
              repliesByReviewId={repliesMap}
              contributorIndex={contributorIndex}
              salaries={[] as SalaryReport[]}
              interviews={[] as InterviewReport[]}
              onBack={vi.fn()}
              onOpenNewReviewForCompany={vi.fn()}
              onOpenReportModal={vi.fn()}
              onRefreshData={vi.fn()}
            />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    // Sentiment Thermometer is rendered and clickable polarity filter works
    expect(screen.getByText(/Termômetro de Sentimento/i)).toBeInTheDocument();
    expect(screen.getByText(/Excelente ambiente saudável e transparente/i)).toBeInTheDocument();
    expect(screen.getByText(/Ambiente tóxico e pressão excessiva/i)).toBeInTheDocument();

    const posFilterBtn = screen.getByRole("button", { name: /50%.*Positivo/i });
    fireEvent.click(posFilterBtn);
    expect(screen.getByText(/Excelente ambiente saudável e transparente/i)).toBeInTheDocument();
    expect(screen.queryByText(/Ambiente tóxico e pressão excessiva/i)).not.toBeInTheDocument();

    // Clear sentiment filter
    fireEvent.click(posFilterBtn);

    // ProfilePage renders contributor tier & Badges catalog
    mockAuthState.currentUser = topUser;
    rerender(
      <MemoryRouter>
        <LanguageProvider>
          <ProfilePage
            reviews={[topReview]}
            repliesByReviewId={repliesMap}
            contributorIndex={contributorIndex}
            salaries={[] as SalaryReport[]}
            interviews={[] as InterviewReport[]}
            companySlugMap={new Map([["comp-sp", "alfa-tecnologia"]])}
            onOpenReportModal={vi.fn()}
            onRefreshData={vi.fn()}
          />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Nível de Contribuição & Badges/i)).toBeInTheDocument();
    expect(screen.getAllByText("Top Avaliador").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Embaixador da Comunidade")).toBeInTheDocument();
  });

  it("BrazilMapExplorer displays simplified hover tooltips with only full state/city name and company count", async () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <BrazilMapExplorer
            companies={SAMPLE_COMPANIES}
            onNavigateToSearch={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );

    const spBtn = screen.getByRole("button", { name: /Selecionar estado São Paulo \(SP\)/i });
    fireEvent.mouseEnter(spBtn, { clientX: 250, clientY: 250 });

    const tip = await screen.findByTestId("map-hover-tooltip");
    expect(tip).toHaveTextContent("São Paulo");
    expect(tip).toHaveTextContent("1 empresa cadastrada");
    expect(tip).not.toHaveTextContent(/Região Sudeste/i);
    expect(tip).not.toHaveTextContent(/avaliação/i);
    expect(tip).not.toHaveTextContent(/\(SP\)/i);

    const baBtn = screen.getByRole("button", { name: /Selecionar estado Bahia \(BA\)/i });
    fireEvent.mouseEnter(baBtn, { clientX: 300, clientY: 180 });
    expect(tip).toHaveTextContent("Bahia");
    expect(tip).toHaveTextContent("0 empresas cadastradas");

    fireEvent.mouseLeave(baBtn);
    expect(screen.queryByTestId("map-hover-tooltip")).not.toBeInTheDocument();

    // Verify municipality hover when a state is selected and cities are displayed
    render(
      <ThemeProvider>
        <BrazilVectorSvgMap
          statesGeoJson={{
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: {
                  type: "Polygon",
                  coordinates: [[[-50, -27], [-48, -27], [-48, -26], [-50, -26], [-50, -27]]],
                },
                properties: { uf: "SC", stateName: "Santa Catarina", region: "Sul", companiesCount: 3, approvedReviewsCount: 30, avgRating: 3.1 },
              },
            ],
          }}
          municipalGeoJson={{
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                geometry: {
                  type: "Polygon",
                  coordinates: [[[-49.1, -26.4], [-48.7, -26.4], [-48.7, -26.2], [-49.1, -26.2], [-49.1, -26.4]]],
                },
                properties: {
                  codarea: "4209102",
                  cityName: "Joinville",
                  uf: "SC",
                  cityKey: "SC::joinville",
                  companiesCount: 3,
                  approvedReviewsCount: 30,
                  avgRating: 3.1,
                },
              },
            ],
          }}
          selectedUf="SC"
          onSelectUf={vi.fn()}
          onSelectCity={vi.fn()}
          onBackgroundClick={vi.fn()}
        />
      </ThemeProvider>
    );

    const joinvillePath = screen.getByRole("button", { name: /Selecionar município Joinville/i });
    fireEvent.mouseEnter(joinvillePath, { clientX: 220, clientY: 200 });
    const cityTip = await screen.findByTestId("map-hover-tooltip");
    expect(cityTip).toHaveTextContent("Joinville");
    expect(cityTip).toHaveTextContent("3 empresas cadastradas");
    expect(cityTip).not.toHaveTextContent(/\(SC\)/i);
    expect(cityTip).not.toHaveTextContent(/Nota/i);
  });

  it("Header instant autocomplete surfaces matching companies by name or CNPJ and Footer links to /entrevistas", () => {
    const companiesWithCnpj: Company[] = [
      { ...SAMPLE_COMPANIES[0], cnpj: "12.345.678/0001-99" },
      SAMPLE_COMPANIES[1],
    ];
    render(
      <ThemeProvider>
        <MemoryRouter>
          <LanguageProvider>
            <Header
              companies={companiesWithCnpj}
              onOpenNewReview={vi.fn()}
              onOpenNewCompany={vi.fn()}
            />
            <Footer onOpenLegalModal={vi.fn()} />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    const searchInput = screen.getByRole("searchbox", { name: /Buscar grupo, empresa, marca, unidade, cidade ou CNPJ/i });
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Alfa" } });

    expect(screen.getByRole("listbox", { name: /Resultados categorizados/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Alfa Tecnologia/i })).toBeInTheDocument();

    const interviewsLink = screen.getByRole("link", { name: /Entrevistas e Processos Seletivos/i });
    expect(interviewsLink).toHaveAttribute("href", "/entrevistas");
    expect(screen.getByText("Canal institucional direto na plataforma")).toBeInTheDocument();
  });

  it("SalariesPage defaults to community salaries with statistical summary, supports removable filter chips, and switches to calculator tab", () => {
    const sampleSalaries: SalaryReport[] = [
      {
        id: "sal-1",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        authorUid: "u1",
        role: "Desenvolvedor Backend",
        seniority: "Pleno",
        contractType: "CLT",
        workSchedule: "5x2",
        monthlySalary: 8000,
        benefits: ["VR", "Plano de Saúde"],
        workModel: "Híbrido",
        city: "São Paulo",
        state: "SP",
        createdAt: "2026-02-01T00:00:00Z",
        userDisplayName: "J***",
        helpfulCount: 4,
        status: "approved",
      },
      {
        id: "sal-2",
        companyId: "comp-rj",
        companyName: "Beta Logística",
        authorUid: "u2",
        role: "Analista de Logística",
        seniority: "Sênior",
        contractType: "CLT",
        workSchedule: "5x2",
        monthlySalary: 12000,
        benefits: ["VT"],
        workModel: "Presencial",
        city: "Rio de Janeiro",
        state: "RJ",
        createdAt: "2026-02-02T00:00:00Z",
        userDisplayName: "A***",
        helpfulCount: 2,
        status: "approved",
      },
    ];

    render(
      <MemoryRouter>
        <SalariesPage
          companies={SAMPLE_COMPANIES}
          salaries={sampleSalaries}
          onSelectCompany={vi.fn()}
          onOpenNewSalaryModal={vi.fn()}
          onRefreshData={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/Mediana de Mercado/i)).toBeInTheDocument();
    expect(screen.getAllByText(/R\$ 10\.000/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Desenvolvedor Backend")).toBeInTheDocument();
    expect(screen.getByText("Analista de Logística")).toBeInTheDocument();

    const stateSelect = screen.getByLabelText(/Filtrar salários por estado/i);
    fireEvent.change(stateSelect, { target: { value: "SP" } });

    expect(screen.getByText("UF: SP")).toBeInTheDocument();
    expect(screen.getByText("Desenvolvedor Backend")).toBeInTheDocument();
    expect(screen.queryByText("Analista de Logística")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /UF: SP/i }));
    expect(screen.getByText("Analista de Logística")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Calculadora CLT vs PJ 2026/i }));
    expect(screen.getByText(/Calculadora de Salário Líquido \(CLT vs PJ/i)).toBeInTheDocument();
  });

  it("CompareCompaniesPage displays strictly 6 canonical pillars and side-by-side sentiment comparison", () => {
    const reviews: Review[] = [
      {
        id: "r-cmp-1",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        userId: "u1",
        userDisplayName: "J***",
        employeeStatus: "current",
        userRole: "Dev",
        department: "Tecnologia",
        workSchedule: "5x2",
        workShift: "Diurno / Comercial",
        workYears: "1 a 2 anos",
        contractType: "CLT",
        experienceYear: 2026,
        generalRating: 5,
        categoryRatings: { salario: 5, beneficios: 4, ambiente: 5, lideranca: 4, crescimento: 4, seguranca: 5 },
        title: "Ambiente excelente e salário ótimo",
        pros: "Excelente cultura saudável e benefícios ótimos.",
        cons: "Sem pontos críticos relevantes.",
        helpfulCount: 1,
        unhelpfulCount: 0,
        reportsCount: 0,
        status: "approved",
        createdAt: "2026-02-01T00:00:00Z",
      },
    ];

    render(
      <ThemeProvider>
        <MemoryRouter>
          <CompareCompaniesPage
            companies={SAMPLE_COMPANIES}
            salaries={[]}
            reviews={reviews}
            onSelectCompany={vi.fn()}
            onOpenNewReview={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText(/Comparação Direta de Empregadores · 6 Pilares/i)).toBeInTheDocument();
    expect(screen.getByText(/Radar Comparativo nos 6 Pilares/i)).toBeInTheDocument();
    expect(screen.getByText(/Termômetro de Sentimento Comparado/i)).toBeInTheDocument();
    expect(screen.queryByText(/Qualidade de Vida/i)).not.toBeInTheDocument();
  });

  it("InterviewsPage computes Aggregate KPI Strip dynamically over filtered interviews", () => {
    const sampleInterviews: InterviewReport[] = [
      {
        id: "int-1",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        authorUid: "u1",
        role: "Engenheiro de Dados",
        difficulty: "Médio",
        experience: "Positiva",
        gotOffer: "Recebeu e aceitou",
        durationWeeks: 2,
        stages: ["Triagem RH", "Teste Técnico"],
        questionsAsked: ["Como otimizar consultas SQL?", "Conte um desafio técnico.", "Como funciona particionamento?"],
        advice: "Revise SQL avançado.",
        createdAt: "2026-02-01T00:00:00Z",
        userDisplayName: "P***",
        helpfulCount: 3,
        status: "approved",
      },
      {
        id: "int-2",
        companyId: "comp-rj",
        companyName: "Beta Logística",
        authorUid: "u2",
        role: "Supervisor de Operações",
        difficulty: "Difícil",
        experience: "Neutra",
        gotOffer: "Não recebeu proposta",
        durationWeeks: 6,
        stages: ["Triagem RH", "Painel Gestor"],
        questionsAsked: ["Experiência com WMS?"],
        advice: "Leve indicadores de produtividade.",
        createdAt: "2026-02-05T00:00:00Z",
        userDisplayName: "L***",
        helpfulCount: 1,
        status: "approved",
      },
    ];

    render(
      <MemoryRouter>
        <InterviewsPage
          companies={SAMPLE_COMPANIES}
          interviews={sampleInterviews}
          onSelectCompany={vi.fn()}
          onOpenNewInterviewModal={vi.fn()}
          onRefreshData={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/Taxa de Proposta/i)).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByText(/4 sem\./i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Filtrar entrevistas por dificuldade/i), {
      target: { value: "Médio" },
    });
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText(/2 sem\./i)).toBeInTheDocument();
  });

  it("CompanyDetailPage honors ?tab=salarios URL sync and renders removable active filter chips", () => {
    const sampleSalaries: SalaryReport[] = [
      {
        id: "sal-cd-1",
        companyId: "comp-sp",
        companyName: "Alfa Tecnologia",
        authorUid: "u1",
        role: "Tech Lead",
        seniority: "Especialista / Lead",
        contractType: "CLT",
        workSchedule: "5x2",
        monthlySalary: 16500,
        benefits: ["PLR"],
        workModel: "100% Remoto",
        city: "São Paulo",
        state: "SP",
        createdAt: "2026-02-01T00:00:00Z",
        userDisplayName: "R***",
        helpfulCount: 2,
        status: "approved",
      },
    ];

    const { rerender } = render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/empresa/alfa-tecnologia?tab=salarios"]}>
          <LanguageProvider>
            <CompanyDetailPage
              company={SAMPLE_COMPANIES[0]}
              allCompanies={SAMPLE_COMPANIES}
              reviews={[]}
              salaries={sampleSalaries}
              interviews={[]}
              onBack={vi.fn()}
              onOpenNewReviewForCompany={vi.fn()}
              onOpenReportModal={vi.fn()}
              onRefreshData={vi.fn()}
            />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText("Tech Lead")).toBeInTheDocument();
    expect(screen.getByText(/Mediana Salarial/i)).toBeInTheDocument();

    rerender(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/empresa/alfa-tecnologia"]}>
          <LanguageProvider>
            <CompanyDetailPage
              company={SAMPLE_COMPANIES[0]}
              allCompanies={SAMPLE_COMPANIES}
              reviews={[
                {
                  id: "rev-chip-1",
                  companyId: "comp-sp",
                  companyName: "Alfa Tecnologia",
                  userId: "u1",
                  userDisplayName: "C***",
                  employeeStatus: "current",
                  userRole: "Analista QA",
                  department: "Qualidade",
                  workSchedule: "5x2",
                  workShift: "Diurno / Comercial",
                  workYears: "1 a 2 anos",
                  contractType: "CLT",
                  experienceYear: 2026,
                  generalRating: 4,
                  categoryRatings: { salario: 4, beneficios: 4, ambiente: 4, lideranca: 4, crescimento: 4, seguranca: 4 },
                  title: "Boa equipe de qualidade",
                  pros: "Ambiente colaborativo.",
                  cons: "Poderia ter mais automação.",
                  helpfulCount: 1,
                  unhelpfulCount: 0,
                  reportsCount: 0,
                  status: "approved",
                  createdAt: "2026-03-01T00:00:00Z",
                },
              ]}
              salaries={sampleSalaries}
              interviews={[]}
              onBack={vi.fn()}
              onOpenNewReviewForCompany={vi.fn()}
              onOpenReportModal={vi.fn()}
              onRefreshData={vi.fn()}
            />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Avaliações \(/i }));
    const revSearch = screen.getByRole("searchbox", { name: /Buscar nos depoimentos da empresa/i });
    fireEvent.change(revSearch, { target: { value: "colaborativo" } });
    expect(screen.getByText(/Filtros ativos:/i)).toBeInTheDocument();
    const termChip = screen.getByRole("button", { name: /"colaborativo"/i });
    expect(termChip).toBeInTheDocument();
    fireEvent.click(termChip);
    expect(screen.queryByText(/Filtros ativos:/i)).not.toBeInTheDocument();
  });

  it("HomePage renders the full 88-company national stats and avoids duplicating a sole approved review below the rotating showcase", () => {
    const nationalDataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
    expect(nationalDataset.companies.length).toBe(88);

    const soleReview: Review = {
      id: "rev-sole-1",
      companyId: "comp-12",
      companyName: "Whirlpool S.A.",
      userId: "u-sole",
      userDisplayName: "W*** T***",
      employeeStatus: "current",
      userRole: "Operador Logístico",
      department: "Logística & Almoxarifado",
      workSchedule: "6x1",
      workShift: "3º Turno (Noite)",
      workYears: "1 a 2 anos",
      contractType: "CLT",
      experienceYear: 2026,
      generalRating: 1.5,
      categoryRatings: {
        salario: 4,
        beneficios: 4,
        ambiente: 2,
        lideranca: 1,
        crescimento: 0,
        seguranca: 0,
      },
      title: "Relato único operacional na logística",
      pros: "Fretado e restaurante interno pontuais.",
      cons: "Baixa mobilidade entre turnos.",
      helpfulCount: 3,
      unhelpfulCount: 0,
      reportsCount: 0,
      status: "approved",
      createdAt: "2026-04-10T00:00:00Z",
    };

    render(
      <ThemeProvider>
        <MemoryRouter>
          <LanguageProvider>
            <HomePage
              companies={nationalDataset.companies}
              directoryDataset={nationalDataset}
              reviews={[soleReview]}
              stats={{
                ...INITIAL_PLATFORM_STATS,
                totalCompanies: nationalDataset.companies.length,
                totalReviews: 1,
                statesWithRecords: 13,
              }}
              onSelectCompany={vi.fn()}
              onOpenNewReview={vi.fn()}
              onNavigateToSearch={vi.fn()}
              onOpenReportModal={vi.fn()}
            />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(screen.getByText("88")).toBeInTheDocument();
    expect(screen.getByText("13 / 27")).toBeInTheDocument();
    expect(screen.getAllByText("Relato único operacional na logística")).toHaveLength(1);
    expect(screen.queryByText(/Leitura Direta · Registros Recentes/i)).not.toBeInTheDocument();
  });

  it("SalariesPage shows researched salary notice instead of a dead empty state and InterviewsPage shows public hiring references", () => {
    const companyWithPublicRefs: Company = {
      ...SAMPLE_COMPANIES[0],
      researchedSalaries: [
        {
          role: "Analista de Sistemas Pleno",
          level: "Pleno",
          monthlySalary: 7400,
          salaryMin: 6500,
          salaryMax: 8500,
          periodLabel: "2025–2026",
          sourceName: "Pesquisa Salarial Setorial",
        },
      ],
      socialMentions: [
        {
          id: "sm-test-1",
          source: "Portais & Notícias",
          topic: "Processo seletivo de engenharia e trainee",
          summary: "Etapas com desafio técnico online, entrevista de arquitetura e painel final com liderança.",
          sentimentLabel: "informativo",
          referencePeriod: "2026",
        },
      ],
    };

    const { rerender } = render(
      <ThemeProvider>
        <MemoryRouter>
          <SalariesPage
            companies={[companyWithPublicRefs]}
            salaries={[]}
            onSelectCompany={vi.fn()}
            onOpenNewSalaryModal={vi.fn()}
            onRefreshData={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(
      screen.getByText(/Ainda não há relatos diretos da comunidade para este filtro/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Nenhum salário encontrado com os filtros atuais/i)
    ).not.toBeInTheDocument();
    expect(screen.getByText("Analista de Sistemas Pleno")).toBeInTheDocument();

    rerender(
      <ThemeProvider>
        <MemoryRouter>
          <InterviewsPage
            companies={[companyWithPublicRefs]}
            interviews={[]}
            onSelectCompany={vi.fn()}
            onOpenNewInterviewModal={vi.fn()}
            onRefreshData={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(
      screen.getByText(/Referências Públicas sobre Contratação e Processos/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Processo seletivo de engenharia e trainee/i)).toBeInTheDocument();
  });

  it("BrazilMapExplorer and NationalEstablishmentsMap render cleanly in Dark Mode with circle-free MapaZoom HUD", () => {
    window.localStorage.setItem("empregometro_theme", "dark");
    const dataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);

    const { unmount } = render(
      <ThemeProvider>
        <MemoryRouter>
          <BrazilMapExplorer
            companies={dataset.companies}
            directoryDataset={dataset}
            onNavigateToSearch={vi.fn()}
          />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(screen.getByText(/Empresas por UF:/i)).toBeInTheDocument();
    expect(screen.getByText("15+ emp.")).toBeInTheDocument();
    expect(screen.queryByText("Polos:")).not.toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /Controles progressivos de zoom no mapa/i })
    ).toBeInTheDocument();
    unmount();

    render(
      <ThemeProvider>
        <MemoryRouter>
          <NationalEstablishmentsMap dataset={dataset} />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(
      screen.getByText(/Mapa Nacional de Unidades & Grupos Empresariais/i)
    ).toBeInTheDocument();
    window.localStorage.removeItem("empregometro_theme");
  });

  it("CompanyDetailPage supports Dark Mode and exposes contextual Informar salário and Relatar entrevista shortcuts", () => {
    window.localStorage.setItem("empregometro_theme", "dark");
    const openContribSpy = vi.fn();

    render(
      <ThemeProvider>
        <MemoryRouter>
          <LanguageProvider>
            <CompanyDetailPage
              company={SAMPLE_COMPANIES[0]}
              allCompanies={SAMPLE_COMPANIES}
              reviews={[]}
              salaries={[]}
              interviews={[]}
              onBack={vi.fn()}
              onOpenNewReviewForCompany={openContribSpy}
              onOpenReportModal={vi.fn()}
              onRefreshData={vi.fn()}
            />
          </LanguageProvider>
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(document.documentElement.classList.contains("dark")).toBe(true);

    const salaryShortcuts = screen.getAllByRole("button", { name: /Informar salário/i });
    expect(salaryShortcuts.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(salaryShortcuts[0]);
    expect(openContribSpy).toHaveBeenCalledWith("comp-sp", "salary");

    const interviewShortcut = screen.getByRole("button", { name: /Relatar entrevista/i });
    fireEvent.click(interviewShortcut);
    expect(openContribSpy).toHaveBeenCalledWith("comp-sp", "interview");

    window.localStorage.removeItem("empregometro_theme");
  });

  it("renders public Privacy, Terms, and About pages without placeholder contact emails, exposes footer links, and keeps AdSenseBanner inactive when unconfigured", () => {
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider>
          <PrivacyPolicyPage />
          <TermsOfUsePage />
          <AboutPage />
          <TermsPrivacyModal isOpen={true} onClose={vi.fn()} initialTab="privacy" />
          <AdSenseBanner slotId="1234567890" />
          <Footer onOpenLegalModal={vi.fn()} />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.queryByText(/Futuro e-mail de contato/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/contato@empregometro\.com\.br/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/dpo@empregometro\.com\.br/i)).not.toBeInTheDocument();

    expect(screen.getByText(/Política de Privacidade e Cookies/i)).toBeInTheDocument();
    expect(screen.getByText(/Termos de Uso e Código de Conduta/i)).toBeInTheDocument();
    expect(screen.getByText(/Sobre o Empregômetro/i)).toBeInTheDocument();
    expect(
      screen.getAllByText(/Configurações de Anúncios do Google/i).length
    ).toBeGreaterThanOrEqual(2);

    // AdSenseBanner must not inject placeholder <ins class="adsbygoogle"> when unconfigured
    expect(container.querySelector("ins.adsbygoogle")).toBeNull();

    // Footer includes crawlable public page links
    expect(screen.getByRole("link", { name: /Privacidade & Cookies/i })).toHaveAttribute(
      "href",
      "/privacidade"
    );
    expect(screen.getByRole("link", { name: /Termos Completos/i })).toHaveAttribute(
      "href",
      "/termos"
    );
    expect(screen.getByRole("link", { name: /Sobre & Metodologia/i })).toHaveAttribute(
      "href",
      "/sobre"
    );
  });
});

