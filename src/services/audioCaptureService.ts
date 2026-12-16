import type { AudioCaptureUiState } from "../types";

export const PREFERRED_AUDIO_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/mp4",
] as const;

export interface AudioCaptureLimits {
  maxDurationSeconds: number;
  maxSizeBytes: number;
}

export interface RecordedAudioClip {
  blob: Blob;
  mimeType: string;
  extension: string;
  durationSeconds: number;
  reachedDurationLimit: boolean;
}

export function selectSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  for (const mime of PREFERRED_AUDIO_MIME_TYPES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore browser quirks
    }
  }
  return "";
}

export function extensionFromAudioMime(mimeType: string): string {
  const lower = (mimeType || "").toLowerCase();
  if (lower.includes("ogg")) return "ogg";
  if (lower.includes("mp4") || lower.includes("m4a")) return "mp4";
  if (lower.includes("wav")) return "wav";
  if (lower.includes("mpeg") || lower.includes("mp3")) return "mp3";
  return "webm";
}

export function mapMediaErrorToMessage(err: unknown): string {
  const name =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: string }).name)
      : "";
  const msg = err instanceof Error ? err.message : String(err || "");

  if (name === "NotAllowedError" || name === "PermissionDeniedError" || /permission/i.test(msg)) {
    return "Permissão para usar o microfone foi recusada. Libere o acesso no navegador ou continue digitando normalmente.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "Nenhum microfone foi encontrado neste dispositivo. Você pode continuar escrevendo seu relato.";
  }
  if (name === "NotReadableError" || name === "AbortError" || name === "TrackStartError") {
    return "O microfone está em uso por outro aplicativo ou indisponível no momento.";
  }
  if (name === "SecurityError" || /secure/i.test(msg)) {
    return "A gravação de áudio exige conexão segura (HTTPS ou localhost).";
  }
  return "Não foi possível iniciar a gravação de áudio. Seu texto digitado foi preservado.";
}

export function checkAudioCaptureSupport(): { supported: boolean; reason?: string } {
  if (typeof window === "undefined") {
    return { supported: false, reason: "Captura de áudio disponível apenas no navegador." };
  }
  const hostname = window.location?.hostname || "";
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  if (window.isSecureContext === false && !isLocal) {
    return {
      supported: false,
      reason: "A gravação de voz requer conexão HTTPS segura.",
    };
  }
  if (!navigator?.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    return {
      supported: false,
      reason: "Este navegador não oferece suporte à captura de microfone.",
    };
  }
  if (typeof MediaRecorder === "undefined") {
    return {
      supported: false,
      reason: "Gravação de áudio não suportada neste navegador. Continue digitando normalmente.",
    };
  }
  return { supported: true };
}

export class AudioCaptureService {
  private limits: AudioCaptureLimits;
  private state: AudioCaptureUiState = "idle";
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private currentMimeType = "";
  private elapsedSeconds = 0;
  private estimatedBytes = 0;
  private timerHandle: ReturnType<typeof setInterval> | null = null;
  private reachedDurationLimit = false;
  private cancelled = false;
  private stopResolver: ((clip: RecordedAudioClip | null) => void) | null = null;

  private onStateChange?: (state: AudioCaptureUiState) => void;
  private onElapsedChange?: (seconds: number) => void;
  private onError?: (message: string) => void;

  constructor(options?: {
    limits?: Partial<AudioCaptureLimits>;
    onStateChange?: (state: AudioCaptureUiState) => void;
    onElapsedChange?: (seconds: number) => void;
    onError?: (message: string) => void;
  }) {
    this.limits = {
      maxDurationSeconds: Math.min(600, Math.max(30, options?.limits?.maxDurationSeconds ?? 300)),
      maxSizeBytes: Math.min(24 * 1024 * 1024, Math.max(1024 * 1024, options?.limits?.maxSizeBytes ?? 20 * 1024 * 1024)),
    };
    this.onStateChange = options?.onStateChange;
    this.onElapsedChange = options?.onElapsedChange;
    this.onError = options?.onError;
  }

  getState(): AudioCaptureUiState {
    return this.state;
  }

  private setState(next: AudioCaptureUiState) {
    this.state = next;
    this.onStateChange?.(next);
  }

  private clearTimer() {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
  }

  private stopTracks() {
    if (this.stream) {
      try {
        this.stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Ignore individual track stop error
          }
        });
      } finally {
        this.stream = null;
      }
    }
  }

  private startTimer() {
    this.clearTimer();
    this.timerHandle = setInterval(() => {
      if (this.state !== "recording") return;
      this.elapsedSeconds += 1;
      this.onElapsedChange?.(this.elapsedSeconds);
      if (this.elapsedSeconds >= this.limits.maxDurationSeconds) {
        this.reachedDurationLimit = true;
        void this.stopRecording();
      }
    }, 1000);
  }

  async startRecording(): Promise<boolean> {
    if (this.state === "recording" || this.state === "requesting_permission") {
      return false;
    }

    const support = checkAudioCaptureSupport();
    if (!support.supported) {
      this.setState("error");
      this.onError?.(support.reason || "Navegador incompatível com áudio.");
      return false;
    }

    this.cancelled = false;
    this.reachedDurationLimit = false;
    this.chunks = [];
    this.elapsedSeconds = 0;
    this.estimatedBytes = 0;
    this.onElapsedChange?.(0);
    this.setState("requesting_permission");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      this.stream = stream;

      const selectedMime = selectSupportedAudioMimeType();
      const recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);

      this.currentMimeType = recorder.mimeType || selectedMime || "audio/webm";
      this.recorder = recorder;

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
          this.estimatedBytes += ev.data.size;
          if (this.estimatedBytes >= this.limits.maxSizeBytes && this.state === "recording") {
            void this.stopRecording();
          }
        }
      };

      recorder.onerror = () => {
        this.clearTimer();
        this.stopTracks();
        this.setState("error");
        this.onError?.("Ocorreu uma falha durante a gravação de áudio. Seu texto anterior foi preservado.");
        this.stopResolver?.(null);
        this.stopResolver = null;
      };

      recorder.onstop = () => {
        this.clearTimer();
        this.stopTracks();
        const resolver = this.stopResolver;
        this.stopResolver = null;

        if (this.cancelled) {
          this.chunks = [];
          this.setState("idle");
          resolver?.(null);
          return;
        }

        const finalMime = this.currentMimeType || "audio/webm";
        const blob = new Blob(this.chunks, { type: finalMime });
        this.chunks = [];

        if (blob.size === 0) {
          this.setState("error");
          this.onError?.("Nenhum áudio válido foi capturado. Tente novamente ou continue digitando.");
          resolver?.(null);
          return;
        }

        if (blob.size > this.limits.maxSizeBytes) {
          this.setState("error");
          this.onError?.(
            `O áudio excedeu o limite máximo de ${Math.round(this.limits.maxSizeBytes / (1024 * 1024))} MB.`
          );
          resolver?.(null);
          return;
        }

        this.setState("processing");
        resolver?.({
          blob,
          mimeType: finalMime,
          extension: extensionFromAudioMime(finalMime),
          durationSeconds: Math.max(1, this.elapsedSeconds),
          reachedDurationLimit: this.reachedDurationLimit,
        });
      };

      recorder.start(500);
      this.setState("recording");
      this.startTimer();
      return true;
    } catch (err) {
      this.clearTimer();
      this.stopTracks();
      this.setState("error");
      this.onError?.(mapMediaErrorToMessage(err));
      return false;
    }
  }

  pauseRecording(): void {
    if (this.recorder && this.state === "recording" && typeof this.recorder.pause === "function") {
      try {
        this.recorder.pause();
        this.clearTimer();
        this.setState("paused");
      } catch {
        // Ignore unsupported pause
      }
    }
  }

  resumeRecording(): void {
    if (this.recorder && this.state === "paused" && typeof this.recorder.resume === "function") {
      try {
        this.recorder.resume();
        this.setState("recording");
        this.startTimer();
      } catch {
        // Ignore unsupported resume
      }
    }
  }

  stopRecording(): Promise<RecordedAudioClip | null> {
    if (!this.recorder || (this.state !== "recording" && this.state !== "paused")) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      this.stopResolver = resolve;
      try {
        if (this.recorder && this.recorder.state !== "inactive") {
          this.recorder.stop();
        } else {
          this.clearTimer();
          this.stopTracks();
          this.stopResolver = null;
          resolve(null);
        }
      } catch {
        this.clearTimer();
        this.stopTracks();
        this.stopResolver = null;
        this.setState("error");
        resolve(null);
      }
    });
  }

  cancelRecording(): void {
    this.cancelled = true;
    this.clearTimer();
    if (this.recorder && this.recorder.state !== "inactive") {
      try {
        this.recorder.stop();
      } catch {
        this.stopTracks();
      }
    } else {
      this.stopTracks();
    }
    this.chunks = [];
    this.elapsedSeconds = 0;
    this.onElapsedChange?.(0);
    this.setState("idle");
  }

  markTranscribed(): void {
    this.setState("transcribed");
  }

  markError(message: string): void {
    this.setState("error");
    this.onError?.(message);
  }

  resetToIdle(): void {
    this.setState("idle");
  }

  dispose(): void {
    this.cancelled = true;
    this.clearTimer();
    if (this.recorder && this.recorder.state !== "inactive") {
      try {
        this.recorder.stop();
      } catch {
        // Ignore
      }
    }
    this.stopTracks();
    this.recorder = null;
    this.chunks = [];
    this.stopResolver = null;
  }
}
