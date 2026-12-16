import React, { useState, useEffect } from "react";
import { ShieldCheck, X } from "lucide-react";
import { initAnalyticsIfConsented } from "../lib/firebase";

interface LgpdBannerProps {
  onOpenPrivacyModal?: () => void;
}

const LGPD_ACCEPTED_KEY = "empregometro_lgpd_accepted";
const LGPD_DISMISSED_KEY = "empregometro_lgpd_banner_dismissed";

export const LgpdBanner: React.FC<LgpdBannerProps> = ({ onOpenPrivacyModal }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const accepted = localStorage.getItem(LGPD_ACCEPTED_KEY);
      const dismissed = localStorage.getItem(LGPD_DISMISSED_KEY);
      if (!accepted && !dismissed) {
        setVisible(true);
      }
    } catch {
      setVisible(false);
    }
  }, []);

  const handleAcceptAll = () => {
    try {
      localStorage.setItem(LGPD_ACCEPTED_KEY, "LGPD-v2026.3");
      localStorage.setItem(LGPD_DISMISSED_KEY, "true");
    } catch {
      // ignore storage quota errors
    }
    void initAnalyticsIfConsented();
    setVisible(false);
  };

  const handleDismissNotice = () => {
    // Fechar o aviso persiste apenas a dispensa visual, sem registrar consentimento legal
    try {
      localStorage.setItem(LGPD_DISMISSED_KEY, "true");
    } catch {
      // ignore
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md z-50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl text-slate-900 dark:text-slate-100"
      role="region"
      aria-label="Aviso de Privacidade e LGPD"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-4 h-4" />
        </div>
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-sm text-slate-900 dark:text-slate-100">Privacidade &amp; LGPD</h4>
            <button
              type="button"
              onClick={handleDismissNotice}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Fechar aviso de privacidade"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-600 dark:text-slate-300 leading-snug text-xs sm:text-sm">
            Uso essencial para sessão segura, anonimato dos relatos e preferências de cookies/publicidade (Lei nº 13.709/2018).
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAcceptAll}
              className="px-3.5 py-1.5 rounded-lg font-bold bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm cursor-pointer"
            >
              Confirmar Ciência
            </button>
            {onOpenPrivacyModal && (
              <button
                type="button"
                onClick={onOpenPrivacyModal}
                className="px-3 py-1.5 rounded-lg font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm cursor-pointer"
              >
                Política LGPD
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
