# Guia de Migrações, Backfills e Versionamento de Schema — Empregômetro

Este documento define o contrato padrão para evoluções estruturais no Cloud Firestore (projeto ativo: `empregometro-aebed`, database `(default)`), garantindo **idempotência**, **execução incremental em lotes**, **suporte a dry-run** e **preservação de curadoria existente**.

---

## 1. Contrato Padrão (`Migration`)

Toda migração formal de dados deve implementar o contrato abaixo em scripts administrativos (executados exclusivamente via `firebase-admin` fora do bundle cliente):

```ts
export interface MigrationContext {
  dryRun: boolean;
  batchSize: number; // máximo recomendado: 250 operações por WriteBatch
  actorUid: string;
}

export interface MigrationReport {
  id: string;
  scannedCount: number;
  updatedCount: number;
  skippedCount: number;
  dryRun: boolean;
  executedAt: string;
}

export interface Migration {
  id: string; // ex.: "2026-04-backfill-company-ibge-region"
  description: string;
  up(ctx: MigrationContext): Promise<MigrationReport>;
  down?(ctx: MigrationContext): Promise<MigrationReport>;
}
```

---

## 2. Checkpoints Idempotentes (`_migrations/{migrationId}`)

- Cada migração grava seu estado em `_migrations/{migrationId}` somente quando `dryRun === false`.
- Antes de processar documentos, o script verifica se já existe checkpoint com `status: "completed"`; caso exista, aborta sem alterações ou opera apenas por flag explícita `--reapply` em documentos que ainda não possuem `schemaVersion` alvo.
- Cada lote registra `admin_audit_logs` com `action: "MIGRATION_APPLIED"` ou `"MIGRATION_ROLLED_BACK"`.

---

## 3. Estratégia de Backfill Incremental

| Coleção / Alvo | Campo / Normalização | Regra de Idempotência |
| :--- | :--- | :--- |
| `companies` | `cityIbgeId`, `regionScope`, `slug` | Preenche apenas se ausente ou inválido via `isValidIbgeCode`; preserva edições manuais de `verifiedStatus` e metadados. |
| `companies` (métricas) | `overallRating`, `ratingsCount`, `categoryRatings`, `ratingHistory` | Recalcula via `POST /api/companies/:companyId/recalculate` considerando exclusivamente `status == "approved" && !isSimulated && !excludedFromMetrics`. |
| `reviews` | `establishmentId`, `establishmentName` | Opcional; retrocompatível para avaliações históricas anteriores ao vínculo por unidade física. |
| `review_replies` | `status` | Garante `status` explícito (`"pending"` para novas respostas de colaboradores; respostas legadas aprovadas preservadas). |

---

## 4. Dry-Run e Rollback Seguro

1. **Dry-Run obrigatório (`dryRun: true`)**: simula leitura por cursor (`limit(batchSize)` + `startAfter`), imprime contagem de documentos elegíveis (`scannedCount`, `updatedCount`, `skippedCount`) e não grava nada no Firestore.
2. **Rollback (`down`)**: antes de mutações destrutivas ou sobrescritas de campo derivado, armazena o snapshot anterior de campos alterados em campo temporário de migração (`_prevValues` em coleção interna `_migration_backups/{migrationId}_{docId}`) ou reverte somente a partir dos eventos imutáveis em `establishment_history`.
3. **Proibições absolutas**:
   - Nunca excluir documentos criados por trabalhadores sem aprovação explícita e registro prévio em `admin_audit_logs`.
   - Nunca misturar registros simulados (`isSimulated: true`) com métricas consolidadas durante recálculo ou backfill.
