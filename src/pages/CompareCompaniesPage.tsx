import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Scale,
  Star,
  CheckCircle2,
  ArrowRight,
  ArrowLeftRight,
  MapPin,
  BarChart3,
  PlusCircle,
  Banknote,
  Info,
  Gauge,
} from "lucide-react";
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  Tooltip,
} from "recharts";
import { Company, SalaryReport, Review } from "../types";
import { SEO } from "../components/SEO";
import { SearchableCompanySelect } from "../components/SearchableCompanySelect";
import {
  compareSegmentedSalaries,
  WORK_PILLARS,
  getCompanyDisplayScore,
  getResearchedSalarySpan,
} from "../lib/companyMetrics";
import { analyzeCompanyTextSentiment } from "../lib/sentimentAnalysis";
import { useTheme } from "../context/ThemeContext";

interface CompareCompaniesPageProps {
  companies: Company[];
  salaries: SalaryReport[];
  reviews: Review[];
  onSelectCompany: (companyId: string) => void;
  onOpenNewReview: (companyId?: string) => void;
}

export const CompareCompaniesPage: React.FC<CompareCompaniesPageProps> = ({
  companies,
  salaries,
  reviews,
  onSelectCompany,
  onOpenNewReview,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [searchParams, setSearchParams] = useSearchParams();
  const initialA = searchParams.get("a") || companies[0]?.id || "";
  const initialB = searchParams.get("b") || companies[1]?.id || "";

  const [compAId, setCompAId] = useState<string>(initialA);
  const [compBId, setCompBId] = useState<string>(initialB);

  const paramA = searchParams.get("a");
  const paramB = searchParams.get("b");

  useEffect(() => {
    if (paramA && paramA !== compAId) setCompAId(paramA);
    if (paramB && paramB !== compBId) setCompBId(paramB);
  }, [paramA, paramB]);

  const compA = useMemo(
    () => companies.find((c) => c.id === compAId || c.slug === compAId) || companies[0],
    [companies, compAId]
  );

  const compB = useMemo(() => {
    const candidate = companies.find((c) => c.id === compBId || c.slug === compBId);
    if (candidate && candidate.id !== compA?.id) return candidate;
    return companies.find((c) => c.id !== compA?.id) || companies[0];
  }, [companies, compBId, compA?.id]);

  useEffect(() => {
    const a = compA?.id;
    const b = compB?.id;
    if (!a && !b) return;
    if (searchParams.get("a") === a && searchParams.get("b") === b) return;
    const next = new URLSearchParams();
    if (a) next.set("a", a);
    if (b) next.set("b", b);
    setSearchParams(next, { replace: true });
  }, [compA?.id, compB?.id, searchParams, setSearchParams]);

  const handleSwap = () => {
    if (!compA || !compB) return;
    setCompAId(compB.id);
    setCompBId(compA.id);
  };

  const approvedSalaries = useMemo(
    () => salaries.filter((s) => !s.status || s.status === "approved"),
    [salaries]
  );
  const approvedReviews = useMemo(
    () => reviews.filter((r) => r.status === "approved" && !r.isSimulated && !r.excludedFromMetrics),
    [reviews]
  );

  const reviewsA = useMemo(
    () => approvedReviews.filter((r) => r.companyId === compA?.id),
    [approvedReviews, compA?.id]
  );
  const reviewsB = useMemo(
    () => approvedReviews.filter((r) => r.companyId === compB?.id),
    [approvedReviews, compB?.id]
  );

  const sentimentA = useMemo(() => analyzeCompanyTextSentiment(reviewsA), [reviewsA]);
  const sentimentB = useMemo(() => analyzeCompanyTextSentiment(reviewsB), [reviewsB]);

  const salariesA = approvedSalaries.filter((s) => s.companyId === compA?.id);
  const salariesB = approvedSalaries.filter((s) => s.companyId === compB?.id);

  const segmentedSalaryRows = useMemo(() => {
    if (!compA || !compB || compA.id === compB.id) return [];
    return compareSegmentedSalaries(compA.id, compB.id, approvedSalaries);
  }, [compA, compB, approvedSalaries]);

  const comparableSalaryRowsCount = segmentedSalaryRows.filter((r) => r.isComparable).length;

  const reviewsCountA = Math.max(compA?.ratingsCount || 0, reviewsA.length);
  const reviewsCountB = Math.max(compB?.ratingsCount || 0, reviewsB.length);
  const hasInternalPillarsA = reviewsCountA > 0;
  const hasInternalPillarsB = reviewsCountB > 0;

  const radarData = useMemo(() => {
    if (!compA || !compB) return [];
    return WORK_PILLARS.map((pillar) => ({
      subject: pillar.shortLabel,
      A: hasInternalPillarsA ? Number((compA.categoryRatings?.[pillar.key] || 0).toFixed(1)) : 0,
      B: hasInternalPillarsB ? Number((compB.categoryRatings?.[pillar.key] || 0).toFixed(1)) : 0,
      fullMark: 5,
    }));
  }, [compA, compB, hasInternalPillarsA, hasInternalPillarsB]);

  const getWinner = (valA: number, valB: number) => {
    if (!hasInternalPillarsA && !hasInternalPillarsB) return "NONE";
    if (hasInternalPillarsA && !hasInternalPillarsB) return "ONLY_A";
    if (!hasInternalPillarsA && hasInternalPillarsB) return "ONLY_B";
    if (valA > valB) return "A";
    if (valB > valA) return "B";
    return "TIE";
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 text-slate-900 dark:text-slate-100">
      <SEO
        title="Comparador de Empresas Lado a Lado - Empregômetro"
        description="Compare duas empresas lado a lado nos 6 pilares de trabalho, sentimento das avaliações e faixas salariais CLT e PJ."
      />

      {/* Header */}
      <div className="rounded-3xl bg-slate-900 text-white p-8 sm:p-10 shadow-lg border border-slate-800">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-amber-300">
            <Scale className="w-4 h-4" />
            <span>Comparação Direta de Empregadores · 6 Pilares</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-tight">
            Compare duas empresas lado a lado
          </h1>

          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Avalie propostas de emprego comparando médias nos 6 pilares de trabalho, termômetro de sentimento e faixas salariais por cargo.
          </p>
        </div>
      </div>

      {companies.length < 2 ? (
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-3">
          <p className="font-bold text-lg text-slate-900 dark:text-slate-100">
            São necessárias pelo menos 2 empresas aprovadas para comparação lado a lado.
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Cadastre ou aguarde a aprovação de mais empresas no catálogo nacional para habilitar o comparativo.
          </p>
        </div>
      ) : (
        <>
          {/* Searchable Selectors + Swap */}
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-end">
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                Empresa 1 (Lado A)
              </label>
              <SearchableCompanySelect
                companies={companies}
                value={compA?.id || ""}
                onChange={setCompAId}
                excludeId={compB?.id}
                ariaLabel="Selecionar Empresa 1 (Lado A)"
                accentClass="border-2 border-blue-600 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/30"
              />
            </div>

            <button
              type="button"
              onClick={handleSwap}
              title="Inverter empresas A e B"
              aria-label="Inverter empresas A e B"
              className="h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer self-center md:self-end"
            >
              <ArrowLeftRight className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span className="md:hidden">Inverter</span>
            </button>

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                Empresa 2 (Lado B)
              </label>
              <SearchableCompanySelect
                companies={companies}
                value={compB?.id || ""}
                onChange={setCompBId}
                excludeId={compA?.id}
                ariaLabel="Selecionar Empresa 2 (Lado B)"
                accentClass="border-2 border-indigo-600 dark:border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30"
              />
            </div>
          </div>

          {compA && compB && (
            <div className="space-y-8">
              {/* Top Side-by-Side Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[
                  { comp: compA, side: "Lado A", count: reviewsCountA, sals: salariesA, border: "border-blue-200 dark:border-blue-800", badge: "bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800", textAccent: "text-blue-700 dark:text-blue-400", btn: "bg-blue-600 hover:bg-blue-700" },
                  { comp: compB, side: "Lado B", count: reviewsCountB, sals: salariesB, border: "border-indigo-200 dark:border-indigo-800", badge: "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800", textAccent: "text-indigo-700 dark:text-indigo-400", btn: "bg-indigo-600 hover:bg-indigo-700" },
                ].map((item) => {
                  const displayScore = getCompanyDisplayScore(item.comp);
                  const researchedSpan = getResearchedSalarySpan(item.comp);
                  const totalSalaryEntries = item.sals.length + (item.comp.researchedSalaries?.length || 0);
                  return (
                  <div key={item.side} className={`p-6 sm:p-7 rounded-2xl bg-white dark:bg-slate-900 border-2 ${item.border} shadow-xs space-y-5`}>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <span className={`px-2.5 py-1 rounded-md border font-bold text-xs ${item.badge}`}>
                          {item.side} · {item.comp.segment}
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 mt-2">
                          {item.comp.name}
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-400 flex items-center gap-1.5 mt-1 font-medium">
                          <MapPin className="w-4 h-4 text-slate-400" />
                          {item.comp.cityName}, {item.comp.state}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border font-black text-xl tabular-nums ${
                            displayScore.sourceType === "external"
                              ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200"
                              : displayScore.sourceType === "none"
                              ? "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                              : "bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200"
                          }`}
                        >
                          <Star
                            className={`w-5 h-5 ${
                              displayScore.sourceType === "external"
                                ? "fill-blue-500 text-blue-600 dark:text-blue-400"
                                : displayScore.sourceType === "none"
                                ? "text-slate-400"
                                : "fill-amber-400 text-amber-500"
                            }`}
                          />
                          <span>
                            {displayScore.score !== null ? displayScore.score.toFixed(1) : "S/N"}
                          </span>
                        </div>
                        <span className="text-xs text-slate-600 dark:text-slate-400 font-semibold block mt-1 tabular-nums">
                          {displayScore.sourceType === "internal"
                            ? `${item.count} avaliações`
                            : displayScore.sourceType === "external"
                            ? `Média externa (${displayScore.sourcesLabel})`
                            : "Sem nota pública"}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                        <span className="text-xs text-slate-600 dark:text-slate-400 font-semibold block">
                          {item.count > 0 ? "Recomendação" : "Fontes Públicas"}
                        </span>
                        <span className={`text-xl font-black tabular-nums ${item.textAccent}`}>
                          {item.count > 0
                            ? `${item.comp.recommendationPercentage}%`
                            : displayScore.sourceType === "external"
                            ? `${displayScore.count} ${displayScore.count === 1 ? "portal" : "portais"}`
                            : "MPT / CNPJ"}
                        </span>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center">
                        <span className="text-xs text-slate-600 dark:text-slate-400 font-semibold block">
                          Referências Salariais
                        </span>
                        <span className="text-lg sm:text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {totalSalaryEntries > 0
                            ? `${totalSalaryEntries} ${totalSalaryEntries === 1 ? "cargo" : "cargos"}`
                            : researchedSpan
                            ? `${researchedSpan.count} cargos`
                            : "Sem registros"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        onClick={() => onSelectCompany(item.comp.id)}
                        className={`flex-1 py-3 px-4 rounded-xl ${item.btn} text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer`}
                      >
                        <span>Ver Perfil Completo</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onOpenNewReview(item.comp.id)}
                        className="py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <PlusCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Avaliar</span>
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>

              {/* Comparative Radar Chart + Sentiment Comparison Bento */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                  <h3 className="text-lg font-black text-slate-900 dark:text-slate-100">
                    Radar Comparativo nos 6 Pilares
                  </h3>
                  <div className="h-72 w-full min-w-0">
                    <ResponsiveContainer width="100%" height={284}>
                      <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                        <PolarGrid stroke={isDark ? "#334155" : "#e2e8f0"} />
                        <PolarAngleAxis
                          dataKey="subject"
                          tick={{ fill: isDark ? "#cbd5e1" : "#334155", fontSize: 12, fontWeight: 700 }}
                        />
                        <PolarRadiusAxis
                          angle={30}
                          domain={[0, 5]}
                          tickCount={6}
                          tick={{ fill: isDark ? "#64748b" : "#94a3b8", fontSize: 10 }}
                        />
                        <Radar
                          name={compA.name}
                          dataKey="A"
                          stroke="#2563eb"
                          strokeWidth={2.5}
                          fill="#2563eb"
                          fillOpacity={0.2}
                        />
                        <Radar
                          name={compB.name}
                          dataKey="B"
                          stroke="#4f46e5"
                          strokeWidth={2.5}
                          fill="#4f46e5"
                          fillOpacity={0.18}
                        />
                        <Legend
                          wrapperStyle={{
                            fontSize: "12px",
                            fontWeight: 700,
                            color: isDark ? "#e2e8f0" : "#1e293b",
                          }}
                        />
                        <Tooltip
                          formatter={(value: number, name: string) => [`${Number(value).toFixed(1)} / 5.0`, name]}
                          contentStyle={{
                            backgroundColor: isDark ? "#0f172a" : "#ffffff",
                            borderColor: isDark ? "#334155" : "#cbd5e1",
                            borderRadius: "10px",
                            color: isDark ? "#f8fafc" : "#0f172a",
                            fontWeight: 700,
                            fontSize: "13px",
                          }}
                        />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Side-by-Side Sentiment Thermometer */}
                <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4">
                  <div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Gauge className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      <span>Termômetro de Sentimento Comparado</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Proporção de relatos positivos, neutros e críticos no texto das avaliações aprovadas.
                    </p>
                  </div>

                  <div className="space-y-5 flex-1 flex flex-col justify-center">
                    {[
                      { comp: compA, sent: sentimentA, accent: "text-blue-700 dark:text-blue-400" },
                      { comp: compB, sent: sentimentB, accent: "text-indigo-700 dark:text-indigo-400" },
                    ].map(({ comp, sent, accent }) => (
                      <div key={comp.id} className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-extrabold text-sm ${accent}`}>{comp.name}</span>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400 tabular-nums">
                            {sent.totalAnalyzed} {sent.totalAnalyzed === 1 ? "relato" : "relatos"}
                          </span>
                        </div>
                        {sent.totalAnalyzed > 0 ? (
                          <>
                            <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-700">
                              <div className="bg-emerald-500 h-full" style={{ width: `${sent.positivePct}%` }} />
                              <div className="bg-amber-400 h-full" style={{ width: `${sent.neutralPct}%` }} />
                              <div className="bg-rose-500 h-full" style={{ width: `${sent.negativePct}%` }} />
                            </div>
                            <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                              <span className="text-emerald-700 dark:text-emerald-400">{sent.positivePct}% Positivo</span>
                              <span className="text-amber-700 dark:text-amber-400">{sent.neutralPct}% Neutro</span>
                              <span className="text-rose-700 dark:text-rose-400">{sent.negativePct}% Crítico</span>
                            </div>
                          </>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">Ainda sem relatos textuais suficientes.</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Canonical 6-Pillar Breakdown */}
              <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
                <div className="space-y-1">
                  <h3 className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
                    <BarChart3 className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                    <span>Comparativo nos 6 Pilares (Escala de 0 a 5)</span>
                  </h3>
                  {(!hasInternalPillarsA || !hasInternalPillarsB) && (
                    <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-xl px-3.5 py-2 flex items-center gap-2">
                      <Info className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" />
                      <span>
                        Subnotas nos 6 pilares dependem de relatos enviados diretamente no Empregômetro.{" "}
                        {!hasInternalPillarsA && !hasInternalPillarsB
                          ? "Ambas utilizam média consolidada de portais externos acima até receberem o primeiro relato interno."
                          : `${!hasInternalPillarsA ? compA.name : compB.name} ainda aguarda o primeiro relato interno para preencher estes 6 pilares.`}
                      </span>
                    </p>
                  )}
                </div>

                <div className="space-y-3.5">
                  {WORK_PILLARS.map((pillar) => {
                    const valA = hasInternalPillarsA ? compA.categoryRatings?.[pillar.key] || 0 : 0;
                    const valB = hasInternalPillarsB ? compB.categoryRatings?.[pillar.key] || 0 : 0;
                    const winner = getWinner(valA, valB);

                    return (
                      <div
                        key={pillar.key}
                        className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100 text-base">
                            {pillar.label}
                          </span>
                          {winner === "A" && (
                            <span className="px-2.5 py-1 rounded-md bg-blue-100 dark:bg-blue-950/70 text-blue-900 dark:text-blue-200 text-xs font-bold border border-blue-200 dark:border-blue-800 tabular-nums">
                              {compA.name} lidera (+{(valA - valB).toFixed(1)})
                            </span>
                          )}
                          {winner === "B" && (
                            <span className="px-2.5 py-1 rounded-md bg-indigo-100 dark:bg-indigo-950/70 text-indigo-900 dark:text-indigo-200 text-xs font-bold border border-indigo-200 dark:border-indigo-800 tabular-nums">
                              {compB.name} lidera (+{(valB - valA).toFixed(1)})
                            </span>
                          )}
                          {winner === "TIE" && (
                            <span className="px-2.5 py-1 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold">
                              Empate técnico
                            </span>
                          )}
                          {winner === "ONLY_A" && (
                            <span className="px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-xs font-bold border border-blue-200 dark:border-blue-800">
                              Apenas {compA.name} possui relatos
                            </span>
                          )}
                          {winner === "ONLY_B" && (
                            <span className="px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-xs font-bold border border-indigo-200 dark:border-indigo-800">
                              Apenas {compB.name} possui relatos
                            </span>
                          )}
                          {winner === "NONE" && (
                            <span className="px-2.5 py-1 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold">
                              Aguardando relatos internos
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-1">
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-sm font-semibold text-slate-700 dark:text-slate-300">
                              <span className="truncate pr-2">{compA.name}</span>
                              <span className={`tabular-nums ${winner === "A" ? "text-blue-700 dark:text-blue-400 font-black" : !hasInternalPillarsA ? "text-slate-500 dark:text-slate-400 font-medium" : ""}`}>
                                {hasInternalPillarsA ? `${valA.toFixed(1)} / 5.0` : "Sem subnotas internas"}
                              </span>
                            </div>
                            <div className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-md overflow-hidden">
                              <div
                                className={`h-full rounded-md ${winner === "A" ? "bg-blue-600" : "bg-blue-400"}`}
                                style={{ width: `${hasInternalPillarsA ? Math.min(100, (valA / 5) * 100) : 0}%` }}
                              />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex justify-between text-sm font-semibold text-slate-700 dark:text-slate-300">
                              <span className="truncate pr-2">{compB.name}</span>
                              <span className={`tabular-nums ${winner === "B" ? "text-indigo-700 dark:text-indigo-400 font-black" : !hasInternalPillarsB ? "text-slate-500 dark:text-slate-400 font-medium" : ""}`}>
                                {hasInternalPillarsB ? `${valB.toFixed(1)} / 5.0` : "Sem subnotas internas"}
                              </span>
                            </div>
                            <div className="w-full h-3 bg-slate-200 dark:bg-slate-700 rounded-md overflow-hidden">
                              <div
                                className={`h-full rounded-md ${winner === "B" ? "bg-indigo-600" : "bg-indigo-400"}`}
                                style={{ width: `${hasInternalPillarsB ? Math.min(100, (valB / 5) * 100) : 0}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Segmented Salary Comparison + Public Salary/Benefit Research */}
              <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
                <div className="space-y-1">
                  <h3 className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
                    <Banknote className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                    <span>Comparativo Salarial Segmentado &amp; Referências Públicas</span>
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Regimes distintos (CLT vs PJ) e níveis hierárquicos diferentes nunca são misturados em uma média única.
                  </p>
                </div>

                {segmentedSalaryRows.length > 0 ? (
                  <div className="space-y-3">
                    {comparableSalaryRowsCount === 0 && (
                      <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2">
                        <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          Ainda não há cargos coincidentes com o mesmo regime e senioridade nas duas empresas. Exibindo as faixas segmentadas disponíveis individualmente.
                        </span>
                      </div>
                    )}

                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 dark:bg-slate-800 text-xs uppercase font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                          <tr>
                            <th className="p-3.5">Cargo</th>
                            <th className="p-3.5">Senioridade</th>
                            <th className="p-3.5">Regime</th>
                            <th className="p-3.5">{compA.name}</th>
                            <th className="p-3.5">{compB.name}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {segmentedSalaryRows.map((row) => (
                            <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                              <td className="p-3.5 font-bold text-slate-900 dark:text-slate-100">{row.role}</td>
                              <td className="p-3.5 text-slate-700 dark:text-slate-300">{row.seniority}</td>
                              <td className="p-3.5">
                                <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold">
                                  {row.contractType}
                                </span>
                              </td>
                              <td className="p-3.5 tabular-nums font-bold text-slate-900 dark:text-slate-100">
                                {row.companyAAvg !== null
                                  ? `R$ ${row.companyAAvg.toLocaleString("pt-BR")} (${row.companyACount})`
                                  : "Sem amostra"}
                              </td>
                              <td className="p-3.5 tabular-nums font-bold text-slate-900 dark:text-slate-100">
                                {row.companyBAvg !== null
                                  ? `R$ ${row.companyBAvg.toLocaleString("pt-BR")} (${row.companyBCount})`
                                  : "Sem amostra"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  !(compA.researchedSalaries?.length || compB.researchedSalaries?.length) && (
                    <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-400 flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <span>
                        Nenhuma das duas empresas selecionadas possui registros salariais disponíveis para comparação.
                      </span>
                    </div>
                  )
                )}

                {(compA.researchedSalaries?.length || compB.researchedSalaries?.length || compA.formalBenefits?.length || compB.formalBenefits?.length) ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {[
                      { comp: compA, accent: "text-blue-800 dark:text-blue-300" },
                      { comp: compB, accent: "text-indigo-800 dark:text-indigo-300" },
                    ].map(({ comp, accent }) => (
                      <div key={comp.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                        <h4 className={`font-black text-sm ${accent}`}>
                          Faixas Pesquisadas &amp; Benefícios — {comp.name}
                        </h4>

                        {comp.researchedSalaries && comp.researchedSalaries.length > 0 ? (
                          <div className="space-y-1.5">
                            {comp.researchedSalaries.slice(0, 5).map((item, idx) => (
                              <div
                                key={`${item.role}-${idx}`}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                              >
                                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">{item.role}</span>
                                <span className="font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                                  {item.salaryMin && item.salaryMax
                                    ? `R$ ${item.salaryMin.toLocaleString("pt-BR")}–${item.salaryMax.toLocaleString("pt-BR")}`
                                    : item.monthlySalary
                                    ? `R$ ${item.monthlySalary.toLocaleString("pt-BR")}`
                                    : "A combinar"}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">Sem faixas públicas mapeadas.</p>
                        )}

                        {comp.formalBenefits && comp.formalBenefits.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {comp.formalBenefits.slice(0, 5).map((ben, idx) => (
                              <span
                                key={`${ben.name}-${idx}`}
                                className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                              >
                                {ben.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Pros & Cons Side-by-Side */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[compA, compB].map((comp, index) => (
                  <div key={`${comp.id}-${index}`} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                    <h4 className="font-black text-slate-900 dark:text-slate-100 text-lg">Destaques de {comp.name}</h4>
                    <div className="space-y-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                        Pontos Fortes:
                      </span>
                      {comp.pros.length > 0 ? (
                        comp.pros.map((p, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            <span>{p}</span>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-slate-500 dark:text-slate-400">Ainda sem destaques suficientes registrados.</p>
                      )}
                    </div>
                    <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 block">
                        Pontos a Melhorar:
                      </span>
                      {comp.cons.length > 0 ? (
                        comp.cons.map((c, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                            <span className="text-rose-600 dark:text-rose-400 font-bold shrink-0">•</span>
                            <span>{c}</span>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-slate-500 dark:text-slate-400">Ainda sem pontos de atenção suficientes registrados.</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
