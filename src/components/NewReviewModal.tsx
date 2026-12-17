import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Company,
  Review,
  SalaryReport,
  InterviewReport,
  ContractType,
  WorkShiftType,
  UFState,
  ContributionKind,
  ContributionInputMode,
  InterviewCapabilities,
  InterviewDraftPayload,
  InterviewFollowUpQuestion,
  InterviewInterpretationResult,
  InterviewSession,
  InterviewTranscriptRecord,
  InterviewExtractionRecord,
  AllCriterionKey,
} from "../types";
import { StarRating } from "./StarRating";
import { SearchableCompanySelect } from "./SearchableCompanySelect";
import { SalaryFormTab } from "./review-modal/SalaryFormTab";
import { InterviewFormTab } from "./review-modal/InterviewFormTab";
import { GuidedInterviewPanel } from "./interview/GuidedInterviewPanel";
import { FreeNarrativePanel } from "./interview/FreeNarrativePanel";
import { ReviewSummaryStep } from "./interview/ReviewSummaryStep";
import { useAuth } from "../context/AuthContext";
import {
  createReviewInFirestore,
  createSalaryInFirestore,
  createInterviewInFirestore,
  createCompanyInFirestore,
  slugifyCompanyName,
  getAuthHeaders,
} from "../lib/firebase";
import { maskRealName } from "../lib/security";
import { runDeterministicContentModeration } from "../lib/moderation";
import { WORK_PILLARS, normalizeLocationName } from "../lib/companyMetrics";
import {
  BRAZIL_STATES,
  CONTRACT_TYPES,
  WORK_SHIFTS,
  WORK_DEPARTMENTS,
  IbgeCityRecord,
  fetchCityRecordsByUF,
  getFallbackCities,
} from "../data/brazilLocations";
import {
  InterviewFlowService,
  type InterviewStepDefinition,
} from "../lib/interviewFlow";
import {
  InterviewPersistenceService,
  createNewInterviewSession,
  generateSessionIdentifier,
} from "../lib/interviewPersistence";
import {
  X,
  ShieldCheck,
  CheckCircle2,
  Building2,
  Star,
  Banknote,
  MessageSquareQuote,
  AlertTriangle,
  LogIn,
  Clock,
  Briefcase,
  PenLine,
  Sparkles,
  FileText,
  ListChecks,
  RotateCcw,
  Cloud,
} from "lucide-react";

interface NewReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  companies: Company[];
  existingReviews?: Review[];
  preselectedCompanyId?: string;
  initialTab?: ContributionKind;
  initialMode?: ContributionInputMode;
  onReviewSubmitted?: (review: Review) => void;
  onSalarySubmitted?: (salary: SalaryReport) => void;
  onInterviewSubmitted?: (interview: InterviewReport) => void;
  onCompanyCreated?: (company: Company) => void;
}

const DEFAULT_FALLBACK_CAPABILITIES: InterviewCapabilities = {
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
};

function hasMeaningfulDraftData(session: InterviewSession): boolean {
  const d = session.draftPayload;
  return Boolean(
    Object.keys(session.answers || {}).length > 0 ||
      session.completionPercentage > 0 ||
      d.userRole.trim() ||
      d.title.trim() ||
      d.pros.trim() ||
      d.cons.trim() ||
      d.salRole.trim() ||
      d.intRole.trim() ||
      d.intAdvice.trim() ||
      d.freeNarrativeText.trim()
  );
}

export const NewReviewModal: React.FC<NewReviewModalProps> = ({
  isOpen,
  onClose,
  companies,
  existingReviews = [],
  preselectedCompanyId,
  initialTab = "review",
  initialMode = "interview",
  onReviewSubmitted,
  onSalarySubmitted,
  onInterviewSubmitted,
  onCompanyCreated,
}) => {
  const { currentUser, openAuthModal, showToast } = useAuth();
  const [activeTab, setActiveTab] = useState<ContributionKind>(initialTab);
  const [activeMode, setActiveMode] = useState<ContributionInputMode>(initialMode);
  const [showReviewSummary, setShowReviewSummary] = useState(false);

  const [capabilities, setCapabilities] = useState<InterviewCapabilities | null>(null);
  const [session, setSession] = useState<InterviewSession>(() =>
    createNewInterviewSession({
      userId: currentUser?.id || "anon_temp",
      contributionType: initialTab,
      companyId: preselectedCompanyId || companies[0]?.id || "NEW",
      activeMode: initialMode,
    })
  );
  const [recoverableDraft, setRecoverableDraft] = useState<InterviewSession | null>(null);
  const [saveBadgeText, setSaveBadgeText] = useState<string>("");

  const [customCityRecords, setCustomCityRecords] = useState<IbgeCityRecord[]>(
    getFallbackCities("SP").map((nome) => ({ id: "", nome }))
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isInterpreting, setIsInterpreting] = useState(false);
  const [modError, setModError] = useState("");
  const [aiNotice, setAiNotice] = useState("");

  const persistenceRef = useRef<InterviewPersistenceService>(new InterviewPersistenceService());
  const submittedOnceRef = useRef(false);
  const step1Ref = useRef<HTMLDivElement>(null);
  const step2Ref = useRef<HTMLDivElement>(null);
  const step3Ref = useRef<HTMLDivElement>(null);

  const draft = session.draftPayload;

  // Reset tab/error when opening
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setModError("");
    setAiNotice("");
    setShowReviewSummary(false);
    submittedOnceRef.current = false;
  }, [initialTab, isOpen]);

  // Fetch capabilities from backend when modal opens for authenticated user
  useEffect(() => {
    if (!isOpen) return;
    if (!currentUser) {
      setCapabilities(DEFAULT_FALLBACK_CAPABILITIES);
      return;
    }
    let active = true;
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/interview/capabilities", { headers });
        const data = res.ok ? await res.json() : null;
        if (!active) return;
        if (data && typeof data === "object" && "limits" in data) {
          setCapabilities(data as InterviewCapabilities);
        } else {
          setCapabilities(DEFAULT_FALLBACK_CAPABILITIES);
        }
      } catch {
        if (active) setCapabilities(DEFAULT_FALLBACK_CAPABILITIES);
      }
    })();
    return () => {
      active = false;
    };
  }, [isOpen, currentUser?.id]);

  // Initialize or recover session when user / tab changes
  useEffect(() => {
    if (!isOpen || !currentUser) return;
    let active = true;
    const defaultCompId = preselectedCompanyId || companies[0]?.id || "NEW";

    const fresh = createNewInterviewSession({
      userId: currentUser.id,
      contributionType: activeTab,
      companyId: defaultCompId,
      activeMode,
    });
    setSession(fresh);
    setRecoverableDraft(null);
    setSaveBadgeText("");

    InterviewPersistenceService.loadRecoverableDraftSession(currentUser.id, activeTab).then(
      (found) => {
        if (!active || !found) return;
        if (hasMeaningfulDraftData(found)) {
          setRecoverableDraft(found);
        }
      }
    );

    return () => {
      active = false;
    };
  }, [isOpen, currentUser?.id, activeTab]);

  // Sync preselected company ID if changed while draft is empty
  useEffect(() => {
    if (!isOpen) return;
    if (preselectedCompanyId && draft.selectedCompanyId !== preselectedCompanyId) {
      setSession((prev) => ({
        ...prev,
        companyId: preselectedCompanyId,
        draftPayload: { ...prev.draftPayload, selectedCompanyId: preselectedCompanyId },
      }));
    } else if (!draft.selectedCompanyId && companies.length > 0) {
      setSession((prev) => ({
        ...prev,
        companyId: companies[0].id,
        draftPayload: { ...prev.draftPayload, selectedCompanyId: companies[0].id },
      }));
    }
  }, [preselectedCompanyId, companies, isOpen]);

  // Fetch IBGE cities when custom company selected
  useEffect(() => {
    if (draft.selectedCompanyId !== "NEW") return;
    let active = true;
    const uf = draft.customCompanyState || "SP";
    fetchCityRecordsByUF(uf).then((records) => {
      if (!active) return;
      setCustomCityRecords(records);
      const currentCity = draft.customCompanyCity || "São Paulo";
      if (
        records.length > 0 &&
        !records.some((r) => normalizeLocationName(r.nome) === normalizeLocationName(currentCity))
      ) {
        updateSessionDraft((p) => ({ ...p, customCompanyCity: records[0].nome }));
      }
    });
    return () => {
      active = false;
    };
  }, [draft.customCompanyState, draft.selectedCompanyId]);

  const scheduleAutoSave = useCallback((nextSession: InterviewSession) => {
    if (!currentUser || nextSession.status === "submitted" || nextSession.status === "cancelled") {
      return;
    }
    setSaveBadgeText("Salvando rascunho...");
    persistenceRef.current.scheduleDebouncedSave(nextSession, 1200, (res) => {
      if (res.syncedToFirestore) {
        setSaveBadgeText("Rascunho salvo automaticamente");
      } else if (res.savedLocally) {
        setSaveBadgeText("Salvo localmente (modo offline)");
      }
    });
  }, [currentUser]);

  const mutateSession = useCallback(
    (updater: (prev: InterviewSession) => InterviewSession) => {
      setSession((prev) => {
        const next = updater(prev);
        const stamped: InterviewSession = {
          ...next,
          updatedAt: new Date().toISOString(),
          completionPercentage: InterviewFlowService.computeCompletionPercentage(next),
        };
        scheduleAutoSave(stamped);
        return stamped;
      });
    },
    [scheduleAutoSave]
  );

  const updateSessionDraft = useCallback(
    (updater: (prev: InterviewDraftPayload) => InterviewDraftPayload) => {
      mutateSession((prev) => {
        const nextDraft = updater(prev.draftPayload);
        return {
          ...prev,
          companyId: nextDraft.selectedCompanyId || prev.companyId,
          draftPayload: nextDraft,
        };
      });
    },
    [mutateSession]
  );

  const handleCloseModal = useCallback(() => {
    void persistenceRef.current.flush();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleCloseModal();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, handleCloseModal]);

  if (!isOpen) return null;

  const isAdmin = currentUser?.role === "admin";
  const traditionalGeneralRating = draft.generalRating ?? 4;

  const step1Complete =
    draft.userRole.trim().length >= 2 &&
    draft.department.trim().length >= 2 &&
    Boolean(draft.workShift);
  const step2Complete = true;
  const step3Complete =
    draft.title.trim().length >= 5 &&
    (draft.prosOptOut || draft.pros.trim().length >= 25) &&
    (draft.consOptOut || draft.cons.trim().length >= 25);

  const handleSwitchMode = (nextMode: ContributionInputMode) => {
    setModError("");
    setAiNotice("");
    setActiveMode(nextMode);
    if (nextMode === "traditional") {
      setShowReviewSummary(false);
    }
    mutateSession((prev) => ({
      ...prev,
      activeMode: nextMode,
      auditTrail: [
        ...prev.auditTrail.slice(-29),
        {
          id: generateSessionIdentifier("aud"),
          action: `mode_switch_${nextMode}`,
          previousState: prev.activeMode,
          newState: nextMode,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    void persistenceRef.current.flush();
  };

  const handleResumeRecoveredDraft = () => {
    if (!recoverableDraft) return;
    const targetCompanyId =
      preselectedCompanyId || recoverableDraft.draftPayload.selectedCompanyId || companies[0]?.id || "NEW";
    setSession({
      ...recoverableDraft,
      companyId: targetCompanyId,
      draftPayload: { ...recoverableDraft.draftPayload, selectedCompanyId: targetCompanyId },
    });
    setActiveMode(recoverableDraft.activeMode || initialMode);
    setShowReviewSummary(recoverableDraft.status === "reviewing");
    setRecoverableDraft(null);
    showToast("Rascunho anterior restaurado.", "info");
  };

  const handleDiscardRecoveredDraft = () => {
    if (recoverableDraft) {
      void InterviewPersistenceService.cancelDraftSession(recoverableDraft);
    }
    setRecoverableDraft(null);
  };

  const handleSaveStepAnswer = (
    step: InterviewStepDefinition,
    text: string,
    transcript?: InterviewTranscriptRecord
  ) => {
    const now = new Date().toISOString();
    const existing = session.answers[step.key];
    const answerRecord = {
      id: existing?.id || generateSessionIdentifier("ans"),
      interviewId: session.id,
      questionKey: step.key,
      category: step.category,
      originalText: existing?.originalText || transcript?.originalTranscript || text,
      editedText: text,
      responseMethod: transcript
        ? ("voice" as const)
        : existing?.transcript
        ? ("mixed" as const)
        : ("text" as const),
      status: "answered" as const,
      ...(transcript
        ? {
            transcript: {
              ...transcript,
              editedTranscript: text,
              processingStatus:
                text !== transcript.originalTranscript ? ("edited" as const) : ("transcribed" as const),
            },
          }
        : existing?.transcript
        ? {
            transcript: {
              ...existing.transcript,
              editedTranscript: text,
              processingStatus:
                text !== existing.transcript.originalTranscript
                  ? ("edited" as const)
                  : existing.transcript.processingStatus,
            },
          }
        : {}),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    mutateSession((prev) => {
      const answeredCats = prev.answeredCategories.includes(step.category)
        ? prev.answeredCategories
        : [...prev.answeredCategories, step.category];
      return {
        ...prev,
        workflowState: step.workflowState,
        answeredCategories: answeredCats,
        skippedQuestionKeys: prev.skippedQuestionKeys.filter((k) => k !== step.key),
        answers: {
          ...prev.answers,
          [step.key]: answerRecord,
        },
      };
    });

    if (currentUser) {
      void InterviewPersistenceService.saveAnswerRecord(currentUser.id, session.id, answerRecord);
    }
  };

  const handleSkipOptionalStep = (step: InterviewStepDefinition) => {
    mutateSession((prev) => ({
      ...prev,
      skippedQuestionKeys: Array.from(new Set([...prev.skippedQuestionKeys, step.key, step.category])),
      pendingFollowUps: prev.pendingFollowUps.filter((f) => f.target_category !== step.category),
      auditTrail: [
        ...prev.auditTrail.slice(-29),
        {
          id: generateSessionIdentifier("aud"),
          action: `skip_${step.key}`,
          previousState: prev.workflowState,
          newState: step.workflowState,
          createdAt: new Date().toISOString(),
        },
      ],
    }));
  };

  const handleChangeStepIndex = (nextIndex: number) => {
    const steps = InterviewFlowService.getStepsForContributionType(session.contributionType);
    const clamped = Math.max(0, Math.min(steps.length - 1, nextIndex));
    const targetStep = steps[clamped];
    mutateSession((prev) => ({
      ...prev,
      currentStep: targetStep.key,
      workflowState: targetStep.workflowState,
    }));
  };

  const callBackendInterpretation = async (
    questionKey: string,
    text: string
  ): Promise<void> => {
    if (!currentUser || text.trim().length < 3) return;
    setIsInterpreting(true);
    setAiNotice("");

    try {
      const authHeaders = await getAuthHeaders();
      const companyObj = companies.find((c) => c.id === draft.selectedCompanyId);
      const requestId = generateSessionIdentifier("req");

      const response = await fetch("/api/interview/interpret", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
          "X-Idempotency-Key": requestId,
        },
        body: JSON.stringify({
          interviewId: session.id,
          contributionType: session.contributionType,
          mode: activeMode,
          questionKey,
          companyName: companyObj?.name || draft.customCompanyName || undefined,
          text: text.trim().slice(0, 8000),
          answeredCategories: session.answeredCategories,
          skippedCategories: session.skippedQuestionKeys.filter((k) =>
            [
              "compensation",
              "work_environment",
              "career_growth",
              "safety_and_structure",
              "leadership",
              "benefits",
              "general_experience",
              "positive_points",
              "negative_points",
              "additional_comments",
            ].includes(k)
          ),
          followUpCountsByCategory: session.followUpCountsByCategory,
          totalFollowUpsAsked: session.totalFollowUpsAsked,
          askedFollowUpQuestions: session.askedFollowUpQuestions,
          compactContextSummary: InterviewFlowService.buildCompactContextSummary(session),
          requestId,
        }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) {
        const msg =
          payload?.error ||
          "Assistente de organização indisponível neste momento. Continue preenchendo normalmente.";
        setAiNotice(msg);
        return;
      }

      const interpretation = payload as InterviewInterpretationResult;
      const answerId = session.answers[questionKey]?.id || generateSessionIdentifier("ans");
      const now = new Date().toISOString();

      const extractions: InterviewExtractionRecord[] = (interpretation.identified_topics || []).map(
        (topic) => ({
          id: generateSessionIdentifier("ext"),
          interviewId: session.id,
          answerId,
          category: topic.category,
          extractedData: topic.normalized_information,
          evidence: topic.evidence,
          confidence: topic.confidence,
          confirmationStatus: topic.needs_confirmation ? "needs_confirmation" : "confirmed",
          createdAt: now,
        })
      );

      if (extractions.length > 0 && currentUser) {
        void InterviewPersistenceService.saveExtractionRecords(
          currentUser.id,
          session.id,
          extractions
        );
      }

      mutateSession((prev) => {
        const selectedFollowUps = InterviewFlowService.selectNextFollowUps(
          prev,
          interpretation.follow_up_questions || []
        );
        const nextCounts = { ...prev.followUpCountsByCategory };
        const nextAsked = [...prev.askedFollowUpQuestions];
        for (const fq of selectedFollowUps) {
          nextCounts[fq.target_category] = Number(nextCounts[fq.target_category] || 0) + 1;
          nextAsked.push(fq.question);
        }

        const mergedDraft = InterviewFlowService.mergeInterpretationIntoDraft(
          prev.draftPayload,
          interpretation,
          prev.contributionType
        );

        const nextTopics = [
          ...prev.identifiedTopics,
          ...(interpretation.identified_topics || []),
        ].slice(-20);

        return {
          ...prev,
          identifiedTopics: nextTopics,
          missingTopics: interpretation.missing_topics || [],
          contradictions: interpretation.contradictions || [],
          pendingFollowUps: [
            ...prev.pendingFollowUps,
            ...selectedFollowUps,
          ].slice(0, 6),
          followUpCountsByCategory: nextCounts,
          totalFollowUpsAsked: prev.totalFollowUpsAsked + selectedFollowUps.length,
          askedFollowUpQuestions: nextAsked.slice(-20),
          draftPayload: mergedDraft,
        };
      });

      setAiNotice("Relato analisado e estruturado sem alterar suas notas manuais.");
    } catch {
      setAiNotice(
        "Não foi possível conectar ao assistente agora. Todo o seu texto foi mantido no rascunho."
      );
    } finally {
      setIsInterpreting(false);
    }
  };

  const handleAnswerFollowUp = async (
    followUp: InterviewFollowUpQuestion,
    answerText: string
  ) => {
    const now = new Date().toISOString();
    const qKey = `followup_${followUp.target_category}`;
    const answerRecord = {
      id: generateSessionIdentifier("ans"),
      interviewId: session.id,
      questionKey: qKey,
      category: followUp.target_category,
      originalText: answerText,
      editedText: answerText,
      responseMethod: "text" as const,
      status: "answered" as const,
      createdAt: now,
      updatedAt: now,
    };

    mutateSession((prev) => ({
      ...prev,
      workflowState: "clarifying_answers",
      answeredCategories: prev.answeredCategories.includes(followUp.target_category)
        ? prev.answeredCategories
        : [...prev.answeredCategories, followUp.target_category],
      pendingFollowUps: prev.pendingFollowUps.filter((f) => f.question !== followUp.question),
      answers: {
        ...prev.answers,
        [qKey]: answerRecord,
      },
      draftPayload:
        activeMode === "free"
          ? {
              ...prev.draftPayload,
              freeNarrativeText: prev.draftPayload.freeNarrativeText
                ? `${prev.draftPayload.freeNarrativeText}\n${answerText}`
                : answerText,
            }
          : prev.draftPayload,
    }));

    if (currentUser) {
      void InterviewPersistenceService.saveAnswerRecord(currentUser.id, session.id, answerRecord);
    }

    await callBackendInterpretation(qKey, answerText);
  };

  const handleDismissFollowUp = (followUp: InterviewFollowUpQuestion) => {
    mutateSession((prev) => ({
      ...prev,
      skippedQuestionKeys: Array.from(
        new Set([...prev.skippedQuestionKeys, followUp.target_category])
      ),
      pendingFollowUps: prev.pendingFollowUps.filter((f) => f.question !== followUp.question),
    }));
  };

  const handleFreeNarrativeChange = (
    nextText: string,
    transcript?: InterviewTranscriptRecord
  ) => {
    const now = new Date().toISOString();
    const existing = session.answers.free_narrative;
    const answerRecord = {
      id: existing?.id || generateSessionIdentifier("ans"),
      interviewId: session.id,
      questionKey: "free_narrative",
      category: "general_experience" as const,
      originalText: existing?.originalText || transcript?.originalTranscript || nextText,
      editedText: nextText,
      responseMethod: transcript ? ("voice" as const) : ("text" as const),
      status: "answered" as const,
      ...(transcript
        ? { transcript }
        : existing?.transcript
        ? {
            transcript: {
              ...existing.transcript,
              editedTranscript: nextText,
              processingStatus:
                nextText !== existing.transcript.originalTranscript
                  ? ("edited" as const)
                  : existing.transcript.processingStatus,
            },
          }
        : {}),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    mutateSession((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        free_narrative: answerRecord,
      },
      draftPayload: {
        ...prev.draftPayload,
        freeNarrativeText: nextText,
      },
    }));

    if (currentUser && transcript) {
      void InterviewPersistenceService.saveAnswerRecord(currentUser.id, session.id, answerRecord);
    }
  };

  const handleProceedToSummary = () => {
    setModError("");
    setShowReviewSummary(true);
    mutateSession((prev) => ({
      ...prev,
      status: "reviewing",
      workflowState: "reviewing",
    }));
  };

  const runServerFailClosedModeration = async (
    body: Record<string, unknown>
  ): Promise<{ ok: boolean; pendingManualReview?: boolean; reason?: string }> => {
    try {
      const authHeaders = await getAuthHeaders();
      const checkRes = await fetch("/api/content-check", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify(body),
      });

      const checkPayload = await checkRes.json().catch(() => null);
      if (!checkRes.ok || !checkPayload || checkPayload.approved !== true) {
        return {
          ok: false,
          pendingManualReview: Boolean(checkPayload?.pendingManualReview),
          reason:
            checkPayload?.reason ||
            checkPayload?.error ||
            "A verificação automática bloqueou este envio no momento. Revise o texto ou tente novamente em instantes.",
        };
      }

      return {
        ok: true,
        pendingManualReview: Boolean(checkPayload?.pendingManualReview),
      };
    } catch {
      return {
        ok: false,
        pendingManualReview: true,
        reason:
          "Falha ao validar o conteúdo na moderação do servidor. Publicação automática bloqueada por segurança (fail-closed).",
      };
    }
  };

  const resolveCompany = async (): Promise<Company | null> => {
    if (!currentUser) return null;
    if (draft.selectedCompanyId === "NEW") {
      const trimmedName = (draft.customCompanyName || "").trim();
      if (trimmedName.length < 2) {
        setModError("Informe o nome da empresa.");
        return null;
      }

      const targetState = draft.customCompanyState || "SP";
      const targetCity = draft.customCompanyCity || "São Paulo";
      const existingDup = companies.find(
        (c) =>
          c.state === targetState &&
          normalizeLocationName(c.name) === normalizeLocationName(trimmedName) &&
          normalizeLocationName(c.cityName) === normalizeLocationName(targetCity)
      );
      if (existingDup) {
        updateSessionDraft((p) => ({ ...p, selectedCompanyId: existingDup.id }));
        return existingDup;
      }

      const cityMatch = customCityRecords.find(
        (r) => normalizeLocationName(r.nome) === normalizeLocationName(targetCity)
      );

      const created = await createCompanyInFirestore(
        {
          name: trimmedName,
          slug: slugifyCompanyName(trimmedName),
          state: targetState,
          cityName: cityMatch?.nome || targetCity,
          ...(cityMatch?.id ? { cityIbgeId: cityMatch.id } : {}),
          segment: "Serviços",
          description: "Empresa cadastrada pela comunidade de trabalhadores.",
          badgeBgColor: "bg-blue-600",
        },
        currentUser.id,
        isAdmin
      );
      if (onCompanyCreated) onCompanyCreated(created);
      return created;
    }

    const found = companies.find((c) => c.id === draft.selectedCompanyId);
    if (!found) {
      setModError("Selecione uma empresa válida.");
      return null;
    }
    return found;
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submittedOnceRef.current) return;
    setModError("");

    if (!currentUser) {
      openAuthModal();
      return;
    }

    if (currentUser.isSuspended) {
      setModError("Sua conta está suspensa para novas publicações. Contate a moderação.");
      return;
    }

    if (
      draft.userRole.trim().length < 2 ||
      draft.department.trim().length < 2 ||
      !draft.workShift ||
      draft.title.trim().length < 5
    ) {
      setModError(
        "Preencha o cargo, o setor (mín. 2 caracteres), o turno de trabalho e o título da avaliação (mín. 5 caracteres)."
      );
      return;
    }

    // In guided/free modes, enforce explicit worker selection of rating (AI never sets ratings)
    if (activeMode !== "traditional" && draft.generalRating === null) {
      setModError(
        "Escolha sua Nota Geral de 0 a 5 antes de publicar. A IA nunca define notas automaticamente por você."
      );
      return;
    }

    const finalGeneralRating =
      activeMode === "traditional" ? traditionalGeneralRating : Number(draft.generalRating);

    const effectivePros = draft.prosOptOut ? "Prefiro não opinar" : draft.pros.trim();
    const effectiveCons = draft.consOptOut ? "Prefiro não opinar" : draft.cons.trim();
    const cleanFreeComment = draft.freeComment.trim();

    if (!draft.prosOptOut && effectivePros.length < 25) {
      setModError(
        "Escreva os Pontos Positivos (mínimo 25 caracteres) ou marque \"Prefiro não opinar\"."
      );
      return;
    }

    if (!draft.consOptOut && effectiveCons.length < 25) {
      setModError(
        "Escreva os Pontos Negativos / de Atenção (mínimo 25 caracteres) ou marque \"Prefiro não opinar\"."
      );
      return;
    }

    const oneYearAgo = Date.now() - 365 * 24 * 60 * 60 * 1000;
    const duplicate = existingReviews.find(
      (r) =>
        r.companyId === draft.selectedCompanyId &&
        r.userId === currentUser.id &&
        new Date(r.createdAt).getTime() > oneYearAgo
    );
    if (duplicate) {
      setModError("Você já enviou uma avaliação para esta empresa nos últimos 12 meses.");
      return;
    }

    const localMod = runDeterministicContentModeration({
      title: draft.title,
      pros: cleanFreeComment ? `${effectivePros} ${cleanFreeComment}` : effectivePros,
      cons: effectiveCons,
    });
    if (!localMod.approved) {
      setModError(localMod.reason);
      return;
    }

    setIsSubmitting(true);
    try {
      const modResult = await runServerFailClosedModeration({
        contentType: "review",
        title: draft.title,
        role: draft.userRole.trim(),
        department: draft.department.trim(),
        pros: effectivePros,
        cons: effectiveCons,
        ...(cleanFreeComment ? { freeComment: cleanFreeComment } : {}),
      });
      if (!modResult.ok) {
        setModError(modResult.reason || "Conteúdo bloqueado na verificação.");
        setIsSubmitting(false);
        return;
      }

      const targetCompany = await resolveCompany();
      if (!targetCompany) {
        setIsSubmitting(false);
        return;
      }

      submittedOnceRef.current = true;
      persistenceRef.current.cancelPendingSave();

      const unratedPillars = Object.entries(draft.pillarNotApplicable || {})
        .filter(([, isUnrated]) => Boolean(isUnrated))
        .map(([k]) => k as AllCriterionKey);

      const newReview = await createReviewInFirestore(
        {
          companyId: targetCompany.id,
          companyName: targetCompany.name,
          userId: currentUser.id,
          userRole: draft.userRole.trim(),
          department: draft.department.trim(),
          employeeStatus: draft.employeeStatus,
          contractType: draft.contractType,
          workSchedule: draft.workSchedule,
          workShift: draft.workShift as WorkShiftType,
          workYears: draft.workYears,
          experienceYear: draft.experienceYear,
          generalRating: finalGeneralRating,
          categoryRatings: draft.categoryRatings,
          ...(draft.extendedRatings && Object.keys(draft.extendedRatings).length > 0
            ? { extendedRatings: draft.extendedRatings }
            : {}),
          ...(unratedPillars.length > 0 ? { unratedPillars } : {}),
          title: draft.title.trim(),
          pros: effectivePros,
          cons: effectiveCons,
          prosOptOut: draft.prosOptOut,
          consOptOut: draft.consOptOut,
          ...(cleanFreeComment ? { freeComment: cleanFreeComment } : {}),
          originInterviewId: session.contributionId,
          submissionMode: activeMode,
          status: isAdmin ? "approved" : "pending",
          userDisplayName: maskRealName(currentUser.realName),
        },
        targetCompany,
        isAdmin
      );

      await InterviewPersistenceService.markSessionSubmitted(session, newReview.id);

      showToast(
        isAdmin
          ? "Avaliação anônima publicada com sucesso."
          : modResult.pendingManualReview
          ? "Avaliação retida em fila de moderação manual (fail-closed) até revisão da equipe. Acompanhe o status em Meu Perfil."
          : "Avaliação enviada para análise da moderação. Acompanhe o status em Meu Perfil.",
        "success"
      );
      if (onReviewSubmitted) onReviewSubmitted(newReview);
      onClose();
    } catch (err) {
      submittedOnceRef.current = false;
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("DUPLICATE_REVIEW_YEAR")) {
        setModError("Você já registrou uma avaliação para esta empresa nos últimos 12 meses.");
      } else if (msg.includes("DUPLICATE_CNPJ") || msg.includes("DUPLICATE_COMPANY")) {
        setModError("Esta empresa já consta no cadastro. Selecione-a na lista acima.");
      } else {
        setModError("Não foi possível registrar sua avaliação agora. Tente novamente.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submittedOnceRef.current) return;
    setModError("");

    if (!currentUser) {
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      setModError("Sua conta está suspensa para novos envios. Contate a moderação.");
      return;
    }
    if (draft.salRole.trim().length < 2 || draft.salMonthly < 300) {
      setModError("Informe o cargo e o valor mensal válido (mínimo R$ 300).");
      return;
    }

    const localMod = runDeterministicContentModeration({
      title: draft.salRole,
      pros: draft.selectedBenefits.join(", ") || draft.salRole,
      cons: draft.salWorkModel,
    });
    if (!localMod.approved) {
      setModError(localMod.reason);
      return;
    }

    setIsSubmitting(true);
    try {
      const modResult = await runServerFailClosedModeration({
        contentType: "salary",
        role: draft.salRole.trim(),
        companyName:
          draft.selectedCompanyId === "NEW"
            ? (draft.customCompanyName || "").trim()
            : companies.find((c) => c.id === draft.selectedCompanyId)?.name || "",
      });
      if (!modResult.ok) {
        setModError(modResult.reason || "Conteúdo bloqueado na verificação.");
        setIsSubmitting(false);
        return;
      }

      const targetCompany = await resolveCompany();
      if (!targetCompany) {
        setIsSubmitting(false);
        return;
      }

      submittedOnceRef.current = true;
      persistenceRef.current.cancelPendingSave();

      const newSal = await createSalaryInFirestore(
        {
          companyId: targetCompany.id,
          companyName: targetCompany.name,
          role: draft.salRole.trim(),
          seniority: draft.salSeniority,
          contractType: draft.salContract,
          workSchedule: "5x2",
          monthlySalary: Number(draft.salMonthly),
          yearlyBonus: draft.salYearlyBonus > 0 ? Number(draft.salYearlyBonus) : undefined,
          benefits: draft.selectedBenefits,
          workModel: draft.salWorkModel,
          city: targetCompany.cityName,
          state: targetCompany.state,
          userDisplayName: "Trabalhador Anônimo",
          originInterviewId: session.contributionId,
          submissionMode: activeMode,
          status: isAdmin ? "approved" : "pending",
        },
        currentUser.id,
        targetCompany,
        isAdmin
      );

      await InterviewPersistenceService.markSessionSubmitted(session, newSal.id);

      showToast(
        isAdmin
          ? "Salário publicado na pesquisa salarial."
          : modResult.pendingManualReview
          ? "Salário encaminhado para revisão manual (fail-closed) antes de integrar as estatísticas."
          : "Salário enviado para moderação! Após validação, será exibido nas estatísticas públicas.",
        "success"
      );
      if (onSalarySubmitted) onSalarySubmitted(newSal);
      onClose();
    } catch (err) {
      submittedOnceRef.current = false;
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("DUPLICATE_COMPANY") || msg.includes("DUPLICATE_CNPJ")) {
        setModError("Esta empresa já existe no catálogo. Selecione-a na lista.");
      } else {
        setModError("Erro ao registrar salário. Tente novamente.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || submittedOnceRef.current) return;
    setModError("");

    if (!currentUser) {
      openAuthModal();
      return;
    }
    if (currentUser.isSuspended) {
      setModError("Sua conta está suspensa para novos envios. Contate a moderação.");
      return;
    }
    if (draft.intRole.trim().length < 2 || draft.intAdvice.trim().length < 10) {
      setModError("Informe o cargo e recomendações com pelo menos 10 caracteres.");
      return;
    }

    const stagesArray = draft.intStages
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const questionsArray = [draft.intQuestion1.trim(), draft.intQuestion2.trim()].filter(
      (q) => q.length > 0
    );

    const localMod = runDeterministicContentModeration({
      title: draft.intRole,
      pros: stagesArray.join(", ") || draft.intRole,
      cons: `${draft.intAdvice} ${questionsArray.join(" ")}`,
    });
    if (!localMod.approved) {
      setModError(localMod.reason);
      return;
    }

    setIsSubmitting(true);
    try {
      const modResult = await runServerFailClosedModeration({
        contentType: "interview",
        role: draft.intRole.trim(),
        advice: draft.intAdvice.trim(),
        stages: stagesArray,
        questionsAsked: questionsArray,
      });
      if (!modResult.ok) {
        setModError(modResult.reason || "Conteúdo bloqueado na verificação.");
        setIsSubmitting(false);
        return;
      }

      const targetCompany = await resolveCompany();
      if (!targetCompany) {
        setIsSubmitting(false);
        return;
      }

      submittedOnceRef.current = true;
      persistenceRef.current.cancelPendingSave();

      const newInt = await createInterviewInFirestore(
        {
          companyId: targetCompany.id,
          companyName: targetCompany.name,
          role: draft.intRole.trim(),
          experience: draft.intExperience,
          difficulty: draft.intDifficulty,
          gotOffer: draft.intGotOffer,
          durationWeeks: Number(draft.intDurationWeeks) || 2,
          stages: stagesArray.length > 0 ? stagesArray : ["Entrevista inicial"],
          questionsAsked: questionsArray,
          advice: draft.intAdvice.trim(),
          userDisplayName: "Candidato Anônimo",
          originInterviewId: session.contributionId,
          submissionMode: activeMode,
          status: isAdmin ? "approved" : "pending",
        },
        currentUser.id,
        targetCompany,
        isAdmin
      );

      await InterviewPersistenceService.markSessionSubmitted(session, newInt.id);

      showToast(
        isAdmin
          ? "Relato de entrevista publicado com sucesso."
          : modResult.pendingManualReview
          ? "Relato de entrevista enviado para moderação manual (fail-closed). Acompanhe o status em Meu Perfil."
          : "Relato de entrevista enviado para moderação! Acompanhe o status em Meu Perfil.",
        "success"
      );
      if (onInterviewSubmitted) onInterviewSubmitted(newInt);
      onClose();
    } catch (err) {
      submittedOnceRef.current = false;
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("DUPLICATE_COMPANY") || msg.includes("DUPLICATE_CNPJ")) {
        setModError("Esta empresa já existe no catálogo. Selecione-a na lista.");
      } else {
        setModError("Erro ao registrar relato de entrevista. Tente novamente.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUnifiedSummarySubmit = (e: React.FormEvent) => {
    if (activeTab === "salary") return handleSubmitSalary(e);
    if (activeTab === "interview") return handleSubmitInterview(e);
    return handleSubmitReview(e);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-review-modal-title"
      onClick={handleCloseModal}
    >
      <div
        className="relative w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden my-6 max-h-[92vh] flex flex-col text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="new-review-modal-title"
                className="font-extrabold text-lg text-slate-900 dark:text-white"
              >
                Enviar Contribuição Anônima
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Compartilhe sua experiência real de trabalho no Brasil com identidade sigilosa.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Fechar janela"
            className="p-2 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!currentUser ? (
          <div className="p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div className="max-w-md mx-auto space-y-2">
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Autenticação necessária para publicar
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Para evitar avaliações automatizadas ou falsas, exigimos verificação única de conta Google. Seu nome civil e e-mail jamais aparecem ao público ou para a empresa avaliada.
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Agora não
              </button>
              <button
                type="button"
                onClick={openAuthModal}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Entrar com Google</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Contribution Type Tabs */}
            <div className="px-6 pt-3 pb-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 overflow-x-auto shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("review");
                  setModError("");
                  setShowReviewSummary(false);
                }}
                className={`px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 shrink-0 cursor-pointer ${
                  activeTab === "review"
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Star className="w-4 h-4" />
                <span>Avaliar Empresa</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("salary");
                  setModError("");
                  setShowReviewSummary(false);
                }}
                className={`px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 shrink-0 cursor-pointer ${
                  activeTab === "salary"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>Informar Salário</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("interview");
                  setModError("");
                  setShowReviewSummary(false);
                }}
                className={`px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 shrink-0 cursor-pointer ${
                  activeTab === "interview"
                    ? "bg-slate-900 dark:bg-slate-700 text-white"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <MessageSquareQuote className="w-4 h-4" />
                <span>Relatar Entrevista</span>
              </button>
            </div>

            {/* 3-Mode Input Switcher Bar */}
            <div
              role="tablist"
              aria-label="Modo de preenchimento da contribuição"
              className="px-6 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-2 shrink-0"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMode === "interview"}
                  onClick={() => handleSwitchMode("interview")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    activeMode === "interview"
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Entrevista Guiada</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                      activeMode === "interview"
                        ? "bg-blue-500 text-white"
                        : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
                    }`}
                  >
                    Recomendado
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMode === "free"}
                  onClick={() => handleSwitchMode("free")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    activeMode === "free"
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Relato Livre</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeMode === "traditional"}
                  onClick={() => handleSwitchMode("traditional")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    activeMode === "traditional"
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Formulário Tradicional</span>
                </button>
              </div>

              {saveBadgeText && (
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                  <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{saveBadgeText}</span>
                </span>
              )}
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              {/* Recoverable Draft Banner */}
              {recoverableDraft && (
                <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200 font-semibold">
                    <RotateCcw className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>
                      Encontramos um rascunho não enviado ({recoverableDraft.completionPercentage}% concluído). Deseja continuar de onde parou?
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDiscardRecoveredDraft}
                      className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Começar novo
                    </button>
                    <button
                      type="button"
                      onClick={handleResumeRecoveredDraft}
                      className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
                    >
                      Continuar rascunho
                    </button>
                  </div>
                </div>
              )}

              {/* Anonymity Notice */}
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-semibold">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Identificação pública:</span>
                </div>
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  {maskRealName(currentUser.realName)} (Anônimo)
                </span>
              </div>

              {!isAdmin && (
                <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-900 dark:text-blue-200">
                  Todas as contribuições passam por verificação automatizada e revisão de moderação antes da exibição pública.
                </div>
              )}

              {aiNotice && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-900 dark:text-amber-200"
                >
                  {aiNotice}
                </div>
              )}

              {/* Searchable Company Picker */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                  Empresa *
                </label>
                <SearchableCompanySelect
                  companies={companies}
                  value={draft.selectedCompanyId}
                  onChange={(val) =>
                    updateSessionDraft((p) => ({ ...p, selectedCompanyId: val }))
                  }
                  ariaLabel="Empresa avaliada"
                  accentClass="border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  extraOption={{
                    value: "NEW",
                    label: "+ Cadastrar outra empresa no Brasil",
                  }}
                />

                {draft.selectedCompanyId === "NEW" && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3 mt-2">
                    <input
                      type="text"
                      placeholder="Nome da empresa..."
                      value={draft.customCompanyName || ""}
                      onChange={(e) =>
                        updateSessionDraft((p) => ({ ...p, customCompanyName: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-semibold"
                      required
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select
                        value={draft.customCompanyState || "SP"}
                        onChange={(e) =>
                          updateSessionDraft((p) => ({
                            ...p,
                            customCompanyState: e.target.value as UFState,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
                      >
                        {BRAZIL_STATES.map((s) => (
                          <option key={s.uf} value={s.uf}>
                            {s.name} ({s.uf})
                          </option>
                        ))}
                      </select>
                      <select
                        value={draft.customCompanyCity || "São Paulo"}
                        onChange={(e) =>
                          updateSessionDraft((p) => ({ ...p, customCompanyCity: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
                      >
                        {customCityRecords.map((c) => (
                          <option key={c.id || c.nome} value={c.nome}>
                            {c.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* MODE 1 (ENTREVISTA GUIADA) OR MODE 2 (RELATO LIVRE) -> REVIEW SUMMARY STEP */}
              {activeMode !== "traditional" && showReviewSummary && (
                <ReviewSummaryStep
                  session={session}
                  companies={companies}
                  modError={modError}
                  isSubmitting={isSubmitting}
                  isAdmin={Boolean(isAdmin)}
                  onUpdateDraft={updateSessionDraft}
                  onBackToEdit={() => {
                    setShowReviewSummary(false);
                    setModError("");
                  }}
                  onCancel={handleCloseModal}
                  onSubmitFinal={handleUnifiedSummarySubmit}
                />
              )}

              {/* MODE 1: ENTREVISTA GUIADA */}
              {activeMode === "interview" && !showReviewSummary && (
                <GuidedInterviewPanel
                  session={session}
                  companies={companies}
                  capabilities={capabilities}
                  isInterpreting={isInterpreting}
                  onUpdateDraft={updateSessionDraft}
                  onSaveStepAnswer={handleSaveStepAnswer}
                  onSkipOptionalStep={handleSkipOptionalStep}
                  onChangeStepIndex={handleChangeStepIndex}
                  onRequestAiInterpretation={(step, txt) =>
                    callBackendInterpretation(step.key, txt)
                  }
                  onAnswerFollowUp={handleAnswerFollowUp}
                  onDismissFollowUp={handleDismissFollowUp}
                  onProceedToSummary={handleProceedToSummary}
                />
              )}

              {/* MODE 2: RELATO LIVRE */}
              {activeMode === "free" && !showReviewSummary && (
                <FreeNarrativePanel
                  session={session}
                  capabilities={capabilities}
                  isInterpreting={isInterpreting}
                  onNarrativeChange={handleFreeNarrativeChange}
                  onOrganizeWithAi={() =>
                    callBackendInterpretation("free_narrative", draft.freeNarrativeText)
                  }
                  onAnswerFollowUp={handleAnswerFollowUp}
                  onDismissFollowUp={handleDismissFollowUp}
                  onProceedToSummary={handleProceedToSummary}
                />
              )}

              {/* MODE 3: FORMULÁRIO TRADICIONAL (100% PRESERVADO) */}
              {activeMode === "traditional" && activeTab === "review" && (
                <form onSubmit={handleSubmitReview} className="space-y-5">
                  <div
                    aria-label="Progresso do preenchimento da avaliação"
                    className="grid grid-cols-3 gap-2"
                  >
                    {[
                      {
                        label: "1. Cargo, Setor e Turno",
                        done: step1Complete,
                        target: step1Ref,
                      },
                      {
                        label: "2. Notas 0–5",
                        done: step2Complete,
                        target: step2Ref,
                      },
                      {
                        label: "3. Relato",
                        done: step3Complete,
                        target: step3Ref,
                      },
                    ].map((st) => (
                      <button
                        key={st.label}
                        type="button"
                        onClick={() =>
                          st.target.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                        }
                        className={`px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          st.done
                            ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                        }`}
                      >
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            st.done
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-slate-400 dark:text-slate-500"
                          }`}
                        />
                        <span className="truncate">{st.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Bloco 1: Cargo, Vínculo e Turno */}
                  <div
                    ref={step1Ref}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>1. Seu Cargo, Setor, Turno e Vínculo</span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Fica destacado no cabeçalho da avaliação
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label
                          htmlFor="review-user-role"
                          className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
                        >
                          Seu Cargo / Função *
                        </label>
                        <input
                          id="review-user-role"
                          type="text"
                          placeholder="Ex: Analista Financeiro, Operador..."
                          value={draft.userRole}
                          onChange={(e) =>
                            updateSessionDraft((p) => ({ ...p, userRole: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                          required
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="review-department"
                          className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5"
                        >
                          Setor / Área *
                        </label>
                        <input
                          id="review-department"
                          type="text"
                          list="new-review-departments"
                          placeholder="Ex: Produção, Fundição, TI..."
                          value={draft.department}
                          onChange={(e) =>
                            updateSessionDraft((p) => ({ ...p, department: e.target.value }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                          required
                        />
                        <datalist id="new-review-departments">
                          {WORK_DEPARTMENTS.map((dept) => (
                            <option key={dept} value={dept} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                          Vínculo com a Empresa *
                        </label>
                        <div
                          className="grid grid-cols-2 gap-2"
                          role="group"
                          aria-label="Vínculo com a empresa"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateSessionDraft((p) => ({ ...p, employeeStatus: "current" }))
                            }
                            aria-pressed={draft.employeeStatus === "current"}
                            className={`px-2.5 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                              draft.employeeStatus === "current"
                                ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                            }`}
                          >
                            Atual
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateSessionDraft((p) => ({ ...p, employeeStatus: "former" }))
                            }
                            aria-pressed={draft.employeeStatus === "former"}
                            className={`px-2.5 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                              draft.employeeStatus === "former"
                                ? "bg-slate-800 dark:bg-slate-600 text-white border-slate-800 dark:border-slate-600 shadow-xs"
                                : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                            }`}
                          >
                            Ex-trabalhador
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-2">
                        <label
                          htmlFor="review-work-shift"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1"
                        >
                          <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>Turno de Trabalho *</span>
                        </label>
                        <select
                          id="review-work-shift"
                          value={draft.workShift}
                          onChange={(e) =>
                            updateSessionDraft((p) => ({
                              ...p,
                              workShift: e.target.value as WorkShiftType | "",
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
                          required
                        >
                          <option value="">Selecione o turno...</option>
                          {WORK_SHIFTS.map((sh) => (
                            <option key={sh.value} value={sh.value}>
                              {sh.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Regime
                        </label>
                        <select
                          value={draft.contractType}
                          onChange={(e) =>
                            updateSessionDraft((p) => ({
                              ...p,
                              contractType: e.target.value as ContractType,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold"
                        >
                          {CONTRACT_TYPES.map((ct) => (
                            <option key={ct.value} value={ct.value}>
                              {ct.value}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Tempo / Ano
                        </label>
                        <div className="flex gap-1.5">
                          <select
                            aria-label="Tempo de casa"
                            value={draft.workYears}
                            onChange={(e) =>
                              updateSessionDraft((p) => ({
                                ...p,
                                workYears: e.target.value as InterviewDraftPayload["workYears"],
                              }))
                            }
                            className="w-full px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold"
                          >
                            <option value="< 1 ano">&lt; 1 ano</option>
                            <option value="1 a 2 anos">1-2 anos</option>
                            <option value="3 a 5 anos">3-5 anos</option>
                            <option value="mais de 5 anos">&gt; 5 anos</option>
                          </select>
                          <input
                            aria-label="Ano base"
                            type="number"
                            min="2015"
                            max="2026"
                            value={draft.experienceYear}
                            onChange={(e) =>
                              updateSessionDraft((p) => ({
                                ...p,
                                experienceYear: Number(e.target.value),
                              }))
                            }
                            className="w-16 px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bloco 2: Nota Geral 0..5 e 6 Pilares Canônicos */}
                  <div
                    ref={step2Ref}
                    className="p-4 rounded-2xl bg-gradient-to-br from-blue-50/80 via-white to-slate-50 dark:from-blue-950/30 dark:via-slate-900 dark:to-slate-900 border border-blue-200 dark:border-blue-900/60 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400 block">
                          2. Sua Nota (de 0 a 5)
                        </span>
                        <span className="font-bold text-base text-slate-900 dark:text-white block mt-0.5">
                          Nota Geral da Experiência
                        </span>
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          {traditionalGeneralRating === 0
                            ? "0 — Experiência crítica / zero estrelas"
                            : traditionalGeneralRating === 1
                            ? "1 — Muito insatisfeito"
                            : traditionalGeneralRating === 2
                            ? "2 — Abaixo do esperado"
                            : traditionalGeneralRating === 3
                            ? "3 — Regular / Misto"
                            : traditionalGeneralRating === 4
                            ? "4 — Boa experiência"
                            : "5 — Excelente ambiente"}
                        </span>
                      </div>

                      <div className="flex flex-col items-start sm:items-end gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`font-black text-3xl tabular-nums ${
                              traditionalGeneralRating === 0
                                ? "text-rose-700 dark:text-rose-400"
                                : traditionalGeneralRating <= 2
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-blue-700 dark:text-blue-400"
                            }`}
                          >
                            {traditionalGeneralRating}.0
                          </span>
                          <StarRating
                            rating={traditionalGeneralRating}
                            interactive
                            allowZero
                            onChange={(val) =>
                              updateSessionDraft((p) => ({
                                ...p,
                                generalRating: val,
                                ratingUnknown: false,
                              }))
                            }
                            size="lg"
                          />
                        </div>
                        <div
                          className="flex items-center gap-1"
                          role="group"
                          aria-label="Seleção rápida nota geral"
                        >
                          {[0, 1, 2, 3, 4, 5].map((score) => (
                            <button
                              key={score}
                              type="button"
                              onClick={() =>
                                updateSessionDraft((p) => ({
                                  ...p,
                                  generalRating: score,
                                  ratingUnknown: false,
                                }))
                              }
                              aria-label={`Nota ${score}`}
                              aria-pressed={traditionalGeneralRating === score}
                              className={`w-7 h-7 rounded-lg text-xs font-extrabold tabular-nums border transition-colors cursor-pointer ${
                                traditionalGeneralRating === score
                                  ? score === 0
                                    ? "bg-rose-600 text-white border-rose-600"
                                    : "bg-blue-600 text-white border-blue-600"
                                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                              }`}
                            >
                              {score}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-blue-100 dark:border-blue-900/50">
                      {WORK_PILLARS.map((pillar) => (
                        <div
                          key={pillar.key}
                          className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                              {pillar.label}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                              Nota: {draft.categoryRatings[pillar.key]}/5
                            </span>
                          </div>
                          <StarRating
                            rating={draft.categoryRatings[pillar.key]}
                            interactive
                            allowZero
                            onChange={(val) =>
                              updateSessionDraft((p) => ({
                                ...p,
                                categoryRatings: { ...p.categoryRatings, [pillar.key]: val },
                              }))
                            }
                            size="sm"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bloco 3: Relato estruturado + comentário livre */}
                  <div ref={step3Ref} className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                        Título Resumo *
                      </label>
                      <input
                        type="text"
                        minLength={5}
                        placeholder="Ex: Bons benefícios e pagamento em dia, mas a rotina do 2º turno exige bastante"
                        value={draft.title}
                        onChange={(e) =>
                          updateSessionDraft((p) => ({ ...p, title: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm font-medium focus:border-blue-500 focus:outline-none"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-sm font-bold text-emerald-900 dark:text-emerald-300">
                            Pontos Positivos *
                          </label>
                          <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-400 tabular-nums">
                            {draft.prosOptOut ? "Opcional (não opinar)" : `${draft.pros.trim().length}/25 mín.`}
                          </span>
                        </div>
                        <textarea
                          rows={4}
                          minLength={draft.prosOptOut ? undefined : 25}
                          disabled={draft.prosOptOut}
                          placeholder={
                            draft.prosOptOut
                              ? "Marcado como: Prefiro não opinar sobre pontos positivos."
                              : "Descreva benefícios, clima entre colegas, pontualidade..."
                          }
                          value={draft.prosOptOut ? "" : draft.pros}
                          onChange={(e) =>
                            updateSessionDraft((p) => ({ ...p, pros: e.target.value }))
                          }
                          className="w-full p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-800 disabled:bg-slate-100 dark:disabled:bg-slate-900 disabled:text-slate-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none focus:border-emerald-500 focus:outline-none"
                          required={!draft.prosOptOut}
                        />
                        <label className="flex items-center gap-2 text-xs font-semibold text-emerald-950 dark:text-emerald-200 cursor-pointer select-none pt-0.5">
                          <input
                            type="checkbox"
                            checked={draft.prosOptOut}
                            onChange={(e) =>
                              updateSessionDraft((p) => ({ ...p, prosOptOut: e.target.checked }))
                            }
                            className="w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>Não há pontos positivos / Prefiro não opinar</span>
                        </label>
                      </div>

                      <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/30 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-sm font-bold text-amber-900 dark:text-amber-300">
                            Pontos Negativos / Atenção *
                          </label>
                          <span className="text-[11px] font-bold text-amber-800 dark:text-amber-400 tabular-nums">
                            {draft.consOptOut ? "Opcional (não opinar)" : `${draft.cons.trim().length}/25 mín.`}
                          </span>
                        </div>
                        <textarea
                          rows={4}
                          minLength={draft.consOptOut ? undefined : 25}
                          disabled={draft.consOptOut}
                          placeholder={
                            draft.consOptOut
                              ? "Marcado como: Prefiro não opinar sobre pontos negativos."
                              : "Desafios de jornada, metas ou processos sem citar nomes de pessoas..."
                          }
                          value={draft.consOptOut ? "" : draft.cons}
                          onChange={(e) =>
                            updateSessionDraft((p) => ({ ...p, cons: e.target.value }))
                          }
                          className="w-full p-3 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-800 disabled:bg-slate-100 dark:disabled:bg-slate-900 disabled:text-slate-500 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none focus:border-amber-500 focus:outline-none"
                          required={!draft.consOptOut}
                        />
                        <label className="flex items-center gap-2 text-xs font-semibold text-amber-950 dark:text-amber-200 cursor-pointer select-none pt-0.5">
                          <input
                            type="checkbox"
                            checked={draft.consOptOut}
                            onChange={(e) =>
                              updateSessionDraft((p) => ({ ...p, consOptOut: e.target.checked }))
                            }
                            className="w-4 h-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                          />
                          <span>Não há pontos negativos / Prefiro não opinar</span>
                        </label>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <PenLine className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          <span>Escreva livremente sobre sua experiência (Opcional)</span>
                        </label>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {draft.freeComment.length}/2500
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        maxLength={2500}
                        placeholder="Espaço aberto: conte sua rotina por turno, cultura da equipe, dicas para quem vai entrar..."
                        value={draft.freeComment}
                        onChange={(e) =>
                          updateSessionDraft((p) => ({ ...p, freeComment: e.target.value }))
                        }
                        className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm resize-none focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {modError && (
                    <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-semibold flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <span>{modError}</span>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={handleCloseModal}
                      className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {isSubmitting
                          ? "Verificando e enviando..."
                          : isAdmin
                          ? "Publicar Avaliação"
                          : "Enviar para Moderação"}
                      </span>
                    </button>
                  </div>
                </form>
              )}

              {/* TRADITIONAL SALARY TAB */}
              {activeMode === "traditional" && activeTab === "salary" && (
                <SalaryFormTab
                  salRole={draft.salRole}
                  setSalRole={(val) => updateSessionDraft((p) => ({ ...p, salRole: val }))}
                  salSeniority={draft.salSeniority}
                  setSalSeniority={(val) => updateSessionDraft((p) => ({ ...p, salSeniority: val }))}
                  salContract={draft.salContract}
                  setSalContract={(val) => updateSessionDraft((p) => ({ ...p, salContract: val }))}
                  salMonthly={draft.salMonthly}
                  setSalMonthly={(val) => updateSessionDraft((p) => ({ ...p, salMonthly: val }))}
                  salYearlyBonus={draft.salYearlyBonus}
                  setSalYearlyBonus={(val) =>
                    updateSessionDraft((p) => ({ ...p, salYearlyBonus: val }))
                  }
                  salWorkModel={draft.salWorkModel}
                  setSalWorkModel={(val) =>
                    updateSessionDraft((p) => ({ ...p, salWorkModel: val }))
                  }
                  selectedBenefits={draft.selectedBenefits}
                  toggleBenefit={(benefit) =>
                    updateSessionDraft((p) => ({
                      ...p,
                      selectedBenefits: p.selectedBenefits.includes(benefit)
                        ? p.selectedBenefits.filter((b) => b !== benefit)
                        : [...p.selectedBenefits, benefit],
                    }))
                  }
                  modError={modError}
                  isSubmitting={isSubmitting}
                  isAdmin={Boolean(isAdmin)}
                  onSubmit={handleSubmitSalary}
                  onCancel={handleCloseModal}
                />
              )}

              {/* TRADITIONAL INTERVIEW TAB */}
              {activeMode === "traditional" && activeTab === "interview" && (
                <InterviewFormTab
                  intRole={draft.intRole}
                  setIntRole={(val) => updateSessionDraft((p) => ({ ...p, intRole: val }))}
                  intExperience={draft.intExperience}
                  setIntExperience={(val) =>
                    updateSessionDraft((p) => ({ ...p, intExperience: val }))
                  }
                  intDifficulty={draft.intDifficulty}
                  setIntDifficulty={(val) =>
                    updateSessionDraft((p) => ({ ...p, intDifficulty: val }))
                  }
                  intGotOffer={draft.intGotOffer}
                  setIntGotOffer={(val) => updateSessionDraft((p) => ({ ...p, intGotOffer: val }))}
                  intDurationWeeks={draft.intDurationWeeks}
                  setIntDurationWeeks={(val) =>
                    updateSessionDraft((p) => ({ ...p, intDurationWeeks: val }))
                  }
                  intStages={draft.intStages}
                  setIntStages={(val) => updateSessionDraft((p) => ({ ...p, intStages: val }))}
                  intQuestion1={draft.intQuestion1}
                  setIntQuestion1={(val) =>
                    updateSessionDraft((p) => ({ ...p, intQuestion1: val }))
                  }
                  intQuestion2={draft.intQuestion2}
                  setIntQuestion2={(val) =>
                    updateSessionDraft((p) => ({ ...p, intQuestion2: val }))
                  }
                  intAdvice={draft.intAdvice}
                  setIntAdvice={(val) => updateSessionDraft((p) => ({ ...p, intAdvice: val }))}
                  modError={modError}
                  isSubmitting={isSubmitting}
                  isAdmin={Boolean(isAdmin)}
                  onSubmit={handleSubmitInterview}
                  onCancel={handleCloseModal}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
