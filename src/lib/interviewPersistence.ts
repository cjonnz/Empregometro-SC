import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db, notifyMissingFirestoreIndex } from "./firebase";
import type {
  ContributionInputMode,
  ContributionKind,
  InterviewAnswerRecord,
  InterviewAuditEntry,
  InterviewCategory,
  InterviewDraftPayload,
  InterviewExtractionRecord,
  InterviewFollowUpQuestion,
  InterviewSession,
  InterviewWorkflowState,
} from "../types";

const LOCAL_DRAFT_PREFIX = "empregometro_interview_draft_v1";
const knownRemoteSessions = new Set<string>();
const knownRemoteAnswers = new Set<string>();

function localDraftKey(uid: string, contributionType: ContributionKind): string {
  return `${LOCAL_DRAFT_PREFIX}_${uid}_${contributionType}`;
}

export function generateSessionIdentifier(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createDefaultDraftPayload(companyId: string = ""): InterviewDraftPayload {
  return {
    selectedCompanyId: companyId,
    customCompanyName: "",
    customCompanyState: "SP",
    customCompanyCity: "São Paulo",
    userRole: "",
    department: "",
    employeeStatus: "current",
    contractType: "CLT",
    workSchedule: "5x2",
    workShift: "",
    workYears: "1 a 2 anos",
    experienceYear: new Date().getFullYear(),
    generalRating: null,
    ratingUnknown: false,
    categoryRatings: {
      salario: 0,
      beneficios: 0,
      ambiente: 0,
      lideranca: 0,
      crescimento: 0,
      seguranca: 0,
    },
    extendedRatings: {},
    pillarNotApplicable: {},
    title: "",
    pros: "",
    cons: "",
    prosOptOut: false,
    consOptOut: false,
    freeComment: "",
    salRole: "",
    salSeniority: "Pleno",
    salContract: "CLT",
    salMonthly: 5000,
    salYearlyBonus: 0,
    salWorkModel: "Presencial",
    selectedBenefits: ["Vale Refeição (VR)", "Plano de Saúde"],
    intRole: "",
    intExperience: "Positiva",
    intDifficulty: "Médio",
    intGotOffer: "Recebeu e aceitou",
    intDurationWeeks: 2,
    intStages: "Triagem inicial, Entrevista técnica, Conversa final",
    intQuestion1: "",
    intQuestion2: "",
    intAdvice: "",
    freeNarrativeText: "",
  };
}

export function createNewInterviewSession(params: {
  userId: string;
  contributionType: ContributionKind;
  companyId?: string;
  activeMode?: ContributionInputMode;
}): InterviewSession {
  const now = new Date().toISOString();
  const interviewId = generateSessionIdentifier("intv");
  const contributionId = generateSessionIdentifier("contrib");
  const firstStep =
    params.contributionType === "salary" || params.contributionType === "interview"
      ? "company"
      : "company";

  const initialAudit: InterviewAuditEntry = {
    id: generateSessionIdentifier("aud"),
    action: "session_started",
    previousState: "none",
    newState: "draft",
    createdAt: now,
  };

  return {
    id: interviewId,
    userId: params.userId,
    contributionId,
    contributionType: params.contributionType,
    activeMode: params.activeMode ?? "interview",
    companyId: params.companyId || "",
    currentStep: firstStep,
    workflowState: "draft",
    status: "draft",
    completionPercentage: 0,
    answeredCategories: [],
    skippedQuestionKeys: [],
    followUpCountsByCategory: {},
    totalFollowUpsAsked: 0,
    askedFollowUpQuestions: [],
    pendingFollowUps: [],
    identifiedTopics: [],
    missingTopics: [],
    contradictions: [],
    answers: {},
    draftPayload: createDefaultDraftPayload(params.companyId || ""),
    auditTrail: [initialAudit],
    createdAt: now,
    updatedAt: now,
  };
}

function toIsoString(value: unknown, fallback?: string): string {
  if (!value) return fallback || new Date().toISOString();
  if (typeof value === "string") return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate?: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback || new Date().toISOString();
}

function clampString(val: unknown, max: number): string {
  return String(val ?? "").slice(0, max);
}

/**
 * Remove valores undefined recursivamente (o Firestore rejeita undefined).
 */
function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (input && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

function sanitizeDraftPayloadForFirestore(draft: InterviewDraftPayload): Record<string, unknown> {
  const clean = stripUndefined({
    selectedCompanyId: clampString(draft.selectedCompanyId, 128),
    ...(draft.customCompanyName ? { customCompanyName: clampString(draft.customCompanyName, 140) } : {}),
    ...(draft.customCompanyState ? { customCompanyState: draft.customCompanyState } : {}),
    ...(draft.customCompanyCity ? { customCompanyCity: clampString(draft.customCompanyCity, 120) } : {}),
    userRole: clampString(draft.userRole, 120),
    department: clampString(draft.department, 100),
    employeeStatus: draft.employeeStatus,
    contractType: draft.contractType,
    workSchedule: draft.workSchedule,
    workShift: draft.workShift,
    workYears: draft.workYears,
    experienceYear: Math.round(Number(draft.experienceYear) || new Date().getFullYear()),
    generalRating:
      draft.generalRating === null || draft.generalRating === undefined
        ? null
        : Math.max(0, Math.min(5, Math.round(Number(draft.generalRating) * 2) / 2)),
    ratingUnknown: Boolean(draft.ratingUnknown),
    categoryRatings: {
      salario: Math.max(0, Math.min(5, Math.round(Number(draft.categoryRatings?.salario ?? 0)))),
      beneficios: Math.max(0, Math.min(5, Math.round(Number(draft.categoryRatings?.beneficios ?? 0)))),
      ambiente: Math.max(0, Math.min(5, Math.round(Number(draft.categoryRatings?.ambiente ?? 0)))),
      lideranca: Math.max(0, Math.min(5, Math.round(Number(draft.categoryRatings?.lideranca ?? 0)))),
      crescimento: Math.max(0, Math.min(5, Math.round(Number(draft.categoryRatings?.crescimento ?? 0)))),
      seguranca: Math.max(0, Math.min(5, Math.round(Number(draft.categoryRatings?.seguranca ?? 0)))),
    },
    extendedRatings: Object.fromEntries(
      Object.entries(draft.extendedRatings || {})
        .filter(([, val]) => typeof val === "number" && Number.isFinite(val))
        .map(([k, val]) => [k, Math.max(0, Math.min(5, Math.round(Number(val))))])
    ),
    pillarNotApplicable: draft.pillarNotApplicable || {},
    title: clampString(draft.title, 180),
    pros: clampString(draft.pros, 2500),
    cons: clampString(draft.cons, 2500),
    prosOptOut: Boolean(draft.prosOptOut),
    consOptOut: Boolean(draft.consOptOut),
    freeComment: clampString(draft.freeComment, 2500),
    salRole: clampString(draft.salRole, 120),
    salSeniority: draft.salSeniority,
    salContract: draft.salContract,
    salMonthly: Number(draft.salMonthly) || 0,
    salYearlyBonus: Number(draft.salYearlyBonus) || 0,
    salWorkModel: draft.salWorkModel,
    selectedBenefits: (draft.selectedBenefits || []).slice(0, 15),
    intRole: clampString(draft.intRole, 120),
    intExperience: draft.intExperience,
    intDifficulty: draft.intDifficulty,
    intGotOffer: draft.intGotOffer,
    intDurationWeeks: Math.max(1, Math.min(52, Math.round(Number(draft.intDurationWeeks) || 2))),
    intStages: clampString(draft.intStages, 600),
    intQuestion1: clampString(draft.intQuestion1, 400),
    intQuestion2: clampString(draft.intQuestion2, 400),
    intAdvice: clampString(draft.intAdvice, 2000),
    freeNarrativeText: clampString(draft.freeNarrativeText, 8000),
  });
  return clean;
}

function sanitizeSessionForFirestore(
  session: InterviewSession,
  isCreate: boolean
): Record<string, unknown> {
  const followUpCounts: Record<string, number> = {};
  for (const [k, v] of Object.entries(session.followUpCountsByCategory || {}).slice(0, 10)) {
    followUpCounts[k] = Math.max(0, Math.min(20, Math.round(Number(v) || 0)));
  }

  const baseFields: Record<string, unknown> = {
    activeMode: session.activeMode,
    companyId: clampString(session.companyId || session.draftPayload?.selectedCompanyId || "", 128),
    currentStep: clampString(session.currentStep || "company", 80),
    workflowState: session.workflowState as InterviewWorkflowState,
    status: session.status,
    completionPercentage: Math.max(0, Math.min(100, Math.round(Number(session.completionPercentage) || 0))),
    answeredCategories: (session.answeredCategories || []).slice(0, 10),
    skippedQuestionKeys: (session.skippedQuestionKeys || []).slice(0, 20),
    followUpCountsByCategory: followUpCounts,
    totalFollowUpsAsked: Math.max(0, Math.min(20, Math.round(Number(session.totalFollowUpsAsked) || 0))),
    askedFollowUpQuestions: (session.askedFollowUpQuestions || []).slice(0, 20).map((q) => clampString(q, 350)),
    pendingFollowUps: (session.pendingFollowUps || []).slice(0, 12).map((item: InterviewFollowUpQuestion) => ({
      target_category: item.target_category,
      question: clampString(item.question, 320),
      reason: clampString(item.reason, 240),
      priority: item.priority,
    })),
    identifiedTopics: (session.identifiedTopics || []).slice(0, 20).map((t) => ({
      category: t.category,
      mentioned: Boolean(t.mentioned),
      evidence: clampString(t.evidence, 600),
      normalized_information: clampString(t.normalized_information, 600),
      confidence: Math.max(0, Math.min(1, Number(t.confidence) || 0)),
      needs_confirmation: Boolean(t.needs_confirmation),
    })),
    missingTopics: (session.missingTopics || []).slice(0, 10),
    contradictions: (session.contradictions || []).slice(0, 10).map((c) => clampString(c, 350)),
    draftPayload: sanitizeDraftPayloadForFirestore(session.draftPayload),
    auditTrail: (session.auditTrail || []).slice(-30).map((a) => ({
      id: clampString(a.id, 128),
      action: clampString(a.action, 60),
      previousState: clampString(a.previousState, 40),
      newState: clampString(a.newState, 40),
      createdAt: clampString(a.createdAt, 40),
    })),
    ...(session.submittedContributionId
      ? { submittedContributionId: clampString(session.submittedContributionId, 128) }
      : {}),
    ...(session.submittedAt ? { submittedAt: clampString(session.submittedAt, 40) } : {}),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return {
      id: session.id,
      userId: session.userId,
      contributionId: session.contributionId,
      contributionType: session.contributionType,
      ...baseFields,
      createdAt: serverTimestamp(),
    };
  }

  return baseFields;
}

export interface SaveSessionResult {
  syncedToFirestore: boolean;
  savedLocally: boolean;
  offlineFallback: boolean;
}

export class InterviewPersistenceService {
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSession: InterviewSession | null = null;
  private pendingCallback?: (res: SaveSessionResult) => void;

  static saveLocalDraft(session: InterviewSession): boolean {
    if (typeof window === "undefined" || !window.localStorage) return false;
    try {
      const payload = {
        ...session,
        updatedAt: session.updatedAt || new Date().toISOString(),
      };
      window.localStorage.setItem(
        localDraftKey(session.userId, session.contributionType),
        JSON.stringify(payload)
      );
      return true;
    } catch {
      return false;
    }
  }

  static loadLocalDraft(
    uid: string,
    contributionType: ContributionKind
  ): InterviewSession | null {
    if (typeof window === "undefined" || !window.localStorage || !uid) return null;
    try {
      const raw = window.localStorage.getItem(localDraftKey(uid, contributionType));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as InterviewSession;
      if (
        !parsed ||
        parsed.userId !== uid ||
        parsed.contributionType !== contributionType ||
        parsed.status === "submitted" ||
        parsed.status === "cancelled"
      ) {
        return null;
      }
      return {
        ...createNewInterviewSession({
          userId: uid,
          contributionType,
          companyId: parsed.companyId,
          activeMode: parsed.activeMode,
        }),
        ...parsed,
        draftPayload: {
          ...createDefaultDraftPayload(parsed.companyId || ""),
          ...(parsed.draftPayload || {}),
        },
        answers: parsed.answers || {},
      };
    } catch {
      return null;
    }
  }

  static clearLocalDraft(uid: string, contributionType: ContributionKind): void {
    if (typeof window === "undefined" || !window.localStorage || !uid) return;
    try {
      window.localStorage.removeItem(localDraftKey(uid, contributionType));
    } catch {
      // Ignore storage errors
    }
  }

  static async saveSessionToFirestore(session: InterviewSession): Promise<SaveSessionResult> {
    const savedLocally = this.saveLocalDraft(session);
    if (!session.userId || !session.id) {
      return { syncedToFirestore: false, savedLocally, offlineFallback: true };
    }

    const sessionRef = doc(db, "users", session.userId, "interview_sessions", session.id);

    try {
      let existsRemotely = knownRemoteSessions.has(session.id);
      if (!existsRemotely) {
        const snap = await getDoc(sessionRef);
        existsRemotely = snap.exists();
        if (existsRemotely) knownRemoteSessions.add(session.id);
      }

      if (existsRemotely) {
        await updateDoc(sessionRef, sanitizeSessionForFirestore(session, false));
      } else {
        await setDoc(sessionRef, sanitizeSessionForFirestore(session, true));
        knownRemoteSessions.add(session.id);
      }

      return { syncedToFirestore: true, savedLocally, offlineFallback: false };
    } catch (error) {
      console.warn("Falha ao sincronizar rascunho com Firestore (cache local mantido):", error);
      return { syncedToFirestore: false, savedLocally, offlineFallback: true };
    }
  }

  static async saveAnswerRecord(
    uid: string,
    interviewId: string,
    answer: InterviewAnswerRecord
  ): Promise<boolean> {
    if (!uid || !interviewId || !answer.id) return false;
    const answerRef = doc(db, "users", uid, "interview_sessions", interviewId, "answers", answer.id);
    const cacheKey = `${uid}_${interviewId}_${answer.id}`;

    const sanitizedTranscript = answer.transcript
      ? {
          recordingId: clampString(answer.transcript.recordingId, 128),
          questionKey: clampString(answer.transcript.questionKey, 80),
          transcriptionProvider: answer.transcript.transcriptionProvider,
          transcriptionModel: clampString(answer.transcript.transcriptionModel, 60),
          originalTranscript: clampString(answer.transcript.originalTranscript, 8000),
          editedTranscript: clampString(answer.transcript.editedTranscript, 8000),
          processingStatus: answer.transcript.processingStatus,
          ...(answer.transcript.durationSeconds !== undefined
            ? { durationSeconds: Number(answer.transcript.durationSeconds) }
            : {}),
          createdAt: clampString(answer.transcript.createdAt, 40),
        }
      : undefined;

    try {
      let existsRemotely = knownRemoteAnswers.has(cacheKey);
      if (!existsRemotely) {
        const snap = await getDoc(answerRef);
        existsRemotely = snap.exists();
        if (existsRemotely) knownRemoteAnswers.add(cacheKey);
      }

      const commonFields: Record<string, unknown> = {
        questionKey: clampString(answer.questionKey, 80),
        category: answer.category,
        originalText: clampString(answer.originalText, 8000),
        editedText: clampString(answer.editedText, 8000),
        responseMethod: answer.responseMethod,
        status: answer.status,
        ...(sanitizedTranscript ? { transcript: sanitizedTranscript } : {}),
        updatedAt: serverTimestamp(),
      };

      if (existsRemotely) {
        await updateDoc(answerRef, commonFields);
      } else {
        await setDoc(answerRef, {
          id: answer.id,
          interviewId,
          ...commonFields,
          createdAt: serverTimestamp(),
        });
        knownRemoteAnswers.add(cacheKey);
      }
      return true;
    } catch (error) {
      console.warn("Resposta mantida no rascunho local (offline):", error);
      return false;
    }
  }

  static async saveExtractionRecords(
    uid: string,
    interviewId: string,
    extractions: InterviewExtractionRecord[]
  ): Promise<void> {
    if (!uid || !interviewId || extractions.length === 0) return;

    await Promise.all(
      extractions.slice(0, 20).map(async (ext) => {
        if (!ext.id || !ext.extractedData.trim() || !ext.evidence.trim()) return;
        const extRef = doc(
          db,
          "users",
          uid,
          "interview_sessions",
          interviewId,
          "extractions",
          ext.id
        );
        try {
          await setDoc(extRef, {
            id: ext.id,
            interviewId,
            answerId: clampString(ext.answerId, 128),
            category: ext.category,
            extractedData: clampString(ext.extractedData.trim(), 1000),
            evidence: clampString(ext.evidence.trim(), 1000),
            confidence: Math.max(0, Math.min(1, Number(ext.confidence) || 0)),
            confirmationStatus: ext.confirmationStatus,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          console.warn("Extração não sincronizada no momento:", error);
        }
      })
    );
  }

  static async loadRecoverableDraftSession(
    uid: string,
    contributionType: ContributionKind
  ): Promise<InterviewSession | null> {
    if (!uid) return null;
    const localDraft = this.loadLocalDraft(uid, contributionType);

    try {
      const q = query(
        collection(db, "users", uid, "interview_sessions"),
        where("userId", "==", uid),
        where("contributionType", "==", contributionType),
        limit(12)
      );
      const snap = await getDocs(q);
      const remoteDraftDocs = snap.docs
        .map((d) => ({ id: d.id, data: d.data() }))
        .filter((d) => d.data?.status === "draft" || d.data?.status === "reviewing")
        .sort(
          (a, b) =>
            new Date(toIsoString(b.data.updatedAt)).getTime() -
            new Date(toIsoString(a.data.updatedAt)).getTime()
        );

      if (remoteDraftDocs.length === 0) {
        return localDraft;
      }

      const top = remoteDraftDocs[0];
      knownRemoteSessions.add(top.id);
      const answersSnap = await getDocs(
        collection(db, "users", uid, "interview_sessions", top.id, "answers")
      ).catch(() => null);

      const answersMap: Record<string, InterviewAnswerRecord> = {};
      answersSnap?.docs.forEach((aDoc) => {
        const aData = aDoc.data();
        const key = String(aData.questionKey || aDoc.id);
        knownRemoteAnswers.add(`${uid}_${top.id}_${aDoc.id}`);
        answersMap[key] = {
          id: aDoc.id,
          interviewId: top.id,
          questionKey: key,
          category: (aData.category || "general_experience") as InterviewCategory,
          originalText: String(aData.originalText || ""),
          editedText: String(aData.editedText || ""),
          responseMethod: (aData.responseMethod || "text") as "text" | "voice" | "mixed",
          status: (aData.status || "answered") as "answered" | "skipped" | "needs_confirmation",
          ...(aData.transcript ? { transcript: aData.transcript } : {}),
          createdAt: toIsoString(aData.createdAt),
          updatedAt: toIsoString(aData.updatedAt),
        };
      });

      const remoteSession: InterviewSession = {
        ...createNewInterviewSession({
          userId: uid,
          contributionType,
          companyId: String(top.data.companyId || ""),
          activeMode: (top.data.activeMode || "interview") as ContributionInputMode,
        }),
        id: top.id,
        contributionId: String(top.data.contributionId || generateSessionIdentifier("contrib")),
        currentStep: String(top.data.currentStep || "company"),
        workflowState: (top.data.workflowState || "draft") as InterviewWorkflowState,
        status: top.data.status as "draft" | "reviewing",
        completionPercentage: Number(top.data.completionPercentage ?? 0),
        answeredCategories: Array.isArray(top.data.answeredCategories) ? top.data.answeredCategories : [],
        skippedQuestionKeys: Array.isArray(top.data.skippedQuestionKeys) ? top.data.skippedQuestionKeys : [],
        followUpCountsByCategory: top.data.followUpCountsByCategory || {},
        totalFollowUpsAsked: Number(top.data.totalFollowUpsAsked ?? 0),
        askedFollowUpQuestions: Array.isArray(top.data.askedFollowUpQuestions)
          ? top.data.askedFollowUpQuestions
          : [],
        pendingFollowUps: Array.isArray(top.data.pendingFollowUps) ? top.data.pendingFollowUps : [],
        identifiedTopics: Array.isArray(top.data.identifiedTopics) ? top.data.identifiedTopics : [],
        missingTopics: Array.isArray(top.data.missingTopics) ? top.data.missingTopics : [],
        contradictions: Array.isArray(top.data.contradictions) ? top.data.contradictions : [],
        answers: answersMap,
        draftPayload: {
          ...createDefaultDraftPayload(String(top.data.companyId || "")),
          ...(top.data.draftPayload || {}),
        },
        auditTrail: Array.isArray(top.data.auditTrail) ? top.data.auditTrail : [],
        createdAt: toIsoString(top.data.createdAt),
        updatedAt: toIsoString(top.data.updatedAt),
      };

      // Se o cache local tiver o mesmo rascunho salvo offline mais recentemente, preserva o estado mais novo
      if (
        localDraft &&
        localDraft.id === remoteSession.id &&
        Date.parse(localDraft.updatedAt) > Date.parse(remoteSession.updatedAt)
      ) {
        return {
          ...remoteSession,
          ...localDraft,
          answers: { ...remoteSession.answers, ...localDraft.answers },
        };
      }

      return remoteSession;
    } catch (err) {
      if (typeof notifyMissingFirestoreIndex === "function") {
        notifyMissingFirestoreIndex(err, `users/${uid}/interview_sessions`);
      }
      return localDraft;
    }
  }

  static async markSessionSubmitted(
    session: InterviewSession,
    submittedContributionId: string
  ): Promise<void> {
    const now = new Date().toISOString();
    const updated: InterviewSession = {
      ...session,
      status: "submitted",
      workflowState: "submitted",
      completionPercentage: 100,
      submittedContributionId,
      submittedAt: now,
      updatedAt: now,
      auditTrail: [
        ...session.auditTrail,
        {
          id: generateSessionIdentifier("aud"),
          action: "contribution_submitted",
          previousState: session.workflowState,
          newState: "submitted",
          createdAt: now,
        },
      ],
    };

    this.clearLocalDraft(session.userId, session.contributionType);
    await this.saveSessionToFirestore(updated);
  }

  static async cancelDraftSession(session: InterviewSession): Promise<void> {
    const now = new Date().toISOString();
    const updated: InterviewSession = {
      ...session,
      status: "cancelled",
      workflowState: "cancelled",
      updatedAt: now,
      auditTrail: [
        ...session.auditTrail,
        {
          id: generateSessionIdentifier("aud"),
          action: "draft_cancelled",
          previousState: session.workflowState,
          newState: "cancelled",
          createdAt: now,
        },
      ],
    };
    this.clearLocalDraft(session.userId, session.contributionType);
    await this.saveSessionToFirestore(updated);
  }

  scheduleDebouncedSave(
    session: InterviewSession,
    delayMs: number = 1200,
    onComplete?: (res: SaveSessionResult) => void
  ): void {
    const safeDelay = Math.max(1000, delayMs);
    InterviewPersistenceService.saveLocalDraft(session);
    this.pendingSession = session;
    this.pendingCallback = onComplete;

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      void this.flush();
    }, safeDelay);
  }

  async flush(): Promise<SaveSessionResult | null> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    const target = this.pendingSession;
    const cb = this.pendingCallback;
    this.pendingSession = null;
    this.pendingCallback = undefined;

    if (!target || target.status === "submitted" || target.status === "cancelled") {
      return null;
    }
    const res = await InterviewPersistenceService.saveSessionToFirestore(target);
    cb?.(res);
    return res;
  }

  cancelPendingSave(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.pendingSession = null;
    this.pendingCallback = undefined;
  }
}
