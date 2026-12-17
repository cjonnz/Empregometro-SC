import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
} from "firebase/app-check";
import {
  getFirestore,
  doc,
  getDocFromServer,
  collection,
  collectionGroup,
  getDocs,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  serverTimestamp,
  writeBatch,
  runTransaction,
  increment,
  Timestamp,
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import {
  Company,
  Review,
  ReviewFieldChange,
  ReviewEditRecord,
  ReviewReply,
  SalaryReport,
  InterviewReport,
  Report,
  SecurityAuditLog,
  AdminAuditLog,
  User,
  AdminUserRecord,
  AdminRoleRecord,
  GranularConsents,
  UFState,
  BusinessGroup,
  Brand,
  Establishment,
  EstablishmentActivity,
  DirectorySource,
  EstablishmentHistoryEvent,
  DuplicateCandidate,
  EconomicTaxonomyNode,
  NationalDirectoryDataset,
} from "../types";
import { maskRealName } from "./security";
import { registerCustomTaxonomyNode } from "../data/economicTaxonomy";
import {
  slugifyCompanyName as slugifyFromMetrics,
  computeCompanyMetrics,
  normalizeLocationName,
} from "./companyMetrics";
import {
  INITIAL_COMPANIES,
  INITIAL_REVIEWS,
  INITIAL_REVIEW_REPLIES,
  INITIAL_SALARIES,
  INITIAL_INTERVIEWS,
} from "../data/initialData";
import { enrichCompanyWithJoinvilleDossier } from "../data/joinvilleResearch";

const app = initializeApp(firebaseConfig);
const configuredDbId = String(firebaseConfig.firestoreDatabaseId || "").trim();
export const db =
  configuredDbId && configuredDbId !== "(default)"
    ? getFirestore(app, configuredDbId)
    : getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const LGPD_ACCEPTED_STORAGE_KEY = "empregometro_lgpd_accepted";
let analyticsInitialized = false;

export async function initAnalyticsIfConsented(): Promise<void> {
  if (analyticsInitialized || typeof window === "undefined") return;
  const measurementId = String(firebaseConfig.measurementId || "").trim();
  if (!measurementId) return;

  try {
    if (!window.localStorage.getItem(LGPD_ACCEPTED_STORAGE_KEY)) return;
    analyticsInitialized = true;
    const { getAnalytics, isSupported } = await import("firebase/analytics");
    if (await isSupported()) {
      getAnalytics(app);
    }
  } catch {
    analyticsInitialized = false;
  }
}

if (typeof window !== "undefined") {
  void initAnalyticsIfConsented();
  const appCheckKey = import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim();
  const providerKind = import.meta.env.VITE_FIREBASE_APP_CHECK_PROVIDER?.trim();
  if (appCheckKey) {
    try {
      initializeAppCheck(app, {
        provider:
          providerKind === "recaptcha-enterprise"
            ? new ReCaptchaEnterpriseProvider(appCheckKey)
            : new ReCaptchaV3Provider(appCheckKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // App Check already initialized or environment unsupported
    }
  }
}

export const CURRENT_LGPD_CONSENT_VERSION = "LGPD-v2026.3";

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function extractMissingIndexUrl(error: unknown): string | null {
  const code = (error as any)?.code;
  const msg = error instanceof Error ? error.message : String(error ?? "");
  const isIndexError =
    code === "failed-precondition" ||
    msg.toLowerCase().includes("requires an index") ||
    msg.toLowerCase().includes("create_composite");
  if (!isIndexError) return null;

  const match = msg.match(/(https:\/\/console\.firebase\.google\.com\/[^\s"'<>]+)/i);
  if (!match) return null;
  try {
    const parsed = new URL(match[1]);
    return parsed.origin === "https://console.firebase.google.com"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function notifyMissingFirestoreIndex(
  error: unknown,
  path: string | null
): string | null {
  const indexUrl = extractMissingIndexUrl(error);
  if (!indexUrl) return null;
  if (!import.meta.env.PROD || import.meta.env.VITEST) {
    console.warn(
      `[Firestore Index] Índice composto necessário para "${path || "consulta"}". Crie em 1 clique: ${indexUrl}`
    );
  }
  if (typeof window !== "undefined") {
    try {
      window.dispatchEvent(
        new CustomEvent("empregometro:missing-index", {
          detail: {
            url: indexUrl,
            path: path || "consulta",
            detectedAt: Date.now(),
          },
        })
      );
    } catch {
      // ignore CustomEvent errors in older test runtimes
    }
  }
  return indexUrl;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  notifyMissingFirestoreIndex(error, path);
  if (import.meta.env.PROD && !import.meta.env.VITEST) {
    throw new Error("Não foi possível concluir a operação solicitada.");
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  try {
    const token = await user.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

function isFirestoreOfflineOrMissingDb(error: unknown): boolean {
  const code = (error as any)?.code;
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === "unavailable" ||
    code === "not-found" ||
    msg.includes("the client is offline") ||
    msg.includes("NOT_FOUND")
  );
}

let loggedOfflineCatalogNotice = false;
function warnOfflineCatalogOnce(): void {
  if (loggedOfflineCatalogNotice) return;
  loggedOfflineCatalogNotice = true;
  console.warn(
    "Firestore indisponível ou banco (default) ainda não criado neste projeto Firebase. Exibindo catálogo local."
  );
}

export async function testConnection() {
  if (typeof window === "undefined") return;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
    }
  }
}

testConnection();

function toIsoDate(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === "string") return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    typeof val === "object" &&
    val !== null &&
    "toDate" in val &&
    typeof (val as any).toDate === "function"
  ) {
    return (val as any).toDate().toISOString();
  }
  return new Date().toISOString();
}

function toEpochMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (
    typeof val === "object" &&
    val !== null &&
    "toMillis" in val &&
    typeof (val as any).toMillis === "function"
  ) {
    return (val as any).toMillis();
  }
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function clampStr(val: string | undefined, max: number): string {
  return (val || "").trim().slice(0, max);
}

export const slugifyCompanyName = slugifyFromMetrics;

export async function checkIsUserAdmin(
  _uid: string,
  _email?: string | null,
  _emailVerified?: boolean
): Promise<boolean> {
  try {
    if (typeof fetch === "function") {
      const headers = await getAuthHeaders();
      if (headers.Authorization) {
        const res = await fetch("/api/auth/session-status", { headers });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          return data?.isAdmin === true;
        }
      }
    }
  } catch {
    return false;
  }
  return false;
}

export async function ensureUserProfile(
  firebaseUser: {
    uid: string;
    displayName: string | null;
    email: string | null;
    emailVerified: boolean;
    photoURL: string | null;
  },
  initialConsent?: {
    marketing?: boolean;
    consentVersion?: string;
  }
): Promise<User> {
  const uid = firebaseUser.uid;
  const privateRef = doc(db, "users", uid, "private", "info");
  const publicRef = doc(db, "users", uid, "public", "profile");

  const isAdmin = await checkIsUserAdmin(
    uid,
    firebaseUser.email,
    firebaseUser.emailVerified
  );
  const realName = clampStr(
    firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Trabalhador",
    120
  );
  const email = clampStr(firebaseUser.email || "", 180);

  let privateSnap;
  try {
    privateSnap = await getDoc(privateRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/private/info`);
  }

  let publicSnap;
  try {
    publicSnap = await getDoc(publicRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}/public/profile`);
  }

  if (!privateSnap.exists()) {
    const nowIso = new Date().toISOString();
    const consentVersion = clampStr(
      initialConsent?.consentVersion || CURRENT_LGPD_CONSENT_VERSION,
      40
    );
    const defaultConsents: GranularConsents = {
      essential: true,
      analytics: false,
      benchmarkSharing: true,
      marketing: Boolean(initialConsent?.marketing),
    };

    try {
      await setDoc(privateRef, {
        uid,
        realName,
        internalEmail: email,
        jobTitle: "",
        locationCity: "",
        locationState: "",
        avatarUrl: clampStr(firebaseUser.photoURL || "", 400),
        isSuspended: false,
        lgpdConsentVersion: consentVersion,
        lgpdConsentDate: nowIso,
        granularConsents: defaultConsents,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/info`);
    }

    if (!publicSnap.exists()) {
      try {
        await setDoc(publicRef, {
          uid,
          maskedName: clampStr(maskRealName(realName), 60),
          reputationPoints: 0,
          reputationTier: "Bronze",
          reviewsCount: 0,
          helpfulVotesReceived: 0,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}/public/profile`);
      }
    }

    await addAuditLog(
      uid,
      "REGISTER",
      `Conta autenticada e registrada sob termos da LGPD (${consentVersion}).`,
      "info"
    );

    return {
      id: uid,
      realName,
      internalEmail: email,
      role: isAdmin ? "admin" : "user",
      reputationPoints: 0,
      reputationTier: "Bronze",
      avatarUrl: firebaseUser.photoURL || undefined,
      reviewsCount: 0,
      helpfulVotesReceived: 0,
      isSuspended: false,
      createdAt: nowIso,
      jobTitle: "",
      locationCity: "",
      locationState: undefined,
      isEmailVerified: firebaseUser.emailVerified,
      lgpdConsentVersion: consentVersion,
      lgpdConsentDate: nowIso,
      granularConsents: defaultConsents,
    };
  }

  const priv = privateSnap.data();
  const pub = publicSnap.exists()
    ? publicSnap.data()
    : {
        maskedName: maskRealName(priv.realName || realName),
        reputationPoints: 0,
        reputationTier: "Bronze",
        reviewsCount: 0,
        helpfulVotesReceived: 0,
      };

  return {
    id: uid,
    realName: priv.realName || realName,
    internalEmail: priv.internalEmail || email,
    role: isAdmin ? "admin" : "user",
    reputationPoints: Number(pub.reputationPoints ?? 0),
    reputationTier: pub.reputationTier || "Bronze",
    avatarUrl: priv.avatarUrl || firebaseUser.photoURL || undefined,
    reviewsCount: Number(pub.reviewsCount ?? 0),
    helpfulVotesReceived: Number(pub.helpfulVotesReceived ?? 0),
    isSuspended: Boolean(priv.isSuspended),
    suspensionReason: priv.suspensionReason || undefined,
    suspendedAt: priv.suspendedAt || undefined,
    suspendedBy: priv.suspendedBy || undefined,
    createdAt: toIsoDate(priv.createdAt),
    jobTitle: priv.jobTitle || "",
    locationCity: priv.locationCity || "",
    locationState: (priv.locationState || undefined) as UFState | undefined,
    isEmailVerified: firebaseUser.emailVerified,
    lgpdConsentVersion: priv.lgpdConsentVersion || CURRENT_LGPD_CONSENT_VERSION,
    lgpdConsentDate: priv.lgpdConsentDate || new Date().toISOString(),
    granularConsents: priv.granularConsents || {
      essential: true,
      analytics: false,
      benchmarkSharing: true,
      marketing: false,
    },
  };
}

export async function updatePrivateUserProfile(
  uid: string,
  updates: {
    realName?: string;
    jobTitle?: string;
    locationCity?: string;
    locationState?: UFState | "";
    granularConsents?: GranularConsents;
    lgpdConsentVersion?: string;
    lgpdConsentDate?: string;
  }
) {
  const ref = doc(db, "users", uid, "private", "info");
  const payload: Record<string, any> = { updatedAt: serverTimestamp() };

  if (updates.realName !== undefined) payload.realName = clampStr(updates.realName, 120);
  if (updates.jobTitle !== undefined) payload.jobTitle = clampStr(updates.jobTitle, 120);
  if (updates.locationCity !== undefined) payload.locationCity = clampStr(updates.locationCity, 120);
  if (updates.locationState !== undefined) payload.locationState = updates.locationState;
  if (updates.granularConsents !== undefined) payload.granularConsents = updates.granularConsents;
  if (updates.lgpdConsentVersion !== undefined) payload.lgpdConsentVersion = clampStr(updates.lgpdConsentVersion, 40);
  if (updates.lgpdConsentDate !== undefined) payload.lgpdConsentDate = clampStr(updates.lgpdConsentDate, 60);

  try {
    await updateDoc(ref, payload);
    if (updates.realName !== undefined) {
      const publicRef = doc(db, "users", uid, "public", "profile");
      const publicSnap = await getDoc(publicRef);
      const maskedName = clampStr(maskRealName(updates.realName), 60);
      if (publicSnap.exists()) {
        await updateDoc(publicRef, { maskedName });
      } else {
        await setDoc(publicRef, {
          uid,
          maskedName,
          reputationPoints: 0,
          reputationTier: "Bronze",
          reviewsCount: 0,
          helpfulVotesReceived: 0,
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function addAuditLog(
  uid: string,
  event: SecurityAuditLog["event"],
  description: string,
  severity: SecurityAuditLog["severity"] = "info"
) {
  const colPath = `users/${uid}/audit_logs`;
  try {
    await addDoc(collection(db, colPath), {
      userId: uid,
      event: clampStr(event, 40),
      description: clampStr(description, 400),
      severity,
      timestamp: serverTimestamp(),
    });
  } catch {
    // Audit logging should not block UX if user is unverified or signing out
  }
}

export async function fetchUserAuditLogs(uid: string): Promise<SecurityAuditLog[]> {
  const colPath = `users/${uid}/audit_logs`;
  try {
    const q = query(collection(db, colPath), orderBy("timestamp", "desc"), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        event: data.event,
        description: data.description,
        severity: data.severity || "info",
        timestamp: toIsoDate(data.timestamp),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

/**
 * Seed explícito de catálogo demonstrativo (executado apenas por ação manual de administrador).
 */
export async function seedInitialCatalogIfAdminEmpty(adminUid: string): Promise<boolean> {
  try {
    const authHeaders = await getAuthHeaders();
    if (authHeaders.Authorization) {
      const res = await fetch("/api/admin/seed", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
      });
      if (res.ok) {
        const result = await res.json();
        if (result.seeded || !result.requiresExternalIam) {
          return Boolean(result.seeded);
        }
      }
    }

    const MAX_BATCH_OPS = 350;
    const commitChunkedOps = async (
      builders: Array<(batch: ReturnType<typeof writeBatch>) => number>
    ): Promise<void> => {
      let batch = writeBatch(db);
      let ops = 0;
      for (const build of builders) {
        if (ops >= MAX_BATCH_OPS) {
          await batch.commit();
          batch = writeBatch(db);
          ops = 0;
        }
        ops += build(batch);
      }
      if (ops > 0) {
        await batch.commit();
      }
    };

    const [
      existingCompaniesSnap,
      existingCnpjSnap,
      existingReviewsSnap,
      existingSalariesSnap,
      existingInterviewsSnap,
      existingRepliesSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, "companies"), limit(600))),
      getDocs(query(collection(db, "cnpj_index"), limit(600))),
      getDocs(query(collection(db, "reviews"), limit(600))),
      getDocs(query(collection(db, "salaries"), limit(600))),
      getDocs(query(collection(db, "interviews"), limit(600))),
      getDocs(query(collection(db, "review_replies"), limit(600))).catch(() => null),
    ]);

    const existingCompaniesById = new Map(
      existingCompaniesSnap.docs.map((d) => [d.id, d.data()])
    );
    const existingCompanyIds = new Set(existingCompaniesById.keys());
    const existingCnpjIds = new Set(existingCnpjSnap.docs.map((d) => d.id));
    const existingReviewIds = new Set(existingReviewsSnap.docs.map((d) => d.id));
    const existingSalaryIds = new Set(existingSalariesSnap.docs.map((d) => d.id));
    const existingInterviewIds = new Set(existingInterviewsSnap.docs.map((d) => d.id));
    const existingReplyIds = new Set(existingRepliesSnap?.docs.map((d) => d.id) || []);

    let totalAdded = 0;

    // 1) Companies & CNPJ Index (create missing; refresh catalog metadata on existing isSeedCatalog docs)
    const companyOps: Array<(batch: ReturnType<typeof writeBatch>) => number> = [];
    for (const c of INITIAL_COMPANIES) {
      const existingDoc = existingCompaniesById.get(c.id);
      if (existingCompanyIds.has(c.id)) {
        if (existingDoc?.isSeedCatalog === true) {
          companyOps.push((batch) => {
            const ref = doc(db, "companies", c.id);
            batch.update(ref, {
              name: clampStr(c.name, 140),
              slug: slugifyCompanyName(c.name),
              ...(c.cnpj ? { cnpj: clampStr(c.cnpj, 18) } : {}),
              ...(c.websiteUrl ? { websiteUrl: clampStr(c.websiteUrl, 300) } : {}),
              ...(c.logoUrl ? { logoUrl: clampStr(c.logoUrl, 400) } : {}),
              ...(c.badgeBgColor ? { badgeBgColor: clampStr(c.badgeBgColor, 80) } : {}),
              ...(c.cityIbgeId ? { cityIbgeId: clampStr(c.cityIbgeId, 20) } : {}),
              ...(c.regionScope ? { regionScope: c.regionScope } : {}),
              segment: c.segment,
              description: clampStr(c.description, 1000),
              pros: c.pros.slice(0, 10).map((item) => clampStr(item, 300)),
              cons: c.cons.slice(0, 10).map((item) => clampStr(item, 300)),
              consolidatedSummary: clampStr(c.consolidatedSummary, 1500),
              featured: Boolean(c.featured),
              mostSearched: Boolean(c.mostSearched),
              ...(c.businessGroupId ? { businessGroupId: c.businessGroupId } : {}),
              ...(c.commercialName ? { commercialName: clampStr(c.commercialName, 140) } : {}),
              ...(c.operatingCountry ? { operatingCountry: clampStr(c.operatingCountry, 80) } : {}),
              ...(c.economicSector ? { economicSector: clampStr(c.economicSector, 120) } : {}),
              ...(c.economicSegments ? { economicSegments: c.economicSegments.slice(0, 20) } : {}),
              ...(c.economicSpecialty ? { economicSpecialty: clampStr(c.economicSpecialty, 160) } : {}),
              ...(c.verificationStatus ? { verificationStatus: c.verificationStatus } : {}),
              ...(c.sourceIds ? { sourceIds: c.sourceIds.slice(0, 30) } : {}),
              updatedAt: serverTimestamp(),
            });
            return 1;
          });
          totalAdded++;
        }
        continue;
      }
      companyOps.push((batch) => {
        let count = 1;
        const ref = doc(db, "companies", c.id);
        batch.set(ref, {
          name: clampStr(c.name, 140),
          slug: slugifyCompanyName(c.name),
          ...(c.cnpj ? { cnpj: clampStr(c.cnpj, 18) } : {}),
          ...(c.websiteUrl ? { websiteUrl: clampStr(c.websiteUrl, 300) } : {}),
          status: "approved",
          ...(c.logoUrl ? { logoUrl: clampStr(c.logoUrl, 400) } : {}),
          ...(c.badgeBgColor ? { badgeBgColor: clampStr(c.badgeBgColor, 80) } : {}),
          state: c.state,
          cityName: clampStr(c.cityName, 120),
          ...(c.cityIbgeId ? { cityIbgeId: clampStr(c.cityIbgeId, 20) } : {}),
          ...(c.regionScope ? { regionScope: c.regionScope } : {}),
          segment: c.segment,
          description: clampStr(c.description, 1000),
          verifiedStatus: Boolean(c.verifiedStatus),
          overallRating: c.overallRating,
          ratingsCount: c.ratingsCount,
          recommendationPercentage: c.recommendationPercentage,
          categoryRatings: c.categoryRatings,
          ratingHistory: c.ratingHistory,
          pros: c.pros.slice(0, 10).map((item) => clampStr(item, 300)),
          cons: c.cons.slice(0, 10).map((item) => clampStr(item, 300)),
          consolidatedSummary: clampStr(c.consolidatedSummary, 1500),
          featured: Boolean(c.featured),
          mostSearched: Boolean(c.mostSearched),
          ...(c.businessGroupId ? { businessGroupId: c.businessGroupId } : {}),
          ...(c.commercialName ? { commercialName: clampStr(c.commercialName, 140) } : {}),
          ...(c.operatingCountry ? { operatingCountry: clampStr(c.operatingCountry, 80) } : {}),
          ...(c.economicSector ? { economicSector: clampStr(c.economicSector, 120) } : {}),
          ...(c.economicSegments ? { economicSegments: c.economicSegments.slice(0, 20) } : {}),
          ...(c.economicSpecialty ? { economicSpecialty: clampStr(c.economicSpecialty, 160) } : {}),
          ...(c.cnaes ? { cnaes: c.cnaes.slice(0, 25) } : {}),
          ...(c.verificationStatus ? { verificationStatus: c.verificationStatus } : {}),
          ...(c.sourceIds ? { sourceIds: c.sourceIds.slice(0, 30) } : {}),
          isSeedCatalog: true,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
        });

        const cleanCnpj = (c.cnpj || "").replace(/\D/g, "");
        if (cleanCnpj.length === 14 && !existingCnpjIds.has(cleanCnpj)) {
          const cnpjRef = doc(db, "cnpj_index", cleanCnpj);
          batch.set(cnpjRef, {
            companyId: c.id,
            createdBy: adminUid,
            createdAt: serverTimestamp(),
          });
          count++;
        }
        return count;
      });
      totalAdded++;
    }
    await commitChunkedOps(companyOps);

    // 2) Reviews, Salaries & Interviews
    const contentOps: Array<(batch: ReturnType<typeof writeBatch>) => number> = [];
    for (const r of INITIAL_REVIEWS) {
      if (existingReviewIds.has(r.id)) continue;
      contentOps.push((batch) => {
        const ref = doc(db, "reviews", r.id);
        batch.set(ref, {
          companyId: r.companyId,
          companyName: clampStr(r.companyName, 140),
          authorUid: adminUid,
          userDisplayName: clampStr(r.userDisplayName, 60),
          userRole: clampStr(r.userRole, 120),
          department: clampStr(r.department || "Geral", 100),
          employeeStatus: r.employeeStatus,
          contractType: r.contractType,
          workSchedule: r.workSchedule || "5x2",
          workShift: r.workShift || "Diurno / Comercial",
          workYears: r.workYears,
          experienceYear: r.experienceYear,
          generalRating: r.generalRating,
          categoryRatings: r.categoryRatings,
          title: clampStr(r.title, 180),
          pros: clampStr(r.pros, 2500),
          cons: clampStr(r.cons, 2500),
          ...(r.prosOptOut ? { prosOptOut: true } : {}),
          ...(r.consOptOut ? { consOptOut: true } : {}),
          ...(r.freeComment ? { freeComment: clampStr(r.freeComment, 2500) } : {}),
          ...(r.isVip ? { isVip: true } : {}),
          ...(r.vipLabel ? { vipLabel: clampStr(r.vipLabel, 40) } : {}),
          ...(r.workShiftDetail ? { workShiftDetail: clampStr(r.workShiftDetail, 40) } : {}),
          ...(r.employmentPeriod ? { employmentPeriod: r.employmentPeriod } : {}),
          ...(r.unratedPillars ? { unratedPillars: r.unratedPillars } : {}),
          ...(r.extendedRatings ? { extendedRatings: r.extendedRatings } : {}),
          ...(r.isSimulated ? { isSimulated: true } : {}),
          ...(r.excludedFromMetrics ? { excludedFromMetrics: true } : {}),
          ...(r.simulationNotice ? { simulationNotice: clampStr(r.simulationNotice, 240) } : {}),
          ...(r.reliabilityGrade ? { reliabilityGrade: r.reliabilityGrade } : {}),
          ...(r.sourceLabel ? { sourceLabel: clampStr(r.sourceLabel, 160) } : {}),
          ...(r.sourceUrl ? { sourceUrl: clampStr(r.sourceUrl, 400) } : {}),
          ...(r.reportedCompensation ? { reportedCompensation: r.reportedCompensation } : {}),
          helpfulCount: 0,
          unhelpfulCount: 0,
          reportsCount: 0,
          status: "approved",
          isSeedCatalog: true,
          createdAt: serverTimestamp(),
        });
        return 1;
      });
      totalAdded++;
    }

    for (const s of INITIAL_SALARIES) {
      if (existingSalaryIds.has(s.id)) continue;
      contentOps.push((batch) => {
        const ref = doc(db, "salaries", s.id);
        batch.set(ref, {
          companyId: s.companyId,
          companyName: clampStr(s.companyName, 140),
          authorUid: adminUid,
          role: clampStr(s.role, 120),
          seniority: s.seniority,
          contractType: s.contractType,
          workSchedule: s.workSchedule,
          monthlySalary: s.monthlySalary,
          ...(s.yearlyBonus !== undefined ? { yearlyBonus: s.yearlyBonus } : {}),
          benefits: s.benefits.slice(0, 15),
          workModel: s.workModel,
          city: clampStr(s.city, 120),
          state: s.state,
          userDisplayName: clampStr(s.userDisplayName, 60),
          helpfulCount: 0,
          status: "approved",
          isSeedCatalog: true,
          createdAt: serverTimestamp(),
        });
        return 1;
      });
      totalAdded++;
    }

    for (const i of INITIAL_INTERVIEWS) {
      if (existingInterviewIds.has(i.id)) continue;
      contentOps.push((batch) => {
        const ref = doc(db, "interviews", i.id);
        batch.set(ref, {
          companyId: i.companyId,
          companyName: clampStr(i.companyName, 140),
          authorUid: adminUid,
          role: clampStr(i.role, 120),
          experience: i.experience,
          difficulty: i.difficulty,
          gotOffer: i.gotOffer,
          durationWeeks: i.durationWeeks,
          stages: i.stages.slice(0, 15),
          questionsAsked: i.questionsAsked.slice(0, 15),
          advice: clampStr(i.advice, 2000),
          userDisplayName: clampStr(i.userDisplayName, 60),
          helpfulCount: 0,
          status: "approved",
          isSeedCatalog: true,
          createdAt: serverTimestamp(),
        });
        return 1;
      });
      totalAdded++;
    }

    await commitChunkedOps(contentOps);

    // 3) Review Replies (after reviews exist; strictly allowed schema keys without isSeedCatalog)
    const replyOps: Array<(batch: ReturnType<typeof writeBatch>) => number> = [];
    for (const rpl of INITIAL_REVIEW_REPLIES) {
      if (existingReplyIds.has(rpl.id)) continue;
      replyOps.push((batch) => {
        const ref = doc(db, "review_replies", rpl.id);
        batch.set(ref, {
          reviewId: rpl.reviewId,
          companyId: rpl.companyId,
          authorUid: adminUid,
          userDisplayName: clampStr(rpl.userDisplayName, 60),
          ...(rpl.userRole ? { userRole: clampStr(rpl.userRole, 120) } : {}),
          ...(rpl.employeeStatus ? { employeeStatus: rpl.employeeStatus } : {}),
          content: clampStr(rpl.content, 1200),
          status: "approved",
          createdAt: serverTimestamp(),
        });
        return 1;
      });
      totalAdded++;
    }

    await commitChunkedOps(replyOps);

    return totalAdded > 0;
  } catch (err) {
    console.warn("Catálogo demonstrativo não pôde ser publicado:", err);
    return false;
  }
}

function mapCompanyDoc(d: QueryDocumentSnapshot<DocumentData>): Company {
  const data = d.data();
  return enrichCompanyWithJoinvilleDossier({
    id: d.id,
    name: data.name,
    slug: data.slug,
    cnpj: data.cnpj,
    websiteUrl: data.websiteUrl,
    status: data.status || "approved",
    rejectionReason: data.rejectionReason || undefined,
    logoUrl: data.logoUrl,
    badgeBgColor: data.badgeBgColor || "bg-blue-600",
    state: data.state,
    cityName: data.cityName,
    cityIbgeId: data.cityIbgeId || undefined,
    regionScope: data.regionScope || undefined,
    segment: data.segment,
    description: data.description,
    verifiedStatus: Boolean(data.verifiedStatus),
    overallRating: Number(data.overallRating ?? 0),
    ratingsCount: Number(data.ratingsCount ?? 0),
    recommendationPercentage: Number(data.recommendationPercentage ?? 0),
    categoryRatings: data.categoryRatings || {
      salario: 0,
      beneficios: 0,
      ambiente: 0,
      lideranca: 0,
      crescimento: 0,
      seguranca: 0,
      qualidadeVida: 0,
    },
    ratingHistory: data.ratingHistory || [],
    pros: data.pros || [],
    cons: data.cons || [],
    consolidatedSummary:
      data.consolidatedSummary ||
      "Resumo editorial em formação conforme novos relatos aprovados são publicados pela comunidade.",
    featured: Boolean(data.featured),
    mostSearched: Boolean(data.mostSearched),
    businessGroupId: data.businessGroupId ?? undefined,
    commercialName: data.commercialName || undefined,
    operatingCountry: data.operatingCountry || undefined,
    economicSector: data.economicSector || undefined,
    economicSegments: Array.isArray(data.economicSegments) ? data.economicSegments : undefined,
    economicSpecialty: data.economicSpecialty || undefined,
    cnaes: Array.isArray(data.cnaes) ? data.cnaes : undefined,
    verificationStatus: data.verificationStatus || undefined,
    sourceIds: Array.isArray(data.sourceIds) ? data.sourceIds : undefined,
    createdBy: data.createdBy,
    createdAt: toIsoDate(data.createdAt),
  });
}

export interface PaginatedResult<T> {
  items: T[];
  lastCursor: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export async function fetchCompaniesPage(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  statusFilter?: "approved" | "pending" | "rejected";
  stateFilter?: UFState;
  cityIbgeIdFilter?: string;
  segmentFilter?: string;
  regionScopeFilter?: string;
  orderByField?: "createdAt" | "overallRating" | "ratingsCount" | "name";
  orderDirection?: "asc" | "desc";
}): Promise<PaginatedResult<Company>> {
  const pageSize = Math.min(Math.max(1, options?.pageSize ?? 24), 50);
  const constraints: any[] = [];
  if (options?.statusFilter) {
    constraints.push(where("status", "==", options.statusFilter));
  } else {
    constraints.push(where("status", "==", "approved"));
  }
  if (options?.stateFilter) {
    constraints.push(where("state", "==", options.stateFilter));
  }
  if (options?.cityIbgeIdFilter) {
    constraints.push(where("cityIbgeId", "==", options.cityIbgeIdFilter));
  }
  if (options?.segmentFilter) {
    constraints.push(where("segment", "==", options.segmentFilter));
  }
  if (options?.regionScopeFilter) {
    constraints.push(where("regionScope", "==", options.regionScopeFilter));
  }
  const sortField = options?.orderByField || "createdAt";
  const sortDir = options?.orderDirection || "desc";
  constraints.push(orderBy(sortField, sortDir));
  if (options?.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(collection(db, "companies"), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map(mapCompanyDoc),
      lastCursor: pageDocs[pageDocs.length - 1] ?? null,
      hasMore,
    };
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return { items: [], lastCursor: null, hasMore: false };
    }
    handleFirestoreError(error, OperationType.LIST, "companies");
  }
}

export async function fetchCompanyBySlugOrId(slugOrId: string): Promise<Company | null> {
  const raw = String(slugOrId || "").trim();
  if (!raw) return null;

  try {
    const directSnap = await getDoc(doc(db, "companies", raw));
    if (directSnap.exists()) {
      return mapCompanyDoc(directSnap as QueryDocumentSnapshot<DocumentData>);
    }

    const slugSnap = await getDocs(
      query(
        collection(db, "companies"),
        where("slug", "==", raw.toLowerCase()),
        where("status", "==", "approved"),
        limit(1)
      )
    );
    if (!slugSnap.empty) {
      return mapCompanyDoc(slugSnap.docs[0]);
    }
    return null;
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return null;
    }
    return null;
  }
}

export async function fetchOwnCompanies(uid: string): Promise<Company[]> {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, "companies"), where("createdBy", "==", uid), limit(50))
    );
    return snap.docs.map(mapCompanyDoc);
  } catch {
    return [];
  }
}

export async function fetchAllCompanies(options?: {
  includeOwnPending?: string;
  isAdmin?: boolean;
}): Promise<Company[]> {
  try {
    let docsList: QueryDocumentSnapshot<DocumentData>[] = [];
    if (options?.isAdmin) {
      const snap = await getDocs(query(collection(db, "companies"), limit(1500)));
      docsList = snap.docs;
    } else {
      const approvedSnap = await getDocs(
        query(collection(db, "companies"), where("status", "==", "approved"), limit(1500))
      );
      docsList = [...approvedSnap.docs];
      if (options?.includeOwnPending) {
        const ownSnap = await getDocs(
          query(
            collection(db, "companies"),
            where("createdBy", "==", options.includeOwnPending),
            limit(50)
          )
        );
        const existingIds = new Set(docsList.map((d) => d.id));
        for (const d of ownSnap.docs) {
          if (!existingIds.has(d.id)) docsList.push(d);
        }
      }
    }

    return docsList.map(mapCompanyDoc);
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, "companies");
  }
}

function mapReviewDoc(d: QueryDocumentSnapshot<DocumentData>): Review {
  const data = d.data();
  return {
    id: d.id,
    companyId: data.companyId,
    companyName: data.companyName,
    establishmentId: data.establishmentId || undefined,
    establishmentName: data.establishmentName || undefined,
    userId: data.authorUid,
    userRole: data.userRole,
    department: data.department || "Geral",
    employeeStatus: data.employeeStatus,
    contractType: data.contractType || "CLT",
    workSchedule: data.workSchedule || "5x2",
    workShift: data.workShift || "Diurno / Comercial",
    workYears: data.workYears,
    experienceYear: Number(data.experienceYear ?? 2026),
    generalRating: Number(data.generalRating ?? 4),
    categoryRatings: data.categoryRatings,
    title: data.title,
    pros: data.pros,
    cons: data.cons,
    prosOptOut: Boolean(data.prosOptOut),
    consOptOut: Boolean(data.consOptOut),
    freeComment: data.freeComment || undefined,
    isEdited: Boolean(data.isEdited),
    editedAt: data.editedAt || undefined,
    editHistory: Array.isArray(data.editHistory) ? data.editHistory : undefined,
    helpfulCount: Number(data.helpfulCount ?? 0),
    unhelpfulCount: Number(data.unhelpfulCount ?? 0),
    reportsCount: Number(data.reportsCount ?? 0),
    status: data.status || "pending",
    rejectionReason: data.rejectionReason || undefined,
    originInterviewId: data.originInterviewId || undefined,
    submissionMode: data.submissionMode || undefined,
    isVip: Boolean(data.isVip),
    vipLabel: data.vipLabel || undefined,
    workShiftDetail: data.workShiftDetail || undefined,
    employmentPeriod: data.employmentPeriod || undefined,
    unratedPillars: Array.isArray(data.unratedPillars) ? data.unratedPillars : undefined,
    extendedRatings: data.extendedRatings || undefined,
    isSimulated: Boolean(data.isSimulated),
    excludedFromMetrics: Boolean(data.excludedFromMetrics),
    simulationNotice: data.simulationNotice || undefined,
    reliabilityGrade: data.reliabilityGrade || undefined,
    sourceLabel: data.sourceLabel || undefined,
    sourceUrl: data.sourceUrl || undefined,
    reportedCompensation: data.reportedCompensation || undefined,
    createdAt: toIsoDate(data.createdAt),
    userDisplayName: data.userDisplayName || "Colaborador Anônimo",
    userPublicAvatar: data.userPublicAvatar,
  } as Review;
}

export async function fetchReviewsPage(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  companyId?: string;
  statusFilter?: "approved" | "pending" | "rejected";
}): Promise<PaginatedResult<Review>> {
  const pageSize = Math.min(Math.max(1, options?.pageSize ?? 25), 100);
  const constraints: any[] = [];
  if (options?.companyId) {
    constraints.push(where("companyId", "==", options.companyId));
  }
  constraints.push(where("status", "==", options?.statusFilter || "approved"));
  constraints.push(orderBy("createdAt", "desc"));
  if (options?.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(collection(db, "reviews"), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map(mapReviewDoc),
      lastCursor: pageDocs[pageDocs.length - 1] ?? null,
      hasMore,
    };
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return { items: [], lastCursor: null, hasMore: false };
    }
    handleFirestoreError(error, OperationType.LIST, "reviews");
  }
}

export async function fetchAllReviews(options?: {
  ownUid?: string;
  isAdmin?: boolean;
}): Promise<Review[]> {
  try {
    let docsList: QueryDocumentSnapshot<DocumentData>[] = [];
    if (options?.isAdmin) {
      const snap = await getDocs(query(collection(db, "reviews"), limit(600)));
      docsList = snap.docs;
    } else {
      const approvedSnap = await getDocs(
        query(collection(db, "reviews"), where("status", "==", "approved"), limit(600))
      );
      docsList = [...approvedSnap.docs];
      if (options?.ownUid) {
        const ownSnap = await getDocs(
          query(collection(db, "reviews"), where("authorUid", "==", options.ownUid), limit(50))
        );
        const existingIds = new Set(docsList.map((d) => d.id));
        for (const d of ownSnap.docs) {
          if (!existingIds.has(d.id)) docsList.push(d);
        }
      }
    }

    return docsList
      .map(mapReviewDoc)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, "reviews");
  }
}

function mapReviewReplyDoc(d: QueryDocumentSnapshot<DocumentData>): ReviewReply {
  const data = d.data();
  return {
    id: d.id,
    reviewId: data.reviewId,
    companyId: data.companyId,
    authorUid: data.authorUid,
    userDisplayName: data.userDisplayName || "Trabalhador Anônimo",
    userRole: data.userRole || undefined,
    employeeStatus: data.employeeStatus || undefined,
    content: data.content,
    status: data.status || "approved",
    createdAt: toIsoDate(data.createdAt),
  } as ReviewReply;
}

export async function fetchReviewRepliesPage(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  reviewId?: string;
  companyId?: string;
  statusFilter?: "approved" | "pending" | "rejected";
}): Promise<PaginatedResult<ReviewReply>> {
  const pageSize = Math.min(Math.max(1, options?.pageSize ?? 50), 100);
  const constraints: any[] = [];
  if (options?.reviewId) {
    constraints.push(where("reviewId", "==", options.reviewId));
  }
  if (options?.companyId) {
    constraints.push(where("companyId", "==", options.companyId));
  }
  constraints.push(where("status", "==", options?.statusFilter || "approved"));
  constraints.push(orderBy("createdAt", "asc"));
  if (options?.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(collection(db, "review_replies"), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map(mapReviewReplyDoc),
      lastCursor: pageDocs[pageDocs.length - 1] ?? null,
      hasMore,
    };
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return { items: [], lastCursor: null, hasMore: false };
    }
    handleFirestoreError(error, OperationType.LIST, "review_replies");
  }
}

export async function fetchAllReviewReplies(options?: {
  ownUid?: string;
  isAdmin?: boolean;
}): Promise<ReviewReply[]> {
  try {
    let docsList: QueryDocumentSnapshot<DocumentData>[] = [];
    if (options?.isAdmin) {
      const snap = await getDocs(query(collection(db, "review_replies"), limit(600)));
      docsList = snap.docs;
    } else {
      const approvedSnap = await getDocs(
        query(collection(db, "review_replies"), where("status", "==", "approved"), limit(600))
      );
      docsList = [...approvedSnap.docs];
      if (options?.ownUid) {
        const ownSnap = await getDocs(
          query(
            collection(db, "review_replies"),
            where("authorUid", "==", options.ownUid),
            limit(50)
          )
        );
        const existingIds = new Set(docsList.map((d) => d.id));
        for (const d of ownSnap.docs) {
          if (!existingIds.has(d.id)) docsList.push(d);
        }
      }
    }

    return docsList
      .map(mapReviewReplyDoc)
      .sort((a, b) => {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (diff !== 0) return diff;
        return a.id.localeCompare(b.id);
      });
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, "review_replies");
  }
}

function mapSalaryDoc(d: QueryDocumentSnapshot<DocumentData>): SalaryReport {
  const data = d.data();
  return {
    id: d.id,
    companyId: data.companyId,
    companyName: data.companyName,
    authorUid: data.authorUid,
    role: data.role,
    seniority: data.seniority,
    contractType: data.contractType,
    workSchedule: data.workSchedule || "5x2",
    monthlySalary: Number(data.monthlySalary ?? 0),
    yearlyBonus: data.yearlyBonus !== undefined ? Number(data.yearlyBonus) : undefined,
    benefits: data.benefits || [],
    workModel: data.workModel,
    city: data.city,
    state: data.state,
    createdAt: toIsoDate(data.createdAt),
    userDisplayName: data.userDisplayName || "Trabalhador Anônimo",
    helpfulCount: Number(data.helpfulCount ?? 0),
    status: data.status || "pending",
    rejectionReason: data.rejectionReason || undefined,
    originInterviewId: data.originInterviewId || undefined,
    submissionMode: data.submissionMode || undefined,
  } as SalaryReport;
}

export async function fetchSalariesPage(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  companyId?: string;
  stateFilter?: UFState;
  statusFilter?: "approved" | "pending" | "rejected";
}): Promise<PaginatedResult<SalaryReport>> {
  const pageSize = Math.min(Math.max(1, options?.pageSize ?? 24), 100);
  const constraints: any[] = [];
  if (options?.companyId) {
    constraints.push(where("companyId", "==", options.companyId));
  }
  if (options?.stateFilter) {
    constraints.push(where("state", "==", options.stateFilter));
  }
  constraints.push(where("status", "==", options?.statusFilter || "approved"));
  constraints.push(orderBy("createdAt", "desc"));
  if (options?.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(collection(db, "salaries"), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map(mapSalaryDoc),
      lastCursor: pageDocs[pageDocs.length - 1] ?? null,
      hasMore,
    };
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return { items: [], lastCursor: null, hasMore: false };
    }
    handleFirestoreError(error, OperationType.LIST, "salaries");
  }
}

export async function fetchAllSalaries(options?: {
  ownUid?: string;
  isAdmin?: boolean;
}): Promise<SalaryReport[]> {
  try {
    let docsList: QueryDocumentSnapshot<DocumentData>[] = [];
    if (options?.isAdmin) {
      const snap = await getDocs(query(collection(db, "salaries"), limit(300)));
      docsList = snap.docs;
    } else {
      const approvedSnap = await getDocs(
        query(collection(db, "salaries"), where("status", "==", "approved"), limit(300))
      );
      docsList = [...approvedSnap.docs];
      if (options?.ownUid) {
        const ownSnap = await getDocs(
          query(collection(db, "salaries"), where("authorUid", "==", options.ownUid), limit(50))
        );
        const ids = new Set(docsList.map((d) => d.id));
        for (const d of ownSnap.docs) if (!ids.has(d.id)) docsList.push(d);
      }
    }

    return docsList
      .map(mapSalaryDoc)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, "salaries");
  }
}

function mapInterviewDoc(d: QueryDocumentSnapshot<DocumentData>): InterviewReport {
  const data = d.data();
  return {
    id: d.id,
    companyId: data.companyId,
    companyName: data.companyName,
    authorUid: data.authorUid,
    role: data.role,
    experience: data.experience,
    difficulty: data.difficulty,
    gotOffer: data.gotOffer,
    durationWeeks: Number(data.durationWeeks ?? 2),
    stages: data.stages || [],
    questionsAsked: data.questionsAsked || [],
    advice: data.advice,
    createdAt: toIsoDate(data.createdAt),
    userDisplayName: data.userDisplayName || "Candidato Anônimo",
    helpfulCount: Number(data.helpfulCount ?? 0),
    status: data.status || "pending",
    rejectionReason: data.rejectionReason || undefined,
    originInterviewId: data.originInterviewId || undefined,
    submissionMode: data.submissionMode || undefined,
  } as InterviewReport;
}

export async function fetchInterviewsPage(options?: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  companyId?: string;
  statusFilter?: "approved" | "pending" | "rejected";
}): Promise<PaginatedResult<InterviewReport>> {
  const pageSize = Math.min(Math.max(1, options?.pageSize ?? 24), 100);
  const constraints: any[] = [];
  if (options?.companyId) {
    constraints.push(where("companyId", "==", options.companyId));
  }
  constraints.push(where("status", "==", options?.statusFilter || "approved"));
  constraints.push(orderBy("createdAt", "desc"));
  if (options?.cursor) {
    constraints.push(startAfter(options.cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(collection(db, "interviews"), ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map(mapInterviewDoc),
      lastCursor: pageDocs[pageDocs.length - 1] ?? null,
      hasMore,
    };
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return { items: [], lastCursor: null, hasMore: false };
    }
    handleFirestoreError(error, OperationType.LIST, "interviews");
  }
}

export async function fetchAllInterviews(options?: {
  ownUid?: string;
  isAdmin?: boolean;
}): Promise<InterviewReport[]> {
  try {
    let docsList: QueryDocumentSnapshot<DocumentData>[] = [];
    if (options?.isAdmin) {
      const snap = await getDocs(query(collection(db, "interviews"), limit(300)));
      docsList = snap.docs;
    } else {
      const approvedSnap = await getDocs(
        query(collection(db, "interviews"), where("status", "==", "approved"), limit(300))
      );
      docsList = [...approvedSnap.docs];
      if (options?.ownUid) {
        const ownSnap = await getDocs(
          query(collection(db, "interviews"), where("authorUid", "==", options.ownUid), limit(50))
        );
        const ids = new Set(docsList.map((d) => d.id));
        for (const d of ownSnap.docs) if (!ids.has(d.id)) docsList.push(d);
      }
    }

    return docsList
      .map(mapInterviewDoc)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      warnOfflineCatalogOnce();
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, "interviews");
  }
}

export function enrichCompaniesWithLiveReviews(
  companies: Company[],
  reviews: Review[]
): Company[] {
  const approvedReviewsByCompany = new Map<string, Review[]>();
  for (const r of reviews) {
    if (r.status !== "approved") continue;
    if (r.isSimulated || r.excludedFromMetrics) continue;
    const arr = approvedReviewsByCompany.get(r.companyId) || [];
    arr.push(r);
    approvedReviewsByCompany.set(r.companyId, arr);
  }

  return companies.map((comp) => {
    const companyRevs = approvedReviewsByCompany.get(comp.id);
    if (!companyRevs || companyRevs.length === 0) {
      return comp;
    }

    const metrics = computeCompanyMetrics(companyRevs);
    return {
      ...comp,
      ratingsCount: metrics.ratingsCount,
      overallRating: metrics.overallRating,
      recommendationPercentage: metrics.recommendationPercentage,
      categoryRatings: metrics.categoryRatings,
      ratingHistory: metrics.ratingHistory,
    };
  });
}

export async function triggerCompanyMetricsRecalculation(
  companyId: string
): Promise<void> {
  try {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) return;
    await fetch(`/api/companies/${encodeURIComponent(companyId)}/recalculate`, {
      method: "POST",
      headers,
    });
  } catch {
    // Fallback: client computeCompanyMetrics stays consistent
  }
}

export async function createCompanyInFirestore(
  company: Omit<
    Company,
    | "id"
    | "overallRating"
    | "ratingsCount"
    | "recommendationPercentage"
    | "categoryRatings"
    | "ratingHistory"
    | "pros"
    | "cons"
    | "consolidatedSummary"
    | "verifiedStatus"
  >,
  uid: string,
  isAdmin: boolean
): Promise<Company> {
  const cleanCnpj = (company.cnpj || "").replace(/\D/g, "");
  if (cleanCnpj.length === 14) {
    const existingIndex = await getDoc(doc(db, "cnpj_index", cleanCnpj));
    if (existingIndex.exists()) {
      throw new Error("DUPLICATE_CNPJ");
    }
  }

  // Verifica duplicidade por nome normalizado + cidade normalizada + UF
  const normName = normalizeLocationName(company.name);
  const normCity = normalizeLocationName(company.cityName);
  try {
    const sameStateApproved = await getDocs(
      query(
        collection(db, "companies"),
        where("status", "==", "approved"),
        where("state", "==", company.state),
        limit(150)
      )
    );
    const hasApprovedDuplicate = sameStateApproved.docs.some((d) => {
      const data = d.data();
      return (
        normalizeLocationName(String(data.name || "")) === normName &&
        normalizeLocationName(String(data.cityName || "")) === normCity
      );
    });
    if (hasApprovedDuplicate) {
      throw new Error("DUPLICATE_COMPANY");
    }

    const ownCompanies = await getDocs(
      query(collection(db, "companies"), where("createdBy", "==", uid), limit(50))
    );
    const hasOwnDuplicate = ownCompanies.docs.some((d) => {
      const data = d.data();
      return (
        data.state === company.state &&
        data.status !== "rejected" &&
        normalizeLocationName(String(data.name || "")) === normName &&
        normalizeLocationName(String(data.cityName || "")) === normCity
      );
    });
    if (hasOwnDuplicate) {
      throw new Error("DUPLICATE_COMPANY");
    }
  } catch (err) {
    if (err instanceof Error && err.message === "DUPLICATE_COMPANY") {
      throw err;
    }
  }

  const newId = `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const slug = slugifyCompanyName(company.name);
  const status = isAdmin ? "approved" : "pending";
  const payload: Record<string, any> = {
    name: clampStr(company.name, 140),
    slug,
    status,
    state: company.state,
    cityName: clampStr(company.cityName, 120),
    segment: company.segment,
    description: clampStr(company.description, 1000),
    verifiedStatus: isAdmin,
    overallRating: 0,
    ratingsCount: 0,
    recommendationPercentage: 0,
    categoryRatings: {
      salario: 0,
      beneficios: 0,
      ambiente: 0,
      lideranca: 0,
      crescimento: 0,
      seguranca: 0,
      qualidadeVida: 0,
    },
    ratingHistory: [{ year: String(new Date().getFullYear()), rating: 0 }],
    pros: [],
    cons: [],
    consolidatedSummary:
      "Empresa cadastrada recentemente. Envie o primeiro relato anônimo para construir o panorama da comunidade.",
    badgeBgColor: company.badgeBgColor || "bg-blue-600",
    createdBy: uid,
    createdAt: serverTimestamp(),
  };

  if (company.cityIbgeId) payload.cityIbgeId = clampStr(company.cityIbgeId, 20);
  if (company.cnpj) payload.cnpj = clampStr(company.cnpj, 18);
  if (company.websiteUrl) payload.websiteUrl = clampStr(company.websiteUrl, 300);
  if (company.logoUrl) payload.logoUrl = clampStr(company.logoUrl, 400);
  if (company.businessGroupId !== undefined) payload.businessGroupId = company.businessGroupId;
  if (company.commercialName) payload.commercialName = clampStr(company.commercialName, 140);
  if (company.operatingCountry) payload.operatingCountry = clampStr(company.operatingCountry, 80);
  if (company.economicSector) payload.economicSector = clampStr(company.economicSector, 120);
  if (company.economicSegments) payload.economicSegments = company.economicSegments.slice(0, 20);
  if (company.economicSpecialty) payload.economicSpecialty = clampStr(company.economicSpecialty, 160);
  if (company.cnaes) payload.cnaes = company.cnaes.slice(0, 25);
  if (company.verificationStatus) payload.verificationStatus = company.verificationStatus;
  if (company.sourceIds) payload.sourceIds = company.sourceIds.slice(0, 30);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, "companies", newId), payload);
    if (cleanCnpj.length === 14) {
      batch.set(doc(db, "cnpj_index", cleanCnpj), {
        companyId: newId,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      id: newId,
      ...company,
      slug,
      status,
      verifiedStatus: isAdmin,
      overallRating: 0,
      ratingsCount: 0,
      recommendationPercentage: 0,
      categoryRatings: payload.categoryRatings,
      ratingHistory: payload.ratingHistory,
      pros: [],
      cons: [],
      consolidatedSummary: payload.consolidatedSummary,
      createdBy: uid,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `companies/${newId}`);
  }
}

export async function ensureCompanyExistsInFirestore(
  company: Company,
  uid: string,
  isAdmin: boolean = false
): Promise<void> {
  const ref = doc(db, "companies", company.id);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return;
    await setDoc(ref, {
      name: clampStr(company.name, 140),
      slug: slugifyCompanyName(company.name),
      ...(company.cnpj ? { cnpj: clampStr(company.cnpj, 18) } : {}),
      ...(company.websiteUrl ? { websiteUrl: clampStr(company.websiteUrl, 300) } : {}),
      status: isAdmin ? "approved" : "pending",
      ...(company.logoUrl ? { logoUrl: clampStr(company.logoUrl, 400) } : {}),
      badgeBgColor: clampStr(company.badgeBgColor || "bg-blue-600", 80),
      state: company.state,
      cityName: clampStr(company.cityName, 120),
      ...(company.cityIbgeId ? { cityIbgeId: clampStr(company.cityIbgeId, 20) } : {}),
      segment: company.segment,
      description: clampStr(company.description, 1000),
      verifiedStatus: isAdmin,
      overallRating: 0,
      ratingsCount: 0,
      recommendationPercentage: 0,
      categoryRatings: company.categoryRatings,
      ratingHistory: company.ratingHistory,
      pros: company.pros.slice(0, 10),
      cons: company.cons.slice(0, 10),
      consolidatedSummary: clampStr(company.consolidatedSummary, 1500),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `companies/${company.id}`);
  }
}

const REVIEW_COOLDOWN_MS = 365 * 24 * 60 * 60 * 1000;

export async function createReviewInFirestore(
  review: Omit<Review, "id" | "helpfulCount" | "unhelpfulCount" | "reportsCount" | "createdAt">,
  companyObj?: Company,
  isAdmin: boolean = false
): Promise<Review> {
  if (companyObj) {
    await ensureCompanyExistsInFirestore(companyObj, review.userId, isAdmin);
  }

  const expYear = Math.round(review.experienceYear);
  const lockId = `${review.companyId}_${review.userId}`;
  const lockRef = doc(db, "review_locks", lockId);
  const newId = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const revRef = doc(db, "reviews", newId);
  const status = isAdmin ? "approved" : "pending";

  const payload: Record<string, any> = {
    companyId: review.companyId,
    companyName: clampStr(review.companyName, 140),
    ...(review.establishmentId ? { establishmentId: clampStr(review.establishmentId, 128) } : {}),
    ...(review.establishmentName ? { establishmentName: clampStr(review.establishmentName, 160) } : {}),
    authorUid: review.userId,
    userDisplayName: clampStr(review.userDisplayName, 60),
    userRole: clampStr(review.userRole, 120),
    department: clampStr(review.department.trim(), 100),
    employeeStatus: review.employeeStatus,
    contractType: review.contractType,
    workSchedule: review.workSchedule || "5x2",
    workShift: review.workShift,
    workYears: review.workYears,
    experienceYear: expYear,
    generalRating: Math.round(review.generalRating * 2) / 2,
    categoryRatings: {
      salario: Math.round(review.categoryRatings.salario * 2) / 2,
      beneficios: Math.round(review.categoryRatings.beneficios * 2) / 2,
      ambiente: Math.round(review.categoryRatings.ambiente * 2) / 2,
      lideranca: Math.round(review.categoryRatings.lideranca * 2) / 2,
      crescimento: Math.round(review.categoryRatings.crescimento * 2) / 2,
      seguranca: Math.round(review.categoryRatings.seguranca * 2) / 2,
    },
    title: clampStr(review.title, 180),
    pros: clampStr(review.pros, 2500),
    cons: clampStr(review.cons, 2500),
    ...(review.prosOptOut ? { prosOptOut: true } : {}),
    ...(review.consOptOut ? { consOptOut: true } : {}),
    ...(review.freeComment && review.freeComment.trim()
      ? { freeComment: clampStr(review.freeComment.trim(), 2500) }
      : {}),
    ...(review.extendedRatings && Object.keys(review.extendedRatings).length > 0
      ? { extendedRatings: review.extendedRatings }
      : {}),
    ...(Array.isArray(review.unratedPillars) && review.unratedPillars.length > 0
      ? { unratedPillars: review.unratedPillars.slice(0, 13) }
      : {}),
    ...(review.originInterviewId ? { originInterviewId: clampStr(review.originInterviewId, 128) } : {}),
    ...(review.submissionMode ? { submissionMode: review.submissionMode } : {}),
    helpfulCount: 0,
    unhelpfulCount: 0,
    reportsCount: 0,
    status,
    createdAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      const lockSnap = await tx.get(lockRef);
      if (lockSnap.exists()) {
        const lastMs = toEpochMs(lockSnap.data()?.lastReviewAt || lockSnap.data()?.createdAt);
        if (lastMs > 0 && Date.now() - lastMs < REVIEW_COOLDOWN_MS) {
          throw new Error("DUPLICATE_REVIEW_YEAR");
        }
        tx.set(revRef, payload);
        tx.update(lockRef, {
          reviewId: newId,
          experienceYear: expYear,
          lastReviewAt: serverTimestamp(),
        });
      } else {
        tx.set(revRef, payload);
        tx.set(lockRef, {
          reviewId: newId,
          companyId: review.companyId,
          authorUid: review.userId,
          experienceYear: expYear,
          lastReviewAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      }
    });

    await addAuditLog(
      review.userId,
      "REVIEW_SUBMITTED",
      `Avaliação ${status === "approved" ? "publicada" : "enviada para moderação"} em ${review.companyName}.`,
      "info"
    );
    if (status === "approved") {
      void triggerCompanyMetricsRecalculation(review.companyId);
    }

    return {
      ...review,
      id: newId,
      status,
      helpfulCount: 0,
      unhelpfulCount: 0,
      reportsCount: 0,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && error.message === "DUPLICATE_REVIEW_YEAR") {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `reviews/${newId}`);
  }
}

function formatStatusLabel(status: "current" | "former"): string {
  return status === "current" ? "Trabalhador atual" : "Ex-trabalhador";
}

export function computeReviewFieldDiffs(
  previous: Partial<Review>,
  next: {
    userRole: string;
    department: string;
    employeeStatus: "current" | "former";
    contractType: Review["contractType"];
    workSchedule: Review["workSchedule"];
    workShift: Review["workShift"];
    workYears: Review["workYears"];
    experienceYear: number;
    generalRating: number;
    categoryRatings: Review["categoryRatings"];
    title: string;
    pros: string;
    cons: string;
    freeComment?: string;
  }
): ReviewFieldChange[] {
  const changes: ReviewFieldChange[] = [];

  const pushIfChanged = (
    field: string,
    label: string,
    beforeRaw: string | undefined,
    afterRaw: string | undefined
  ) => {
    const before = clampStr(String(beforeRaw ?? "").trim() || "Não informado", 2500);
    const after = clampStr(String(afterRaw ?? "").trim() || "Não informado", 2500);
    if (before !== after) {
      changes.push({ field, label, before, after });
    }
  };

  pushIfChanged("userRole", "Cargo / Função", previous.userRole, next.userRole);
  pushIfChanged("department", "Setor / Área", previous.department, next.department);
  if (previous.employeeStatus && previous.employeeStatus !== next.employeeStatus) {
    pushIfChanged(
      "employeeStatus",
      "Vínculo",
      formatStatusLabel(previous.employeeStatus),
      formatStatusLabel(next.employeeStatus)
    );
  }
  pushIfChanged("contractType", "Regime", previous.contractType, next.contractType);
  pushIfChanged("workShift", "Turno", previous.workShift, next.workShift);
  pushIfChanged("workYears", "Tempo de Casa", previous.workYears, next.workYears);
  if (
    previous.experienceYear !== undefined &&
    Number(previous.experienceYear) !== Math.round(next.experienceYear)
  ) {
    pushIfChanged(
      "experienceYear",
      "Ano Base",
      String(previous.experienceYear),
      String(Math.round(next.experienceYear))
    );
  }
  if (
    previous.generalRating !== undefined &&
    Number(previous.generalRating) !== Math.round(next.generalRating * 2) / 2
  ) {
    pushIfChanged(
      "generalRating",
      "Nota Geral",
      `${Number(previous.generalRating)} / 5`,
      `${Math.round(next.generalRating * 2) / 2} / 5`
    );
  }

  if (previous.categoryRatings) {
    const dimLabels: Array<[keyof Review["categoryRatings"], string]> = [
      ["salario", "Salário"],
      ["beneficios", "Benefícios"],
      ["ambiente", "Ambiente"],
      ["lideranca", "Liderança"],
      ["crescimento", "Crescimento"],
      ["seguranca", "Segurança"],
    ];
    for (const [key, label] of dimLabels) {
      const bVal = Number(previous.categoryRatings[key] ?? 0);
      const aVal = Math.round(next.categoryRatings[key]);
      if (bVal !== aVal) {
        changes.push({
          field: `categoryRatings.${key}`,
          label: `Nota — ${label}`,
          before: `${bVal} / 5`,
          after: `${aVal} / 5`,
        });
      }
    }
  }

  pushIfChanged("title", "Título", previous.title, next.title);
  pushIfChanged("pros", "Pontos Positivos", previous.pros, next.pros);
  pushIfChanged("cons", "Pontos Negativos", previous.cons, next.cons);
  if ((previous.freeComment || "") !== (next.freeComment || "")) {
    pushIfChanged("freeComment", "Comentário Livre", previous.freeComment, next.freeComment);
  }

  return changes.slice(0, 15);
}

export async function updateOwnReviewInFirestore(
  reviewId: string,
  uid: string,
  updates: {
    userRole: string;
    department: string;
    employeeStatus: "current" | "former";
    contractType: Review["contractType"];
    workSchedule: Review["workSchedule"];
    workShift: Review["workShift"];
    workYears: Review["workYears"];
    experienceYear: number;
    generalRating: number;
    categoryRatings: Review["categoryRatings"];
    title: string;
    pros: string;
    cons: string;
    prosOptOut?: boolean;
    consOptOut?: boolean;
    freeComment?: string;
    extendedRatings?: Review["extendedRatings"];
    unratedPillars?: Review["unratedPillars"];
  },
  options?: {
    previousReview?: Review;
    isAdmin?: boolean;
  }
): Promise<{
  isEdited: boolean;
  editedAt: string;
  editHistory: ReviewEditRecord[];
  status: Review["status"];
}> {
  const revRef = doc(db, "reviews", reviewId);
  try {
    const snap = await getDoc(revRef);
    const liveData = snap.exists() ? (snap.data() as Partial<Review>) : undefined;
    const prevSource: Partial<Review> = liveData || options?.previousReview || {};

    const cleanRole = clampStr(updates.userRole.trim(), 120);
    const cleanDepartment = clampStr(updates.department.trim(), 100);
    const cleanTitle = clampStr(updates.title.trim(), 180);
    const cleanPros = updates.prosOptOut ? "Prefiro não opinar" : clampStr(updates.pros.trim(), 2500);
    const cleanCons = updates.consOptOut ? "Prefiro não opinar" : clampStr(updates.cons.trim(), 2500);
    const cleanFree = clampStr((updates.freeComment || "").trim(), 2500);
    const cleanRatings = {
      salario: Math.round(updates.categoryRatings.salario * 2) / 2,
      beneficios: Math.round(updates.categoryRatings.beneficios * 2) / 2,
      ambiente: Math.round(updates.categoryRatings.ambiente * 2) / 2,
      lideranca: Math.round(updates.categoryRatings.lideranca * 2) / 2,
      crescimento: Math.round(updates.categoryRatings.crescimento * 2) / 2,
      seguranca: Math.round(updates.categoryRatings.seguranca * 2) / 2,
    };
    const cleanGeneral = Math.round(updates.generalRating * 2) / 2;
    const cleanExpYear = Math.round(updates.experienceYear);

    const diffs = computeReviewFieldDiffs(prevSource, {
      ...updates,
      userRole: cleanRole,
      department: cleanDepartment,
      title: cleanTitle,
      pros: cleanPros,
      cons: cleanCons,
      freeComment: cleanFree,
      generalRating: cleanGeneral,
      experienceYear: cleanExpYear,
      categoryRatings: cleanRatings,
    });

    const editedAt = new Date().toISOString();
    const prevHistory: ReviewEditRecord[] = Array.isArray(prevSource.editHistory)
      ? prevSource.editHistory
      : Array.isArray(options?.previousReview?.editHistory)
      ? options!.previousReview!.editHistory!
      : [];

    const entryChanges: ReviewFieldChange[] =
      diffs.length > 0
        ? diffs
        : [
            {
              field: "review",
              label: "Revisão do relato",
              before: "Versão anterior",
              after: "Relato revisado pelo autor",
            },
          ];

    const nextHistory: ReviewEditRecord[] = [
      { editedAt, changes: entryChanges },
      ...prevHistory,
    ].slice(0, 10);

    const nextStatus: Review["status"] =
      options?.isAdmin && prevSource.status === "approved" ? "approved" : "pending";

    const updatePayload: Record<string, any> = {
      userRole: cleanRole,
      department: cleanDepartment,
      employeeStatus: updates.employeeStatus,
      contractType: updates.contractType,
      workSchedule: updates.workSchedule || "5x2",
      workShift: updates.workShift,
      workYears: updates.workYears,
      experienceYear: cleanExpYear,
      generalRating: cleanGeneral,
      categoryRatings: cleanRatings,
      ...(updates.extendedRatings && Object.keys(updates.extendedRatings).length > 0
        ? { extendedRatings: updates.extendedRatings }
        : {}),
      ...(Array.isArray(updates.unratedPillars)
        ? { unratedPillars: updates.unratedPillars.slice(0, 13) }
        : {}),
      title: cleanTitle,
      pros: cleanPros,
      cons: cleanCons,
      prosOptOut: Boolean(updates.prosOptOut),
      consOptOut: Boolean(updates.consOptOut),
      freeComment: cleanFree,
      isEdited: true,
      editedAt,
      editHistory: nextHistory,
      status: nextStatus,
      rejectionReason: "",
      updatedAt: serverTimestamp(),
    };

    await updateDoc(revRef, updatePayload);

    await addAuditLog(
      uid,
      "REVIEW_UPDATED",
      nextStatus === "approved"
        ? "Avaliação editada e atualizada."
        : "Avaliação editada e reencaminhada para análise da moderação.",
      "info"
    );

    const companyId = prevSource.companyId || options?.previousReview?.companyId;
    if (companyId) {
      void triggerCompanyMetricsRecalculation(companyId);
    }

    return {
      isEdited: true,
      editedAt,
      editHistory: nextHistory,
      status: nextStatus,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function createReviewReplyInFirestore(reply: {
  reviewId: string;
  companyId: string;
  authorUid: string;
  userDisplayName: string;
  userRole?: string;
  employeeStatus?: "current" | "former";
  content: string;
  status?: "approved" | "pending";
}): Promise<ReviewReply> {
  const newId = `rpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const replyRef = doc(db, "review_replies", newId);
  const revRef = doc(db, "reviews", reply.reviewId);
  const status = reply.status || "pending";

  try {
    const revSnap = await getDoc(revRef);
    if (!revSnap.exists()) {
      throw new Error("NOT_SYNCED_YET");
    }

    const payload: Record<string, any> = {
      reviewId: reply.reviewId,
      companyId: reply.companyId,
      authorUid: reply.authorUid,
      userDisplayName: clampStr(reply.userDisplayName || "Trabalhador Anônimo", 60),
      content: clampStr(reply.content.trim(), 1200),
      status,
      createdAt: serverTimestamp(),
    };
    if (reply.userRole && reply.userRole.trim().length > 0) {
      payload.userRole = clampStr(reply.userRole.trim(), 120);
    }
    if (reply.employeeStatus) {
      payload.employeeStatus = reply.employeeStatus;
    }

    await setDoc(replyRef, payload);

    await addAuditLog(
      reply.authorUid,
      "REVIEW_REPLY_SUBMITTED",
      status === "approved"
        ? "Resposta comunitária publicada em avaliação trabalhista."
        : "Resposta comunitária enviada para moderação.",
      "info"
    );

    return {
      id: newId,
      reviewId: reply.reviewId,
      companyId: reply.companyId,
      authorUid: reply.authorUid,
      userDisplayName: payload.userDisplayName,
      userRole: payload.userRole,
      employeeStatus: payload.employeeStatus,
      content: payload.content,
      status,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_SYNCED_YET") {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `review_replies/${newId}`);
  }
}

export async function deleteOwnReviewReplyInFirestore(
  replyId: string,
  uid: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, "review_replies", replyId));
    await addAuditLog(
      uid,
      "REVIEW_REPLY_DELETED",
      "Resposta comunitária removida definitivamente pelo titular.",
      "info"
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `review_replies/${replyId}`);
  }
}

export async function voteOnReviewAtomic(
  reviewId: string,
  userId: string,
  voteType: "helpful" | "unhelpful"
): Promise<void> {
  const voteRef = doc(db, "reviews", reviewId, "votes", userId);
  const revRef = doc(db, "reviews", reviewId);

  try {
    const [existingVote, revSnap] = await Promise.all([getDoc(voteRef), getDoc(revRef)]);
    if (!revSnap.exists()) {
      throw new Error("NOT_SYNCED_YET");
    }
    if (existingVote.exists()) {
      throw new Error("ALREADY_VOTED");
    }

    const batch = writeBatch(db);
    batch.set(voteRef, {
      userId,
      vote: voteType,
      createdAt: serverTimestamp(),
    });
    batch.update(revRef, {
      [voteType === "helpful" ? "helpfulCount" : "unhelpfulCount"]: increment(1),
    });
    await batch.commit();
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "ALREADY_VOTED" || error.message === "NOT_SYNCED_YET")
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `reviews/${reviewId}/votes/${userId}`);
  }
}

export async function voteOnSalaryAtomic(
  salaryId: string,
  userId: string
): Promise<void> {
  const voteRef = doc(db, "salaries", salaryId, "votes", userId);
  const salRef = doc(db, "salaries", salaryId);

  try {
    const [existingVote, salSnap] = await Promise.all([getDoc(voteRef), getDoc(salRef)]);
    if (!salSnap.exists()) {
      throw new Error("NOT_SYNCED_YET");
    }
    if (existingVote.exists()) {
      throw new Error("ALREADY_VOTED");
    }

    const batch = writeBatch(db);
    batch.set(voteRef, {
      userId,
      createdAt: serverTimestamp(),
    });
    batch.update(salRef, {
      helpfulCount: increment(1),
    });
    await batch.commit();
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "ALREADY_VOTED" || error.message === "NOT_SYNCED_YET")
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `salaries/${salaryId}/votes/${userId}`);
  }
}

export async function voteOnInterviewAtomic(
  interviewId: string,
  userId: string
): Promise<void> {
  const voteRef = doc(db, "interviews", interviewId, "votes", userId);
  const intRef = doc(db, "interviews", interviewId);

  try {
    const [existingVote, intSnap] = await Promise.all([getDoc(voteRef), getDoc(intRef)]);
    if (!intSnap.exists()) {
      throw new Error("NOT_SYNCED_YET");
    }
    if (existingVote.exists()) {
      throw new Error("ALREADY_VOTED");
    }

    const batch = writeBatch(db);
    batch.set(voteRef, {
      userId,
      createdAt: serverTimestamp(),
    });
    batch.update(intRef, {
      helpfulCount: increment(1),
    });
    await batch.commit();
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "ALREADY_VOTED" || error.message === "NOT_SYNCED_YET")
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `interviews/${interviewId}/votes/${userId}`
    );
  }
}

/**
 * Consulta no Firestore os votos persistidos do usuário autenticado para uma coleção.
 */
export async function fetchUserVotesForCollection(
  collectionName: "reviews" | "salaries" | "interviews",
  itemIds: string[],
  uid: string
): Promise<Record<string, "helpful" | "unhelpful">> {
  if (!uid || itemIds.length === 0) return {};
  const uniqueIds = Array.from(new Set(itemIds.filter(Boolean))).slice(0, 120);
  const results: Record<string, "helpful" | "unhelpful"> = {};

  const CHUNK = 30;
  for (let i = 0; i < uniqueIds.length; i += CHUNK) {
    const slice = uniqueIds.slice(i, i + CHUNK);
    const snaps = await Promise.all(
      slice.map((id) =>
        getDoc(doc(db, collectionName, id, "votes", uid)).catch(() => null)
      )
    );
    snaps.forEach((snap, idx) => {
      if (snap && snap.exists()) {
        const voteVal = snap.data()?.vote;
        results[slice[idx]] = voteVal === "unhelpful" ? "unhelpful" : "helpful";
      }
    });
  }

  return results;
}

export async function createSalaryInFirestore(
  salary: Omit<SalaryReport, "id" | "helpfulCount" | "createdAt">,
  uid: string,
  companyObj?: Company,
  isAdmin: boolean = false
): Promise<SalaryReport> {
  if (companyObj) {
    await ensureCompanyExistsInFirestore(companyObj, uid, isAdmin);
  }
  const newId = `sal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const status = isAdmin ? "approved" : "pending";
  try {
    await setDoc(doc(db, "salaries", newId), {
      companyId: salary.companyId,
      companyName: clampStr(salary.companyName, 140),
      authorUid: uid,
      role: clampStr(salary.role, 120),
      seniority: salary.seniority,
      contractType: salary.contractType,
      workSchedule: salary.workSchedule,
      monthlySalary: Number(salary.monthlySalary),
      ...(salary.yearlyBonus ? { yearlyBonus: Number(salary.yearlyBonus) } : {}),
      benefits: salary.benefits.slice(0, 15).map((b) => clampStr(b, 80)),
      workModel: salary.workModel,
      city: clampStr(salary.city, 120),
      state: salary.state,
      userDisplayName: clampStr(salary.userDisplayName || "Trabalhador Anônimo", 60),
      ...(salary.originInterviewId ? { originInterviewId: clampStr(salary.originInterviewId, 128) } : {}),
      ...(salary.submissionMode ? { submissionMode: salary.submissionMode } : {}),
      helpfulCount: 0,
      status,
      createdAt: serverTimestamp(),
    });

    await addAuditLog(
      uid,
      "SALARY_SUBMITTED",
      `Registro salarial ${status === "approved" ? "publicado" : "enviado para moderação"} em ${salary.companyName}.`,
      "info"
    );

    return {
      ...salary,
      id: newId,
      authorUid: uid,
      helpfulCount: 0,
      status,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `salaries/${newId}`);
  }
}

export async function updateOwnSalaryInFirestore(
  salaryId: string,
  uid: string,
  updates: {
    role: string;
    seniority: SalaryReport["seniority"];
    contractType: SalaryReport["contractType"];
    workSchedule: SalaryReport["workSchedule"];
    monthlySalary: number;
    yearlyBonus?: number;
    benefits: string[];
    workModel: SalaryReport["workModel"];
    city: string;
    state: UFState;
  }
): Promise<void> {
  try {
    const payload: Record<string, any> = {
      role: clampStr(updates.role, 120),
      seniority: updates.seniority,
      contractType: updates.contractType,
      workSchedule: updates.workSchedule,
      monthlySalary: Number(updates.monthlySalary),
      benefits: updates.benefits.slice(0, 15).map((b) => clampStr(b, 80)),
      workModel: updates.workModel,
      city: clampStr(updates.city, 120),
      state: updates.state,
      status: "pending",
      rejectionReason: "",
      updatedAt: serverTimestamp(),
    };
    if (updates.yearlyBonus !== undefined && updates.yearlyBonus > 0) {
      payload.yearlyBonus = Number(updates.yearlyBonus);
    }

    await updateDoc(doc(db, "salaries", salaryId), payload);
    await addAuditLog(
      uid,
      "SALARY_UPDATED",
      "Registro salarial editado e reencaminhado para moderação.",
      "info"
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `salaries/${salaryId}`);
  }
}

export async function deleteOwnSalaryInFirestore(
  salaryId: string,
  uid: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "salaries", salaryId));
    const voteRef = doc(db, "salaries", salaryId, "votes", uid);
    if ((await getDoc(voteRef)).exists()) {
      batch.delete(voteRef);
    }
    await batch.commit();

    await addAuditLog(
      uid,
      "SALARY_DELETED",
      "Registro salarial removido definitivamente pelo titular.",
      "info"
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `salaries/${salaryId}`);
  }
}

export async function createInterviewInFirestore(
  interview: Omit<InterviewReport, "id" | "helpfulCount" | "createdAt">,
  uid: string,
  companyObj?: Company,
  isAdmin: boolean = false
): Promise<InterviewReport> {
  if (companyObj) {
    await ensureCompanyExistsInFirestore(companyObj, uid, isAdmin);
  }
  const newId = `int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const status = isAdmin ? "approved" : "pending";
  try {
    await setDoc(doc(db, "interviews", newId), {
      companyId: interview.companyId,
      companyName: clampStr(interview.companyName, 140),
      authorUid: uid,
      role: clampStr(interview.role, 120),
      experience: interview.experience,
      difficulty: interview.difficulty,
      gotOffer: interview.gotOffer,
      durationWeeks: Math.max(1, Math.min(52, Math.round(interview.durationWeeks))),
      stages: interview.stages.slice(0, 15).map((s) => clampStr(s, 160)),
      questionsAsked: interview.questionsAsked.slice(0, 15).map((q) => clampStr(q, 400)),
      advice: clampStr(interview.advice, 2000),
      userDisplayName: clampStr(interview.userDisplayName || "Candidato Anônimo", 60),
      ...(interview.originInterviewId ? { originInterviewId: clampStr(interview.originInterviewId, 128) } : {}),
      ...(interview.submissionMode ? { submissionMode: interview.submissionMode } : {}),
      helpfulCount: 0,
      status,
      createdAt: serverTimestamp(),
    });

    await addAuditLog(
      uid,
      "INTERVIEW_SUBMITTED",
      `Relato de entrevista ${status === "approved" ? "publicado" : "enviado para moderação"} em ${interview.companyName}.`,
      "info"
    );

    return {
      ...interview,
      id: newId,
      authorUid: uid,
      helpfulCount: 0,
      status,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `interviews/${newId}`);
  }
}

export async function updateOwnInterviewInFirestore(
  interviewId: string,
  uid: string,
  updates: {
    role: string;
    experience: InterviewReport["experience"];
    difficulty: InterviewReport["difficulty"];
    gotOffer: InterviewReport["gotOffer"];
    durationWeeks: number;
    stages: string[];
    questionsAsked: string[];
    advice: string;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, "interviews", interviewId), {
      role: clampStr(updates.role, 120),
      experience: updates.experience,
      difficulty: updates.difficulty,
      gotOffer: updates.gotOffer,
      durationWeeks: Math.max(1, Math.min(52, Math.round(updates.durationWeeks))),
      stages: updates.stages.slice(0, 15).map((s) => clampStr(s, 160)),
      questionsAsked: updates.questionsAsked.slice(0, 15).map((q) => clampStr(q, 400)),
      advice: clampStr(updates.advice, 2000),
      status: "pending",
      rejectionReason: "",
      updatedAt: serverTimestamp(),
    });

    await addAuditLog(
      uid,
      "INTERVIEW_UPDATED",
      "Relato de entrevista editado e reencaminhado para moderação.",
      "info"
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `interviews/${interviewId}`);
  }
}

export async function deleteOwnInterviewInFirestore(
  interviewId: string,
  uid: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "interviews", interviewId));
    const voteRef = doc(db, "interviews", interviewId, "votes", uid);
    if ((await getDoc(voteRef)).exists()) {
      batch.delete(voteRef);
    }
    await batch.commit();

    await addAuditLog(
      uid,
      "INTERVIEW_DELETED",
      "Relato de entrevista removido definitivamente pelo titular.",
      "info"
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `interviews/${interviewId}`);
  }
}

export async function createReportInFirestore(
  report: Omit<Report, "id" | "status" | "createdAt">
): Promise<void> {
  const newId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, "reports", newId), {
      reviewId: report.reviewId,
      reviewTitle: clampStr(report.reviewTitle, 180),
      companyName: clampStr(report.companyName, 140),
      reporterUserId: report.reporterUserId,
      reason: report.reason,
      description: clampStr(report.description, 1500),
      status: "pending",
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${newId}`);
  }
}

// Admin Operations
export async function fetchAdminReports(): Promise<Report[]> {
  try {
    const snap = await getDocs(query(collection(db, "reports"), limit(200)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          reviewId: data.reviewId,
          reviewTitle: data.reviewTitle,
          companyName: data.companyName,
          reporterUserId: data.reporterUserId,
          reason: data.reason,
          description: data.description,
          status: data.status,
          createdAt: toIsoDate(data.createdAt),
        } as Report;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "reports");
  }
}

export async function fetchAdminUsers(): Promise<AdminUserRecord[]> {
  try {
    const snap = await getDocs(query(collectionGroup(db, "private"), limit(200)));
    return snap.docs
      .filter((d) => d.id === "info")
      .map((d) => {
        const data = d.data();
        return {
          uid: data.uid || d.ref.parent.parent?.id || "",
          realName: data.realName || "Sem nome",
          internalEmail: data.internalEmail || "",
          jobTitle: data.jobTitle || "",
          locationCity: data.locationCity || "",
          locationState: data.locationState || "",
          isSuspended: Boolean(data.isSuspended),
          suspensionReason: data.suspensionReason || undefined,
          suspendedAt: data.suspendedAt || undefined,
          suspendedBy: data.suspendedBy || undefined,
          lgpdConsentVersion: data.lgpdConsentVersion || CURRENT_LGPD_CONSENT_VERSION,
          createdAt: toIsoDate(data.createdAt),
        } as AdminUserRecord;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "users/*/private/info");
  }
}

export async function recordAdminAuditLog(params: {
  actorUid?: string;
  action: string;
  entityType: string;
  entityId: string;
  result: "success" | "failure" | "denied";
  metadata?: Record<string, string | number | boolean>;
}): Promise<void> {
  const actorUid = params.actorUid || auth.currentUser?.uid;
  if (!actorUid) return;
  try {
    const safeMetadata: Record<string, string | number | boolean> = {};
    if (params.metadata) {
      for (const [key, val] of Object.entries(params.metadata).slice(0, 10)) {
        if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
          safeMetadata[clampStr(key, 40)] = typeof val === "string" ? clampStr(val, 160) : val;
        }
      }
    }
    const logId = `adm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await setDoc(doc(db, "admin_audit_logs", logId), {
      actorUid: clampStr(actorUid, 128),
      action: clampStr(params.action, 64),
      entityType: clampStr(params.entityType, 48),
      entityId: clampStr(params.entityId, 128),
      result: params.result,
      metadata: safeMetadata,
      timestamp: serverTimestamp(),
    });
  } catch {
    // Auditoria administrativa nunca deve quebrar o fluxo principal se bloqueada offline
  }
}

export async function fetchAdminAuditLogs(maxEntries = 100): Promise<AdminAuditLog[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, "admin_audit_logs"),
        orderBy("timestamp", "desc"),
        limit(Math.min(Math.max(1, maxEntries), 200))
      )
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        actorUid: String(data.actorUid || ""),
        action: String(data.action || ""),
        entityType: String(data.entityType || ""),
        entityId: String(data.entityId || ""),
        result: data.result || "success",
        metadata: data.metadata || {},
        timestamp: toIsoDate(data.timestamp),
      } as AdminAuditLog;
    });
  } catch (error) {
    if (isFirestoreOfflineOrMissingDb(error)) {
      return [];
    }
    handleFirestoreError(error, OperationType.LIST, "admin_audit_logs");
  }
}

export async function adminSetUserSuspension(
  targetUid: string,
  isSuspended: boolean,
  reason: string,
  adminUid: string
): Promise<void> {
  try {
    const headers = await getAuthHeaders();
    if (headers.Authorization) {
      const res = await fetch(
        `/api/admin/users/${encodeURIComponent(targetUid)}/suspend`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ isSuspended, reason }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.updated) return;
      }
    }

    await updateDoc(doc(db, "users", targetUid, "private", "info"), {
      isSuspended,
      status: isSuspended ? "suspended" : "active",
      suspensionReason: isSuspended ? clampStr(reason || "Violação dos Termos de Uso", 300) : "",
      suspendedAt: isSuspended ? new Date().toISOString() : "",
      suspendedBy: isSuspended ? adminUid : "",
      updatedAt: serverTimestamp(),
    });

    void recordAdminAuditLog({
      actorUid: adminUid,
      action: isSuspended ? "USER_SUSPENDED" : "USER_RESTORED",
      entityType: "user",
      entityId: targetUid,
      result: "success",
      metadata: { isSuspended },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}/private/info`);
  }
}

export async function adminUpdateCompanyStatus(
  companyId: string,
  status: "approved" | "rejected",
  rejectionReason?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, "companies", companyId), {
      status,
      verifiedStatus: status === "approved",
      rejectionReason: status === "rejected" ? clampStr(rejectionReason || "", 400) : "",
      updatedAt: serverTimestamp(),
    });
    void recordAdminAuditLog({
      action: status === "approved" ? "COMPANY_APPROVED" : "COMPANY_REJECTED",
      entityType: "company",
      entityId: companyId,
      result: "success",
      metadata: { status },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `companies/${companyId}`);
  }
}

export async function adminUpdateReviewStatus(
  reviewId: string,
  status: "approved" | "flagged" | "rejected",
  companyId?: string,
  rejectionReason?: string,
  authorUid?: string,
  wasApproved?: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, "reviews", reviewId), {
      status,
      rejectionReason:
        status === "rejected" || status === "flagged"
          ? clampStr(rejectionReason || "", 400)
          : "",
      updatedAt: serverTimestamp(),
    });

    if (status === "approved" && !wasApproved && authorUid) {
      try {
        const pubRef = doc(db, "users", authorUid, "public", "profile");
        const pubSnap = await getDoc(pubRef);
        if (pubSnap.exists()) {
          const currentPoints = Number(pubSnap.data().reputationPoints ?? 0);
          const nextPoints = currentPoints + 30;
          const nextTier =
            nextPoints >= 1000
              ? "Embaixador"
              : nextPoints >= 500
              ? "Ouro"
              : nextPoints >= 200
              ? "Prata"
              : "Bronze";
          await updateDoc(pubRef, {
            reputationPoints: nextPoints,
            reputationTier: nextTier,
            reviewsCount: Number(pubSnap.data().reviewsCount ?? 0) + 1,
          });
        }
      } catch {
        // Author profile may not exist if account was deleted
      }
    }

    if (companyId) {
      void triggerCompanyMetricsRecalculation(companyId);
    }

    void recordAdminAuditLog({
      action: `REVIEW_${status.toUpperCase()}`,
      entityType: "review",
      entityId: reviewId,
      result: "success",
      metadata: { status, ...(companyId ? { companyId } : {}) },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export async function adminUpdateSalaryStatus(
  salaryId: string,
  status: "approved" | "rejected",
  rejectionReason?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, "salaries", salaryId), {
      status,
      rejectionReason: status === "rejected" ? clampStr(rejectionReason || "", 400) : "",
      updatedAt: serverTimestamp(),
    });
    void recordAdminAuditLog({
      action: `SALARY_${status.toUpperCase()}`,
      entityType: "salary",
      entityId: salaryId,
      result: "success",
      metadata: { status },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `salaries/${salaryId}`);
  }
}

export async function adminUpdateInterviewStatus(
  interviewId: string,
  status: "approved" | "rejected",
  rejectionReason?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, "interviews", interviewId), {
      status,
      rejectionReason: status === "rejected" ? clampStr(rejectionReason || "", 400) : "",
      updatedAt: serverTimestamp(),
    });
    void recordAdminAuditLog({
      action: `INTERVIEW_${status.toUpperCase()}`,
      entityType: "interview",
      entityId: interviewId,
      result: "success",
      metadata: { status },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `interviews/${interviewId}`);
  }
}

export async function adminUpdateReportStatus(
  reportId: string,
  status: "resolved" | "dismissed"
): Promise<void> {
  try {
    await updateDoc(doc(db, "reports", reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
    void recordAdminAuditLog({
      action: `REPORT_${status.toUpperCase()}`,
      entityType: "report",
      entityId: reportId,
      result: "success",
      metadata: { status },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function fetchAdminRoles(): Promise<{
  roles: AdminRoleRecord[];
  bootstrapEmails: string[];
}> {
  return { roles: [], bootstrapEmails: [] };
}

export async function grantAdminRole(_params: {
  email: string;
  uid?: string;
  grantedBy: string;
}): Promise<{ granted: boolean; error?: string }> {
  return {
    granted: false,
    error: "Acesso administrativo exclusivo ao administrador principal.",
  };
}

export async function revokeAdminRole(_targetUid: string): Promise<{ revoked: boolean; error?: string }> {
  return {
    revoked: false,
    error: "Acesso administrativo exclusivo ao administrador principal.",
  };
}

export async function deleteOwnReviewAtomic(
  reviewId: string,
  companyId?: string,
  authorUid?: string,
  experienceYear?: number
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "reviews", reviewId));

    if (companyId && authorUid) {
      const currentLockRef = doc(db, "review_locks", `${companyId}_${authorUid}`);
      if ((await getDoc(currentLockRef)).exists()) {
        batch.delete(currentLockRef);
      }
      if (experienceYear) {
        const legacyLockRef = doc(
          db,
          "review_locks",
          `${companyId}_${authorUid}_${Math.round(experienceYear)}`
        );
        if ((await getDoc(legacyLockRef)).exists()) {
          batch.delete(legacyLockRef);
        }
      }
    }

    if (authorUid) {
      const voteRef = doc(db, "reviews", reviewId, "votes", authorUid);
      if ((await getDoc(voteRef)).exists()) {
        batch.delete(voteRef);
      }
    }

    await batch.commit();

    if (authorUid) {
      await addAuditLog(
        authorUid,
        "REVIEW_DELETED",
        "Avaliação removida definitivamente pelo titular.",
        "info"
      );
    }
    if (companyId) {
      void triggerCompanyMetricsRecalculation(companyId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
  }
}

export async function deleteOwnReview(reviewId: string): Promise<void> {
  return deleteOwnReviewAtomic(reviewId);
}

/**
 * Fallback pelo cliente quando o backend não possui IAM do Admin SDK.
 * Remove documentos próprios no Firestore sem apagar registros de outros usuários.
 */
export async function deleteOwnUserAccountData(uid: string): Promise<void> {
  try {
    const refsToDelete: Array<ReturnType<typeof doc>> = [];

    const [
      logsSnap,
      reviewsSnap,
      repliesSnap,
      locksSnap,
      salariesSnap,
      interviewsSnap,
      reportsSnap,
      ownCompaniesSnap,
      interviewSessionsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, "users", uid, "audit_logs"), limit(500))),
      getDocs(query(collection(db, "reviews"), where("authorUid", "==", uid), limit(500))),
      getDocs(query(collection(db, "review_replies"), where("authorUid", "==", uid), limit(500))),
      getDocs(query(collection(db, "review_locks"), where("authorUid", "==", uid), limit(500))),
      getDocs(query(collection(db, "salaries"), where("authorUid", "==", uid), limit(500))),
      getDocs(query(collection(db, "interviews"), where("authorUid", "==", uid), limit(500))),
      getDocs(query(collection(db, "reports"), where("reporterUserId", "==", uid), limit(500))),
      getDocs(query(collection(db, "companies"), where("createdBy", "==", uid), limit(500))),
      getDocs(query(collection(db, "users", uid, "interview_sessions"), limit(200))),
    ]);

    const affectedCompanies = new Set<string>();

    logsSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    for (const sessionDoc of interviewSessionsSnap.docs) {
      const [answersSnap, extractionsSnap] = await Promise.all([
        getDocs(query(collection(db, "users", uid, "interview_sessions", sessionDoc.id, "answers"), limit(500))),
        getDocs(query(collection(db, "users", uid, "interview_sessions", sessionDoc.id, "extractions"), limit(500))),
      ]);
      answersSnap.docs.forEach((a) => refsToDelete.push(a.ref));
      extractionsSnap.docs.forEach((e) => refsToDelete.push(e.ref));
      refsToDelete.push(sessionDoc.ref);
    }
    repliesSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    for (const d of reviewsSnap.docs) {
      refsToDelete.push(d.ref);
      const cid = d.data()?.companyId;
      if (cid) affectedCompanies.add(cid);
      const ownVoteRef = doc(db, "reviews", d.id, "votes", uid);
      if ((await getDoc(ownVoteRef)).exists()) refsToDelete.push(ownVoteRef);
    }
    locksSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    for (const d of salariesSnap.docs) {
      refsToDelete.push(d.ref);
      const ownVoteRef = doc(db, "salaries", d.id, "votes", uid);
      if ((await getDoc(ownVoteRef)).exists()) refsToDelete.push(ownVoteRef);
    }
    for (const d of interviewsSnap.docs) {
      refsToDelete.push(d.ref);
      const ownVoteRef = doc(db, "interviews", d.id, "votes", uid);
      if ((await getDoc(ownVoteRef)).exists()) refsToDelete.push(ownVoteRef);
    }
    for (const d of ownCompaniesSnap.docs) {
      const compData = d.data();
      if (compData?.status === "pending") {
        refsToDelete.push(d.ref);
        const cleanCnpj = String(compData.cnpj || "").replace(/\D/g, "");
        if (cleanCnpj.length === 14) {
          const cnpjRef = doc(db, "cnpj_index", cleanCnpj);
          const cnpjSnap = await getDoc(cnpjRef);
          if (cnpjSnap.exists() && cnpjSnap.data()?.createdBy === uid) {
            refsToDelete.push(cnpjRef);
          }
        }
      }
    }
    reportsSnap.docs.forEach((d) => refsToDelete.push(d.ref));

    const privateRef = doc(db, "users", uid, "private", "info");
    if ((await getDoc(privateRef)).exists()) refsToDelete.push(privateRef);
    const publicRef = doc(db, "users", uid, "public", "profile");
    if ((await getDoc(publicRef)).exists()) refsToDelete.push(publicRef);

    const CHUNK_SIZE = 450;
    for (let i = 0; i < refsToDelete.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      refsToDelete.slice(i, i + CHUNK_SIZE).forEach((r) => batch.delete(r));
      await batch.commit();
    }

    for (const cid of affectedCompanies) {
      void triggerCompanyMetricsRecalculation(cid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function incrementSalaryHelpful(salaryId: string): Promise<void> {
  if (!auth.currentUser) {
    throw new Error("AUTH_REQUIRED");
  }
  return voteOnSalaryAtomic(salaryId, auth.currentUser.uid);
}

export async function incrementInterviewHelpful(interviewId: string): Promise<void> {
  if (!auth.currentUser) {
    throw new Error("AUTH_REQUIRED");
  }
  return voteOnInterviewAtomic(interviewId, auth.currentUser.uid);
}

// ============================================================================
// DIRETÓRIO EMPRESARIAL NACIONAL — PERSISTÊNCIA E CONSULTAS FIRESTORE
// ============================================================================

function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

const DIRECTORY_RECORDS_TTL_MS = 60 * 1000;
const directoryRecordsCache = new Map<
  string,
  { data: Partial<NationalDirectoryDataset>; expiresAt: number }
>();
const directoryRecordsInFlight = new Map<string, Promise<Partial<NationalDirectoryDataset>>>();

export function invalidateDirectoryRecordsCache(): void {
  directoryRecordsCache.clear();
}

export async function fetchNationalDirectoryRecords(options?: {
  isAdmin?: boolean;
  forceRefresh?: boolean;
}): Promise<Partial<NationalDirectoryDataset>> {
  const cacheKey = options?.isAdmin ? "admin" : "public";
  const now = Date.now();
  if (!options?.forceRefresh) {
    const cached = directoryRecordsCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }
    const existingFlight = directoryRecordsInFlight.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const requestPromise = (async (): Promise<Partial<NationalDirectoryDataset>> => {
    try {
      const [
        groupsSnap,
        brandsSnap,
        establishmentsSnap,
        activitiesSnap,
        sourcesSnap,
        historySnap,
        taxonomySnap,
        duplicatesSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, "business_groups"), limit(1500))),
        getDocs(query(collection(db, "brands"), limit(1500))),
        getDocs(query(collection(db, "establishments"), limit(2500))),
        getDocs(query(collection(db, "establishment_activities"), limit(2500))),
        getDocs(query(collection(db, "directory_sources"), limit(2000))),
        getDocs(query(collection(db, "establishment_history"), limit(2500))),
        getDocs(query(collection(db, "economic_taxonomy"), limit(1000))),
        options?.isAdmin
          ? getDocs(query(collection(db, "duplicate_candidates"), limit(1500))).catch(() => null)
          : Promise.resolve(null),
      ]);

      for (const d of taxonomySnap.docs) {
        const node = d.data() as EconomicTaxonomyNode;
        if (node?.name && node?.level) {
          registerCustomTaxonomyNode({
            level: node.level,
            name: node.name,
            parentId: node.parentId,
            cnaeCodes: node.cnaeCodes,
          });
        }
      }

      const payload: Partial<NationalDirectoryDataset> = {
        groups: groupsSnap.docs.map((d) => d.data() as BusinessGroup),
        brands: brandsSnap.docs.map((d) => d.data() as Brand),
        establishments: establishmentsSnap.docs.map((d) => d.data() as Establishment),
        activities: activitiesSnap.docs.map((d) => d.data() as EstablishmentActivity),
        sources: sourcesSnap.docs.map((d) => d.data() as DirectorySource),
        history: historySnap.docs.map((d) => d.data() as EstablishmentHistoryEvent),
        duplicates: duplicatesSnap ? duplicatesSnap.docs.map((d) => d.data() as DuplicateCandidate) : [],
      };
      directoryRecordsCache.set(cacheKey, {
        data: payload,
        expiresAt: Date.now() + DIRECTORY_RECORDS_TTL_MS,
      });
      return payload;
    } catch (error) {
      if (isFirestoreOfflineOrMissingDb(error)) {
        warnOfflineCatalogOnce();
        return {};
      }
      handleFirestoreError(error, OperationType.LIST, "business_groups");
    } finally {
      directoryRecordsInFlight.delete(cacheKey);
    }
  })();

  directoryRecordsInFlight.set(cacheKey, requestPromise);
  return requestPromise;
}

export async function saveBusinessGroupInFirestore(group: BusinessGroup): Promise<void> {
  const path = `business_groups/${group.id}`;
  try {
    await setDoc(doc(db, "business_groups", group.id), stripUndefinedFields(group as unknown as Record<string, unknown>));
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveBrandInFirestore(brand: Brand): Promise<void> {
  const path = `brands/${brand.id}`;
  try {
    await setDoc(doc(db, "brands", brand.id), stripUndefinedFields(brand as unknown as Record<string, unknown>));
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveEstablishmentInFirestore(establishment: Establishment): Promise<void> {
  const path = `establishments/${establishment.id}`;
  try {
    await setDoc(
      doc(db, "establishments", establishment.id),
      stripUndefinedFields(establishment as unknown as Record<string, unknown>)
    );
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveEstablishmentActivityInFirestore(
  activity: EstablishmentActivity
): Promise<void> {
  const path = `establishment_activities/${activity.id}`;
  try {
    await setDoc(
      doc(db, "establishment_activities", activity.id),
      stripUndefinedFields(activity as unknown as Record<string, unknown>)
    );
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDirectorySourceInFirestore(source: DirectorySource): Promise<void> {
  const path = `directory_sources/${source.id}`;
  try {
    await setDoc(
      doc(db, "directory_sources", source.id),
      stripUndefinedFields(source as unknown as Record<string, unknown>)
    );
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordEstablishmentHistoryInFirestore(
  event: EstablishmentHistoryEvent
): Promise<void> {
  const path = `establishment_history/${event.id}`;
  try {
    await setDoc(
      doc(db, "establishment_history", event.id),
      stripUndefinedFields(event as unknown as Record<string, unknown>)
    );
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveCustomTaxonomyNodeInFirestore(
  node: EconomicTaxonomyNode
): Promise<void> {
  const path = `economic_taxonomy/${node.id}`;
  try {
    await setDoc(
      doc(db, "economic_taxonomy", node.id),
      stripUndefinedFields(node as unknown as Record<string, unknown>)
    );
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDuplicateCandidateInFirestore(
  candidate: DuplicateCandidate
): Promise<void> {
  const path = `duplicate_candidates/${candidate.id}`;
  try {
    await setDoc(
      doc(db, "duplicate_candidates", candidate.id),
      stripUndefinedFields(candidate as unknown as Record<string, unknown>)
    );
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateDuplicateCandidateStatusInFirestore(
  candidateId: string,
  status: DuplicateCandidate["status"],
  notes?: string
): Promise<void> {
  const path = `duplicate_candidates/${candidateId}`;
  try {
    await updateDoc(
      doc(db, "duplicate_candidates", candidateId),
      stripUndefinedFields({ status, notes })
    );
    invalidateDirectoryRecordsCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedNationalDirectoryInFirestore(
  dataset: NationalDirectoryDataset,
  adminUid: string
): Promise<number> {
  try {
    const writes: Array<{ col: string; id: string; data: Record<string, unknown>; merge?: boolean }> = [];

    for (const src of dataset.sources) {
      writes.push({ col: "directory_sources", id: src.id, data: stripUndefinedFields(src as unknown as Record<string, unknown>), merge: true });
    }
    for (const grp of dataset.groups) {
      writes.push({ col: "business_groups", id: grp.id, data: stripUndefinedFields(grp as unknown as Record<string, unknown>), merge: true });
    }
    for (const br of dataset.brands) {
      writes.push({ col: "brands", id: br.id, data: stripUndefinedFields(br as unknown as Record<string, unknown>), merge: true });
    }

    const [existingCompSnap, existingHistSnap, existingDupSnap, existingCnpjSnap] = await Promise.all([
      getDocs(query(collection(db, "companies"), limit(2500))).catch(() => null),
      getDocs(query(collection(db, "establishment_history"), limit(2500))).catch(() => null),
      getDocs(query(collection(db, "duplicate_candidates"), limit(1500))).catch(() => null),
      getDocs(query(collection(db, "cnpj_index"), limit(2500))).catch(() => null),
    ]);

    const existingCompMap = new Map<string, Record<string, unknown>>(
      existingCompSnap?.docs.map((d) => [d.id, d.data() as Record<string, unknown>]) || []
    );
    const existingCompIds = new Set(existingCompMap.keys());
    const existingHistIds = new Set(existingHistSnap?.docs.map((d) => d.id) || []);
    const existingDupIds = new Set(existingDupSnap?.docs.map((d) => d.id) || []);
    const existingCnpjIds = new Set(existingCnpjSnap?.docs.map((d) => d.id) || []);

    for (const comp of dataset.companies) {
      const refId = comp.id;
      const existingData = existingCompMap.get(comp.id);
      const exists = existingCompIds.has(comp.id);
      if (exists && !refId.startsWith("comp-dir-") && existingData?.isSeedCatalog === true) {
        writes.push({
          col: "companies",
          id: comp.id,
          merge: true,
          data: stripUndefinedFields({
            businessGroupId: comp.businessGroupId ?? null,
            commercialName: comp.commercialName ? clampStr(comp.commercialName, 140) : undefined,
            operatingCountry: comp.operatingCountry ? clampStr(comp.operatingCountry, 80) : undefined,
            economicSector: comp.economicSector ? clampStr(comp.economicSector, 120) : undefined,
            economicSegments: comp.economicSegments?.slice(0, 20),
            economicSpecialty: comp.economicSpecialty ? clampStr(comp.economicSpecialty, 160) : undefined,
            cnaes: comp.cnaes?.slice(0, 25),
            verificationStatus: comp.verificationStatus,
            sourceIds: comp.sourceIds?.slice(0, 30),
            cityIbgeId: comp.cityIbgeId ? clampStr(comp.cityIbgeId, 20) : undefined,
            regionScope: comp.regionScope,
            updatedAt: serverTimestamp(),
          }),
        });
        continue;
      }
      if (refId.startsWith("comp-dir-") || !exists) {
        const rawDesc = (comp.description || `${comp.name} — ${comp.cityName}/${comp.state}`).trim();
        const safeDesc = clampStr(rawDesc.length >= 10 ? rawDesc : `${rawDesc} (${comp.cityName}/${comp.state})`, 1000);
        writes.push({
          col: "companies",
          id: comp.id,
          merge: true,
          data: stripUndefinedFields({
            name: clampStr(comp.name, 140),
            slug: (comp.slug || slugifyCompanyName(comp.name)).replace(/[^a-z0-9-]/g, "-") || "empresa",
            ...(comp.cnpj ? { cnpj: clampStr(comp.cnpj, 18) } : {}),
            ...(comp.logoUrl ? { logoUrl: clampStr(comp.logoUrl, 400) } : {}),
            status: "approved",
            state: comp.state,
            cityName: clampStr(comp.cityName, 120),
            ...(comp.cityIbgeId ? { cityIbgeId: clampStr(comp.cityIbgeId, 20) } : {}),
            ...(comp.regionScope ? { regionScope: comp.regionScope } : {}),
            segment: comp.segment,
            description: safeDesc,
            verifiedStatus: Boolean(comp.verifiedStatus),
            overallRating: comp.overallRating ?? 0,
            ratingsCount: comp.ratingsCount ?? 0,
            recommendationPercentage: comp.recommendationPercentage ?? 0,
            categoryRatings: comp.categoryRatings,
            ratingHistory: comp.ratingHistory,
            pros: (comp.pros || []).slice(0, 10),
            cons: (comp.cons || []).slice(0, 10),
            consolidatedSummary: clampStr(comp.consolidatedSummary || "", 1500),
            businessGroupId: comp.businessGroupId ?? undefined,
            commercialName: comp.commercialName ? clampStr(comp.commercialName, 140) : undefined,
            operatingCountry: comp.operatingCountry ? clampStr(comp.operatingCountry, 80) : undefined,
            economicSector: comp.economicSector ? clampStr(comp.economicSector, 120) : undefined,
            economicSegments: comp.economicSegments?.slice(0, 20),
            economicSpecialty: comp.economicSpecialty ? clampStr(comp.economicSpecialty, 160) : undefined,
            cnaes: comp.cnaes?.slice(0, 25),
            verificationStatus: comp.verificationStatus,
            sourceIds: comp.sourceIds?.slice(0, 30),
            websiteUrl: comp.websiteUrl ? clampStr(comp.websiteUrl, 300) : undefined,
            badgeBgColor: comp.badgeBgColor || "bg-slate-800",
            isSeedCatalog: true,
            ...(exists ? { updatedAt: serverTimestamp() } : { createdBy: adminUid, createdAt: serverTimestamp() }),
          }),
        });

        const cleanCnpj = (comp.cnpj || "").replace(/\D/g, "");
        if (!exists && cleanCnpj.length === 14 && !existingCnpjIds.has(cleanCnpj)) {
          existingCnpjIds.add(cleanCnpj);
          writes.push({
            col: "cnpj_index",
            id: cleanCnpj,
            merge: false,
            data: {
              companyId: comp.id,
              createdBy: adminUid,
              createdAt: serverTimestamp(),
            },
          });
        }
      }
    }

    for (const est of dataset.establishments) {
      writes.push({ col: "establishments", id: est.id, data: stripUndefinedFields(est as unknown as Record<string, unknown>), merge: true });
    }
    for (const act of dataset.activities) {
      writes.push({ col: "establishment_activities", id: act.id, data: stripUndefinedFields(act as unknown as Record<string, unknown>), merge: true });
    }
    // Append-only history events (rules allow update: false)
    for (const ev of dataset.history) {
      if (!existingHistIds.has(ev.id)) {
        writes.push({ col: "establishment_history", id: ev.id, data: stripUndefinedFields(ev as unknown as Record<string, unknown>), merge: false });
      }
    }
    // Non-destructive duplicate candidates (never overwrite admin curations)
    for (const dup of dataset.duplicates) {
      if (!existingDupIds.has(dup.id)) {
        writes.push({ col: "duplicate_candidates", id: dup.id, data: stripUndefinedFields(dup as unknown as Record<string, unknown>), merge: false });
      }
    }

    const CHUNK = 250;
    for (let i = 0; i < writes.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const w of writes.slice(i, i + CHUNK)) {
        batch.set(
          doc(db, w.col, w.id),
          w.data,
          w.merge === false ? undefined : { merge: true }
        );
      }
      await batch.commit();
    }
    return writes.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "business_groups");
  }
}

export async function saveBatchDirectoryChangesInFirestore(
  delta: {
    groups?: BusinessGroup[];
    brands?: Brand[];
    companies?: Company[];
    establishments?: Establishment[];
    activities?: EstablishmentActivity[];
    sources?: DirectorySource[];
    history?: EstablishmentHistoryEvent[];
    duplicates?: DuplicateCandidate[];
  },
  adminUid: string
): Promise<number> {
  try {
    const writes: Array<{ col: string; id: string; data: Record<string, unknown>; merge?: boolean }> = [];

    for (const src of delta.sources || []) {
      writes.push({ col: "directory_sources", id: src.id, data: stripUndefinedFields(src as unknown as Record<string, unknown>), merge: true });
    }
    for (const grp of delta.groups || []) {
      writes.push({ col: "business_groups", id: grp.id, data: stripUndefinedFields(grp as unknown as Record<string, unknown>), merge: true });
    }
    for (const br of delta.brands || []) {
      writes.push({ col: "brands", id: br.id, data: stripUndefinedFields(br as unknown as Record<string, unknown>), merge: true });
    }
    for (const comp of delta.companies || []) {
      const existingSnap = await getDoc(doc(db, "companies", comp.id)).catch(() => null);
      const exists = Boolean(existingSnap?.exists());
      const rawDesc = (comp.description || `${comp.name} (${comp.cityName}/${comp.state})`).trim();
      const safeDesc = clampStr(rawDesc.length >= 10 ? rawDesc : `${rawDesc} (${comp.cityName}/${comp.state})`, 1000);
      writes.push({
        col: "companies",
        id: comp.id,
        merge: true,
        data: stripUndefinedFields({
          name: clampStr(comp.name, 140),
          slug: (comp.slug || slugifyCompanyName(comp.name)).replace(/[^a-z0-9-]/g, "-") || "empresa",
          ...(comp.cnpj ? { cnpj: clampStr(comp.cnpj, 18) } : {}),
          ...(comp.websiteUrl ? { websiteUrl: clampStr(comp.websiteUrl, 300) } : {}),
          status: comp.status || "approved",
          ...(comp.logoUrl ? { logoUrl: clampStr(comp.logoUrl, 400) } : {}),
          badgeBgColor: comp.badgeBgColor || "bg-slate-800",
          state: comp.state,
          cityName: clampStr(comp.cityName, 120),
          ...(comp.cityIbgeId ? { cityIbgeId: clampStr(comp.cityIbgeId, 20) } : {}),
          ...(comp.regionScope ? { regionScope: comp.regionScope } : {}),
          segment: comp.segment,
          description: safeDesc,
          verifiedStatus: Boolean(comp.verifiedStatus),
          overallRating: comp.overallRating ?? 0,
          ratingsCount: comp.ratingsCount ?? 0,
          recommendationPercentage: comp.recommendationPercentage ?? 0,
          categoryRatings: comp.categoryRatings,
          ratingHistory: comp.ratingHistory,
          pros: (comp.pros || []).slice(0, 10),
          cons: (comp.cons || []).slice(0, 10),
          consolidatedSummary: clampStr(comp.consolidatedSummary || "", 1500),
          businessGroupId: comp.businessGroupId ?? null,
          ...(comp.commercialName ? { commercialName: clampStr(comp.commercialName, 140) } : {}),
          ...(comp.operatingCountry ? { operatingCountry: clampStr(comp.operatingCountry, 80) } : {}),
          ...(comp.economicSector ? { economicSector: clampStr(comp.economicSector, 120) } : {}),
          ...(comp.economicSegments ? { economicSegments: comp.economicSegments.slice(0, 20) } : {}),
          ...(comp.economicSpecialty ? { economicSpecialty: clampStr(comp.economicSpecialty, 160) } : {}),
          ...(comp.cnaes ? { cnaes: comp.cnaes.slice(0, 25) } : {}),
          ...(comp.verificationStatus ? { verificationStatus: comp.verificationStatus } : {}),
          ...(comp.sourceIds ? { sourceIds: comp.sourceIds.slice(0, 30) } : {}),
          ...(exists ? { updatedAt: serverTimestamp() } : { createdBy: adminUid, createdAt: serverTimestamp() }),
        }),
      });

      const cleanCnpj = (comp.cnpj || "").replace(/\D/g, "");
      if (cleanCnpj.length === 14) {
        const cnpjIdxSnap = await getDoc(doc(db, "cnpj_index", cleanCnpj)).catch(() => null);
        if (!cnpjIdxSnap?.exists()) {
          writes.push({
            col: "cnpj_index",
            id: cleanCnpj,
            merge: false,
            data: {
              companyId: comp.id,
              createdBy: adminUid,
              createdAt: serverTimestamp(),
            },
          });
        }
      }
    }
    for (const est of delta.establishments || []) {
      writes.push({ col: "establishments", id: est.id, data: stripUndefinedFields(est as unknown as Record<string, unknown>), merge: true });
    }
    for (const act of delta.activities || []) {
      writes.push({ col: "establishment_activities", id: act.id, data: stripUndefinedFields(act as unknown as Record<string, unknown>), merge: true });
    }
    for (const ev of delta.history || []) {
      writes.push({ col: "establishment_history", id: ev.id, data: stripUndefinedFields(ev as unknown as Record<string, unknown>), merge: false });
    }
    for (const dup of delta.duplicates || []) {
      writes.push({ col: "duplicate_candidates", id: dup.id, data: stripUndefinedFields(dup as unknown as Record<string, unknown>), merge: true });
    }

    const CHUNK = 250;
    for (let i = 0; i < writes.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const w of writes.slice(i, i + CHUNK)) {
        batch.set(
          doc(db, w.col, w.id),
          w.data,
          w.merge === false ? undefined : { merge: true }
        );
      }
      await batch.commit();
    }
    return writes.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "establishments");
  }
}
