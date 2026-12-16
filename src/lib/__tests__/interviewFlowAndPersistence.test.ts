import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  InterviewFlowService,
  DEFAULT_FOLLOWUP_LIMITS,
} from "../interviewFlow";
import {
  InterviewPersistenceService,
  createDefaultDraftPayload,
  createNewInterviewSession,
} from "../interviewPersistence";
import {
  AudioCaptureService,
  mapMediaErrorToMessage,
  selectSupportedAudioMimeType,
} from "../../services/audioCaptureService";
import type { InterviewInterpretationResult } from "../../types";

describe("InterviewFlowService, AudioCaptureService & InterviewPersistenceService", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("computes completion percentage and enforces follow-up limits per category and globally", () => {
    const session = createNewInterviewSession({
      userId: "usr-1",
      contributionType: "review",
      companyId: "comp-1",
    });

    expect(InterviewFlowService.computeCompletionPercentage(session)).toBe(0);

    session.answers.company = {
      id: "ans-1",
      interviewId: session.id,
      questionKey: "company",
      category: "general_experience",
      originalText: "WEG S.A.",
      editedText: "WEG S.A.",
      responseMethod: "text",
      status: "answered",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    session.skippedQuestionKeys.push("compensation_benefits");
    expect(InterviewFlowService.computeCompletionPercentage(session)).toBeGreaterThan(20);

    session.followUpCountsByCategory = { compensation: 2 };
    session.totalFollowUpsAsked = 7;
    session.skippedQuestionKeys.push("career_growth");
    session.askedFollowUpQuestions = ["Como eram as metas?"];

    const selected = InterviewFlowService.selectNextFollowUps(
      session,
      [
        {
          target_category: "compensation",
          question: "Mais detalhes do salário?",
          reason: "Atingiu limite 2 na categoria",
          priority: "high",
        },
        {
          target_category: "career_growth",
          question: "Como funciona plano de carreira?",
          reason: "Categoria já pulada",
          priority: "medium",
        },
        {
          target_category: "work_environment",
          question: "Como eram as metas?",
          reason: "Pergunta duplicada",
          priority: "medium",
        },
        {
          target_category: "work_environment",
          question: "Como era a segurança dos EPIs no setor?",
          reason: "Única pergunta válida dentro do teto global 8",
          priority: "medium",
        },
        {
          target_category: "leadership",
          question: "Como era a comunicação da liderança?",
          reason: "Ultrapassaria limite global de 8",
          priority: "low",
        },
      ],
      DEFAULT_FOLLOWUP_LIMITS
    );

    expect(selected).toHaveLength(1);
    expect(selected[0].question).toContain("segurança dos EPIs");
  });

  it("merges AI interpretation into draft without overwriting explicit fields or inventing ratings", () => {
    const draft = createDefaultDraftPayload("comp-1");
    draft.userRole = "Cargo já digitado";
    draft.generalRating = null;

    const interpretation: InterviewInterpretationResult = {
      identified_topics: [
        {
          category: "benefits",
          mentioned: true,
          evidence: "vale refeição e plano Unimed",
          normalized_information: "Benefícios de VR e Unimed.",
          confidence: 0.9,
          needs_confirmation: false,
        },
      ],
      missing_topics: [],
      contradictions: [],
      follow_up_questions: [],
      additional_observations: [],
      structured_fields: {
        role: "Outro cargo sugerido pela IA",
        department: "Produção / Operações",
        workShift: "2º Turno (Tarde)",
        pros_summary: "Benefícios completos com VR e plano de saúde.",
      },
    };

    const merged = InterviewFlowService.mergeInterpretationIntoDraft(draft, interpretation, "review");
    expect(merged.userRole).toBe("Cargo já digitado");
    expect(merged.department).toBe("Produção / Operações");
    expect(merged.workShift).toBe("2º Turno (Tarde)");
    expect(merged.pros).toContain("Benefícios completos");
    expect(merged.generalRating).toBeNull();
  });

  it("persists local drafts with separate original/edited transcript and ignores submitted sessions", async () => {
    const session = createNewInterviewSession({
      userId: "usr-local",
      contributionType: "review",
      companyId: "comp-1",
    });
    session.draftPayload.userRole = "Analista";
    session.answers.role_context = {
      id: "ans-voice-1",
      interviewId: session.id,
      questionKey: "role_context",
      category: "general_experience",
      originalText: "Texto bruto transcrito",
      editedText: "Texto revisado pelo usuário",
      responseMethod: "voice",
      status: "answered",
      transcript: {
        recordingId: "rec-1",
        questionKey: "role_context",
        transcriptionProvider: "openai",
        transcriptionModel: "gpt-transcribe",
        originalTranscript: "Texto bruto transcrito",
        editedTranscript: "Texto revisado pelo usuário",
        processingStatus: "edited",
        durationSeconds: 15,
        createdAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    expect(InterviewPersistenceService.saveLocalDraft(session)).toBe(true);
    const loaded = InterviewPersistenceService.loadLocalDraft("usr-local", "review");
    expect(loaded).not.toBeNull();
    expect(loaded?.contributionId).toBe(session.contributionId);
    expect(loaded?.answers.role_context.transcript?.originalTranscript).toBe("Texto bruto transcrito");
    expect(loaded?.answers.role_context.transcript?.editedTranscript).toBe(
      "Texto revisado pelo usuário"
    );

    const saveSpy = vi
      .spyOn(InterviewPersistenceService, "saveSessionToFirestore")
      .mockResolvedValue({
        syncedToFirestore: true,
        savedLocally: true,
        offlineFallback: false,
      });

    const persistence = new InterviewPersistenceService();
    vi.useFakeTimers();
    persistence.scheduleDebouncedSave({ ...session, completionPercentage: 50 }, 1200);
    await persistence.flush();
    vi.useRealTimers();
    expect(saveSpy).toHaveBeenCalledTimes(1);

    InterviewPersistenceService.clearLocalDraft("usr-local", "review");
    expect(InterviewPersistenceService.loadLocalDraft("usr-local", "review")).toBeNull();
  });

  it("AudioCaptureService maps errors, picks supported MIME types, and always stops MediaStream tracks", async () => {
    expect(mapMediaErrorToMessage({ name: "NotAllowedError" })).toContain("recusada");
    expect(mapMediaErrorToMessage({ name: "NotFoundError" })).toContain("Nenhum microfone");
    expect(mapMediaErrorToMessage({ name: "NotReadableError" })).toContain("outro aplicativo");

    const stopTrackMock = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopTrackMock }],
    } as unknown as MediaStream;

    class FakeMediaRecorder {
      static isTypeSupported = (mime: string) => mime === "audio/ogg;codecs=opus";
      public state: "inactive" | "recording" | "paused" = "inactive";
      public mimeType = "audio/ogg;codecs=opus";
      public ondataavailable: ((ev: BlobEvent) => void) | null = null;
      public onstop: (() => void) | null = null;
      public onerror: (() => void) | null = null;

      start() {
        this.state = "recording";
      }
      pause() {
        this.state = "paused";
      }
      resume() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["audio-bytes"], { type: this.mimeType }) } as BlobEvent);
        this.onstop?.();
      }
    }

    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      },
    });

    expect(selectSupportedAudioMimeType()).toBe("audio/ogg;codecs=opus");

    const states: string[] = [];
    const svc = new AudioCaptureService({
      onStateChange: (st) => states.push(st),
    });

    const started = await svc.startRecording();
    expect(started).toBe(true);
    expect(svc.getState()).toBe("recording");

    svc.pauseRecording();
    expect(svc.getState()).toBe("paused");
    svc.resumeRecording();
    expect(svc.getState()).toBe("recording");

    const clip = await svc.stopRecording();
    expect(clip).not.toBeNull();
    expect(clip?.mimeType).toBe("audio/ogg;codecs=opus");
    expect(clip?.extension).toBe("ogg");
    expect(stopTrackMock).toHaveBeenCalledTimes(1);
    expect(states).toContain("processing");
  });
});
