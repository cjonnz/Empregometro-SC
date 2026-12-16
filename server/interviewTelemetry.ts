import { BoundedTtlCache, type RateLimitDecision, type RateLimitStore } from "./infra";

export type InterviewExternalServiceName = "openai_transcription" | "gemini_interview";

export interface InterviewTelemetryLogEntry {
  id: string;
  requestId: string;
  service: InterviewExternalServiceName;
  model: string;
  timestamp: string;
  durationSeconds?: number;
  status: "success" | "unconfigured" | "rejected" | "error" | "deduplicated";
  latencyMs: number;
  audioBytes?: number;
  tokenUsage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
  errorCode?: string;
  errorMessage?: string;
}

const MAX_TELEMETRY_LOGS = 200;

export class InterviewTelemetryService {
  private readonly logs: InterviewTelemetryLogEntry[] = [];
  private readonly idempotencyCache = new BoundedTtlCache<unknown>(500, 5 * 60 * 1000);
  private readonly inFlightKeys = new Set<string>();

  recordCall(entry: Omit<InterviewTelemetryLogEntry, "id" | "timestamp">): InterviewTelemetryLogEntry {
    const safeErrorMsg = entry.errorMessage
      ? entry.errorMessage
          .replace(/sk-[a-zA-Z0-9_-]+/g, "[REDACTED]")
          .replace(/AIza[a-zA-Z0-9_-]+/g, "[REDACTED]")
          .slice(0, 220)
      : undefined;

    const fullEntry: InterviewTelemetryLogEntry = {
      id: `tel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
      ...(safeErrorMsg ? { errorMessage: safeErrorMsg } : {}),
    };

    this.logs.push(fullEntry);
    if (this.logs.length > MAX_TELEMETRY_LOGS) {
      this.logs.shift();
    }

    if (!process.env.VITEST) {
      // Structured technical log: never logs full worker narrative or credentials
      console.info("[ENTREVISTA_TELEMETRIA]", JSON.stringify(fullEntry));
    }

    return fullEntry;
  }

  getRecentLogs(limitCount = 50): InterviewTelemetryLogEntry[] {
    return this.logs.slice(-Math.max(1, limitCount));
  }

  clearLogs(): void {
    this.logs.length = 0;
  }

  buildIdempotencyKey(uid: string, scope: string, requestId?: string): string | null {
    if (!requestId || !/^[a-zA-Z0-9_.:-]{6,128}$/.test(requestId)) return null;
    return `${scope}:${uid}:${requestId}`;
  }

  getCachedResponse<T>(key: string): T | undefined {
    return this.idempotencyCache.get(key) as T | undefined;
  }

  setCachedResponse<T>(key: string, value: T): void {
    this.idempotencyCache.set(key, value);
  }

  tryAcquireInFlight(key: string): boolean {
    if (this.inFlightKeys.has(key)) return false;
    this.inFlightKeys.add(key);
    return true;
  }

  releaseInFlight(key: string): void {
    this.inFlightKeys.delete(key);
  }

  clearIdempotency(): void {
    this.idempotencyCache.clear();
    this.inFlightKeys.clear();
  }
}

export const interviewTelemetry = new InterviewTelemetryService();

export async function consumeUserInterviewQuota(options: {
  store: RateLimitStore;
  uid: string;
  action: "transcribe" | "interpret";
  windowMs: number;
  maxRequests: number;
}): Promise<RateLimitDecision> {
  const key = `interview:${options.action}:user:${options.uid}`;
  return options.store.consume(key, options.windowMs, options.maxRequests);
}
