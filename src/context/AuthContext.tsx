import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  reauthenticateWithPopup,
  signOut,
  deleteUser,
} from "firebase/auth";
import { User, SecurityAuditLog, GranularConsents } from "../types";
import {
  auth,
  googleProvider,
  ensureUserProfile,
  updatePrivateUserProfile,
  addAuditLog,
  fetchUserAuditLogs,
  deleteOwnUserAccountData,
  getAuthHeaders,
  CURRENT_LGPD_CONSENT_VERSION,
} from "../lib/firebase";

const PENDING_CONSENT_STORAGE_KEY = "empregometro_pending_lgpd_consent";
const RECENT_LOGIN_THRESHOLD_MS = 2 * 60 * 1000;

interface ToastNotification {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

export interface SignInConsentOptions {
  marketing?: boolean;
}

interface AuthContextType {
  currentUser: User | null;
  authLoading: boolean;
  securityLogs: SecurityAuditLog[];
  isAuthModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signInWithGoogle: (
    consentOptions?: SignInConsentOptions
  ) => Promise<{ success: boolean; error?: string }>;
  signInWithGoogleRedirect: (
    consentOptions?: SignInConsentOptions
  ) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateConsents: (consents: GranularConsents) => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
  deleteAccount: () => Promise<{ success: boolean; error?: string }>;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  toasts: ToastNotification[];
  dismissToast: (id: string) => void;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function readPendingConsent(): { marketing: boolean } | undefined {
  try {
    const raw = sessionStorage.getItem(PENDING_CONSENT_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    sessionStorage.removeItem(PENDING_CONSENT_STORAGE_KEY);
    return { marketing: Boolean(parsed?.marketing) };
  } catch {
    return undefined;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [securityLogs, setSecurityLogs] = useState<SecurityAuditLog[]>([]);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const pendingConsentRef = useRef<{ marketing: boolean } | undefined>(undefined);

  const showToast = useCallback((message: string, type: "success" | "error" | "info" = "success") => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadUserFromFirebase = useCallback(
    async (fbUser: import("firebase/auth").User | null) => {
      if (!fbUser) {
        setCurrentUser(null);
        setSecurityLogs([]);
        setAuthLoading(false);
        return;
      }

      try {
        const consent = pendingConsentRef.current || readPendingConsent();
        pendingConsentRef.current = undefined;

        const profile = await ensureUserProfile(
          {
            uid: fbUser.uid,
            displayName: fbUser.displayName,
            email: fbUser.email,
            emailVerified: fbUser.emailVerified,
            photoURL: fbUser.photoURL,
          },
          consent
            ? {
                marketing: consent.marketing,
                consentVersion: CURRENT_LGPD_CONSENT_VERSION,
              }
            : undefined
        );

        if (profile.isSuspended) {
          showToast(
            "Sua conta está suspensa pela moderação. Apenas leitura e exclusão LGPD permanecem disponíveis.",
            "error"
          );
        }

        setCurrentUser(profile);
        const logs = await fetchUserAuditLogs(fbUser.uid).catch(() => []);
        setSecurityLogs(logs);
      } catch (err) {
        console.error("Erro ao carregar perfil autenticado:", err);
        setCurrentUser(null);
      } finally {
        setAuthLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          await addAuditLog(
            result.user.uid,
            "LOGIN_SUCCESS",
            "Autenticação realizada via redirecionamento seguro Google.",
            "info"
          );
          await loadUserFromFirebase(result.user);
          setIsAuthModalOpen(false);
          showToast("Sessão iniciada com segurança.", "success");
        }
      })
      .catch(() => {
        // Nenhum fluxo redirect pendente
      });

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      loadUserFromFirebase(fbUser);
    });
    return () => unsubscribe();
  }, [loadUserFromFirebase, showToast]);

  const refreshUserData = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserFromFirebase(auth.currentUser);
    }
  }, [loadUserFromFirebase]);

  const openAuthModal = () => setIsAuthModalOpen(true);
  const closeAuthModal = () => setIsAuthModalOpen(false);

  const persistConsentChoice = (consentOptions?: SignInConsentOptions) => {
    const payload = { marketing: Boolean(consentOptions?.marketing) };
    pendingConsentRef.current = payload;
    try {
      sessionStorage.setItem(PENDING_CONSENT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // sessionStorage pode estar bloqueado em navegação restrita
    }
  };

  const signInWithGoogleRedirect = async (
    consentOptions?: SignInConsentOptions
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      persistConsentChoice(consentOptions);
      await signInWithRedirect(auth, googleProvider);
      return { success: true };
    } catch {
      return {
        success: false,
        error: "Não foi possível iniciar o redirecionamento de autenticação.",
      };
    }
  };

  const signInWithGoogle = async (
    consentOptions?: SignInConsentOptions
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      persistConsentChoice(consentOptions);
      const cred = await signInWithPopup(auth, googleProvider);
      await addAuditLog(
        cred.user.uid,
        "LOGIN_SUCCESS",
        "Autenticação realizada com conta Google verificada.",
        "info"
      );
      await loadUserFromFirebase(cred.user);
      setIsAuthModalOpen(false);
      showToast("Sessão iniciada com segurança.", "success");
      return { success: true };
    } catch (error: any) {
      const code = error?.code || "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        return { success: false, error: "Autenticação cancelada antes da conclusão." };
      }
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-browser"
      ) {
        await signInWithRedirect(auth, googleProvider);
        return { success: true };
      }
      return { success: false, error: "Não foi possível concluir a autenticação. Tente novamente." };
    }
  };

  const logout = async () => {
    if (auth.currentUser) {
      await addAuditLog(auth.currentUser.uid, "LOGOUT", "Sessão encerrada pelo usuário.", "info");
    }
    await signOut(auth);
    setCurrentUser(null);
    setSecurityLogs([]);
    showToast("Sessão encerrada com segurança.", "info");
  };

  const updateConsents = async (consents: GranularConsents) => {
    if (!currentUser) return;
    const nowIso = new Date().toISOString();
    await updatePrivateUserProfile(currentUser.id, {
      granularConsents: consents,
      lgpdConsentVersion: CURRENT_LGPD_CONSENT_VERSION,
      lgpdConsentDate: nowIso,
    });
    await addAuditLog(currentUser.id, "CONSENT_UPDATED", "Preferências granulares da LGPD atualizadas.", "info");
    await refreshUserData();
    showToast("Preferências de privacidade LGPD atualizadas.", "success");
  };

  const updateProfile = async (data: Partial<User>) => {
    if (!currentUser) return;
    await updatePrivateUserProfile(currentUser.id, {
      realName: data.realName,
      jobTitle: data.jobTitle,
      locationCity: data.locationCity,
      locationState: data.locationState || "",
    });
    await addAuditLog(currentUser.id, "ACCOUNT_UPDATED", "Dados cadastrais atualizados pelo titular.", "info");
    await refreshUserData();
    showToast("Dados atualizados com sucesso.", "success");
  };

  const deleteAccount = async (): Promise<{ success: boolean; error?: string }> => {
    const fbUser = auth.currentUser;
    if (!fbUser || !currentUser) {
      return { success: false, error: "Nenhuma sessão ativa encontrada." };
    }

    // 1. Verificar sessão recente ANTES de qualquer exclusão no Firestore
    const lastSignInMs = fbUser.metadata?.lastSignInTime
      ? Date.parse(fbUser.metadata.lastSignInTime)
      : 0;
    const needsFreshReauth =
      !lastSignInMs || Date.now() - lastSignInMs > RECENT_LOGIN_THRESHOLD_MS;

    if (needsFreshReauth) {
      try {
        await reauthenticateWithPopup(fbUser, googleProvider);
      } catch (reauthErr: any) {
        const code = reauthErr?.code || "";
        if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
          return {
            success: false,
            error: "Reautenticação cancelada. Nenhum dado foi excluído.",
          };
        }
        return {
          success: false,
          error:
            "Para proteger sua conta, confirme sua identidade com o Google antes de excluir seus dados. Nenhum dado foi removido.",
        };
      }
    }

    // 2. Executar remoção idempotente via Admin SDK (backend), com fallback seguro se IAM ausente
    try {
      const headers = await getAuthHeaders();
      const serverRes = await fetch("/api/account/delete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({ confirm: true }),
      });

      const payload = await serverRes.json().catch(() => null);
      if (!serverRes.ok) {
        return {
          success: false,
          error: payload?.error || "Não foi possível validar a solicitação de exclusão.",
        };
      }

      if (payload?.deleted) {
        if (payload.requiresClientAuthDelete && auth.currentUser) {
          await deleteUser(auth.currentUser);
        } else {
          await signOut(auth).catch(() => undefined);
        }
        setCurrentUser(null);
        setSecurityLogs([]);
        showToast("Seus dados pessoais foram excluídos conforme o Art. 18 da LGPD.", "info");
        return { success: true };
      }

      if (payload?.requiresClientFallback) {
        await deleteOwnUserAccountData(currentUser.id);
        await deleteUser(auth.currentUser!);
        setCurrentUser(null);
        setSecurityLogs([]);
        showToast("Seus dados pessoais foram excluídos conforme o Art. 18 da LGPD.", "info");
        return { success: true };
      }

      return {
        success: false,
        error: "O servidor não confirmou a conclusão da exclusão. Tente novamente.",
      };
    } catch (error: any) {
      if (error?.code === "auth/requires-recent-login") {
        return {
          success: false,
          error:
            "Sua sessão expirou durante a operação. Entre novamente com o Google para concluir a remoção definitiva da conta.",
        };
      }
      return {
        success: false,
        error: "Erro ao processar a exclusão definitiva dos dados. Verifique sua conexão e tente novamente.",
      };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        authLoading,
        securityLogs,
        isAuthModalOpen,
        openAuthModal,
        closeAuthModal,
        signInWithGoogle,
        signInWithGoogleRedirect,
        logout,
        updateConsents,
        updateProfile,
        deleteAccount,
        showToast,
        toasts,
        dismissToast,
        refreshUserData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de um AuthProvider");
  }
  return context;
};
