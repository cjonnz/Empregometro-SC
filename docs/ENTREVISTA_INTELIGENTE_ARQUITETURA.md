# Arquitetura — Módulo de Entrevista Inteligente do Empregômetro

**Data:** 2026-12-08  
**Escopo:** Arquitetura técnica end-to-end do Módulo de Entrevista Inteligente integrado ao portal **Empregômetro**.

---

## 1. Visão Geral dos Três Modos Integrados

O ponto único de contribuição (`src/components/NewReviewModal.tsx`) mantém os três tipos de contribuição (`review`, `salary` e `interview`) e oferece **3 modalidades intercambiáveis** sobre uma **única sessão (`InterviewSession`)** e um **único identificador de contribuição (`contributionId`)**, impedindo perda de rascunho ou duplicação ao alternar entre modos:

1. **Entrevista Guiada (`mode = "interview"`, padrão):**  
   Orquestrada por `GuidedInterviewPanel.tsx` e `InterviewFlowService` (`src/lib/interviewFlow.ts`). Exibe uma pergunta por vez com explicação, exemplo prático e barra de progresso (`completionPercentage`), suportando entrada estruturada, texto livre ou voz por pergunta, pulo de perguntas opcionais sem insistência e perguntas complementares neutras limitadas (`maxFollowUpsPerCategory = 2`, `maxFollowUpsTotal = 8`).
2. **Relato Livre (`mode = "free"`):**  
   Implementado em `FreeNarrativePanel.tsx`. Permite digitação contínua ou gravação em áudio; o backend (`POST /api/interview/interpret`) organiza automaticamente os trechos em categorias oficiais com citação literal (`evidence`), lacunas (`missing_topics`), contradições (`contradictions`) e sugestões opcionais de esclarecimento.
3. **Formulário Tradicional (`mode = "traditional"`):**  
   Preserva integralmente os fluxos clássicos existentes (`NewReviewModal.tsx` para avaliações em 3 etapas, `SalaryFormTab.tsx` e `InterviewFormTab.tsx`), sincronizados ao mesmo `draftPayload`.

Antes do envio para a fila de moderação, a etapa de revisão (`ReviewSummaryStep.tsx`) consolida o conteúdo e **exige nota explícita do trabalhador (0 a 5 estrelas)** quando a contribuição for do tipo `review` — a IA nunca atribui notas.

---

## 2. Captura de Áudio e Transcrição (`gpt-transcribe`)

### 2.1 Cliente (`src/services/audioCaptureService.ts` + `VoiceRecorderControl.tsx`)
- Captura exclusivamente sob **ação manual do usuário** (`navigator.mediaDevices.getUserMedia({ audio: true })`), sem gravação automática ou em segundo plano.
- Seleciona MIME suportado via `MediaRecorder.isTypeSupported()` na ordem:
  1. `audio/webm;codecs=opus` / `audio/webm`
  2. `audio/ogg;codecs=opus` / `audio/ogg`
  3. `audio/mp4`
- Máquina de estados explícita: `idle`, `requesting_permission`, `recording`, `paused`, `processing`, `transcribed`, `error`.
- Limites padrão: **300 segundos (5 min)** e **20 MB** por clipe, com encerramento garantido de todas as faixas (`MediaStreamTrack.stop()`) no `finally`.
- Erros de permissão (`NotAllowedError`), hardware (`NotFoundError`), concorrência (`NotReadableError`) ou falha de rede preservam integralmente qualquer texto já digitado.

### 2.2 Backend (`server.ts` + `server/transcriptionService.ts`)
- **Rota:** `POST /api/interview/transcribe` (protegida por `verifyRequestIdToken`, verificação de `email_verified`, checagem de conta suspensa, `sensitiveActionLimiter` e cota por usuário).
- **Validação binária e sanitização:** `multer` com armazenamento exclusivamente em memória (`memoryStorage()`), validação de tamanho máximo, extensão, duração declarada e assinatura binária (**magic bytes**: WebM `1A 45 DF A3`, Ogg `4F 67 67 53`, WAV `RIFF/WAVE`, MP4 `ftyp`, MP3 ID3/MPEG) + nome interno aleatório (`crypto.randomUUID()`).
- **Provedor:** `OpenAITranscriptionProvider` envia `multipart/form-data` para `https://api.openai.com/v1/audio/transcriptions` usando o modelo configurado (`gpt-transcribe`), idioma `["pt"]` e vocabulário enxuto do contexto trabalhista brasileiro.
- **Descarte em memória:** O `Buffer` do áudio é zerado com `file.buffer.fill(0)` no `finally` após o envio, sem gravação permanente de binários no Firestore ou disco.
- **Comportamento sem credencial:** Caso `OPENAI_API_KEY` esteja ausente, retorna `503` com `{ ok: false, code: "OPENAI_KEY_MISSING" }` — nunca simula transcrição.

---

## 3. Interpretação Estruturada com Gemini (`gemini-4-hydrogen`)

### 3.1 Backend (`server.ts` + `server/geminiInterviewService.ts`)
- **Rota:** `POST /api/interview/interpret` (autenticação obrigatória, `email_verified`, checagem de suspensão, rate limit por usuário e cache de idempotência por `requestId`).
- **SDK e Structured Output:** `@google/genai` usando `process.env.GEMINI_API_KEY` e modelo configurado (`gemini-4-hydrogen`) com `responseMimeType: "application/json"` e `responseSchema` tipado via `Type`.
- **Endurecimento contra Prompt Injection:**
  - Instruções de sistema estritas (`HARDENED_SYSTEM_INSTRUCTION`) tratando `<relato_trabalhador>` como dado não confiável.
  - Sanitização prévia com `sanitizePromptText` (`server/moderationService.ts`).
- **Pós-validação Zod e fidelidade (`src/lib/interviewValidation.ts`):**
  - Restringe estritamente às **10 categorias oficiais** (`compensation`, `work_environment`, `career_growth`, `safety_and_structure`, `leadership`, `benefits`, `general_experience`, `positive_points`, `negative_points`, `additional_comments`).
  - Verifica se cada `evidence` citada em `identified_topics` possui correspondência real no texto fornecido pelo trabalhador (descartando alucinações).
  - Filtra `follow_up_questions` para bloquear perguntas indutoras de nota numérica, perguntas já feitas (`askedFollowUpQuestions`), categorias já puladas (`skippedCategories`) e excesso acima de `maxFollowUpsPerCategory` ou `maxFollowUpsTotal`.

---

## 4. Persistência, Rascunhos, Segurança e LGPD

### 4.1 Modelo de Dados no Cloud Firestore (`firebase-blueprint.json` & `firestore.rules`)
- `users/{userId}/interview_sessions/{interviewId}`: estado do fluxo (`InterviewWorkflowState`), `activeMode`, `contributionType`, `contributionId`, `companyId`, `draftPayload`, `completionPercentage`, `skippedQuestionKeys`, contadores de follow-up e timestamps.
- `users/{userId}/interview_sessions/{interviewId}/answers/{answerKey}`: preserva separadamente `originalText` / `originalTranscript` e `editedText` / `editedTranscript`, além de metadados da gravação (`recordingId`, `transcriptionProvider`, `transcriptionModel`, `processingStatus`, `durationSeconds`).
- `users/{userId}/interview_sessions/{interviewId}/extractions/{extractionId}`: histórico versionado das interpretações do Gemini (`identified_topics`, `missing_topics`, `contradictions`, `follow_up_questions`).
- Contribuições finais em `reviews`, `salaries` e `interviews` aceitam os campos opcionais `originInterviewId` e `submissionMode`, mantendo compatibilidade retroativa com registros existentes e respeitando a trava determinística de 365 dias (`review_locks/{companyId}_{userId}`).

### 4.2 Sincronização Offline/Online (`src/lib/interviewPersistence.ts`)
- Auto-save com **debounce mínimo de 1200 ms** (`scheduleDebouncedSave`) e flush explícito na troca de etapa ou submissão.
- Cache resiliente em `localStorage` (`empregometro_interview_draft_v1_{uid}_{type}`) para continuidade offline e recuperação automática ao reabrir o modal.
- Sessões com `workflowState === "submitted"` bloqueiam alterações no rascunho e limpam o rascunho local após aprovação na gravação final.

### 4.3 Isolamento de Acesso e LGPD
- **Firestore Rules (`firestore.rules`):** Apenas o titular (`isOwner(userId)`) com e-mail verificado e conta ativa (ou `isAdmin()`) pode ler ou escrever sessões, respostas e extrações; submissões marcadas como `submitted` não podem ser revertidas.
- **Cabeçalhos HTTP (`server/infra.ts`):** `Permissions-Policy` configurado com `microphone=(self)` e `Content-Security-Policy` incluindo `media-src 'self' blob:`.
- **Exclusão de Conta (`deleteOwnUserAccountData` em `src/lib/firebase.ts` e `/api/account/delete` em `server.ts`):** Remove em cascata `interview_sessions`, `answers` e `extractions` pertencentes ao titular.
