# Security Specification — Empregômetro

**Projeto Firebase:** `empregometro-aebed`  
**Firestore Database ID:** `(default)`

---

## 1. Arquitetura e Invariantes de Segurança

1. **Isolamento Estrito de PII (LGPD — Lei nº 13.709/2018, Art. 5º e Art. 46)**
   - Identidade civil (`realName`, `internalEmail`, `jobTitle`, `locationCity`, `locationState`, `granularConsents`, `isSuspended`) reside exclusivamente em `users/{userId}/private/info`.
   - O perfil exibido publicamente (`users/{userId}/public/profile`) expõe apenas iniciais mascaradas (`maskRealName()`), pontuação e faixas de reputação.
   - `audit_logs/{logId}` e `private/info` permitem `get`/`list` exclusivamente ao titular (`isOwner(userId)`) ou administrador (`isAdmin()`).
   - `admin_audit_logs/{logId}` registra ações administrativas de forma imutável (`update: false, delete: false`), acessível exclusivamente a administradores.

2. **Identidade Verificada e Bloqueio de Contas Suspensas**
   - Todas as escritas autenticadas exigem `request.auth.token.email_verified == true`.
   - Campos de autoria (`authorUid`, `createdBy`, `reporterUserId`, `submitterUid`, `userId`, `uid`) devem coincidir exatamente com `request.auth.uid`.
   - `isNotSuspended()` bloqueia escritas nas Firestore Rules (inclusive empresas, avaliações, respostas, salários, entrevistas, votos e denúncias) quando `users/{uid}/private/info.isSuspended == true`, espelhado pelos middlewares `authenticateRequest`, `requireVerifiedActiveUser` e `requireAdmin` em `server/middleware/auth.ts`.

3. **Independência Trabalhista Estrita (Zero Cadastro de Empresas)**
   - Empresas (`companies/{companyId}`) são registros passivos sem conta, login ou permissão de resposta comercial.
   - Trabalhadores verificados podem sugerir novas empresas (`status: "pending"`, `verifiedStatus: false`); apenas administradores aprovam, rejeitam ou editam dados cadastrais.

4. **Unicidade Transacional e Prevenção de Abuso**
   - `cnpj_index/{cleanCnpj}` (14 dígitos) garante unicidade atômica de CNPJ por `runTransaction` no cadastro de empresas (`existsAfter` em `companies/{companyId}`).
   - `review_locks/{companyId}_{uid}` impede mais de 1 avaliação do mesmo trabalhador por empresa em intervalo inferior a 365 dias (`request.time >= existing().lastReviewAt + duration.value(365, 'd')`).
   - Votos em `reviews/{id}/votes/{uid}`, `salaries/{id}/votes/{uid}` e `interviews/{id}/votes/{uid}` exigem criação atômica do documento de voto vinculado ao incremento unitário (`+1`).

5. **Zero Escalação de Privilégios, Moderação Obrigatória e Integridade Temporal**
   - Apenas administradores podem gravar em `admins/{userId}`, atualizar `users/{uid}/public/profile` (`reputationPoints`/`reputationTier`) ou aprovar/rejeitar empresas, avaliações, respostas, salários e entrevistas.
   - Criações e edições de titulares em `reviews`, `review_replies`, `salaries` e `interviews` exigem `status: "pending"` para fila de moderação (*fail-closed*).
   - Nenhum cliente comum pode alterar `isSuspended`, `suspensionReason`, `suspendedAt`, `suspendedBy` no próprio perfil privado.
   - A resolução administrativa ocorre exclusivamente no servidor (`server/firebaseAdmin.ts`) e nas Firestore Rules, sem exposição de e-mail administrativo ou chaves no bundle cliente (`src/`).
   - `createdAt`, `lastReviewAt` e `timestamp` na criação exigem `request.time`; atualizações administrativas registram `updatedAt == request.time`.

6. **Sigilo e Proteção Anti-Scraping**
   - `reports`, `audit_logs` e `admin_audit_logs` restringem `get`/`list` a `isAdmin()` (ou titular no caso de `users/{uid}/audit_logs`).
   - Backend Express (`server.ts` + `server/infra.ts`) aplica `trust proxy`, `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` em rotas autenticadas/sensíveis, CORS por lista de origens permitidas e rate limiting distribuível (Memória / Redis REST).

7. **Moderação Preventiva e Sanitização**
   - `src/lib/moderation.ts` normaliza unicode (NFD), remove caracteres invisíveis (`\u200B-\u200D\uFEFF`), converte *leetspeak*, colapsa espaçamentos (`l.i.x.o`), valida dígito verificador de CPF, telefone, e-mail e menção nominal a gestores.
   - `safeExternalUrl()` bloqueia esquemas `javascript:`, `data:` e `vbscript:` em links externos de empresas.

8. **Sessões de Entrevista Inteligente e Preservação de Transcrição (`users/{uid}/interview_sessions/{interviewId}`)**
   - Rascunhos em 3 modalidades (`interview` | `free` | `traditional`) ficam isolados sob `users/{uid}/interview_sessions/{interviewId}`, vinculando todas as abas a um único `contributionId` imutável.
   - Subcoleções `/answers/{answerId}` e `/extractions/{extractionId}` aplicam *Master Gate* (`exists(...)` no documento pai), validam `originalTranscript` separado de `editedTranscript` e mantêm trava de estado terminal após `status == "submitted"` ou `"cancelled"`.
   - Áudio bruto nunca é salvo em Storage público; apenas texto transcrito e evidências textuais seguem para moderação padrão (`status: "pending"` para usuários comuns).

---

## 2. Cobertura de Testes Adversariais (`firestore.rules.test.ts` — 41 Cenários)

Os cenários abaixo estão implementados em `/firestore.rules.test.ts` (requer Java JRE + Firebase Firestore Emulator para execução via `npm run test:rules`):

1. Leitura anônima e cruzada em `users/{uid}/private/info` -> `PERMISSION_DENIED`.
2. Spoofing de e-mail admin não verificado (`email_verified: false`) -> `PERMISSION_DENIED`.
3. Auto-promoção em `admins/{uid}` -> `PERMISSION_DENIED`.
4. Escritas por usuário não verificado ou conta suspensa (`isSuspended: true`) -> `PERMISSION_DENIED`.
5. Falsificação de `authorUid`, injeção de campos extras (*ghost fields*) e timestamp retroativo em `reviews` -> `PERMISSION_DENIED`.
6. Avaliação órfã (`companyId` inexistente), *ID poisoning* e adulteração de nota de empresa por não-admin -> `PERMISSION_DENIED`.
7. Criação direta de empresa `approved` por trabalhador -> `PERMISSION_DENIED`; criação `pending` e aprovação admin -> `ALLOW`.
8. Corrupção ou listagem em lote de `cnpj_index` e `review_locks` -> `PERMISSION_DENIED`.
9. Inflação de `helpfulCount` / `unhelpfulCount` em avaliações, salários e entrevistas sem subcoleção `/votes/{uid}` -> `PERMISSION_DENIED`.
10. Scraping de `legal_notices`, `dpo_requests` e `reports` por usuário comum -> `PERMISSION_DENIED`; leitura por admin -> `ALLOW`.
11. Adulteração de `isSuspended` pelo titular ou consulta `collectionGroup('private')` por usuário comum -> `PERMISSION_DENIED`; suspensão e listagem por admin -> `ALLOW`.
12. Exclusão de dados pelo próprio titular (LGPD Art. 18) -> `ALLOW`; exclusão cruzada por terceiros -> `PERMISSION_DENIED`.
13. Isolamento de `interview_sessions`, `/answers` e `/extractions` por titular + trava de estado terminal após `submitted` -> `PERMISSION_DENIED` para terceiros e reedição pós-envio.
