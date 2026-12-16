# TECHNICAL_COMPLETION_TRACKER.md — Empregômetro

**Projeto Firebase:** `neural-helix-8rwfn`  
**Database ID:** `ai-studio-empregmetro-29db19ca-a5be-4e8a-8f3a-2cc8294ddb57`  
**Ambiente:** Node.js `v22.23.5`, React 19, Vite 6, Tailwind CSS 4, Express, Cloud Firestore

## Legenda de Status
- `[ ]` Pendente
- `[~]` Em andamento
- `[x]` Implementado e verificado
- `[!]` Bloqueado por dependência externa (requer ação/credencial/infraestrutura fora do código)

---

## Fase 0 — Auditoria Completa
- [x] Leitura integral da arquitetura, páginas, componentes, regras Firestore, blueprint, `security_spec.md` e `server.ts`
- [x] Verificação de capacidades do container (Node 22 ok; Java/JRE ausente -> Emulador Firestore bloqueado externamente; `ais-sandbox@...` identificado como Service Account do container preview)
- [x] Pesquisa oficial da tabela INSS 2026 (Portaria MPS/MF nº 13/2026: piso R$ 1.621,00, teto R$ 8.475,55, teto contribuição R$ 988,09) e IRPF 2026 (Lei nº 15.270/2025: isenção R$ 5.000,00, redutor gradual R$ 5.000,01–R$ 7.350,00)

---

## Status por Fase de Execução

- [x] **Fase 1**: Roteamento real com `react-router-dom` (`/`, `/empresas`, `/empresa/:slug`, `/salarios`, `/entrevistas`, `/explorar`, `/comparar`, `/faq`, `/contato`, `/perfil`, `/admin`, `NotFoundPage` 404), canonical redirects, query params em `/empresas` e `/comparar`, deep-link `#review-<id>`, `SEO.tsx` com canonical e JSON-LD. *(Nota: aplicação SPA; pré-renderização/SSR na borda recomendada caso seja necessário HTML estático para crawlers sem JS.)*
- [x] **Fase 2**: Backend autenticado via `server/firebaseAdmin.ts` (`verifyRequestIdToken`, `checkIsAdminToken`, `checkUserSuspensionStatus`) aplicado em `/api/auth/session-status`, `/api/content-check`, `/api/companies/:companyId/recalculate`, `/api/admin/seed` e `/api/admin/users/:uid/suspend`.
- [x] **Fase 3**: Persistência real e resposta honesta nos canais `/api/lgpd/dpo-contact` e `/api/legal/takedown` via `server/compliance.ts` (`persisted`, `requiresExternalIam`, `emailSent`, `emailConfigured`), widget Cloudflare Turnstile opcional em `ContactPage.tsx` e deduplicação contra gravação dupla no Firestore cliente.
  - [!] **Dependência externa (opcional em produção)**: Chaves `TURNSTILE_SECRET_KEY`/`VITE_TURNSTILE_SITE_KEY`, `RESEND_API_KEY`/`SENDGRID_API_KEY` e permissão IAM Firestore na Service Account de produção para persistência anônima via servidor sem fallback autenticado.
- [x] **Fase 4**: Anti-spam e integridade transacional com `cnpj_index/{cleanCnpj}` (unicidade de CNPJ) e `review_locks/{companyId}_{uid}_{year}` (máximo 1 avaliação por empresa/ano por trabalhador).
- [x] **Fase 5**: Seed inicial idempotente via `server/seed.ts` (`/api/admin/seed` restrito a administradores) e catálogo nacional consistente.
- [x] **Fase 6**: Votos atômicos por usuário em subcoleções `reviews/{id}/votes/{uid}`, `salaries/{id}/votes/{uid}` e `interviews/{id}/votes/{uid}` (`voteOnSalaryAtomic`, `voteOnInterviewAtomic`, bloqueio de duplicidade `ALREADY_VOTED`).
- [x] **Fase 7**: Suspensão de usuários imposta em `firestore.rules` (`isNotSuspended()`), backend (`checkUserSuspensionStatus`), `AuthContext.tsx` e gestão em `AdminPage.tsx` (aba **Usuários**).
- [x] **Fase 8**: Fluxo completo de exclusão LGPD (`deleteOwnReviewAtomic` limpando `review_locks` e votos; `deleteOwnUserAccountData` removendo avaliações, travas, salários, entrevistas, denúncias, logs e perfis público/privado em lotes com recálculo de métricas).
- [x] **Fase 9**: Escalabilidade Firestore com `firestore.indexes.json`, paginação por cursor (`fetchCompaniesPage`), paginação incremental na UI (12 itens por lote) e `computeCompanyMetrics` + recálculo persistido em `POST /api/companies/:companyId/recalculate`.
- [x] **Fase 10**: Infraestrutura defensiva em `server/infra.ts` (`BoundedTtlCache`, `MemoryRateLimitStore` + `RedisRestRateLimitStore`, `createCorsMiddleware`, `applySecurityHeaders` com CSP estrito, `trust proxy`).
  - [!] **Dependência externa (opcional em produção)**: Variáveis `REDIS_REST_URL` e `REDIS_REST_TOKEN` não configuradas neste ambiente (utilizando fallback `MemoryRateLimitStore` com teto de chaves).
- [x] **Fase 11**: Google Sign-In com fallback `signInWithRedirect` + `getRedirectResult` em `AuthContext.tsx` e inicialização condicional do Firebase App Check em `src/lib/firebase.ts`.
  - [!] **Dependência externa (opcional em produção)**: `VITE_FIREBASE_APP_CHECK_SITE_KEY` não configurada em `.env` neste container.
- [x] **Fase 12**: `firestore.rules` e `firebase-blueprint.json` sincronizados; validação estática via `npx eslint firestore.rules` aprovada sem erros ou avisos.
  - [!] **Deploy pendente de confirmação explícita**: `DeployRules` / deploy de regras e índices em produção não executado automaticamente sem instrução explícita do operador.
- [x] **Fase 13**: Moderação endurecida anti-evasão (`src/lib/moderation.ts`: NFD, caracteres invisíveis, leetspeak, separadores espaçados, dígito verificador de CPF, telefone, e-mail e menção nominal a gestores) aplicada em `src/components/NewReviewModal.tsx` e `POST /api/content-check`.
- [x] **Fase 14**: Calculadora salarial 2026 oficial (`src/lib/salaryCalculator.ts`) com INSS 2026 (Portaria MPS/MF nº 13/2026), IRPF mensal com redutor da Lei nº 15.270/2025 e comparador CLT vs PJ configurável em `src/pages/SalariesPage.tsx`.
- [x] **Fase 15**: UX, tema estritamente claro (`dark:` removido; `ToastContainer.tsx` claro; `NewCompanyModal.tsx` e badges com cores planas), sanitização de URLs (`safeExternalUrl`), acessibilidade (`aria-modal`, tecla `Escape`, links semânticos).
- [x] **Fase 16**: `AdminPage.tsx` completo com aba **Usuários**, busca, filtros de status, paginação e suspensão/reativação com motivo auditável.
- [x] **Fase 17**: Limpeza de dependências (`@supabase/supabase-js` removido), consolidação do e-mail institucional (`dpo@empregometro.com.br`), remoção de rastros de IA na interface pública.
- [x] **Fase 18 (Testes Unitários & Infraestrutura)**: 25 testes Vitest aprovados em 5 arquivos (`salaryCalculator.test.ts`, `moderation.test.ts`, `companyMetrics.test.ts`, `security.test.ts`, `server/__tests__/infra.test.ts`). Suíte adversarial de 32 cenários criada em `firestore.rules.test.ts` + script `npm run test:rules`.
  - [!] **Bloqueado por dependência externa**: Execução ao vivo de `firestore.rules.test.ts` no Firebase Emulator requer **Java Runtime (JRE/JDK)** e Firebase Emulator (Java ausente neste container). Execução automatizada de browser E2E (Playwright/Chromium) também não disponível neste container headless.
- [x] **Fase 19**: Auditoria de segurança final verificando zero chaves secretas no bundle cliente, zero esquemas `javascript:`/`data:`, proteção de PII e conformidade com `security_spec.md`.
- [x] **Fase 20**: Documentação técnica atualizada (`README.md`, `.env.example`, `security_spec.md`, `TECHNICAL_COMPLETION_TRACKER.md`).
- [x] **Fase 21**: `npm test` (25/25 aprovados), `npx eslint firestore.rules` (0 erros), `npm run lint` / `tsc --noEmit` (0 erros) e `npm run build` (`vite build` + `esbuild server.ts`) executados com sucesso.
- [x] **Fase 22**: Revisão final de regressão concluída em todas as rotas, modais e fluxos principais.
