# Manual de Manutenção — Módulo de Entrevista Inteligente

**Data:** 2026-12-08

---

## 1. Mapa de Arquivos Principais

| Camada | Arquivo | Responsabilidade |
| :--- | :--- | :--- |
| Tipos compartilhados | `src/types.ts` | Contratos `InterviewSession`, `InterviewAnswerRecord`, `InterviewTranscriptRecord`, `InterviewInterpretationResult`, `ContributionInputMode`. |
| Config Backend | `server/interviewConfig.ts` | Leitura e validação de limites, modelos (`gpt-transcribe`, `gemini-4-hydrogen`), idiomas e capacidades públicas. |
| Transcrição | `server/transcriptionService.ts` | Validação de upload (magic bytes, duração, tamanho), `OpenAITranscriptionProvider` e interface `TranscriptionProvider`. |
| IA Estruturadora | `server/geminiInterviewService.ts` | Prompt hardening, `responseSchema`, pós-validação de evidências e filtro de follow-ups. |
| Telemetria & Cota | `server/interviewTelemetry.ts` | Logs técnicos redigidos (`[REDACTED]`), cache de idempotência por `requestId` e cota por usuário. |
| Rotas Express | `server.ts` | Endpoints `/api/interview/capabilities`, `/api/interview/transcribe` e `/api/interview/interpret`. |
| Infra HTTP | `server/infra.ts` | `Permissions-Policy: microphone=(self)` e `Content-Security-Policy` com `media-src 'self' blob:`. |
| Captura Browser | `src/services/audioCaptureService.ts` | `MediaRecorder` com fallback de codecs, limites 5min/20MB e liberação de `MediaStream`. |
| Fluxo & Regras | `src/lib/interviewFlow.ts`, `src/lib/interviewValidation.ts` | Perguntas guiadas para `review`/`salary`/`interview`, progresso, merge seguro de rascunho e validação Zod. |
| Persistência | `src/lib/interviewPersistence.ts` | Auto-save com debounce (>=1200ms), cache `localStorage`, separação `original` vs `edited` e trava pós-submissão. |
| Interface UI | `src/components/NewReviewModal.tsx` e `src/components/interview/*` | Seletor de 3 modos, `GuidedInterviewPanel`, `FreeNarrativePanel`, `VoiceRecorderControl`, `ReviewSummaryStep`. |
| Regras & LGPD | `firestore.rules`, `src/lib/firebase.ts` | Regras de acesso `users/{uid}/interview_sessions` e exclusão em cascata na remoção de conta. |

---

## 2. Como Trocar Modelos ou Provedores de IA

1. **Modelo de Transcrição ou Gemini sem alterar código:**  
   Altere as variáveis de ambiente `OPENAI_TRANSCRIPTION_MODEL` e `GEMINI_INTERVIEW_MODEL` no servidor e reinicie o processo Node.
2. **Novo provedor de transcrição (ex.: outro serviço STT):**  
   Implemente a interface `TranscriptionProvider` em `server/transcriptionService.ts` (método `transcribe(...)` retornando `TranscriptionOutcome`) e injete na instância de `TranscriptionService` em `server.ts`. O restante da validação binária, rate limit e descarte de buffer permanecerá inalterado.
3. **Ajuste de categorias ou etapas guiadas:**  
   - As 10 categorias oficiais ficam centralizadas em `src/lib/interviewValidation.ts` (`INTERVIEW_CATEGORY_VALUES`), `server/interviewConfig.ts` e `firestore.rules`. Qualquer inclusão exige atualizar as três pontas e rodar `npm run lint` + `npm run test:rules`.
   - Perguntas guiadas e exemplos por tipo (`review`, `salary`, `interview`) ficam em `src/lib/interviewFlow.ts`.

---

## 3. Operação, Custos e Controle de Abuso

- **Limites ativos por padrão:**
  - Máximo **20 MB** e **300 segundos** por áudio;
  - Máximo **15 transcrições** e **30 interpretações** por usuário a cada 15 minutos (`INTERVIEW_TRANSCRIBE_RATE_LIMIT_MAX`, `INTERVIEW_INTERPRET_RATE_LIMIT_MAX`);
  - Máximo **2 follow-ups por categoria** e **8 por entrevista**.
- **Idempotência:** O frontend envia `requestId` estável por tentativa de transcrição/interpretação; `InterviewTelemetryService` deduplica requisições simultâneas (`409`) e respostas em cache dentro de 5 minutos, evitando cobrança duplicada em retries.
- **Privacidade:**
  - `InterviewTelemetryService.recordCall` mascara padrões de chave (`sk-...`, `AIza...`) e **nunca** registra transcrições completas, relatos ou áudio em logs de servidor.
  - O buffer enviado via `multipart/form-data` é zerado (`fill(0)`) após a resposta da OpenAI.
  - Ao excluir a conta no perfil (`LgpdPrivacySection` -> `deleteOwnUserAccountData`), todas as subcoleções `interview_sessions`, `answers` e `extractions` do usuário são removidas do Firestore e do `localStorage`.
