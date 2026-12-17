import {
  initializeApp,
  getApps,
  getApp,
  cert,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getAuth, Auth, DecodedIdToken } from "firebase-admin/auth";
import { getFirestore, Firestore } from "firebase-admin/firestore";
import type { Request } from "express";
import firebaseConfig from "../firebase-applet-config.json";

export const BOOTSTRAPPED_ADMIN_EMAIL = "jonjoaoneves@gmail.com";

export type UserRole = "admin" | "collaborator";
export type AccountStatus = "active" | "suspended" | "disabled";

export interface UserAccount {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  status: AccountStatus;
}

export function getEffectiveAdminEmail(): string {
  const configured = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return configured || BOOTSTRAPPED_ADMIN_EMAIL;
}

export function getAllowedAdminEmails(): string[] {
  return [getEffectiveAdminEmail()];
}

export function isAuthorizedAdmin(decoded: DecodedIdToken | null | undefined): boolean {
  if (!decoded || decoded.email_verified !== true) return false;
  const emailLower = decoded.email?.trim().toLowerCase();
  if (!emailLower) return false;
  return emailLower === getEffectiveAdminEmail();
}

function getEffectiveProjectId(): string {
  return (
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    String(firebaseConfig?.projectId || "").trim()
  );
}

function getEffectiveDatabaseId(): string {
  return (
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    String(firebaseConfig?.firestoreDatabaseId || "").trim()
  );
}

function hasPlaceholderConfig(): boolean {
  const pid = getEffectiveProjectId();
  const dbid = getEffectiveDatabaseId();
  return (
    !pid ||
    pid.includes("remixed-project-id") ||
    dbid.includes("remixed-firestore-database-id")
  );
}

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ServiceAccount & { private_key?: string };
    if (typeof parsed.private_key === "string") {
      parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
    }
    return parsed;
  } catch {
    return null;
  }
}

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseAdminApp(): App | null {
  if (hasPlaceholderConfig()) {
    return null;
  }
  if (!cachedApp) {
    if (getApps().length > 0) {
      cachedApp = getApp();
    } else {
      const projectId = getEffectiveProjectId();
      const serviceAccount = parseServiceAccountFromEnv();
      cachedApp = serviceAccount
        ? initializeApp({
            credential: cert(serviceAccount),
            projectId,
          })
        : initializeApp({
            projectId,
          });
    }
  }
  return cachedApp;
}

export function getAdminAuth(): Auth | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  return getAuth(app);
}

export function getAdminFirestore(): Firestore | null {
  const app = getFirebaseAdminApp();
  if (!app) return null;
  if (!cachedDb) {
    const dbId = getEffectiveDatabaseId();
    cachedDb =
      dbId && dbId !== "(default)" ? getFirestore(app, dbId) : getFirestore(app);
  }
  return cachedDb;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== "string") return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function verifyRequestIdToken(
  req: Request
): Promise<DecodedIdToken | null> {
  const token = extractBearerToken(req);
  if (!token) return null;

  const app = getFirebaseAdminApp();
  if (!app) return null;

  try {
    return await getAuth(app).verifyIdToken(token);
  } catch {
    return null;
  }
}

export function isAdminSdkIamError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as any)?.code;
  return (
    code === 7 ||
    code === "PERMISSION_DENIED" ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("Could not load the default credentials") ||
    msg.includes("Missing or insufficient permissions") ||
    msg.includes("Unable to detect a Project Id")
  );
}

export async function checkIsAdminToken(
  decoded: DecodedIdToken | null
): Promise<boolean> {
  return isAuthorizedAdmin(decoded);
}

export async function checkUserSuspensionStatus(uid: string): Promise<{
  isSuspended: boolean;
  isDisabled: boolean;
  status: AccountStatus;
  checked: boolean;
}> {
  const db = getAdminFirestore();
  if (!db) {
    return {
      isSuspended: false,
      isDisabled: false,
      status: "active",
      checked: false,
    };
  }
  try {
    const snap = await db
      .collection("users")
      .doc(uid)
      .collection("private")
      .doc("info")
      .get();
    if (!snap.exists) {
      return {
        isSuspended: false,
        isDisabled: false,
        status: "active",
        checked: true,
      };
    }
    const data = snap.data() || {};
    const rawStatus = String(data.status || "").trim().toLowerCase();
    const isDisabled = rawStatus === "disabled";
    const isSuspended = Boolean(data.isSuspended) || rawStatus === "suspended";
    const status: AccountStatus = isDisabled
      ? "disabled"
      : isSuspended
      ? "suspended"
      : "active";
    return { isSuspended, isDisabled, status, checked: true };
  } catch {
    return {
      isSuspended: false,
      isDisabled: false,
      status: "active",
      checked: false,
    };
  }
}
