import React, { useState, useEffect } from "react";
import { X, ShieldCheck, Lock, EyeOff, CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Logo } from "./Logo";

export const AuthModal: React.FC = () => {
  const { isAuthModalOpen, closeAuthModal, signInWithGoogle, signInWithGoogleRedirect } = useAuth();
  const [loading, setLoading] = useState(false);
  // LGPD Art. 8º: consentimento obrigatório nunca pode iniciar pré-marcado
  const [acceptedLgpd, setAcceptedLgpd] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!isAuthModalOpen) {
      setErrorMsg("");
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAuthModal();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isAuthModalOpen, closeAuthModal]);

  if (!isAuthModalOpen) return null;

  const handleGoogleLogin = async () => {
    setErrorMsg("");
    if (!acceptedLgpd) {
      setErrorMsg("Marque o consentimento dos Termos de Uso e da Política LGPD antes de prosseguir.");
      return;
    }

    setLoading(true);
    const res = await signInWithGoogle({ marketing: marketingOptIn });
    setLoading(false);
    if (!res.success && res.error) {
      setErrorMsg(res.error);
    }
  };

  const handleGoogleRedirectLogin = async () => {
    setErrorMsg("");
    if (!acceptedLgpd) {
      setErrorMsg("Marque o consentimento dos Termos de Uso e da Política LGPD antes de prosseguir.");
      return;
    }

    setLoading(true);
    const res = await signInWithGoogleRedirect({ marketing: marketingOptIn });
    if (!res.success && res.error) {
      setLoading(false);
      setErrorMsg(res.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Logo className="h-7 w-auto" idPrefix="auth" />
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Fechar janela de acesso"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="space-y-1.5">
            <h2 id="auth-modal-title" className="text-xl font-extrabold text-slate-900 dark:text-slate-50">
              Acesse sua conta de trabalhador
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Login real via Google. Seu nome e e-mail nunca são exibidos publicamente nem compartilhados com empresas.
            </p>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <EyeOff className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              Sigilo nos relatos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              Empresas sem acesso
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              Exportação LGPD no perfil
            </span>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
              <input
                type="checkbox"
                checked={acceptedLgpd}
                onChange={(e) => setAcceptedLgpd(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span className="text-sm text-slate-700 dark:text-slate-200 leading-snug">
                <strong className="text-slate-900 dark:text-slate-50">(Obrigatório)</strong> Li e concordo com os Termos de Uso, Código de Conduta e tratamento de dados necessários pela LGPD (Lei nº 13.709/2018 — versão v2026.3).
              </span>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
              <input
                type="checkbox"
                checked={marketingOptIn}
                onChange={(e) => setMarketingOptIn(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                <strong className="text-slate-800 dark:text-slate-100">(Opcional)</strong> Desejo receber comunicados editoriais e relatórios sobre mercado de trabalho no Brasil. Você pode alterar isso no seu perfil a qualquer momento.
              </span>
            </label>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full py-3.5 px-4 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-3 shadow-sm transition-colors cursor-pointer"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.39 0 3.41 2.67 1.49 6.56l3.66 2.84C6.02 6.82 8.77 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.52-1.14 2.82-2.4 3.68l3.73 2.9c2.18-2.01 3.69-4.97 3.69-8.82z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.15 14.6a7.17 7.17 0 0 1 0-5.2L1.49 6.56a11.98 11.98 0 0 0 0 10.88l3.66-2.84z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.73-2.9c-1.08.72-2.45 1.16-4.2 1.16-3.23 0-5.98-1.82-6.85-4.39L1.49 17.8C3.41 21.69 7.39 24 12 24z"
                />
              </svg>
              <span>{loading ? "Autenticando..." : "Continuar com conta Google"}</span>
            </button>

            <button
              type="button"
              onClick={handleGoogleRedirectLogin}
              disabled={loading}
              className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Usar redirecionamento se o navegador bloquear pop-ups</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Verificação de e-mail obrigatória contra perfis automatizados</span>
          </div>
        </div>
      </div>
    </div>
  );
};
