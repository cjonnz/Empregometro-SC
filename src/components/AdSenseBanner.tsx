import React, { useEffect, useRef } from "react";

interface AdSenseBannerProps {
  slotId?: string;
  format?: "auto" | "horizontal" | "rectangle";
  className?: string;
  label?: string;
}

const VALID_ADSENSE_CLIENT_RE = /^ca-pub-\d{10,20}$/;
const VALID_ADSENSE_SLOT_RE = /^\d{6,20}$/;
const ADSENSE_CLIENT_ID = (import.meta.env.VITE_ADSENSE_CLIENT_ID || "").trim();

function ensureAdSenseScriptLoaded(clientId: string): void {
  if (typeof document === "undefined") return;
  const existing = document.querySelector<HTMLScriptElement>(
    `script[data-adsense-client="${clientId}"]`
  );
  if (existing) return;

  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.dataset.adsenseClient = clientId;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
    clientId
  )}`;
  document.head.appendChild(script);
}

function isPersonalizedAdsBlockedByClient(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem("empregometro_ads_optout") === "true";
  } catch {
    return false;
  }
}

/**
 * Unidade de anúncio Google AdSense estritamente controlada por variáveis de ambiente.
 * Quando VITE_ADSENSE_CLIENT_ID ou slotId não estão configurados com valores reais válidos,
 * o componente retorna null sem reservar espaço vazio ou quebrar o layout.
 */
export const AdSenseBanner: React.FC<AdSenseBannerProps> = ({
  slotId,
  format = "auto",
  className = "",
  label = "Publicidade",
}) => {
  const pushedRef = useRef(false);
  const cleanSlot = (slotId || "").trim();
  const isConfigured =
    VALID_ADSENSE_CLIENT_RE.test(ADSENSE_CLIENT_ID) &&
    VALID_ADSENSE_SLOT_RE.test(cleanSlot) &&
    !isPersonalizedAdsBlockedByClient();

  useEffect(() => {
    if (!isConfigured || pushedRef.current) return;
    ensureAdSenseScriptLoaded(ADSENSE_CLIENT_ID);
    try {
      const adsWin = window as unknown as { adsbygoogle?: Array<Record<string, unknown>> };
      adsWin.adsbygoogle = adsWin.adsbygoogle || [];
      adsWin.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ignore ad-blocker or script load failures gracefully
    }
  }, [isConfigured]);

  if (!isConfigured) {
    return null;
  }

  return (
    <aside
      aria-label={label}
      className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-3 sm:p-4 text-center overflow-hidden ${className}`}
    >
      <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-2">
        {label}
      </p>
      <ins
        className="adsbygoogle block w-full min-h-[90px]"
        data-ad-client={ADSENSE_CLIENT_ID}
        data-ad-slot={cleanSlot}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </aside>
  );
};
