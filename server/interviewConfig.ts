import type { InterviewCapabilities, InterviewCategory, InterviewWorkflowState } from "../src/types";

export const OFFICIAL_INTERVIEW_CATEGORIES: readonly InterviewCategory[] = [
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
] as const;

export const OFFICIAL_WORKFLOW_STATES: readonly InterviewWorkflowState[] = [
  "draft",
  "identifying_company",
  "identifying_role",
  "collecting_experience",
  "collecting_compensation",
  "collecting_benefits",
  "collecting_environment",
  "collecting_leadership",
  "collecting_career_growth",
  "collecting_safety",
  "collecting_positive_points",
  "collecting_negative_points",
  "clarifying_answers",
  "reviewing",
  "submitted",
  "cancelled",
] as const;

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export interface InterviewServerConfig {
  geminiApiKey: string;
  geminiModel: string;
  openAiApiKey: string;
  openaiTranscriptionModel: string;
  openaiTranscriptionsUrl: string;
  language: string;
  maxAudioSizeMb: number;
  maxAudioSizeBytes: number;
  maxAudioDurationSeconds: number;
  audioRetentionHours: number;
  maxFollowUpsPerCategory: number;
  maxFollowUpsTotal: number;
  transcribeRateLimitMax: number;
  interpretRateLimitMax: number;
  rateLimitWindowMs: number;
}

export function getInterviewServerConfig(): InterviewServerConfig {
  const maxAudioSizeMb = parseBoundedInt(process.env.MAX_AUDIO_SIZE_MB, 20, 1, 24);
  const maxAudioDurationSeconds = parseBoundedInt(
    process.env.MAX_AUDIO_DURATION_SECONDS,
    300,
    30,
    600
  );
  const audioRetentionHours = parseBoundedInt(
    process.env.AUDIO_RETENTION_HOURS,
    24,
    1,
    168
  );
  const maxFollowUpsPerCategory = parseBoundedInt(
    process.env.INTERVIEW_MAX_FOLLOWUPS_PER_CATEGORY,
    2,
    1,
    5
  );
  const maxFollowUpsTotal = parseBoundedInt(
    process.env.INTERVIEW_MAX_FOLLOWUPS_TOTAL,
    8,
    1,
    16
  );

  return {
    geminiApiKey: (process.env.GEMINI_API_KEY || "").trim(),
    geminiModel:
      (process.env.GEMINI_INTERVIEW_MODEL || "gemini-4-hydrogen").trim() ||
      "gemini-4-hydrogen",
    openAiApiKey: (process.env.OPENAI_API_KEY || "").trim(),
    openaiTranscriptionModel:
      (process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-transcribe").trim() ||
      "gpt-transcribe",
    openaiTranscriptionsUrl: "https://api.openai.com/v1/audio/transcriptions",
    language: (process.env.INTERVIEW_LANGUAGE || "pt-BR").trim() || "pt-BR",
    maxAudioSizeMb,
    maxAudioSizeBytes: maxAudioSizeMb * 1024 * 1024,
    maxAudioDurationSeconds,
    audioRetentionHours,
    maxFollowUpsPerCategory,
    maxFollowUpsTotal,
    transcribeRateLimitMax: parseBoundedInt(
      process.env.INTERVIEW_TRANSCRIBE_RATE_LIMIT_MAX,
      15,
      3,
      100
    ),
    interpretRateLimitMax: parseBoundedInt(
      process.env.INTERVIEW_INTERPRET_RATE_LIMIT_MAX,
      30,
      5,
      150
    ),
    rateLimitWindowMs: 15 * 60 * 1000,
  };
}

export function getInterviewCapabilities(): InterviewCapabilities {
  const cfg = getInterviewServerConfig();
  return {
    transcriptionConfigured: Boolean(cfg.openAiApiKey),
    geminiConfigured: Boolean(cfg.geminiApiKey),
    transcriptionModel: cfg.openaiTranscriptionModel,
    geminiModel: cfg.geminiModel,
    language: cfg.language,
    limits: {
      maxAudioSizeMb: cfg.maxAudioSizeMb,
      maxAudioDurationSeconds: cfg.maxAudioDurationSeconds,
      audioRetentionHours: cfg.audioRetentionHours,
      maxFollowUpsPerCategory: cfg.maxFollowUpsPerCategory,
      maxFollowUpsTotal: cfg.maxFollowUpsTotal,
    },
  };
}
