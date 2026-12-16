import React, { useState, useEffect } from "react";
import { Company, Review } from "../types";
import { getAuthHeaders } from "../lib/firebase";
import { useAuth } from "../context/AuthContext";
import { FileText, RefreshCw, Info, Lock } from "lucide-react";

interface CompanyDigestCardProps {
  company: Company;
  reviews: Review[];
}

export const CompanyDigestCard: React.FC<CompanyDigestCardProps> = ({ company, reviews }) => {
  const { currentUser, openAuthModal } = useAuth();
  const realCount = reviews.filter((r) => !r.isSimulated && !r.excludedFromMetrics).length;
  const [summary, setSummary] = useState<string>(company.consolidatedSummary);
  const [statusNotice, setStatusNotice] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const fetchDigest = async () => {
    if (!currentUser) {
      setStatusNotice("Entre com sua conta verificada para atualizar a síntese editorial consolidada.");
      openAuthModal();
      return;
    }

    setIsLoading(true);
    setStatusNotice("");
    try {
      const authHeaders = await getAuthHeaders();
      const response = await fetch("/api/company-digest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          companyId: company.id,
        }),
      });
      const data = await response.json().catch(() => null);
      if (response.ok && data?.available && data?.summary) {
        setSummary(data.summary);
      } else {
        setStatusNotice(
          data?.reason ||
            "Síntese automatizada indisponível no momento. Exibindo o registro consolidado salvo."
        );
      }
    } catch {
      setStatusNotice("Não foi possível consultar a síntese atualizada agora.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setSummary(company.consolidatedSummary);
    setStatusNotice("");
  }, [company.id, company.consolidatedSummary]);

  return (
    <div className="p-6 sm:p-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 text-slate-900 dark:text-slate-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <div>
            <h3 className="font-extrabold text-lg text-slate-900 dark:text-slate-50">
              {realCount > 0 ? "Síntese da Comunidade" : "Panorama Documental Mapeado"}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {realCount > 0
                ? `Panorama editorial consolidado a partir de ${realCount} relatos reais sobre ${company.name}`
                : `Sem avaliações reais de trabalhadores ainda — exibindo síntese pública documental de ${company.name}`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchDigest}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60 whitespace-nowrap"
        >
          {currentUser ? (
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-blue-600 dark:text-blue-400" : ""}`} />
          ) : (
            <Lock className="w-4 h-4 text-slate-500 dark:text-slate-400" />
          )}
          <span>{isLoading ? "Atualizando..." : "Atualizar síntese"}</span>
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-2.5 animate-pulse py-1">
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full" />
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-5/6" />
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-base text-slate-700 dark:text-slate-300 leading-relaxed">{summary}</p>
          {statusNotice && (
            <div className="pt-2 text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-2">
              <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <span>{statusNotice}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex items-start gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
        <span>
          Os relatos publicados refletem opiniões individuais de trabalhadores e ex-trabalhadores, não representando posicionamento institucional da empresa nem verificação trabalhista oficial.
        </span>
      </div>
    </div>
  );
};
