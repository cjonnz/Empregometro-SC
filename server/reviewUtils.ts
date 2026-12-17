import crypto from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import type { AllCriterionKey, ExtendedCriterionKey, Review } from "../src/types";

export const inFlightRecalculations = new Set<string>();

function normalizeIsoDate(raw: unknown): string {
  if (raw && typeof (raw as { toDate?: () => Date }).toDate === "function") {
    return (raw as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw;
  }
  return new Date().toISOString();
}

/**
 * Mapeia com integridade um documento Firestore de `reviews` preservando todos os campos
 * que governam isolamento estatístico (`isSimulated`, `excludedFromMetrics`),
 * pilares não avaliados (`unratedPillars`), critérios estendidos e vínculo por unidade.
 */
export function mapFirestoreReviewDoc(
  id: string,
  data: Record<string, any>
): Review {
  const unratedPillars = Array.isArray(data.unratedPillars)
    ? (data.unratedPillars.filter((item) => typeof item === "string") as AllCriterionKey[])
    : undefined;

  const extendedRatings =
    data.extendedRatings && typeof data.extendedRatings === "object"
      ? (data.extendedRatings as Partial<Record<ExtendedCriterionKey, number>>)
      : undefined;

  return {
    id,
    companyId: String(data.companyId || ""),
    companyName: String(data.companyName || ""),
    ...(data.establishmentId ? { establishmentId: String(data.establishmentId) } : {}),
    ...(data.establishmentName ? { establishmentName: String(data.establishmentName) } : {}),
    userId: String(data.authorUid || data.userId || ""),
    userRole: String(data.userRole || "Colaborador"),
    department: String(data.department || "Geral"),
    employeeStatus: data.employeeStatus === "former" ? "former" : "current",
    contractType: data.contractType || "CLT",
    workSchedule: data.workSchedule || "5x2",
    workShift: data.workShift || "Diurno / Comercial",
    workYears: data.workYears || "1 a 2 anos",
    experienceYear: Number(data.experienceYear ?? 2026),
    generalRating: Number(data.generalRating ?? 0),
    categoryRatings: data.categoryRatings || {
      salario: 0,
      beneficios: 0,
      ambiente: 0,
      lideranca: 0,
      crescimento: 0,
      seguranca: 0,
    },
    ...(extendedRatings ? { extendedRatings } : {}),
    ...(unratedPillars && unratedPillars.length > 0 ? { unratedPillars } : {}),
    title: String(data.title || ""),
    pros: String(data.pros || ""),
    cons: String(data.cons || ""),
    helpfulCount: Number(data.helpfulCount ?? 0),
    unhelpfulCount: Number(data.unhelpfulCount ?? 0),
    reportsCount: Number(data.reportsCount ?? 0),
    status: data.status || "pending",
    isSimulated: Boolean(data.isSimulated),
    excludedFromMetrics: Boolean(data.excludedFromMetrics),
    isVip: Boolean(data.isVip),
    createdAt: normalizeIsoDate(data.createdAt),
    userDisplayName: String(data.userDisplayName || "Colaborador Anônimo"),
  };
}

export async function recordAdminAuditLogServer(
  db: Firestore | null,
  params: {
    actorUid: string;
    action: string;
    entityType: string;
    entityId: string;
    result: "success" | "failure" | "denied";
    metadata?: Record<string, string | number | boolean>;
  }
): Promise<void> {
  if (!db) return;
  try {
    const safeMetadata: Record<string, string | number | boolean> = {};
    if (params.metadata) {
      for (const [key, value] of Object.entries(params.metadata).slice(0, 10)) {
        if (
          typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean"
        ) {
          safeMetadata[key.slice(0, 40)] =
            typeof value === "string" ? value.slice(0, 160) : value;
        }
      }
    }
    const logId = `adm-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    await db
      .collection("admin_audit_logs")
      .doc(logId)
      .set({
        actorUid: String(params.actorUid).slice(0, 128),
        action: String(params.action).slice(0, 64),
        entityType: String(params.entityType).slice(0, 48),
        entityId: String(params.entityId).slice(0, 128),
        result: params.result,
        metadata: safeMetadata,
        timestamp: FieldValue.serverTimestamp(),
      });
  } catch {
    // Registro de auditoria não deve interromper o fluxo se IAM estiver ausente no ambiente
  }
}
