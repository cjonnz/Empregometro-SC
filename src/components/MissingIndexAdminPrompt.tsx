import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Database, ExternalLink, Copy, X } from "lucide-react";

interface MissingIndexPromptItem {
  url: string;
  path: string;
}

export const MissingIndexAdminPrompt: React.FC = () => {
  const { currentUser, showToast } = useAuth();
  const [prompts, setPrompts] = useState<MissingIndexPromptItem[]>([]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== "admin") return;

    const handleMissingIndex = (event: Event) => {
      const detail = (event as CustomEvent<{ url?: string; path?: string }>).detail;
      if (!detail?.url || !detail.url.startsWith("https://console.firebase.google.com/")) {
        return;
      }
      const nextUrl = detail.url;
      const nextPath = String(detail.path || "consulta");
      setPrompts((prev) => {
        if (prev.some((p) => p.url === nextUrl)) return prev;
        return [...prev.slice(-2), { url: nextUrl, path: nextPath }];
      });
    };

    window.addEventListener("empregometro:missing-index", handleMissingIndex);
    return () => {
      window.removeEventListener("empregometro:missing-index", handleMissingIndex);
    };
  }, [currentUser]);

  if (!currentUser || currentUser.role !== "admin" || prompts.length === 0) {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 space-y-2"
      role="region"
      aria-label="Assistente administrativo de índices Firebase"
    >
      {prompts.map((item) => (
        <div
          key={item.url}
          className="p-4 rounded-2xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 shadow-2xl space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                  Novo índice necessário no Firebase
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Coleção: {item.path}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPrompts((prev) => prev.filter((p) => p.url !== item.url))}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Fechar aviso de índice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
            Esta consulta precisa de um índice composto no Firebase. Clique abaixo para abrir o painel já preenchido e criar com 1 clique.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Criar índice no Firebase</span>
            </a>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(item.url).then(
                  () => showToast("Link do índice copiado.", "success"),
                  () => showToast("Não foi possível copiar o link.", "error")
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar link</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
