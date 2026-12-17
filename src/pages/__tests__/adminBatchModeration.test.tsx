import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { AdminPage } from "../AdminPage";
import { ThemeProvider } from "../../context/ThemeContext";
import type { Company, Review, User } from "../../types";

const {
  mockShowToast,
  mockAdminUpdateCompanyStatus,
  mockAdminUpdateReviewStatus,
  mockFetchAdminReports,
  mockFetchAdminUsers,
  mockFetchAdminRoles,
} = vi.hoisted(() => ({
  mockShowToast: vi.fn(),
  mockAdminUpdateCompanyStatus: vi.fn().mockResolvedValue(undefined),
  mockAdminUpdateReviewStatus: vi.fn().mockResolvedValue(undefined),
  mockFetchAdminReports: vi.fn().mockResolvedValue([]),
  mockFetchAdminUsers: vi.fn().mockResolvedValue([]),
  mockFetchAdminRoles: vi.fn().mockResolvedValue({ roles: [], bootstrapEmails: [] }),
}));

const ADMIN_USER: User = {
  id: "admin-1",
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
    showToast: mockShowToast,
  }),
}));

vi.mock("react-helmet-async", () => ({
  Helmet: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../lib/firebase", () => ({
  fetchAdminReports: mockFetchAdminReports,
  fetchAdminUsers: mockFetchAdminUsers,
  fetchAdminRoles: mockFetchAdminRoles,
  fetchAdminAuditLogs: vi.fn().mockResolvedValue([]),
  getAuthHeaders: vi.fn().mockResolvedValue({}),
  grantAdminRole: vi.fn(),
  revokeAdminRole: vi.fn(),
  adminSetUserSuspension: vi.fn(),
  adminUpdateCompanyStatus: mockAdminUpdateCompanyStatus,
  adminUpdateReviewStatus: mockAdminUpdateReviewStatus,
  adminUpdateSalaryStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateInterviewStatus: vi.fn().mockResolvedValue(undefined),
  adminUpdateReportStatus: vi.fn().mockResolvedValue(undefined),
  seedInitialCatalogIfAdminEmpty: vi.fn().mockResolvedValue(undefined),
}));

const PENDING_COMPANIES: Company[] = [
  {
    id: "comp-pend-1",
    name: "Delta Energia",
    slug: "delta-energia",
    status: "pending",
    state: "MG",
    cityName: "Belo Horizonte",
    segment: "Indústria & Energia",
    description: "Geradora de energia em Minas Gerais.",
    verifiedStatus: false,
    overallRating: 0,
    ratingsCount: 0,
    recommendationPercentage: 0,
    categoryRatings: { salario: 0, beneficios: 0, ambiente: 0, lideranca: 0, crescimento: 0, seguranca: 0 },
    ratingHistory: [],
    pros: [],
    cons: [],
    consolidatedSummary: "",
  },
  {
    id: "comp-pend-2",
    name: "Gama Alimentos",
    slug: "gama-alimentos",
    status: "pending",
    state: "PR",
    cityName: "Curitiba",
    segment: "Varejo & E-Commerce",
    description: "Indústria de alimentos no Paraná.",
    verifiedStatus: false,
    overallRating: 0,
    ratingsCount: 0,
    recommendationPercentage: 0,
    categoryRatings: { salario: 0, beneficios: 0, ambiente: 0, lideranca: 0, crescimento: 0, seguranca: 0 },
    ratingHistory: [],
    pros: [],
    cons: [],
    consolidatedSummary: "",
  },
];

const MIXED_REVIEWS: Review[] = [
  {
    id: "rev-app-1",
    companyId: "comp-pend-1",
    companyName: "Delta Energia",
    userId: "u1",
    userDisplayName: "M***",
    employeeStatus: "current",
    userRole: "Técnico",
    department: "Operações",
    workSchedule: "5x2",
    workShift: "Diurno / Comercial",
    workYears: "3 a 5 anos",
    contractType: "CLT",
    experienceYear: 2026,
    generalRating: 4,
    categoryRatings: { salario: 4, beneficios: 4, ambiente: 4, lideranca: 4, crescimento: 4, seguranca: 4 },
    title: "Avaliação já aprovada",
    pros: "Estabilidade.",
    cons: "Turnos puxados.",
    helpfulCount: 1,
    unhelpfulCount: 0,
    reportsCount: 0,
    status: "approved",
    createdAt: "2026-01-10T00:00:00Z",
  },
  {
    id: "rev-pend-1",
    companyId: "comp-pend-1",
    companyName: "Delta Energia",
    userId: "u2",
    userDisplayName: "J***",
    employeeStatus: "former",
    userRole: "Analista",
    department: "Financeiro",
    workSchedule: "5x2",
    workShift: "Diurno / Comercial",
    workYears: "1 a 2 anos",
    contractType: "CLT",
    experienceYear: 2026,
    generalRating: 3,
    categoryRatings: { salario: 3, beneficios: 3, ambiente: 3, lideranca: 3, crescimento: 3, seguranca: 3 },
    title: "Avaliação pendente prioritária",
    pros: "Pagamentos em dia.",
    cons: "Pouca transparência.",
    helpfulCount: 0,
    unhelpfulCount: 0,
    reportsCount: 0,
    status: "pending",
    createdAt: "2026-02-15T00:00:00Z",
  },
];

describe("AdminPage priority sorting and batch moderation", () => {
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

  it("prioritizes pending/flagged reviews at top and executes batch approval for pending companies and reviews", async () => {
    const onRefreshData = vi.fn();
    render(
      <ThemeProvider>
        <AdminPage
          companies={PENDING_COMPANIES}
          reviews={MIXED_REVIEWS}
          salaries={[]}
          interviews={[]}
          onRefreshData={onRefreshData}
        />
      </ThemeProvider>
    );

    await waitFor(() => expect(mockFetchAdminReports).toHaveBeenCalled());

    // Switch to Novas Empresas tab & batch approve all visible
    fireEvent.click(screen.getByRole("button", { name: /Novas Empresas/i }));
    const selectAllCompanies = screen.getByRole("checkbox", { name: /Selecionar empresas visíveis/i });
    fireEvent.click(selectAllCompanies);

    const batchApproveCompaniesBtn = screen.getByRole("button", { name: /Aprovar selecionadas \(2\)/i });
    fireEvent.click(batchApproveCompaniesBtn);

    await waitFor(() => expect(mockAdminUpdateCompanyStatus).toHaveBeenCalledTimes(2));
    expect(mockAdminUpdateCompanyStatus).toHaveBeenCalledWith("comp-pend-1", "approved");
    expect(mockAdminUpdateCompanyStatus).toHaveBeenCalledWith("comp-pend-2", "approved");

    // Switch to Avaliações tab -> pending review must appear before approved review
    fireEvent.click(screen.getByRole("button", { name: /Avaliações \(2\)/i }));
    const reviewTitles = screen.getAllByText(/Avaliação (pendente prioritária|já aprovada)/i);
    expect(reviewTitles[0]).toHaveTextContent("Avaliação pendente prioritária");
    expect(reviewTitles[1]).toHaveTextContent("Avaliação já aprovada");

    // Batch approve pending review
    fireEvent.click(screen.getByRole("checkbox", { name: /Selecionar pendentes \(1\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Aprovar selecionados \(1\)/i }));

    await waitFor(() =>
      expect(mockAdminUpdateReviewStatus).toHaveBeenCalledWith(
        "rev-pend-1",
        "approved",
        "comp-pend-1",
        undefined,
        "u2",
        false
      )
    );
    expect(onRefreshData).toHaveBeenCalled();
  });
});
