# Empregômetro

Plataforma brasileira independente de transparência trabalhista, avaliações anônimas de empresas, comparador salarial **CLT vs PJ 2026**, relatos de processos seletivos, mapa territorial nacional em 4 níveis (Brasil → Estado → Município → Empresa) e canal de conformidade **LGPD** e **Marco Civil da Internet**.

> **Princípio Editorial:** Empresas **não** podem se cadastrar, responder avaliações, patrocinar rankings ou acessar dados pessoais de trabalhadores.

---

## Stack Tecnológica

- **Frontend:** React 19, TypeScript, Vite 6, React Router DOM v7, Tailwind CSS 4, MapLibre GL JS, Lucide React, Recharts, React Helmet Async.
- **Backend & Segurança:** Express, Node.js 22, `firebase-admin`, verificação obrigatória via `Authorization: Bearer <Firebase ID Token>` (`authenticateRequest`, `requireVerifiedActiveUser`, `requireAdmin`), headers de segurança (CSP, `X-Frame-Options`, `nosniff`), CORS configurável, caches LRU com TTL, rate limit compatível com Redis REST e bloqueio estrito de exposição de código-fonte em produção.
- **Banco de Dados & Autenticação:** Google Firebase Authentication exclusivamente via **Google Sign-In (OAuth)** (exigindo `email_verified == true`), Cloud Firestore (projeto `empregometro-aebed` / database `(default)`) com separação estrita entre perfil civil privado (`users/{uid}/private/info`) e perfil público mascarado (`users/{uid}/public/profile`), log imutável `admin_audit_logs` e Firebase App Check opcional.
- **Cobertura Territorial Nacional (IBGE):** 27 Unidades Federativas (incluindo DF) e 5 macrorregiões do IBGE com malhas territoriais oficiais (`/api/locations/:uf` e `/api/locations/uf/:uf/geometry`), além de consulta auxiliar de CNPJ via BrasilAPI (`/api/cnpj/:cnpj`).
- **Testes:** Vitest, Testing Library, `@firebase/rules-unit-testing`, ESLint (`eslint` + `@firebase/eslint-plugin-security-rules`).

---

## Scripts Principais

```bash
# Desenvolvimento (Express + Vite middlewares na porta 3000)
npm run dev

# Verificação de tipos TypeScript
npm run typecheck

# Lint completo com ESLint (src, server, server.ts e firestore.rules)
npm run lint

# Lint dedicado às regras de segurança Firestore
npm run lint:rules

# Build de produção (frontend dist/ + bundle servidor dist/server.cjs)
npm run build

# Executar em produção
npm start

# Suíte de testes unitários e de API (Vitest)
npm test

# Testes adversariais das Firestore Security Rules (requer Firebase Emulator + Java JRE)
firebase emulators:exec --only firestore "npm run test:rules"
```

---

## Variáveis de Ambiente e Configuração Externa

Consulte `.env.example` para todas as variáveis suportadas (as variáveis opcionais permanecem comentadas no `.env.example` para permitir inicialização imediata sem bloqueio):

- `GEMINI_API_KEY`: Utilizada exclusivamente no servidor para verificação automática complementar (`POST /api/content-check`, com comportamento *fail-closed* que retém em fila `pending` quando indisponível) e síntese editorial (`POST /api/company-digest`).
- `FIREBASE_SERVICE_ACCOUNT_JSON` (ou Application Default Credentials no Google Cloud): Necessária para que rotas administrativas no backend (`POST /api/account/delete`, `POST /api/admin/seed`, `POST /api/admin/users/:uid/suspend`, `GET /api/admin/audit-logs`, `POST /api/companies/:companyId/recalculate`) operem via Admin SDK.
- `ADMIN_BOOTSTRAP_EMAILS`: Variável opcional de servidor para bootstrap administrativo além do administrador principal configurado no backend e nas Firestore Rules (nunca exposta no código cliente `src/`).
- `APP_URL` e `ALLOWED_ORIGINS`: URL pública da aplicação e origens CORS permitidas.
- `VITE_FIREBASE_APP_CHECK_SITE_KEY` e `VITE_FIREBASE_APP_CHECK_PROVIDER`: Ativação opcional do Firebase App Check (`recaptcha-v3` ou `enterprise`).
- `REDIS_REST_URL` e `REDIS_REST_TOKEN`: Armazenamento distribuído compatível com Redis REST (Upstash) para rate limiting em múltiplas instâncias.

---

## Observações de Arquitetura e Conformidade

1. **Autenticação Real e Administrador Único:** O login ativo é realizado via Google OAuth no Firebase Authentication; a resolução de administrador é realizada estritamente no servidor (`/api/auth/session-status`) e nas Firestore Rules, sem exposição de credenciais ou e-mail administrativo no bundle cliente.
2. **Privacidade Civil vs Perfil Público (LGPD):** Identidade civil (`users/{uid}/private/info`) é estritamente isolada do perfil público mascarado (`users/{uid}/public/profile`). A exclusão de conta aciona `POST /api/account/delete` removendo publicações, votos, travas e conta Firebase Auth, e anonimizando registros legais retidos pelo Art. 16 da LGPD.
3. **Integridade de Moderação, Métricas e Auditoria:** Novas empresas, avaliações, respostas, salários e entrevistas — bem como edições do autor — entram obrigatoriamente com status `pending` até aprovação administrativa; avaliações simuladas ou não aprovadas nunca entram nas métricas consolidadas; ações administrativas são registradas em `admin_audit_logs`; trava temporal de 365 dias por `(companyId, uid)` via `review_locks`; votos duplicados bloqueados por subcoleção `/votes/{uid}`.
4. **Referências Salariais 2026:** Os cálculos em `src/lib/salaryCalculator.ts` (`estimateCompensation2026` e `TAX_RULES_VERSION`) seguem a tabela progressiva do INSS 2026 (Portaria MPS/MF nº 13/2026), tabela mensal do IRPF com redutor da Lei nº 15.270/2025, adicionais (horas extras, noturno, insalubridade, bônus/PLR) e regimes PJ (Simples Anexo III, Anexo V com alerta de Fator R, Lucro Presumido e personalizado).
5. **Migrações e Backfills:** Consulte [docs/MIGRATIONS.md](./docs/MIGRATIONS.md) para o contrato idempotente de migrações e estratégia de backfill no Firestore.

