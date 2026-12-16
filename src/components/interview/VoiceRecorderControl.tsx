import React, { useEffect, useRef, useState } from "react";
import {
  AudioCaptureService,
  checkAudioCaptureSupport,
} from "../../services/audioCaptureService";
import { getAuthHeaders } from "../../lib/firebase";
import type {
  AudioCaptureUiState,
  InterviewCapabilities,
  InterviewTranscriptRecord,
} from "../../types";
import {
  Mic,
  Square,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface VoiceRecorderControlProps {
  interviewId: string;
  questionKey: string;
  capabilities: InterviewCapabilities | null;
  currentText: string;
  onTextChange: (nextText: string) => void;
  onTranscriptCaptured: (record: InterviewTranscriptRecord, mode: "replace" | "append") => void;
  existingTranscript?: InterviewTranscriptRecord;
  appendMode?: boolean;
  disabled?: boolean;
}

function formatSeconds(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export const VoiceRecorderControl: React.FC<VoiceRecorderControlProps> = ({
  interviewId,
  questionKey,
  capabilities,
  currentText,
  onTextChange,
  onTranscriptCaptured,
  existingTranscript,
  appendMode = false,
  disabled = false,
}) => {
  const [captureState, setCaptureState] = useState<AudioCaptureUiState>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusNotice, setStatusNotice] = useState("");
  const [showOriginalDiff, setShowOriginalDiff] = useState(false);

  const serviceRef = useRef<AudioCaptureService | null>(null);
  const currentTextRef = useRef(currentText);
  currentTextRef.current = currentText;

  const maxDuration = capabilities?.limits.maxAudioDurationSeconds ?? 300;
  const maxSizeMb = capabilities?.limits.maxAudioSizeMb ?? 20;
  const retentionHours = capabilities?.limits.audioRetentionHours ?? 24;
  const isTranscriptionReady = capabilities?.transcriptionConfigured === true;
  const browserSupport = checkAudioCaptureSupport();

  useEffect(() => {
    const svc = new AudioCaptureService({
      limits: {
        maxDurationSeconds: maxDuration,
        maxSizeBytes: maxSizeMb * 1024 * 1024,
      },
      onStateChange: (nextState) => setCaptureState(nextState),
      onElapsedChange: (sec) => setElapsedSeconds(sec),
      onError: (msg) => setErrorMsg(msg),
    });
    serviceRef.current = svc;

    return () => {
      svc.dispose();
      serviceRef.current = null;
    };
  }, [maxDuration, maxSizeMb]);

  const uploadAndTranscribe = async (
    blob: Blob,
    mimeType: string,
    extension: string,
    durationSeconds: number,
    reachedLimit: boolean
  ) => {
    setErrorMsg("");
    setStatusNotice(
      reachedLimit
        ? "Limite de 5 minutos atingido — processando áudio gravado..."
        : "Enviando áudio para transcrição segura..."
    );

    try {
      const authHeaders = await getAuthHeaders();
      const recordingId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? `rec_${crypto.randomUUID().replace(/-/g, "")}`
          : `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      const form = new FormData();
      const file = new File([blob], `${recordingId}.${extension}`, {
        type: mimeType || "audio/webm",
      });
      form.append("audio", file);
      form.append("interviewId", interviewId);
      form.append("questionKey", questionKey);
      form.append("durationSeconds", String(durationSeconds));

      const response = await fetch("/api/interview/transcribe", {
        method: "POST",
        headers: {
          ...authHeaders,
          "X-Idempotency-Key": recordingId,
        },
        body: form,
      });

      const payload = await response.json().catch(() => null);
      const rawTranscript =
        typeof payload?.text === "string"
          ? payload.text
          : typeof payload?.transcript === "string"
          ? payload.transcript
          : null;
      if (!response.ok || !payload || rawTranscript === null) {
        const message =
          payload?.error ||
          (response.status === 503
            ? "Serviço de transcrição de voz não configurado no servidor. Seu texto digitado foi preservado."
            : "Não foi possível transcrever o áudio agora. Seu texto digitado foi preservado.");
        serviceRef.current?.markError(message);
        setStatusNotice("");
        return;
      }

      const transcriptText = rawTranscript.trim();
      if (!transcriptText) {
        serviceRef.current?.markError(
          "Nenhuma fala inteligível foi identificada no áudio. Tente gravar novamente ou digite sua resposta."
        );
        setStatusNotice("");
        return;
      }

      const prevText = currentTextRef.current.trim();
      const mergedText =
        appendMode && prevText
          ? `${prevText}\n${transcriptText}`
          : prevText && !appendMode
          ? `${prevText}\n${transcriptText}`
          : transcriptText;

      onTextChange(mergedText);

      const record: InterviewTranscriptRecord = {
        recordingId: String(payload.recordingId || recordingId),
        questionKey,
        transcriptionProvider: "openai",
        transcriptionModel: String(payload.model || capabilities?.transcriptionModel || "gpt-transcribe"),
        originalTranscript: transcriptText,
        editedTranscript: transcriptText,
        processingStatus: "transcribed",
        durationSeconds,
        createdAt: new Date().toISOString(),
      };
      onTranscriptCaptured(record, appendMode || Boolean(prevText) ? "append" : "replace");

      serviceRef.current?.markTranscribed();
      setStatusNotice("Áudio transcrito com sucesso. Revise e edite o texto abaixo se desejar.");
    } catch {
      serviceRef.current?.markError(
        "Falha de conexão ao enviar o áudio. Nenhum texto já digitado foi perdido."
      );
      setStatusNotice("");
    }
  };

  const handleStart = async () => {
    if (!isTranscriptionReady || disabled) return;
    setErrorMsg("");
    setStatusNotice("");
    await serviceRef.current?.startRecording();
  };

  const handleStopAndTranscribe = async () => {
    const clip = await serviceRef.current?.stopRecording();
    if (!clip) return;
    await uploadAndTranscribe(
      clip.blob,
      clip.mimeType,
      clip.extension,
      clip.durationSeconds,
      clip.reachedDurationLimit
    );
  };

  const handlePause = () => {
    serviceRef.current?.pauseRecording();
  };

  const handleResume = () => {
    serviceRef.current?.resumeRecording();
  };

  const handleCancel = () => {
    serviceRef.current?.cancelRecording();
    setErrorMsg("");
    setStatusNotice("");
  };

  const handleReRecord = async () => {
    serviceRef.current?.resetToIdle();
    await handleStart();
  };

  const nearTimeLimit = elapsedSeconds >= Math.max(30, maxDuration - 30);

  if (!capabilities) {
    return (
      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
        <span>Verificando disponibilidade de entrada por voz...</span>
      </div>
    );
  }

  if (!isTranscriptionReady) {
    return (
      <div
        role="status"
        className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 space-y-1.5"
      >
        <div className="flex items-center gap-2 font-bold">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>Entrada por voz aguardando configuração de credenciais no servidor</span>
        </div>
        <p className="leading-relaxed text-amber-800 dark:text-amber-300">
          O serviço de transcrição por voz ({capabilities.transcriptionModel}) ainda não possui credencial configurada neste ambiente. Você pode digitar seu relato normalmente sem nenhuma perda de recursos.
        </p>
      </div>
    );
  }

  return (
    <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mic className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Resposta por Voz ({capabilities.language})
          </span>
        </div>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
          Limite: {formatSeconds(maxDuration)} · Máx. {maxSizeMb} MB
        </span>
      </div>

      {!browserSupport.supported ? (
        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200">
          {browserSupport.reason}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {(captureState === "idle" || captureState === "error" || captureState === "transcribed") && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => void handleStart()}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>
                {captureState === "transcribed"
                  ? "Gravar outro trecho"
                  : captureState === "error"
                  ? "Tentar gravar novamente"
                  : "Gravar áudio"}
              </span>
            </button>
          )}

          {captureState === "requesting_permission" && (
            <div className="px-3.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs font-bold inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Solicitando permissão do microfone...</span>
            </div>
          )}

          {(captureState === "recording" || captureState === "paused") && (
            <>
              <span
                aria-live="polite"
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold tabular-nums inline-flex items-center gap-1.5 ${
                  captureState === "recording"
                    ? "bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border border-rose-300 dark:border-rose-700"
                    : "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    captureState === "recording" ? "bg-rose-600 animate-pulse" : "bg-amber-600"
                  }`}
                />
                <span>
                  {captureState === "recording" ? "Gravando" : "Pausado"} · {formatSeconds(elapsedSeconds)} / {formatSeconds(maxDuration)}
                </span>
              </span>

              {captureState === "recording" ? (
                <button
                  type="button"
                  onClick={handlePause}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pausar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResume}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Retomar</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleStopAndTranscribe()}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Parar e Transcrever</span>
              </button>

              <button
                type="button"
                onClick={handleCancel}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Descartar</span>
              </button>
            </>
          )}

          {captureState === "processing" && (
            <div className="px-3.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs font-bold inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Transcrevendo áudio em português...</span>
            </div>
          )}

          {captureState === "transcribed" && existingTranscript && (
            <button
              type="button"
              onClick={() => void handleReRecord()}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Regravar</span>
            </button>
          )}
        </div>
      )}

      {nearTimeLimit && (captureState === "recording" || captureState === "paused") && (
        <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
          Faltam menos de 30 segundos para o limite automático de 5 minutos deste trecho.
        </p>
      )}

      {statusNotice && !errorMsg && (
        <div
          aria-live="polite"
          className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5"
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {existingTranscript?.originalTranscript && (
        <div className="pt-1 border-t border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setShowOriginalDiff((prev) => !prev)}
            className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
          >
            {showOriginalDiff ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>
              {showOriginalDiff
                ? "Ocultar transcrição original preservada"
                : "Ver transcrição original preservada (auditoria)"}
            </span>
          </button>
          {showOriginalDiff && (
            <p className="mt-1.5 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
              {existingTranscript.originalTranscript}
            </p>
          )}
        </div>
      )}

      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        Privacidade e LGPD: a gravação começa somente ao clicar em Gravar áudio. O áudio é processado pelo provedor externo configurado e descartado imediatamente após transcrição (política máxima de {retentionHours}h, sem arquivo permanente).
      </p>
    </div>
  );
};
