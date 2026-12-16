# Guia de Testes — Módulo de Entrevista Inteligente

**Data:** 2026-12-08  
**Frameworks:** Vitest (`vitest.config.ts`), Testing Library (`@testing-library/react`), Vitest Rules Config (`vitest.rules.config.ts` + `@firebase/rules-unit-testing`)

---

## 1. Suítes e Cobertura Existente

### 1.1 Backend, Segurança HTTP, Transcrição e Gemini (`server/__tests__/interviewServices.test.ts`)
- Valida bloqueio `401` para `/api/interview/capabilities`, `/api/interview/transcribe` e `/api/interview/interpret` sem token autenticado.
- Verifica cabeçalho `Permissions-Policy: ... microphone=(self)` e retorno de `getInterviewCapabilities()`.
- Testa `detectAudioContainer` e `validateAudioUpload` com assinaturas reais (`WebM`, `Ogg`, `MP4`) e rejeição de payloads vazios, excedendo `300s` ou falsificados (`INVALID_AUDIO_SIGNATURE`).
- Verifica retorno honesto `503 OPENAI_KEY_MISSING` quando `OPENAI_API_KEY` não está configurada (sem simulação).
- Testa `OpenAITranscriptionProvider` com `fetch` mockado validando chamada para `https://api.openai.com/v1/audio/transcriptions` com `model=gpt-transcribe` e `languages=["pt"]`.
- Verifica sanitização de segredos em `InterviewTelemetryService` (`[REDACTED]`) e cota por usuário (`consumeUserInterviewQuota`).
- Testa `GeminiInterviewService`: retorno `503 GEMINI_KEY_MISSING` sem cliente configurado, bloqueio de prompt injection, descarte de evidência alucinada não presente no relato, filtragem de perguntas indutoras de nota, respeito a categorias puladas/limites de follow-up e tratamento de gírias/contradições.

### 1.2 Fluxo Adaptativo, Captura de Áudio e Persistência (`src/lib/__tests__/interviewFlowAndPersistence.test.ts`)
- Cálculo de progresso (`InterviewFlowService.computeCompletionPercentage`) considerando respostas e pulos opcionais.
- Seleção e limitação de follow-ups (`maxPerCategory = 2`, `maxTotal = 8`, zero repetição e respeito a `skippedCategories`).
- `mergeInterpretationIntoDraft`: preenche lacunas sem sobrescrever campos já digitados e **nunca** gera `generalRating`.
- Persistência local/offline e separação fiel entre `originalTranscript` e `editedTranscript`, além de debounce + `flush()`.
- `AudioCaptureService`: mapeamento de erros (`NotAllowedError`, `NotFoundError`, `NotReadableError`), seleção de MIME suportado e chamada obrigatória de `track.stop()` ao encerrar gravação.

### 1.3 Fluxo Integrado de Modal e Troca de Modos (`src/components/__tests__/interviewModalFlows.test.tsx`)
- Alternância entre **Entrevista Guiada**, **Relato Livre** e **Formulário Tradicional** mantendo `userRole`, `generalRating` e `companyId` na mesma sessão sem duplicidade.
- Uso de gravação de voz com mock de `MediaRecorder` + transcrição `/api/interview/transcribe`, revisão/edição de transcrição e finalização da contribuição sem notas inventadas pela IA.

### 1.4 Regressão de UI e Segurança Firestore
- `src/components/__tests__/uiFlows.test.tsx`: fluxos principais do portal, incluindo abertura no modo tradicional, trava de 365 dias, mapa, comparação e moderação.
- `firestore.rules.test.ts` (testes 38–41): isolamento `owner-only` para `interview_sessions`, `answers` e `extractions`, além de bloqueio de reversão após `workflowState == "submitted"`.

---

## 2. Comandos de Execução

```bash
# 1. Verificação de tipos TypeScript (frontend + backend)
npm run lint

# 2. Suíte completa de testes unitários e de integração (Vitest)
npm test

# 3. Verificação estática das regras de segurança Firestore
npx eslint firestore.rules

# 4. Testes adversariais das Firestore Security Rules (requer Java + Firebase Emulator)
npm run test:rules

# 5. Build de produção (Vite + servidor)
npm run build
```

---

## 3. Fronteira entre Simulação em Teste e Integrações Reais

- Nos testes unitários (`server/__tests__/interviewServices.test.ts`, `interviewFlowAndPersistence.test.ts`, `interviewModalFlows.test.tsx`), `fetch`, `@google/genai`, `MediaRecorder`, `navigator.mediaDevices` e gravações Firestore em Fake Timers são mockados de forma controlada para garantir execução determinística em CI/offline.
- As chamadas reais contra `https://api.openai.com/v1/audio/transcriptions` (`OPENAI_API_KEY`), `@google/genai` (`GEMINI_API_KEY`) e Firestore Emulator (`npm run test:rules` com JVM instalada) dependem de ambiente configurado com as respectivas credenciais/serviços externos.
