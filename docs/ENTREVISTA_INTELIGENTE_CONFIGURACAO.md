# Configuração — Módulo de Entrevista Inteligente

**Data:** 2026-12-08  
**Referência:** `.env.example` e `server/interviewConfig.ts`

---

## 1. Variáveis de Ambiente (Backend Exclusivo)

Nenhuma chave de API externa é exposta ao navegador (`VITE_*` nunca deve conter segredos). Todas as integrações de IA rodam exclusivamente no processo Express (`server.ts`).

| Variável | Padrão | Limite / Faixa | Descrição |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | *(obrigatório em prod)* | — | Chave da API Google Gemini utilizada por `@google/genai` no backend (`/api/content-check`, `/api/company-digest` e `/api/interview/interpret`). |
| `GEMINI_INTERVIEW_MODEL` | `gemini-4-hydrogen` | — | Modelo Gemini usado na interpretação estruturada de relatos. |
| `OPENAI_API_KEY` | `""` *(vazio)* | — | Chave da OpenAI para transcrição de voz via `/api/interview/transcribe`. Sem ela, o endpoint retorna `503 OPENAI_KEY_MISSING` sem simulação. |
| `OPENAI_TRANSCRIPTION_MODEL` | `gpt-transcribe` | — | Modelo de transcrição utilizado na chamada `POST https://api.openai.com/v1/audio/transcriptions`. |
| `INTERVIEW_LANGUAGE` | `pt-BR` | — | Idioma principal do módulo (a requisição à OpenAI envia `languages=["pt"]`). |
| `MAX_AUDIO_SIZE_MB` | `20` | `1..24` MB | Tamanho máximo aceito por clipe de áudio (em MB). |
| `MAX_AUDIO_DURATION_SECONDS` | `300` | `30..600` s | Duração máxima por gravação (padrão: 5 minutos). |
| `AUDIO_RETENTION_HOURS` | `24` | `1..168` h | Política declarada de retenção máxima de metadados/processamento temporário (áudio binário em memória é zerado logo após transcrição). |
| `INTERVIEW_MAX_FOLLOWUPS_PER_CATEGORY` | `2` | `1..5` | Limite máximo de perguntas complementares por categoria. |
| `INTERVIEW_MAX_FOLLOWUPS_TOTAL` | `8` | `1..16` | Limite máximo total de perguntas complementares por entrevista. |
| `INTERVIEW_TRANSCRIBE_RATE_LIMIT_MAX` | `15` | `3..100` | Requisições de transcrição por usuário a cada janela de 15 minutos. |
| `INTERVIEW_INTERPRET_RATE_LIMIT_MAX` | `30` | `5..150` | Requisições de interpretação por usuário a cada janela de 15 minutos. |

---

## 2. Outras Variáveis de Infraestrutura Relacionadas

- `FIREBASE_SERVICE_ACCOUNT_JSON` (opcional): JSON de conta de serviço para `firebase-admin` quando não estiver executando com Google Cloud ADC IAM. Necessário no backend se desejar validação de ID token via Firebase Admin SDK fora de ambiente GCP com ADC.
- `REDIS_REST_URL` e `REDIS_REST_TOKEN` (opcionais): habilitam armazenamento distribuído de rate limit (`UpstashRedisRateLimitStore`); na ausência, utiliza `MemoryRateLimitStore`.
- `VITE_FIREBASE_APP_CHECK_SITE_KEY` e `VITE_FIREBASE_APP_CHECK_PROVIDER` (opcionais): ativam Firebase App Check no cliente.

---

## 3. Verificação de Capacidades em Tempo de Execução

O endpoint autenticado `GET /api/interview/capabilities` (requer `Authorization: Bearer <Firebase ID Token>`) retorna dinamicamente ao frontend:
- `transcriptionConfigured`: booleano indicando se `OPENAI_API_KEY` está configurada no servidor;
- `geminiConfigured`: booleano indicando se `GEMINI_API_KEY` está configurada no servidor;
- modelos configurados e limites numéricos vigentes (`limits`).

Quando `transcriptionConfigured === false`, o botão de voz permanece transparente para o usuário e explica que a transcrição depende da configuração da chave no servidor, preservando integralmente o fluxo por digitação.

---

## 4. Permissões de Navegador e Segurança HTTP

Configurado em `server/infra.ts`:
- `Permissions-Policy`: inclui `microphone=(self)` (permite `getUserMedia` somente para a própria origem).
- `Content-Security-Policy`: inclui `media-src 'self' blob:` para reprodução/validação de prévia local quando aplicável, mantendo bloqueio contra scripts externos e injeção.

---

## 5. Regras de Segurança do Firestore

Arquivo `firestore.rules` (validado contra `firebase-blueprint.json`):
- **Implantação:** após qualquer alteração em `firestore.rules`, executar validação estática (`npx eslint firestore.rules`) e implantação (`deploy_firebase` / Firebase Rules deploy).
- Coleções adicionadas: `users/{userId}/interview_sessions/{interviewId}`, subcoleção `answers/{answerKey}` e subcoleção `extractions/{extractionId}`.
