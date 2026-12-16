import crypto from "node:crypto";
import { getInterviewServerConfig, type InterviewServerConfig } from "./interviewConfig";
import { interviewTelemetry } from "./interviewTelemetry";
import { getAdminFirestore } from "./firebaseAdmin";

export type SupportedAudioContainer = "webm" | "ogg" | "mp4" | "wav" | "mp3" | "unknown";

export interface AudioUploadInput {
  buffer: Buffer;
  mimetype: string;
  originalname?: string;
  size: number;
  durationSeconds?: number;
}

export interface AudioValidationResult {
  valid: boolean;
  reason?: string;
  code?: string;
  detectedContainer?: SupportedAudioContainer;
  normalizedMimeType?: string;
  internalFilename?: string;
}

export interface TranscriptionRequest {
  uid: string;
  interviewId: string;
  questionKey: string;
  requestId: string;
  upload: AudioUploadInput;
  companyNameHint?: string;
}

export interface TranscriptionOutcome {
  ok: boolean;
  httpStatus: number;
  configured: boolean;
  provider: "openai" | "none";
  model: string;
  recordingId?: string;
  transcript?: string;
  language?: string;
  durationSeconds?: number;
  audioBytes?: number;
  retentionPolicy: string;
  error?: string;
  code?: string;
}

export interface TranscriptionProvider {
  readonly name: "openai";
  transcribe(params: {
    buffer: Buffer;
    mimeType: string;
    internalFilename: string;
    language: string;
    promptHint?: string;
    durationSeconds?: number;
    requestId: string;
  }): Promise<TranscriptionOutcome>;
}

const ALLOWED_AUDIO_EXTENSIONS = new Set(["webm", "ogg", "oga", "mp4", "m4a", "wav", "mp3", "mpeg"]);

const ALLOWED_MIME_PREFIXES = [
  "audio/webm",
  "video/webm",
  "audio/ogg",
  "application/ogg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
];

/**
 * Inspeciona assinatura binária (magic bytes) para impedir upload de arquivos falsificados.
 */
export function detectAudioContainer(buffer: Buffer): SupportedAudioContainer {
  if (!buffer || buffer.length < 4) return "unknown";

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return "webm";
  }

  // OggS: 4F 67 67 53
  if (buffer[0] === 0x4f && buffer[1] === 0x67 && buffer[2] === 0x67 && buffer[3] === 0x53) {
    return "ogg";
  }

  // RIFF....WAVE
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x41 &&
    buffer[10] === 0x56 &&
    buffer[11] === 0x45
  ) {
    return "wav";
  }

  // MP4 / M4A: ....ftyp at offset 4
  if (
    buffer.length >= 8 &&
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70
  ) {
    return "mp4";
  }

  // MP3 with ID3 tag or MPEG frame sync
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  ) {
    return "mp3";
  }

  return "unknown";
}

function normalizeContainerMimeAndExt(
  container: SupportedAudioContainer,
  rawMime: string
): { mimeType: string; ext: string } {
  const lower = (rawMime || "").split(";")[0].trim().toLowerCase();
  switch (container) {
    case "webm":
      return { mimeType: "audio/webm", ext: "webm" };
    case "ogg":
      return { mimeType: "audio/ogg", ext: "ogg" };
    case "mp4":
      return { mimeType: lower === "audio/x-m4a" ? "audio/m4a" : "audio/mp4", ext: "m4a" };
    case "wav":
      return { mimeType: "audio/wav", ext: "wav" };
    case "mp3":
      return { mimeType: "audio/mpeg", ext: "mp3" };
    default:
      return { mimeType: lower || "application/octet-stream", ext: "bin" };
  }
}

export function validateAudioUpload(
  upload: AudioUploadInput | undefined,
  config: InterviewServerConfig = getInterviewServerConfig()
): AudioValidationResult {
  if (!upload || !upload.buffer || upload.size <= 0 || upload.buffer.length === 0) {
    return {
      valid: false,
      code: "EMPTY_AUDIO",
      reason: "O arquivo de áudio está vazio. Grave novamente antes de enviar.",
    };
  }

  if (upload.size > config.maxAudioSizeBytes || upload.buffer.length > config.maxAudioSizeBytes) {
    return {
      valid: false,
      code: "AUDIO_TOO_LARGE",
      reason: `O arquivo excede o limite de segurança de ${config.maxAudioSizeMb} MB.`,
    };
  }

  if (
    upload.durationSeconds !== undefined &&
    Number.isFinite(upload.durationSeconds) &&
    upload.durationSeconds > config.maxAudioDurationSeconds
  ) {
    return {
      valid: false,
      code: "DURATION_EXCEEDED",
      reason: `A gravação excede o limite de ${Math.round(
        config.maxAudioDurationSeconds / 60
      )} minutos por trecho.`,
    };
  }

  const baseMime = (upload.mimetype || "").split(";")[0].trim().toLowerCase();
  const mimeAllowed = ALLOWED_MIME_PREFIXES.some((prefix) => baseMime === prefix);
  if (!mimeAllowed) {
    return {
      valid: false,
      code: "UNSUPPORTED_MIME",
      reason: "Formato de mídia não suportado para transcrição.",
    };
  }

  if (upload.originalname) {
    const ext = upload.originalname.split(".").pop()?.toLowerCase() || "";
    if (ext && !ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
      return {
        valid: false,
        code: "UNSUPPORTED_EXTENSION",
        reason: "Extensão de arquivo de áudio não permitida.",
      };
    }
  }

  const detected = detectAudioContainer(upload.buffer);
  if (detected === "unknown") {
    return {
      valid: false,
      code: "INVALID_AUDIO_SIGNATURE",
      reason: "Arquivo inválido: assinatura binária não corresponde a um formato de áudio aceito.",
    };
  }

  const { mimeType, ext } = normalizeContainerMimeAndExt(detected, upload.mimetype);
  const internalFilename = `empregometro-clip-${crypto.randomUUID()}.${ext}`;

  return {
    valid: true,
    detectedContainer: detected,
    normalizedMimeType: mimeType,
    internalFilename,
  };
}

/**
 * Monta vocabulário conciso de domínio a partir do catálogo do Empregômetro para auxiliar
 * reconhecimento de siglas e termos trabalhistas sem enviar listas gigantescas.
 */
export async function buildConciseDomainVocabulary(companyNameHint?: string): Promise<string> {
  const baseTerms = ["Empregômetro", "CLT", "PJ", "PLR", "PPR", "VR", "VA", "CIPA", "SESMT"];
  const cleanHint = (companyNameHint || "").replace(/[^a-zA-Z0-9À-ÿ\s.&-]/g, "").trim().slice(0, 60);
  if (cleanHint) {
    baseTerms.unshift(cleanHint);
  }

  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection("companies").where("status", "==", "approved").limit(12).get();
      for (const docSnap of snap.docs) {
        const name = String(docSnap.data()?.name || "").trim();
        if (name && !baseTerms.includes(name)) {
          baseTerms.push(name);
        }
      }
    }
  } catch {
    // Segue normalmente sem consultas extras se Admin IAM estiver indisponível
  }

  return baseTerms.slice(0, 15).join(", ").slice(0, 320);
}

export class OpenAITranscriptionProvider implements TranscriptionProvider {
  public readonly name = "openai" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async transcribe(params: {
    buffer: Buffer;
    mimeType: string;
    internalFilename: string;
    language: string;
    promptHint?: string;
    durationSeconds?: number;
    requestId: string;
  }): Promise<TranscriptionOutcome> {
    const config = getInterviewServerConfig();
    const startMs = Date.now();
    const retentionPolicy = `descarte_imediato_memoria_max_${config.audioRetentionHours}h`;

    if (!config.openAiApiKey) {
      interviewTelemetry.recordCall({
        requestId: params.requestId,
        service: "openai_transcription",
        model: config.openaiTranscriptionModel,
        status: "unconfigured",
        latencyMs: Date.now() - startMs,
        audioBytes: params.buffer.length,
        durationSeconds: params.durationSeconds,
        errorCode: "OPENAI_KEY_MISSING",
      });
      return {
        ok: false,
        httpStatus: 503,
        configured: false,
        provider: "none",
        model: config.openaiTranscriptionModel,
        retentionPolicy,
        code: "OPENAI_KEY_MISSING",
        error:
          "A transcrição por voz ainda não está configurada no servidor (OPENAI_API_KEY ausente). Você pode continuar digitando sua resposta normalmente.",
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35_000);

    try {
      const formData = new FormData();
      const uint8 = new Uint8Array(params.buffer);
      const blob = new Blob([uint8], { type: params.mimeType });
      formData.append("file", blob, params.internalFilename);
      formData.append("model", config.openaiTranscriptionModel);

      // Contrato oficial: idioma curto (pt) + contexto terminológico conciso sem indução
      const langShort = params.language.toLowerCase().split("-")[0] || "pt";
      formData.append("languages", JSON.stringify([langShort]));
      if (params.promptHint && params.promptHint.trim().length > 0) {
        formData.append("prompt", params.promptHint.trim().slice(0, 320));
      }

      const response = await this.fetchImpl(config.openaiTranscriptionsUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.openAiApiKey}`,
        },
        body: formData,
        signal: controller.signal,
      });

      const latencyMs = Date.now() - startMs;

      if (!response.ok) {
        const errPayload = await response.json().catch(() => null);
        const providerMsg =
          typeof errPayload?.error?.message === "string"
            ? errPayload.error.message
            : `HTTP ${response.status}`;

        interviewTelemetry.recordCall({
          requestId: params.requestId,
          service: "openai_transcription",
          model: config.openaiTranscriptionModel,
          status: "error",
          latencyMs,
          audioBytes: params.buffer.length,
          durationSeconds: params.durationSeconds,
          errorCode: `OPENAI_HTTP_${response.status}`,
          errorMessage: providerMsg,
        });

        return {
          ok: false,
          httpStatus: response.status === 429 ? 429 : 502,
          configured: true,
          provider: "openai",
          model: config.openaiTranscriptionModel,
          retentionPolicy,
          code: "TRANSCRIPTION_PROVIDER_ERROR",
          error:
            "Não foi possível transcrever o áudio no serviço externo neste momento. Seu texto digitado foi preservado.",
        };
      }

      const result = (await response.json().catch(() => null)) as {
        text?: string;
        usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number };
      } | null;

      const text = typeof result?.text === "string" ? result.text.trim() : "";
      if (!text) {
        interviewTelemetry.recordCall({
          requestId: params.requestId,
          service: "openai_transcription",
          model: config.openaiTranscriptionModel,
          status: "rejected",
          latencyMs,
          audioBytes: params.buffer.length,
          durationSeconds: params.durationSeconds,
          errorCode: "EMPTY_TRANSCRIPT",
        });

        return {
          ok: false,
          httpStatus: 422,
          configured: true,
          provider: "openai",
          model: config.openaiTranscriptionModel,
          retentionPolicy,
          code: "EMPTY_TRANSCRIPT",
          error:
            "Nenhuma fala compreensível foi detectada na gravação. Tente gravar novamente mais perto do microfone ou digite sua resposta.",
        };
      }

      interviewTelemetry.recordCall({
        requestId: params.requestId,
        service: "openai_transcription",
        model: config.openaiTranscriptionModel,
        status: "success",
        latencyMs,
        audioBytes: params.buffer.length,
        durationSeconds: params.durationSeconds,
        tokenUsage: result?.usage
          ? {
              inputTokens: result.usage.input_tokens,
              outputTokens: result.usage.output_tokens,
              totalTokens: result.usage.total_tokens,
            }
          : undefined,
      });

      return {
        ok: true,
        httpStatus: 200,
        configured: true,
        provider: "openai",
        model: config.openaiTranscriptionModel,
        recordingId: `rec-${crypto.randomUUID().slice(0, 12)}`,
        transcript: text,
        language: config.language,
        durationSeconds: params.durationSeconds,
        audioBytes: params.buffer.length,
        retentionPolicy,
      };
    } catch (err: any) {
      const isAbort = err?.name === "AbortError";
      interviewTelemetry.recordCall({
        requestId: params.requestId,
        service: "openai_transcription",
        model: config.openaiTranscriptionModel,
        status: "error",
        latencyMs: Date.now() - startMs,
        audioBytes: params.buffer.length,
        durationSeconds: params.durationSeconds,
        errorCode: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
        errorMessage: err instanceof Error ? err.message : String(err),
      });

      return {
        ok: false,
        httpStatus: isAbort ? 504 : 503,
        configured: true,
        provider: "openai",
        model: config.openaiTranscriptionModel,
        retentionPolicy,
        code: isAbort ? "TRANSCRIPTION_TIMEOUT" : "TRANSCRIPTION_NETWORK_ERROR",
        error: isAbort
          ? "Tempo limite excedido ao transcrever o áudio. Tente um trecho menor ou continue digitando."
          : "Falha de conexão com o serviço de transcrição. Seu texto digitado permanece salvo.",
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export class TranscriptionService {
  constructor(
    private readonly provider: TranscriptionProvider = new OpenAITranscriptionProvider()
  ) {}

  async handleUploadAndTranscribe(req: TranscriptionRequest): Promise<TranscriptionOutcome> {
    const config = getInterviewServerConfig();

    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(req.interviewId)) {
      return {
        ok: false,
        httpStatus: 400,
        configured: Boolean(config.openAiApiKey),
        provider: "none",
        model: config.openaiTranscriptionModel,
        retentionPolicy: `descarte_imediato_memoria_max_${config.audioRetentionHours}h`,
        code: "INVALID_INTERVIEW_ID",
        error: "Identificador da contribuição inválido.",
      };
    }

    const validation = validateAudioUpload(req.upload, config);
    if (!validation.valid || !validation.normalizedMimeType || !validation.internalFilename) {
      interviewTelemetry.recordCall({
        requestId: req.requestId,
        service: "openai_transcription",
        model: config.openaiTranscriptionModel,
        status: "rejected",
        latencyMs: 0,
        audioBytes: req.upload?.size ?? 0,
        durationSeconds: req.upload?.durationSeconds,
        errorCode: validation.code || "INVALID_UPLOAD",
      });
      return {
        ok: false,
        httpStatus: 400,
        configured: Boolean(config.openAiApiKey),
        provider: "none",
        model: config.openaiTranscriptionModel,
        retentionPolicy: `descarte_imediato_memoria_max_${config.audioRetentionHours}h`,
        code: validation.code || "INVALID_UPLOAD",
        error: validation.reason || "Arquivo de áudio inválido.",
      };
    }

    // Não envia chamada externa sem credencial antes mesmo de consultar vocabulário
    if (!config.openAiApiKey) {
      return this.provider.transcribe({
        buffer: req.upload.buffer,
        mimeType: validation.normalizedMimeType,
        internalFilename: validation.internalFilename,
        language: config.language,
        durationSeconds: req.upload.durationSeconds,
        requestId: req.requestId,
      });
    }

    const vocabPrompt = await buildConciseDomainVocabulary(req.companyNameHint);
    return this.provider.transcribe({
      buffer: req.upload.buffer,
      mimeType: validation.normalizedMimeType,
      internalFilename: validation.internalFilename,
      language: config.language,
      promptHint: vocabPrompt,
      durationSeconds: req.upload.durationSeconds,
      requestId: req.requestId,
    });
  }
}
