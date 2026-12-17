import type { Request, Response, NextFunction } from "express";
import type { DecodedIdToken } from "firebase-admin/auth";
import {
  verifyRequestIdToken,
  isAuthorizedAdmin,
  checkUserSuspensionStatus,
  type UserRole,
  type AccountStatus,
} from "../firebaseAdmin";

export interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
  userRole?: UserRole;
  accountStatus?: AccountStatus;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiError {
  ok: false;
  code: string;
  error: string;
}

export function sendApiError(
  res: Response,
  statusCode: number,
  code: string,
  error: string,
  extra?: Record<string, unknown>
) {
  return res.status(statusCode).json({
    ok: false,
    code,
    error,
    ...extra,
  });
}

export async function authenticateRequest(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const decoded = await verifyRequestIdToken(req);
  if (!decoded) {
    sendApiError(res, 401, "UNAUTHENTICATED", "Autenticação obrigatória.");
    return;
  }
  req.user = decoded;
  req.userRole = isAuthorizedAdmin(decoded) ? "admin" : "collaborator";
  next();
}

export async function requireVerifiedActiveUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const decoded = req.user;
  if (!decoded) {
    sendApiError(res, 401, "UNAUTHENTICATED", "Autenticação obrigatória.");
    return;
  }
  if (!decoded.email_verified) {
    sendApiError(
      res,
      403,
      "EMAIL_NOT_VERIFIED",
      "É necessário ter e-mail verificado para executar esta ação."
    );
    return;
  }
  const suspension = await checkUserSuspensionStatus(decoded.uid);
  req.accountStatus = suspension.status;
  if (suspension.isSuspended || suspension.isDisabled) {
    sendApiError(
      res,
      403,
      suspension.isDisabled ? "ACCOUNT_DISABLED" : "ACCOUNT_SUSPENDED",
      "Sua conta está suspensa ou desativada pela moderação."
    );
    return;
  }
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const decoded = req.user;
  if (!decoded) {
    sendApiError(res, 401, "UNAUTHENTICATED", "Autenticação necessária.");
    return;
  }
  if (!isAuthorizedAdmin(decoded)) {
    sendApiError(res, 403, "FORBIDDEN_ADMIN_ONLY", "Acesso restrito a administradores.");
    return;
  }
  req.userRole = "admin";
  next();
}
