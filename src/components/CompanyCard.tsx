import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Company } from "../types";
import { MapPin, ThumbsUp, ArrowRight, ShieldCheck, Star, Banknote, Gift, FileSearch } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";
import {
  resolveCompanyBadgeColor,
  getCompanyDisplayScore,
  getResearchedSalarySpan,
} from "../lib/companyMetrics";

interface CompanyCardProps {
  company: Company;
  onClick?: (companyId: string) => void;
  featured?: boolean;
}

function getScoreTone(rating: number) {
  if (rating >= 4.0) {
    return {
      text: "text-emerald-700 dark:text-emerald-300",
      bg: "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800",
      bar: "bg-emerald-500",
      label: "Bem avaliada",
    };
  }
  if (rating >= 2.8) {
    return {
      text: "text-amber-700 dark:text-amber-300",
      bg: "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800",
      bar: "bg-amber-500",
      label: "Mista",
    };
  }
  if (rating > 0) {
    return {
      text: "text-rose-700 dark:text-rose-300",
      bg: "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800",
      bar: "bg-rose-500",
      label: "Crítica",
    };
  }
  return {
    text: "text-slate-600 dark:text-slate-300",
    bg: "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700",
    bar: "bg-slate-300 dark:bg-slate-600",
    label: "Sem notas",
  };
}

export const CompanyCard: React.FC<CompanyCardProps> = ({ company, onClick, featured = false }) => {
  const { t } = useLanguage();
  const [logoFailed, setLogoFailed] = useState(false);

  const salRating = company.categoryRatings?.salario ?? company.overallRating;
  const culRating = company.categoryRatings?.ambiente ?? company.overallRating;
  const lidRating = company.categoryRatings?.lideranca ?? company.overallRating;
  const badgeColor = resolveCompanyBadgeColor(company.badgeBgColor);

  const displayScore = getCompanyDisplayScore(company);
  const salarySpan = getResearchedSalarySpan(company);

  const headerTone =
    displayScore.sourceType === "internal" && displayScore.score !== null
      ? getScoreTone(displayScore.score)
      : displayScore.sourceType === "external"
      ? {
          text: "text-blue-800 dark:text-blue-300",
          bg: "bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800",
          bar: "bg-blue-500",
          label: "Média externa",
        }
      : {
          text: "text-slate-600 dark:text-slate-300",
          bg: "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700",
          bar: "bg-slate-300 dark:bg-slate-600",
          label: "Sem notas",
        };

  const validBenchmarks = (company.externalBenchmarks || []).filter(
    (b): b is NonNullable<Company["externalBenchmarks"]>[number] & { rating: number } =>
      typeof b.rating === "number" && Number.isFinite(b.rating) && b.rating > 0
  );

  const topBenefits = (company.formalBenefits || [])
    .filter((b) => b.status === "confirmado")
    .slice(0, 2)
    .map((b) => b.name);

  const miniMetrics = [
    { label: "Salário", value: salRating },
    { label: "Ambiente", value: culRating },
    { label: "Liderança", value: lidRating },
  ];

  return (
    <Link
      to={`/empresa/${company.slug}`}
      onClick={(e) => {
        if (onClick && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
          onClick(company.id);
        }
      }}
      className={`group flex flex-col justify-between p-6 rounded-2xl border bg-white dark:bg-slate-800/90 transition-all duration-150 cursor-pointer text-slate-900 dark:text-slate-100 h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
        featured
          ? "border-blue-300 dark:border-blue-700 shadow-sm hover:border-blue-500 hover:shadow-md"
          : "border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md"
      }`}
    >
      <div className="space-y-4">
        {/* Top Row: Identity + Semantic Score Anchor */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {company.logoUrl && !logoFailed ? (
              <img
                src={company.logoUrl}
                alt={company.name}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-contain bg-slate-50 dark:bg-white p-1.5 border border-slate-200 dark:border-slate-600 shrink-0"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <div
                className={`w-11 h-11 rounded-xl ${badgeColor} flex items-center justify-center text-white font-black text-lg shrink-0`}
              >
                {company.name.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-slate-50 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors truncate">
                  {company.name}
                </h3>
                {company.verifiedStatus && (
                  <ShieldCheck
                    className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0"
                    aria-label="Cadastro verificado pela moderação"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 font-medium flex-wrap">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {company.cityName}, {company.state}
                </span>
                {company.regionScope === "regiao_de_joinville" && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span className="text-indigo-700 dark:text-indigo-300 font-semibold whitespace-nowrap">
                      Região de Joinville
                    </span>
                  </>
                )}
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-700 dark:text-slate-200 font-semibold truncate">{company.segment}</span>
              </div>
            </div>
          </div>

          <div
            className={`px-2.5 py-1.5 rounded-xl border text-right shrink-0 ${headerTone.bg}`}
          >
            <div className={`flex items-center justify-end gap-1 font-black text-lg leading-none tabular-nums ${headerTone.text}`}>
              <Star className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>{displayScore.score !== null ? displayScore.score.toFixed(1) : "S/N"}</span>
            </div>
            <span className={`text-[11px] font-bold block mt-0.5 whitespace-nowrap ${headerTone.text}`}>
              {headerTone.label}
            </span>
          </div>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
          {company.description}
        </p>

        {/* Visual Evidence Block: Internal 3-Pillar Bars OR Verified Public Research Summary */}
        {displayScore.sourceType === "internal" ? (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-700 space-y-2">
            {miniMetrics.map((m) => {
              const tone = getScoreTone(m.value);
              return (
                <div key={m.label} className="flex items-center gap-2.5 text-xs">
                  <span className="w-16 font-semibold text-slate-600 dark:text-slate-300 shrink-0">{m.label}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${tone.bar}`}
                      style={{ width: `${Math.min(100, Math.max(0, (m.value / 5) * 100))}%` }}
                    />
                  </div>
                  <span className="w-7 text-right font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                    {m.value.toFixed(1)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-700 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                <Star className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Portais</span>
              </span>
              <span className="font-bold text-slate-900 dark:text-slate-100 text-right truncate tabular-nums">
                {validBenchmarks.length > 0
                  ? validBenchmarks.map((b) => `${b.source} ${b.rating.toFixed(1)}`).join(" · ")
                  : "Sem nota em portais públicos"}
              </span>
            </div>

            {salarySpan ? (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                  <Banknote className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Salários</span>
                </span>
                <span className="font-bold text-emerald-800 dark:text-emerald-300 text-right truncate tabular-nums">
                  {salarySpan.min === salarySpan.max
                    ? `R$ ${salarySpan.min.toLocaleString("pt-BR")}`
                    : `R$ ${salarySpan.min.toLocaleString("pt-BR")} – R$ ${salarySpan.max.toLocaleString("pt-BR")}`}
                </span>
              </div>
            ) : company.laborProceedings && company.laborProceedings.length > 0 ? (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                  <FileSearch className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Registros</span>
                </span>
                <span className="font-bold text-amber-800 dark:text-amber-300 text-right truncate">
                  MPT-SC / Justiça do Trabalho (ver dossiê)
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                  <Banknote className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Salários</span>
                </span>
                <span className="font-semibold text-slate-500 dark:text-slate-400 text-right truncate">
                  A combinar / sem média pública
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                <Gift className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Benefícios</span>
              </span>
              <span className="font-semibold text-slate-700 dark:text-slate-200 text-right truncate">
                {topBenefits.length > 0
                  ? topBenefits.join(" · ")
                  : company.formalBenefits && company.formalBenefits.length > 0
                  ? `${company.formalBenefits.length} itens mapeados`
                  : "CNPJ ativo verificado"}
              </span>
            </div>
          </div>
        )}

        {/* Clean Recommendation & Volume Metadata */}
        <div className="flex items-center justify-between text-xs pt-1 tabular-nums gap-2">
          {displayScore.sourceType === "internal" && company.ratingsCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
              <ThumbsUp className={`w-3.5 h-3.5 shrink-0 ${company.recommendationPercentage >= 60 ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"}`} />
              <span>{company.recommendationPercentage}% recomendam</span>
            </span>
          ) : validBenchmarks.length > 0 ? (
            <span className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-400 truncate">
              <Star className="w-3.5 h-3.5 fill-blue-600 text-blue-600 dark:fill-blue-400 dark:text-blue-400 shrink-0" />
              <span className="truncate">
                {validBenchmarks.length} {validBenchmarks.length === 1 ? "fonte externa" : "fontes externas"}
              </span>
            </span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400 font-semibold">Base documental mapeada</span>
          )}
          <span className="text-slate-500 dark:text-slate-400 font-semibold shrink-0">
            {company.ratingsCount > 0
              ? `${company.ratingsCount} ${
                  company.ratingsCount === 1 ? "relato interno" : t("reviewsCount")
                }`
              : salarySpan
              ? `${salarySpan.count} cargos mapeados`
              : `${company.ratingsCount} ${t("reviewsCount")}`}
          </span>
        </div>
      </div>

      {/* Footer link */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
        <span className="text-sm font-bold text-blue-700 dark:text-blue-400 group-hover:underline">
          Ver relatos e salários
        </span>
        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 dark:group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
      </div>
    </Link>
  );
};

