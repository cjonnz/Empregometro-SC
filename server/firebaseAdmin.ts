import { initializeApp, getApps, getApp, App } from "firebase-admin/app";
import { getAuth, Auth, DecodedIdToken } from "firebase-admin/auth";
import { getFirestore, Firestore } from "firebase-admin/firestore";
import type { Request } from "express";
import firebaseConfig from "../firebase-applet-config.json";

export const BOOTSTRAPPED_ADMIN_EMAIL = "jonjoaoneves@gmail.com";

export function getAllowedAdminEmails(): string[] {
  const envList = String(process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([BOOTSTRAPPED_ADMIN_EMAIL, ...envList]));
}

function hasPlaceholderConfig(): boolean {
  const pid = String(firebaseConfig?.projectId || "");
  const dbid = String(firebaseConfig?.firestoreDatabaseId || "");
  return (
    !pid ||
    pid.includes("remixed-project-id") ||
    dbid.includes("remixed-firestore-database-id")
  );
}

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseAdminApp(): App | null {
  if (hasPlaceholderConfig()) {
    return null;
  }
  if (!cachedApp) {
    cachedApp = getApps().length
      ? getApp()
      : initializeApp({
          projectId: firebaseConfig.projectId,
        });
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
    const dbId = firebaseConfig.firestoreDatabaseId;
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
  if (!decoded || !decoded.email_verified) return false;
  const emailLower = decoded.email?.toLowerCase();
  if (emailLower && getAllowedAdminEmails().includes(emailLower)) {
    return true;
  }
  const db = getAdminFirestore();
  if (!db) return false;
  try {
    const snap = await db.collection("admins").doc(decoded.uid).get();
    return snap.exists;
  } catch {
    return false;
  }
}

export async function checkUserSuspensionStatus(uid: string): Promise<{
  isSuspended: boolean;
  checked: boolean;
}> {
  const db = getAdminFirestore();
  if (!db) return { isSuspended: false, checked: false };
  try {
    const snap = await db
      .collection("users")
      .doc(uid)
      .collection("private")
      .doc("info")
      .get();
    if (!snap.exists) {
      return { isSuspended: false, checked: true };
    }
    return { isSuspended: Boolean(snap.data()?.isSuspended), checked: true };
  } catch {
    return { isSuspended: false, checked: false };
  }
}
