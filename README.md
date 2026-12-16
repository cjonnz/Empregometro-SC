# Empregômetro

Plataforma brasileira independente de transparência trabalhista, avaliações anônimas de empresas, comparador salarial **CLT vs PJ 2026**, relatos de processos seletivos, mapa territorial nacional em 4 níveis (Brasil → Estado → Município → Empresa) e canal de conformidade **LGPD** e **Marco Civil da Internet**.

> **Princípio Editorial:** Empresas **não** podem se cadastrar, responder avaliações, patrocinar rankings ou acessar dados pessoais de trabalhadores.

---

## Stack Tecnológica

- **Frontend:** React 19, TypeScript, Vite 6, React Router DOM v7, Tailwind CSS 4 (tema estritamente claro), MapLibre GL JS, Lucide React, Recharts, React Helmet Async.
- **Backend & Segurança:** Express, Node.js 22, `firebase-admin`, verificação obrigatória via `Authorization: Bearer <Firebase ID Token>`, headers de segurança (CSP, `X-Frame-Options`, `nosniff`), CORS configurável, caches LRU com TTL e rate limit compatível com Redis REST.
- **Banco de Dados & Autenticação:** Google Firebase Authentication exclusivamente via **Google Sign-In (OAuth)** (`signInWithPopup` com fallback `signInWithRedirect`, exigindo e-mail verificado no provedor), Cloud Firestore (`neural-helix-8rwfn` / database `ai-studio-empregmetro-29db19ca-a5be-4e8a-8f3a-2cc8294ddb57`) com separação estrita entre perfil público e dados civis privados, e Firebase App Check opcional.
- **Cobertura Territorial Nacional (IBGE):** 27 Unidades Federativas e malhas territoriais oficiais via IBGE (`/api/locations/:uf` e `/api/locations/uf/:uf/geometry`), além de consulta auxiliar de CNPJ via BrasilAPI (`/api/cnpj/:cnpj`).
- **Testes:** Vitest, Testing Library, `@firebase/rules-unit-testing`, `@firebase/eslint-plugin-security-rules`.

---

## Scripts Principais

```bash
# Desenvolvimento (Express + Vite middlewares na porta 3000)
npm run dev

# Verificação de tipos TypeScript
npm run lint

# Build de produção (frontend dist/ + bundle servidor dist/server.cjs)
npm run build

# Executar em produção
npm start

# Suíte de testes unitários e de serviço (Vitest)
npm test

# Lint das regras de segurança Firestore
npx eslint firestore.rules

# Testes adversariais das Firestore Security Rules (requer Firebase Emulator + Java JRE)
firebase emulators:exec --only firestore "npm run test:rules"
```

---

## Variáveis de Ambiente e Configuração Externa

Consulte `.env.example` para todas as variáveis suportadas:

- `GEMINI_API_KEY`: Utilizada exclusivamente no servidor para verificação automática complementar (`POST /api/content-check`, com comportamento *fail-closed* que retém em fila `pending` quando indisponível) e síntese editorial (`POST /api/company-digest`).
- `FIREBASE_SERVICE_ACCOUNT_JSON` (ou Application Default Credentials no Google Cloud): Necessária para que rotas administrativas de escrita no backend (`POST /api/account/delete`, `POST /api/admin/roles`, `POST /api/admin/seed`, `POST /api/admin/users/:uid/suspend`, `GET /api/explore/summary`, persistência externa de DPO/Marco Civil) operem via Admin SDK.
- `ADMIN_BOOTSTRAP_EMAILS`: E-mails adicionais autorizados para bootstrap administrativo além da coleção `admins/{uid}` no Firestore.
- `APP_URL` e `ALLOWED_ORIGINS`: URL pública da aplicação e origens CORS permitidas.
- `TURNSTILE_SECRET_KEY` e `VITE_TURNSTILE_SITE_KEY`: Proteção anti-bot Cloudflare Turnstile nos formulários externos (DPO / Marco Civil).
- `VITE_FIREBASE_APP_CHECK_SITE_KEY` e `VITE_FIREBASE_APP_CHECK_PROVIDER`: Ativação opcional do Firebase App Check (`recaptcha-v3` ou `enterprise`).
- `RESEND_API_KEY` ou `SENDGRID_API_KEY`, `EMAIL_FROM`, `DPO_NOTIFICATION_EMAIL`: Envio transacional real de protocolos LGPD e Marco Civil.
- `REDIS_REST_URL` e `REDIS_REST_TOKEN`: Armazenamento distribuído compatível com Redis REST (Upstash) para rate limiting em múltiplas instâncias.

---

## Observações de Arquitetura e Conformidade

1. **Autenticação Real:** O login ativo da aplicação é realizado via Google OAuth no Firebase Authentication (não há fluxo ativo de cadastro por e-mail e senha local).
2. **Privacidade Civil vs Perfil Público (LGPD):** Identidade civil (`users/{uid}/private/info`) é estritamente isolada do perfil público mascarado (`users/{uid}/public/profile`). A exclusão de conta aciona `POST /api/account/delete` (com fallback atômico no cliente após reautenticação recente) removendo publicações, votos, travas e conta Firebase Auth, e anonimizando registros legais retidos pelo Art. 16 da LGPD.
3. **Integridade de Moderação e Anti-Abuso:** Novas empresas, avaliações, salários e entrevistas — bem como edições feitas pelo próprio autor — entram obrigatoriamente com status `pending` até aprovação administrativa; trava temporal de 365 dias por `(companyId, uid)` via `review_locks`; votos duplicados bloqueados por documento determinístico `{uid}` em subcoleção `votes` e transação atômica.
4. **Referências Salariais 2026:** Os cálculos em `src/lib/salaryCalculator.ts` seguem a tabela progressiva do INSS 2026 (Portaria MPS/MF nº 13/2026) e a tabela mensal do IRPF com o redutor da Lei nº 15.270/2025.
