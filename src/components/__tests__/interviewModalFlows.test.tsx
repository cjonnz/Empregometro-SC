import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NewReviewModal } from "../NewReviewModal";
import type { Company } from "../../types";

const { mockAuthState, mockCreateReview, mockCreateSalary, mockCreateInterview } = vi.hoisted(() => ({
  mockAuthState: {
    currentUser: {
      id: "usr-intv-1",
      realName: "Mariana Costa",
      internalEmail: "mariana@example.com",
      role: "user" as const,
      reputationPoints: 20,
      reputationTier: "Bronze" as const,
      reviewsCount: 0,
      helpfulVotesReceived: 0,
      isSuspended: false,
      createdAt: "2026-01-01T00:00:00Z",
      isEmailVerified: true,
      lgpdConsentVersion: "LGPD-v2026.3",
      lgpdConsentDate: "2026-01-01T00:00:00Z",
      granularConsents: {
        essential: true,
        analytics: false,
        benchmarkSharing: true,
        marketing: false,
      },
    },
    openAuthModal: vi.fn(),
    showToast: vi.fn(),
  },
  mockCreateReview: vi.fn(),
  mockCreateSalary: vi.fn(),
  mockCreateInterview: vi.fn(),
}));

vi.mock("../../context/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("../../lib/firebase", async (importOriginal) => {
  const orig = await importOriginal<typeof import("../../lib/firebase")>();
  return {
    ...orig,
    getAuthHeaders: vi.fn().mockResolvedValue({ Authorization: "Bearer mock-token" }),
    createReviewInFirestore: mockCreateReview,
    createSalaryInFirestore: mockCreateSalary,
    createInterviewInFirestore: mockCreateInterview,
  };
});

const TEST_COMPANIES: Company[] = [
  {
    id: "comp-weg",
    name: "WEG S.A.",
    slug: "weg-sa",
    state: "SC",
    cityName: "Jaraguá do Sul",
    segment: "Indústria & Energia",
    description: "Indústria eletroeletrônica.",
    verifiedStatus: true,
    overallRating: 4.5,
    ratingsCount: 10,
    recommendationPercentage: 88,
    categoryRatings: {
      salario: 4.3,
      beneficios: 4.6,
      ambiente: 4.4,
      lideranca: 4.2,
      crescimento: 4.5,
      seguranca: 4.7,
    },
    ratingHistory: [{ year: "2026", rating: 4.5 }],
    pros: ["PLR e estabilidade"],
    cons: ["Ritmo intenso"],
    consolidatedSummary: "Empresa sólida.",
  },
];

describe("NewReviewModal Intelligent 3-Mode Contribution Flows", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
    mockCreateReview.mockImplementation(async (rev) => ({
      ...rev,
      id: "rev-created-1",
      helpfulCount: 0,
      unhelpfulCount: 0,
      reportsCount: 0,
      createdAt: new Date().toISOString(),
    }));
  });

  it("opens in Entrevista Guiada by default, navigates step-by-step, skips optional steps, and preserves data across all 3 modes", async () => {
    global.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/interview/capabilities")) {
        return {
          ok: true,
          json: async () => ({
            transcriptionConfigured: false,
            geminiConfigured: false,
            transcriptionModel: "gpt-transcribe",
            geminiModel: "gemini-4-hydrogen",
            language: "pt-BR",
            limits: {
              maxAudioSizeMb: 20,
              maxAudioDurationSeconds: 300,
              audioRetentionHours: 24,
              maxFollowUpsPerCategory: 2,
              maxFollowUpsTotal: 8,
            },
          }),
        };
      }
      return { ok: true, json: async () => ({ approved: true }) };
    }) as unknown as typeof fetch;

    render(
      <NewReviewModal
        isOpen
        onClose={vi.fn()}
        companies={TEST_COMPANIES}
        preselectedCompanyId="comp-weg"
      />
    );

    // Guided mode is selected by default (Step 1 of 7)
    expect(screen.getByText(/Qual empresa você vai avaliar\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Etapa 1 de 7/i)).toBeInTheDocument();

    // Advance to Step 2 (role_context)
    fireEvent.click(screen.getByRole("button", { name: /Próxima etapa/i }));
    expect(await screen.findByText(/Qual era seu cargo, setor, vínculo e turno\?/i)).toBeInTheDocument();

    // Missing voice credentials notice appears transparently while allowing typing
    expect(
      await screen.findByText(/Entrada por voz aguardando configuração de credenciais no servidor/i)
    ).toBeInTheDocument();

    // Required validation blocks advancing empty role_context
    fireEvent.click(screen.getByRole("button", { name: /Próxima etapa/i }));
    expect(
      screen.getByText(/Preencha seu Cargo, Setor e Turno/i)
    ).toBeInTheDocument();

    // Fill structured fields on Step 2
    fireEvent.change(screen.getByLabelText(/Cargo \/ Função \*/i), {
      target: { value: "Operador CNC" },
    });
    fireEvent.change(screen.getByLabelText(/Setor \/ Área \*/i), {
      target: { value: "Usinagem" },
    });
    fireEvent.change(screen.getByLabelText(/Turno de Trabalho \*/i), {
      target: { value: "2º Turno (Tarde)" },
    });

    // Switch to Relato Livre and type narrative without losing role/department
    fireEvent.click(screen.getByRole("tab", { name: /Relato Livre/i }));
    expect(screen.getByText(/Relato Livre \(Texto ou Voz\)/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Seu relato livre \*/i), {
      target: { value: "Empresa segura com bons benefícios, mas metas puxadas." },
    });

    // Switch to Formulário Tradicional -> role, department and shift are preserved!
    fireEvent.click(screen.getByRole("tab", { name: /Formulário Tradicional/i }));
    expect((screen.getByPlaceholderText(/Ex: Analista Financeiro/i) as HTMLInputElement).value).toBe(
      "Operador CNC"
    );
    expect((screen.getByLabelText(/Setor \/ Área/i) as HTMLInputElement).value).toBe("Usinagem");
    expect((screen.getByLabelText(/Turno de Trabalho/i) as HTMLSelectElement).value).toBe(
      "2º Turno (Tarde)"
    );

    // Switch back to Entrevista Guiada and verify free narrative + role data are still there
    fireEvent.click(screen.getByRole("tab", { name: /Entrevista Guiada/i }));
    expect((screen.getByLabelText(/Cargo \/ Função \*/i) as HTMLInputElement).value).toBe(
      "Operador CNC"
    );
    fireEvent.click(screen.getByRole("button", { name: /Próxima etapa/i }));
    // Now on Step 3 (optional compensation_benefits): skip it
    expect(screen.getByRole("button", { name: /Pular etapa opcional/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Pular etapa opcional/i }));
    expect(screen.getByText(/Etapa 4 de 7/i)).toBeInTheDocument();
  });

  it("recovers saved draft across reload, keeps typed text when interpretation fails, requires manual rating on summary, and submits a single contribution", async () => {
    const savedDraft = {
      id: "intv_recovered_99",
      userId: "usr-intv-1",
      contributionId: "contrib_single_99",
      contributionType: "review",
      activeMode: "free",
      companyId: "comp-weg",
      currentStep: "company",
      workflowState: "reviewing",
      status: "draft",
      completionPercentage: 65,
      answeredCategories: ["general_experience"],
      skippedQuestionKeys: [],
      followUpCountsByCategory: {},
      totalFollowUpsAsked: 0,
      askedFollowUpQuestions: [],
      pendingFollowUps: [],
      identifiedTopics: [],
      missingTopics: [],
      contradictions: [],
      answers: {},
      draftPayload: {
        selectedCompanyId: "comp-weg",
        userRole: "Técnico Eletromecânico",
        department: "Manutenção",
        employeeStatus: "current",
        contractType: "CLT",
        workSchedule: "5x2",
        workShift: "Diurno / Comercial",
        workYears: "3 a 5 anos",
        experienceYear: 2026,
        generalRating: null,
        ratingUnknown: false,
        categoryRatings: {
          salario: 4,
          beneficios: 4,
          ambiente: 4,
          lideranca: 3,
          crescimento: 4,
          seguranca: 5,
        },
        pillarNotApplicable: {},
        title: "Experiência estável na manutenção",
        pros: "Excelente segurança no trabalho, EPIs em dia e PLR consistente.",
        cons: "Demora na revisão salarial anual para cargos técnicos plenos.",
        prosOptOut: false,
        consOptOut: false,
        freeComment: "",
        salRole: "",
        salSeniority: "Pleno",
        salContract: "CLT",
        salMonthly: 5000,
        salYearlyBonus: 0,
        salWorkModel: "Presencial",
        selectedBenefits: [],
        intRole: "",
        intExperience: "Positiva",
        intDifficulty: "Médio",
        intGotOffer: "Recebeu e aceitou",
        intDurationWeeks: 2,
        intStages: "",
        intQuestion1: "",
        intQuestion2: "",
        intAdvice: "",
        freeNarrativeText: "Texto digitado previamente que nunca deve sumir.",
      },
      auditTrail: [],
      createdAt: "2026-12-01T10:00:00Z",
      updatedAt: "2026-12-01T10:05:00Z",
    };

    window.localStorage.setItem(
      "empregometro_interview_draft_v1_usr-intv-1_review",
      JSON.stringify(savedDraft)
    );

    global.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/interview/capabilities")) {
        return {
          ok: true,
          json: async () => ({
            transcriptionConfigured: false,
            geminiConfigured: false,
            transcriptionModel: "gpt-transcribe",
            geminiModel: "gemini-4-hydrogen",
            language: "pt-BR",
            limits: {
              maxAudioSizeMb: 20,
              maxAudioDurationSeconds: 300,
              audioRetentionHours: 24,
              maxFollowUpsPerCategory: 2,
              maxFollowUpsTotal: 8,
            },
          }),
        };
      }
      if (url.includes("/api/interview/interpret")) {
        return {
          ok: false,
          status: 503,
          json: async () => ({ error: "GEMINI_API_KEY ausente" }),
        };
      }
      if (url.includes("/api/content-check")) {
        return { ok: true, json: async () => ({ approved: true }) };
      }
      return { ok: true, json: async () => ({}) };
    }) as unknown as typeof fetch;

    const onReviewSubmitted = vi.fn();

    render(
      <NewReviewModal
        isOpen
        onClose={vi.fn()}
        companies={TEST_COMPANIES}
        preselectedCompanyId="comp-weg"
        onReviewSubmitted={onReviewSubmitted}
      />
    );

    // Resume recovered draft banner appears
    expect(await screen.findByText(/Encontramos um rascunho não enviado \(65% concluído\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continuar rascunho/i }));

    // Restored in Relato Livre mode with preserved freeNarrativeText
    const textarea = await screen.findByLabelText(/Seu relato livre \*/i);
    expect((textarea as HTMLTextAreaElement).value).toBe(
      "Texto digitado previamente que nunca deve sumir."
    );

    // Failed AI interpret preserves text intact
    fireEvent.click(screen.getByRole("button", { name: /Organizar relato com IA/i }));
    await waitFor(() =>
      expect(screen.getByText(/GEMINI_API_KEY ausente/i)).toBeInTheDocument()
    );
    expect((screen.getByLabelText(/Seu relato livre \*/i) as HTMLTextAreaElement).value).toBe(
      "Texto digitado previamente que nunca deve sumir."
    );

    // Proceed to Review Summary
    fireEvent.click(screen.getByRole("button", { name: /Revisar e dar suas notas/i }));
    expect(screen.getByText(/A inteligência artificial nunca inventa estrelas/i)).toBeInTheDocument();

    // Trying to submit without manual star selection blocks with friendly warning (no AI rating fabrication)
    fireEvent.click(screen.getByRole("button", { name: /Enviar para Moderação/i }));
    expect(
      await screen.findByText(/Escolha sua Nota Geral de 0 a 5 antes de publicar/i)
    ).toBeInTheDocument();
    expect(mockCreateReview).not.toHaveBeenCalled();

    // Explicitly pick rating 4 and submit -> single contribution with originInterviewId
    fireEvent.click(screen.getByRole("button", { name: /^Nota final 4$/i }));
    fireEvent.click(screen.getByRole("button", { name: /Enviar para Moderação/i }));

    await waitFor(() => expect(mockCreateReview).toHaveBeenCalledTimes(1));
    expect(mockCreateReview.mock.calls[0][0]).toMatchObject({
      companyId: "comp-weg",
      userRole: "Técnico Eletromecânico",
      generalRating: 4,
      originInterviewId: "contrib_single_99",
      submissionMode: "free",
    });
    await waitFor(() => expect(onReviewSubmitted).toHaveBeenCalledTimes(1));
  });
});
