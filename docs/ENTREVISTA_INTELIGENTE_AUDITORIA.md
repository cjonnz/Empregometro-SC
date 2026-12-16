# AUDITORIA TÉCNICA — MÓDULO DE ENTREVISTA INTELIGENTE DO EMPREGÔMETRO

**Data da Auditoria:** 2026-12-08  
**Escopo:** Diagnóstico completo da arquitetura existente antes da implementação do Módulo de Entrevista Inteligente (texto + voz, entrevista adaptativa, três modalidades integradas e rascunhos persistidos).

---

## Stack & Infraestrutura Identificada

- **Frontend:** React 19 + TypeScript (`~5.8.2`) + Vite 6 + Tailwind CSS 4 + React Router v7 + Recharts + Lucide Icons.
- **Backend:** Express (`server.ts`, executado via `tsx server.ts` em desenvolvimento e empacotado via `esbuild` para `dist/server.cjs` em produção, porta 3000).
- **Banco de Dados & Autenticação:** **Firebase Authentication** (Google OAuth + `email_verified`) + **Cloud Firestore** (Database ID `ai-studio-empregmetro-29db19ca-a5be-4e8a-8f3a-2cc8294ddb57` no projeto `neural-helix-8rwfn`, configurado em `firebase-applet-config.json`). **Não utiliza Supabase nem PostgreSQL.**
- **SDK de IA Existente:** `@google/genai` (`^3.2.0`) no servidor (`server.ts` + `server/moderationService.ts`), utilizando `process.env.GEMINI_API_KEY` com modelo `gemini-4-hydrogen` e Structured Output (`Type`) apenas para moderação fail-closed (`/api/content-check`) e síntese editorial (`/api/company-digest`).
- **Armazenamento de Arquivos:** Não há bucket externo nem endpoint de upload de mídia configurado atualmente. O projeto utiliza `storageBucket` padrão apenas na config Firebase, sem regras ou fluxos de Storage ativo.
- **Testes:** Vitest + Testing Library (`npm test` via `vitest.config.ts`) e suite adversarial de regras Firestore (`npm run test:rules` via `vitest.rules.config.ts`).

---

## Diagnóstico Obrigatório (9 Pontos)

### 1. Como funciona atualmente uma contribuição
As contribuições são iniciadas pelo modal `src/components/NewReviewModal.tsx`, acessível pelo cabeçalho, página inicial, páginas de listagem ou página da empresa. O modal possui 3 abas independentes correspondentes aos três tipos de contribuição:
1. **Avaliar Empresa (`review`):** Formulário único longo com 3 blocos visuais (1. Cargo, Setor, Vínculo, Turno, Regime, Tempo de Casa e Ano Base; 2. Nota Geral `0..5` e 6 pilares em `WORK_PILLARS`; 3. Título, Pontos Positivos com opt-out `Prefiro não opinar`, Pontos Negativos com opt-out e Comentário Livre opcional).
2. **Informar Salário (`salary` via `SalaryFormTab.tsx`):** Cargo, Senioridade, Regime, Salário Mensal, PLR/Bônus anual, Modelo (`100% Remoto`, `Híbrido`, `Presencial`) e Benefícios.
3. **Relatar Entrevista de Emprego (`interview` via `InterviewFormTab.tsx`):** Cargo da vaga, Dificuldade, Experiência, Resultado (`gotOffer`), Duração em semanas, Etapas, Perguntas feitas e Orientação para candidatos.

Antes de gravar no Firestore, toda submissão passa por:
- Validação local de campos obrigatórios e regra anti-duplicidade de 365 dias (para `review`).
- Moderação determinística local (`src/lib/moderation.ts`: profanidade, ofuscamento, CPF, telefone/e-mail, nomes completos de gestores, spam).
- Moderação fail-closed no servidor (`POST /api/content-check` em `server/moderationService.ts`), que revalida deterministicamente e consulta o Gemini no backend.
- Se aprovado na pré-checagem, grava no Firestore com `status: "pending"` (ou `"approved"` se administrador).

### 2. Quais coleções armazenam as informações
No Cloud Firestore (`firebase-blueprint.json` e `firestore.rules`):
- `companies/{companyId}` — Diretório passivo de empresas avaliadas (`status: approved | pending | rejected`, `cityIbgeId`, `cnpj`, métricas agregadas).
- `cnpj_index/{cleanCnpj}` — Índice atômico de unicidade para CNPJs de 14 dígitos.
- `reviews/{reviewId}` e subcoleção `reviews/{reviewId}/votes/{userId}` — Avaliações de experiência trabalhista e votos úteis/não úteis.
- `review_locks/{companyId}_{uid}` — Trava determinística que impede mais de 1 avaliação do mesmo autor para a mesma empresa em menos de 365 dias.
- `review_replies/{replyId}` — Respostas comunitárias anônimas em avaliações.
- `salaries/{salaryId}` e `salaries/{salaryId}/votes/{userId}` — Relatos salariais e benefícios.
- `interviews/{interviewId}` e `interviews/{interviewId}/votes/{userId}` — Relatos de processos seletivos.
- `reports/{reportId}` — Denúncias de moderação.
- `users/{userId}/private/info` — PII isolada (nome civil, e-mail, consentimentos LGPD, `isSuspended`).
- `users/{userId}/public/profile` — Perfil público mascarado, pontos e faixa de reputação.
- `users/{userId}/audit_logs/{logId}` — Log de auditoria de eventos de segurança do titular.
- `admins/{userId}` — Registros de administradores/moderadores.

### 3. Como as respostas são persistidas
- Todas as contribuições finais são escritas diretamente pelo SDK cliente do Firebase (`src/lib/firebase.ts`) sob estrita validação das Firestore Security Rules (`firestore.rules`), exigindo `request.auth.token.email_verified == true`, `isNotSuspended()`, timestamps `request.time` e formato de schema completo.
- **Avaliações (`createReviewInFirestore`):** Executam `runTransaction` garantindo a escrita simultânea do documento em `reviews/{id}` e criação/atualização do lock em `review_locks/{companyId}_{uid}`. Edições posteriores pelo autor (`updateOwnReviewInFirestore`) gravam diffs em `editHistory` e retornam o documento para `status: "pending"`.
- **Salários (`createSalaryInFirestore`) e Entrevistas (`createInterviewInFirestore`):** Gravam com `setDoc` garantindo `status: "pending"` (exceto admin) e referência existente em `companies`.
- **Gap identificado:** Atualmente **não existe** persistência de rascunhos, salvamento automático com debounce ou recuperação após reload/desconexão. Se o trabalhador fechar o modal ou recarregar a página, todo preenchimento em andamento é perdido.

### 4. Como uma avaliação é associada a uma empresa
- A associação é feita sempre por **`companyId` estável** (ex.: `comp-17...`) e complementada por `companyName` denormalizado para exibição rápida, nunca usando o nome como chave primária.
- O seletor `SearchableCompanySelect.tsx` permite buscar por nome, cidade, UF ou segmento, além de oferecer a opção `"NEW"` (`+ Cadastrar outra empresa no Brasil`).
- No Firestore, `firestore.rules` valida obrigatoriamente `exists(/databases/$(database)/documents/companies/$(incoming().companyId))` na criação de `reviews`, `salaries` e `interviews`, impedindo registros órfãos.
- Após aprovação de avaliações, as métricas da empresa são recalculadas via `computeCompanyMetrics` (`src/lib/companyMetrics.ts`) e/ou `POST /api/companies/:companyId/recalculate`.

### 5. Como funcionam os registros provisórios de empresas
- Quando a empresa não consta no catálogo, o trabalhador pode selecioná-la como `"NEW"` dentro do próprio `NewReviewModal.tsx` (ou pelo `NewCompanyModal.tsx` com consulta opcional de CNPJ via `/api/cnpj/:cnpj`).
- `createCompanyInFirestore` verifica duplicidade por CNPJ (`cnpj_index`), por nome+cidade+UF em aprovadas e nos próprios cadastros pendentes.
- Para usuários comuns, a empresa nasce **provisória** (`status: "pending"`, `verifiedStatus: false`), visível imediatamente ao próprio autor (`createdBy == request.auth.uid`) na listagem e associada às suas contribuições, aguardando aprovação ou rejeição pela moderação no `AdminPage.tsx`.
- A exclusão LGPD (`deleteOwnUserAccountData` / `/api/account/delete`) remove empresas ainda `pending` criadas pelo usuário (e respectivo `cnpj_index`) e anonimiza as já aprovadas (`createdBy: "deleted-user"`).

### 6. Como funciona a autenticação e autorização
- **Autenticação:** Firebase Auth com `GoogleAuthProvider` (`src/context/AuthContext.tsx`), fluxo via popup com fallback para redirect e consentimento LGPD obrigatório no `AuthModal.tsx`.
- **Autorização Cliente/Firestore:** Baseada em `request.auth.uid`, `email_verified == true`, verificação de suspensão em `users/{uid}/private/info.isSuspended` e verificação de admin via `admins/{uid}` ou e-mail bootstrap verificado (`BOOTSTRAPPED_ADMIN_EMAIL`).
- **Autorização Backend (`server/firebaseAdmin.ts`):** `verifyRequestIdToken(req)` extrai o `Bearer <idToken>`, valida via `firebase-admin/auth`, checa `decoded.email_verified` e verifica suspensão via `checkUserSuspensionStatus(uid)`.
- **Proteção HTTP (`server/infra.ts`):** Cabeçalhos `CSP`, `X-Content-Type-Options`, `X-Frame-Options` e `Permissions-Policy`. **Achado crítico na auditoria:** `Permissions-Policy` atual envia `microphone=()`, bloqueando `getUserMedia({ audio: true })` no navegador até que seja ajustado para `microphone=(self)`.

### 7. Quais componentes podem ser reutilizados
- `src/components/SearchableCompanySelect.tsx` — Seleção buscável de empresas + opção de empresa provisória.
- `src/components/StarRating.tsx` e `WORK_PILLARS` — Avaliação `0..5` (nunca gerada por IA) e rótulos canônicos.
- `src/components/review-modal/SalaryFormTab.tsx` e `InterviewFormTab.tsx` — Formulários tradicionais de salários e entrevistas de emprego.
- `src/data/brazilLocations.ts` (`BRAZIL_STATES`, `CONTRACT_TYPES`, `WORK_SHIFTS`, `WORK_DEPARTMENTS`, `fetchCityRecordsByUF`) — Bases oficiais IBGE e regimes trabalhistas.
- `src/lib/moderation.ts` (`runDeterministicContentModeration`) e `server/moderationService.ts` (`runFailClosedContentCheck`, `sanitizePromptText`) — Sanitização, anti-prompt-injection e moderação LGPD/CP.
- `server/infra.ts` (`BoundedTtlCache`, `createRateLimitMiddleware`) e `server/firebaseAdmin.ts` (`verifyRequestIdToken`, `checkUserSuspensionStatus`, `getAdminFirestore`).
- `src/lib/firebase.ts` (`createCompanyInFirestore`, `createReviewInFirestore`, `createSalaryInFirestore`, `createInterviewInFirestore`, `getAuthHeaders`, `addAuditLog`).

### 8. Quais partes precisam ser refatoradas/adaptadas
1. **`server/infra.ts`:** Liberar `microphone=(self)` no cabeçalho `Permissions-Policy` e incluir `media-src 'self' blob:` na CSP para gravação e validação segura de áudio no navegador.
2. **`src/components/NewReviewModal.tsx`:** Evoluir para suportar as **3 modalidades de preenchimento integradas** (**Entrevista Guiada**, **Relato Livre** e **Formulário Tradicional**) compartilhando **um único identificador de sessão/contribuição** e rascunho sincronizado com Firestore, mantendo 100% dos campos atuais do modo tradicional e os fluxos para `review`, `salary` e `interview`.
3. **`firebase-blueprint.json`, `firestore.rules`, `firestore.rules.test.ts` e `src/types.ts`:** Modelar a persistência normalizada e segura de sessões de entrevista inteligente (`interview_sessions/{interviewId}` + subcoleções `answers` e `extractions`, com isolamento estrito `isOwner` / `isAdmin`, size guards e sem expor áudio público), além de campo opcional de rastreabilidade (`originInterviewId`) sem quebrar dados ou regras existentes.
4. **Limpeza LGPD (`server.ts` `/api/account/delete` e `src/lib/firebase.ts` `deleteOwnUserAccountData`):** Garantir que a exclusão da conta remova todas as sessões de entrevista, respostas, transcrições e extrações vinculadas ao titular.
5. **`.env.example`:** Centralizar e documentar `OPENAI_API_KEY`, `OPENAI_TRANSCRIPTION_MODEL=gpt-transcribe`, `GEMINI_INTERVIEW_MODEL`, `INTERVIEW_LANGUAGE=pt-BR`, `MAX_AUDIO_SIZE_MB=20`, `MAX_AUDIO_DURATION_SECONDS=300` e `AUDIO_RETENTION_HOURS=24`.

### 9. Quais integrações precisam ser criadas
1. **`AudioCaptureService` (`src/services/audioCaptureService.ts`):** Encapsula `navigator.mediaDevices.getUserMedia()`, `MediaRecorder` com `MediaRecorder.isTypeSupported()`, máquina de estados da interface (`idle`, `requesting_permission`, `recording`, `paused`, `processing`, `transcribed`, `error`), timer de até 300s e 20 MB, limpeza obrigatória das tracks e preservação do texto digitado em falhas.
2. **`TranscriptionService` (`server/transcriptionService.ts`) + `POST /api/interview/transcribe`:** Abstração de provedor com implementação `OpenAITranscriptionProvider` chamando `POST https://api.openai.com/v1/audio/transcriptions` (`model: gpt-transcribe`, idioma `pt`), validação real de upload (tamanho, extensão, assinatura/magic bytes, duração declarada, autenticação e propriedade da sessão), contexto terminológico enxuto do catálogo e detecção explícita de ausência de `OPENAI_API_KEY` sem simular transcrições.
3. **`GeminiInterviewService` (`server/geminiInterviewService.ts`) + `POST /api/interview/interpret`:** Interpretação estruturada no servidor usando `@google/genai` (`gemini-4-hydrogen` via configuração centralizada) com Structured Output (`responseSchema`), prompt-hardening contra injeção, validação Zod estrita das 10 categorias oficiais, exigência de `evidence`, identificação de lacunas/contradições e geração de perguntas complementares neutras (sem atribuir notas ou fabricar fatos).
4. **`InterviewFlowService` (`src/lib/interviewFlow.ts` + uso no backend/frontend):** Máquina de estados adaptativa da entrevista (`draft`, `identifying_company`, `identifying_role`, `collecting_*`, `clarifying_answers`, `reviewing`, `submitted`, `cancelled`) adaptada para `review`, `salary` e `interview`, respeitando limites configuráveis (máx. 2 follow-ups/categoria, máx. 8/entrevista), pulo de opcionais e zero repetição.
5. **`InterviewPersistenceService` & `InterviewValidationService` (`src/lib/interviewPersistence.ts` + `src/lib/interviewValidation.ts`):** Rascunhos em Firestore como fonte principal com auto-save com debounce, fallback temporário em `localStorage`, preservação separada de `originalTranscript` vs `editedTranscript`, log de auditoria da entrevista e envio final sem duplicidade para a fila normal de moderação.
6. **`GET /api/interview/capabilities` e Telemetria (`server/interviewTelemetry.ts`):** Verificação real de credenciais configuradas, controle de rate limit por usuário/período, idempotência por identificador de requisição e registro técnico sem expor textos completos ou segredos.
