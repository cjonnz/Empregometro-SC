import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "../../context/LanguageContext";
import { ThemeProvider } from "../../context/ThemeContext";
import { ReviewCard } from "../ReviewCard";
import { StarRating } from "../StarRating";
import { ReviewShowcaseCarousel, buildShowcaseSequence } from "../ReviewShowcaseCarousel";
import { AdminPage } from "../../pages/AdminPage";
import { INITIAL_COMPANIES, INITIAL_REVIEWS } from "../../data/initialData";
import type { User } from "../../types";

const ADMIN_USER: User = {
  id: "admin-preview-1",
  realName: "Moderador Chefe",
  internalEmail: "mod@empregometro.com.br",
  role: "admin",
  reputationPoints: 500,
  reputationTier: "Ouro",
  reviewsCount: 5,
  helpfulVotesReceived: 12,
  isSuspended: false,
  createdAt: "2026-01-01T00:00:00Z",
  isEmailVerified: true,
  lgpdConsentVersion: "v2026.3",
  lgpdConsentDate: "2026-01-01T00:00:00Z",
  granularConsents: { essential: true, analytics: true, benchmarkSharing: true, marketing: false },
};

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    currentUser: ADMIN_USER,
    openAuthModal: vi.fn(),
    showToast: vi.fn(),
  }),
}));

vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../lib/firebase", () => ({
  fetchAdminReports: vi.fn().mockResolvedValue([]),
  fetchAdminUsers: vi.fn().mockResolvedValue([]),
  fetchAdminRoles: vi.fn().mockResolvedValue({ roles: [], bootstrapEmails: [] }),
  grantAdminRole: vi.fn(),
  revokeAdminRole: vi.fn(),
  adminSetUserSuspension: vi.fn(),
  adminUpdateCompanyStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateReviewStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateSalaryStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateInterviewStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateReportStatus: vi.fn().mockResolvedValue(undefined),
  seedInitialCatalogIfAdminEmpty: vi.fn().mockResolvedValue(undefined),
  voteOnReviewAtomic: vi.fn().mockResolvedValue(undefined),
  createReviewReplyInFirestore: vi.fn(),
  deleteOwnReviewReplyInFirestore: vi.fn(),
  getAuthHeaders: vi.fn(async () => ({})),
}));

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <LanguageProvider>{ui}</LanguageProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe("Whirlpool VIP review, half-star rating, rotating carousel & conference preview", () => {
  it("renders half-star SVG geometry accurately for 1.5 rating", () => {
    const { container } = render(<StarRating rating={1.5} allowZero />);
    expect(container.querySelectorAll('[data-half-star="true"]')).toHaveLength(1);
    expect(screen.getByRole("img", { name: /Nota 1\.5 de 5/i })).toBeInTheDocument();
  });

  it("displays Whirlpool VIP review with exact scores, T4 shift, period, unrated safety pillar, and compensation disclaimer", () => {
    const vipReview = INITIAL_REVIEWS.find((r) => r.id === "rev-whirlpool-vip-1");
    expect(vipReview).toBeDefined();
    expect(vipReview!.generalRating).toBe(1.5);
    expect(vipReview!.categoryRatings).toEqual({
      salario: 4,
      beneficios: 4,
      ambiente: 2,
      lideranca: 1,
      crescimento: 0,
      seguranca: 0,
    });
    expect(vipReview!.unratedPillars).toEqual(["seguranca"]);

    renderWithProviders(
      <ReviewCard review={vipReview!} companySlug="whirlpool-s-a" onOpenReportModal={vi.fn()} />
    );

    expect(screen.getByText("VIP")).toBeInTheDocument();
    expect(screen.queryByText(/Administrador/i)).not.toBeInTheDocument();
    expect(
      screen.getByTitle(/não representa vínculo administrativo nem certificação de veracidade/i)
    ).toBeInTheDocument();
    expect(screen.getByText("Operador de Produção")).toBeInTheDocument();
    expect(screen.getByText("Logística interna")).toBeInTheDocument();
    expect(screen.getByText("T4")).toBeInTheDocument();
    expect(
      screen.getByText(/Admissão: Maio de 2026 · Desligamento: Dezembro de 2026/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/08\/12\/2026/i)).not.toBeInTheDocument();
    expect(screen.getByText("Avaliação geral")).toBeInTheDocument();
    expect(screen.getByText("1.5")).toBeInTheDocument();
    expect(screen.getByText("Não avaliado")).toBeInTheDocument();
    expect(screen.getByText("R$ 10,09/hora")).toBeInTheDocument();
    expect(screen.getByText("R$ 2.200")).toBeInTheDocument();
    expect(screen.getByText(/vale-assiduidade condicionado à assiduidade/i)).toBeInTheDocument();
    expect(screen.getByText(/Descontos em folha relatados/i)).toBeInTheDocument();
    expect(screen.getByText(/Descontos em folha e adesões opcionais não constituem benefícios gratuitos/i)).toBeInTheDocument();
  });

  it("interleaves VIP review into ReviewShowcaseCarousel sequence instead of pinning VIP at position #1 and excludes simulated items", () => {
    const vipReview = INITIAL_REVIEWS.find((r) => r.id === "rev-whirlpool-vip-1");
    expect(vipReview).toBeDefined();
    const regularFixtures = [1, 2, 3, 4, 5].map((idx) => ({
      ...vipReview!,
      id: `fixture-reg-${idx}`,
      isVip: false,
      title: `Relato regular fixture ${idx}`,
      createdAt: `2026-11-0${idx}T12:00:00Z`,
    }));
    const carouselReviews = [vipReview!, ...regularFixtures];
    const withFakeSimulated = [
      ...carouselReviews,
      {
        ...vipReview!,
        id: "sim-should-never-enter-carousel",
        isSimulated: true,
        excludedFromMetrics: true,
        createdAt: "2026-12-31T00:00:00Z",
      },
    ];
    const seq = buildShowcaseSequence(withFakeSimulated, 6);

    expect(seq.length).toBe(6);
    expect(seq.some((r) => r.id === "sim-should-never-enter-carousel")).toBe(false);
    expect(Boolean(seq[0].isVip)).toBe(false);
    const vipIdx = seq.findIndex((r) => r.id === "rev-whirlpool-vip-1");
    expect(vipIdx).toBeGreaterThan(0);

    renderWithProviders(
      <ReviewShowcaseCarousel
        reviews={carouselReviews}
        title="Vitrine Whirlpool"
        onOpenReportModal={vi.fn()}
      />
    );

    // Pause/Resume button must not be rendered on auto-rotating reviews
    expect(screen.queryByRole("button", { name: /pausar|retomar/i })).not.toBeInTheDocument();

    // Starts on a regular review (not VIP)
    expect(screen.queryByText("Poucas oportunidades de crescimento e uma gestão que deixa a desejar")).not.toBeInTheDocument();

    // Advancing manually navigates naturally to the VIP review
    fireEvent.click(screen.getByRole("button", { name: /Próxima avaliação na rotação/i }));
    expect(screen.getByText("Poucas oportunidades de crescimento e uma gestão que deixa a desejar")).toBeInTheDocument();

    // Hovering pauses rotation while reading, and mouseLeave restores active auto-rotation
    const carouselSection = screen.getByRole("region", { name: "Vitrine Whirlpool" });
    fireEvent.mouseEnter(carouselSection);
    expect(screen.getByText(/Rotação pausada durante a leitura/i)).toBeInTheDocument();

    fireEvent.mouseLeave(carouselSection);
    expect(screen.getByText(/Rotação automática ativa/i)).toBeInTheDocument();
  });

  it("opens full Pre-Publish Conference Preview inside AdminPage before publishing catalog", async () => {
    renderWithProviders(
      <AdminPage
        companies={INITIAL_COMPANIES}
        reviews={INITIAL_REVIEWS.filter((r) => r.id !== "rev-whirlpool-vip-1")}
        salaries={[]}
        interviews={[]}
        onRefreshData={vi.fn()}
      />
    );

    const previewBtn = await screen.findByRole("button", { name: /Prévia Completa para Conferência/i });
    fireEvent.click(previewBtn);

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    expect(screen.getByText(/Prévia Completa para Conferência — Avaliação VIP/i)).toBeInTheDocument();
    expect(screen.getByText("1 registro")).toBeInTheDocument();
    expect(screen.getByText("Poucas oportunidades de crescimento e uma gestão que deixa a desejar")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Confirmar e Publicar no Firestore/i })).toBeInTheDocument();
  });
});
