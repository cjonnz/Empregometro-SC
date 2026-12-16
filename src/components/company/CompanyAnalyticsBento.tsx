import React from "react";
import { Company, Review } from "../../types";
import { type ReviewDimensionKey } from "../ReviewCard";
import { WORK_PILLARS, getCompanyDisplayScore } from "../../lib/companyMetrics";
import { useTheme } from "../../context/ThemeContext";
import {
  Compass,
  GitCompareArrows,
  FilterX,
  BarChart2,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";

export interface SentimentTone {
  label: string;
  pillarLabel: string;
  text: string;
  badge: string;
  bar: string;
  hex: string;
}

export function getSentimentTone(rating: number): SentimentTone {
  if (rating >= 4.0) {
    return {
      label: "Bem avaliada",
      pillarLabel: "Forte",
      text: "text-emerald-700 dark:text-emerald-400",
      badge:
        "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300",
      bar: "bg-emerald-500",
      hex: "#059669",
    };
  }
  if (rating >= 2.8) {
    return {
      label: "Avaliação mista",
      pillarLabel: "Regular",
      text: "text-amber-700 dark:text-amber-400",
      badge:
        "bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300",
      bar: "bg-amber-500",
      hex: "#d97706",
    };
  }
  return {
    label: "Atenção crítica",
    pillarLabel: "Crítico",
    text: "text-rose-700 dark:text-rose-400",
    badge:
      "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300",
    bar: "bg-rose-500",
    hex: "#e11d48",
  };
}

interface PillarItem {
  key: ReviewDimensionKey;
  title: string;
  score: number;
  compareScore: number | null;
  icon: React.ComponentType<{ className?: string }>;
}

interface RadarDatum {
  subject: string;
  score: number;
  compareScore?: number;
  fullMark: number;
}

interface RatingDistRow {
  starValue: number;
  label: string;
  count: number;
  percentage: number;
  barColor: string;
  labelColor: string;
}

interface BreakdownRow {
  label: string;
  count: number;
  avg: number;
}

interface CompanyAnalyticsBentoProps {
  company: Company;
  comparableCompanies: Company[];
  compareCompanyId: string;
  onChangeCompareCompanyId: (id: string) => void;
  compareCompany: Company | null;
  overallTone: SentimentTone;
  pillarMetrics: {
    radarData: RadarDatum[];
    ranked: PillarItem[];
    best?: PillarItem;
    worst?: PillarItem;
  };
  dimensionFocus: ReviewDimensionKey | null;
  onToggleDimensionFocus: (key: ReviewDimensionKey) => void;
  ratingDistribution: RatingDistRow[];
  starFilter: number | null;
  onToggleStarFilter: (stars: number | null) => void;
  workforceStats: {
    currentPct: number;
    formerPct: number;
    currentCount: number;
    formerCount: number;
    topContract: string;
    topShift: string;
  };
  analyticsPanelMode: "evolution" | "department" | "shift";
  onChangeAnalyticsPanelMode: (mode: "evolution" | "department" | "shift") => void;
  historyInfo: {
    data: Array<{ year: string | number; rating: number; sampleCount: number }>;
    delta: number | null;
  };
  displayScore: ReturnType<typeof getCompanyDisplayScore>;
  availableYears: string[];
  publicReviews: Review[];
  yearFilter: string;
  onToggleYearFilter: (yr: string) => void;
  departmentBreakdown: BreakdownRow[];
  departmentFilter: string;
  onChangeDepartmentFilter: (dept: string) => void;
  shiftBreakdown: BreakdownRow[];
  shiftFilter: string;
  onChangeShiftFilter: (shift: string) => void;
}

export const CompanyAnalyticsBento: React.FC<CompanyAnalyticsBentoProps> = ({
  company,
  comparableCompanies,
  compareCompanyId,
  onChangeCompareCompanyId,
  compareCompany,
  overallTone,
  pillarMetrics,
  dimensionFocus,
  onToggleDimensionFocus,
  ratingDistribution,
  starFilter,
  onToggleStarFilter,
  workforceStats,
  analyticsPanelMode,
  onChangeAnalyticsPanelMode,
  historyInfo,
  displayScore,
  availableYears,
  publicReviews,
  yearFilter,
  onToggleYearFilter,
  departmentBreakdown,
  departmentFilter,
  onChangeDepartmentFilter,
  shiftBreakdown,
  shiftFilter,
  onChangeShiftFilter,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    borderColor: isDark ? "#334155" : "#cbd5e1",
    borderRadius: "10px",
    color: isDark ? "#f8fafc" : "#0f172a",
    fontWeight: 700,
    fontSize: "13px",
  };

  return (
    <>
      {/* Bento Row 1: 6-Pillar Radar + Inline Comparison + Clickable Dimension Bars */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Compass className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Raio-X das {WORK_PILLARS.length} Dimensões de Trabalho</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Clique em uma dimensão para priorizar e destacar essa nota nos relatos abaixo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {comparableCompanies.length > 0 && (
              <div className="flex items-center gap-2">
                <GitCompareArrows className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <select
                  aria-label="Comparar no gráfico com outra empresa"
                  value={compareCompanyId}
                  onChange={(e) => onChangeCompareCompanyId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer max-w-[230px]"
                >
                  <option value="">Comparar no gráfico com...</option>
                  {comparableCompanies.map((c) => {
                    const cds = getCompanyDisplayScore(c);
                    return (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.cityName} - {c.state} ·{" "}
                        {cds.score !== null ? cds.score.toFixed(1) : "S/N"})
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {pillarMetrics.best && pillarMetrics.worst && (
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                <span className="text-emerald-700 dark:text-emerald-400">
                  Maior: {pillarMetrics.best.title} ({pillarMetrics.best.score.toFixed(1)})
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className={getSentimentTone(pillarMetrics.worst.score).text}>
                  Menor: {pillarMetrics.worst.title} ({pillarMetrics.worst.score.toFixed(1)})
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 h-68 w-full min-w-0">
            <ResponsiveContainer width="100%" height={270}>
              <RadarChart cx="50%" cy="50%" outerRadius="70%" data={pillarMetrics.radarData}>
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
                  name={company.name}
                  dataKey="score"
                  stroke={overallTone.hex}
                  strokeWidth={2.5}
                  fill={overallTone.hex}
                  fillOpacity={isDark ? 0.28 : 0.2}
                />
                {compareCompany && (
                  <Radar
                    name={compareCompany.name}
                    dataKey="compareScore"
                    stroke={isDark ? "#818cf8" : "#4f46e5"}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    fill={isDark ? "#818cf8" : "#4f46e5"}
                    fillOpacity={0.12}
                  />
                )}
                {compareCompany && (
                  <Legend
                    wrapperStyle={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: isDark ? "#cbd5e1" : "#334155",
                    }}
                  />
                )}
                <Tooltip
                  formatter={(value: number, name: string) => [
                    `${Number(value).toFixed(1)} / 5.0`,
                    name,
                  ]}
                  contentStyle={tooltipStyle}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-7 divide-y divide-slate-100 dark:divide-slate-800">
            {pillarMetrics.ranked.map((cat) => {
              const tone = getSentimentTone(cat.score);
              const pct = Math.min(100, Math.max(0, (cat.score / 5) * 100));
              const isFocused = dimensionFocus === cat.key;
              const delta =
                cat.compareScore !== null
                  ? Number((cat.score - cat.compareScore).toFixed(1))
                  : null;

              return (
                <button
                  key={cat.key}
                  type="button"
                  aria-pressed={isFocused}
                  onClick={() => onToggleDimensionFocus(cat.key)}
                  className={`w-full py-2.5 px-2.5 -mx-2.5 rounded-xl flex items-center gap-3 sm:gap-4 text-left transition-colors cursor-pointer ${
                    isFocused
                      ? "bg-blue-50 dark:bg-blue-950/60 ring-1 ring-blue-300 dark:ring-blue-700"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <div className="flex items-center gap-2.5 w-32 sm:w-36 shrink-0">
                    <cat.icon
                      className={`w-4 h-4 shrink-0 ${
                        isFocused
                          ? "text-blue-600 dark:text-blue-400"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    />
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                      {cat.title}
                    </span>
                  </div>

                  <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
                      style={{ width: `${pct}%` }}
                    />
                    {cat.compareScore !== null && (
                      <div
                        title={`${compareCompany?.name}: ${cat.compareScore.toFixed(1)}`}
                        className="absolute top-0 bottom-0 w-1 bg-indigo-600 dark:bg-indigo-400"
                        style={{
                          left: `${Math.min(98, Math.max(0, (cat.compareScore / 5) * 100))}%`,
                        }}
                      />
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    {delta !== null && (
                      <span
                        className={`text-xs font-extrabold ${
                          delta >= 0
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-rose-700 dark:text-rose-400"
                        }`}
                      >
                        {delta > 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                      </span>
                    )}
                    <span className={`hidden sm:inline text-xs font-bold w-14 text-right ${tone.text}`}>
                      {tone.pillarLabel}
                    </span>
                    <span className="text-sm font-black text-slate-900 dark:text-slate-50 w-12 text-right">
                      {cat.score.toFixed(1)}{" "}
                      <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">/5</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bento Row 2: Star Distribution + Switchable Temporal / Sector / Shift Analytics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left (6 cols): Clickable Star Distribution + Workforce Mix */}
        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-slate-50">
                  Distribuição de Estrelas
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Clique em uma faixa para filtrar os depoimentos abaixo
                </p>
              </div>

              {starFilter !== null && (
                <button
                  type="button"
                  onClick={() => onToggleStarFilter(null)}
                  className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FilterX className="w-3.5 h-3.5" />
                  <span>Limpar ({starFilter}★)</span>
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {ratingDistribution.map((dist) => {
                const isSelected = starFilter === dist.starValue;
                return (
                  <button
                    key={dist.starValue}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      onToggleStarFilter(starFilter === dist.starValue ? null : dist.starValue)
                    }
                    className={`w-full flex items-center gap-3 px-2.5 py-1.5 rounded-xl text-sm tabular-nums transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-blue-50 dark:bg-blue-950/60 ring-1 ring-blue-300 dark:ring-blue-700"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    <span className={`w-10 font-extrabold text-left shrink-0 ${dist.labelColor}`}>
                      {dist.label}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${dist.barColor}`}
                        style={{ width: `${dist.percentage}%` }}
                      />
                    </div>
                    <span className="w-11 text-right font-extrabold text-slate-800 dark:text-slate-100">
                      {dist.percentage}%
                    </span>
                    <span className="w-10 text-right text-xs font-semibold text-slate-500 dark:text-slate-400">
                      ({dist.count})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Workforce Mix */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 flex-wrap gap-1">
              <span>Perfil dos Relatos</span>
              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                {workforceStats.topContract} · {workforceStats.topShift}
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
              <div
                className="h-full bg-blue-600"
                style={{ width: `${workforceStats.currentPct}%` }}
              />
              <div
                className="h-full bg-slate-400 dark:bg-slate-500"
                style={{ width: `${workforceStats.formerPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                Atuais: {workforceStats.currentPct}% ({workforceStats.currentCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 dark:bg-slate-500 inline-block" />
                Ex-funcionários: {workforceStats.formerPct}% ({workforceStats.formerCount})
              </span>
            </div>
          </div>
        </div>

        {/* Right (6 cols): Switchable Análise Temporal & Operacional */}
        <div className="lg:col-span-6 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-black text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>Análise Temporal &amp; Operacional</span>
              </h3>

              {analyticsPanelMode === "evolution" && historyInfo.delta !== null && (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-1 rounded-lg border tabular-nums shrink-0 ${
                    historyInfo.delta >= 0
                      ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {historyInfo.delta >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {historyInfo.delta > 0
                      ? `+${historyInfo.delta.toFixed(1)}`
                      : historyInfo.delta.toFixed(1)}{" "}
                    vs anterior
                  </span>
                </span>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Modo de análise temporal e operacional"
              className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1 text-xs font-bold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={analyticsPanelMode === "evolution"}
                onClick={() => onChangeAnalyticsPanelMode("evolution")}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                  analyticsPanelMode === "evolution"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Evolução Anual
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={analyticsPanelMode === "department"}
                onClick={() => onChangeAnalyticsPanelMode("department")}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap tabular-nums ${
                  analyticsPanelMode === "department"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Por Setor ({departmentBreakdown.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={analyticsPanelMode === "shift"}
                onClick={() => onChangeAnalyticsPanelMode("shift")}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors whitespace-nowrap tabular-nums ${
                  analyticsPanelMode === "shift"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Por Turno ({shiftBreakdown.length})
              </button>
            </div>
          </div>

          {analyticsPanelMode === "evolution" && (
            <>
              {historyInfo.data.length >= 2 ? (
                <div className="h-44 w-full min-w-0">
                  <ResponsiveContainer width="100%" height={176}>
                    <AreaChart
                      data={historyInfo.data}
                      margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id={`ratingFill-${company.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={overallTone.hex} stopOpacity={0.28} />
                          <stop offset="95%" stopColor={overallTone.hex} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke={isDark ? "#1e293b" : "#f1f5f9"}
                      />
                      <XAxis
                        dataKey="year"
                        stroke={isDark ? "#94a3b8" : "#64748b"}
                        fontSize={12}
                        fontWeight={700}
                      />
                      <YAxis
                        domain={[0, 5]}
                        stroke={isDark ? "#94a3b8" : "#64748b"}
                        fontSize={12}
                        fontWeight={700}
                      />
                      <Tooltip
                        formatter={(value: number, _name, item: any) => {
                          const n = item?.payload?.sampleCount;
                          return [
                            `${Number(value).toFixed(1)} / 5.0${n ? ` (n=${n})` : ""}`,
                            "Nota média",
                          ];
                        }}
                        contentStyle={tooltipStyle}
                      />
                      <Area
                        type="monotone"
                        dataKey="rating"
                        stroke={overallTone.hex}
                        strokeWidth={3}
                        fill={`url(#ratingFill-${company.id})`}
                        dot={{
                          fill: overallTone.hex,
                          r: 4,
                          strokeWidth: 2,
                          stroke: isDark ? "#0f172a" : "#ffffff",
                        }}
                        activeDot={{ r: 6 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex-1 flex flex-col justify-center items-center text-center py-6 px-4 rounded-xl bg-slate-50/70 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 space-y-1.5">
                  <span className={`text-3xl font-black tabular-nums ${overallTone.text}`}>
                    {displayScore.score !== null ? displayScore.score.toFixed(1) : "S/N"} / 5.0
                  </span>
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Registro consolidado em {historyInfo.data[0]?.year || new Date().getFullYear()}
                  </span>
                </div>
              )}

              {availableYears.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-bold text-slate-500 dark:text-slate-400 mr-1">
                    Filtrar ano:
                  </span>
                  {availableYears.map((yr) => {
                    const yrCount = publicReviews.filter(
                      (r) => String(r.experienceYear) === yr
                    ).length;
                    const active = yearFilter === yr;
                    return (
                      <button
                        key={yr}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleYearFilter(yr)}
                        className={`px-2.5 py-1 rounded-lg border font-bold tabular-nums cursor-pointer transition-colors ${
                          active
                            ? "bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                        }`}
                      >
                        {yr} (n={yrCount})
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {analyticsPanelMode === "department" && (
            <div className="flex-1 flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Clique em um setor para filtrar os relatos abaixo
                </span>
                {departmentFilter && (
                  <button
                    type="button"
                    onClick={() => onChangeDepartmentFilter("")}
                    className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Limpar setor
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {departmentBreakdown.slice(0, 6).map((item) => {
                  const tone = getSentimentTone(item.avg);
                  const isActive = departmentFilter === item.label;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() =>
                        onChangeDepartmentFilter(isActive ? "" : item.label)
                      }
                      className={`w-full px-3 py-2 rounded-xl flex items-center gap-3 text-xs tabular-nums transition-colors cursor-pointer ${
                        isActive
                          ? "bg-blue-50 dark:bg-blue-950/60 ring-1 ring-blue-300 dark:ring-blue-700"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <span className="w-36 sm:w-40 text-left font-bold text-slate-800 dark:text-slate-100 truncate shrink-0">
                        {item.label}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${tone.bar}`}
                          style={{ width: `${Math.min(100, (item.avg / 5) * 100)}%` }}
                        />
                      </div>
                      <span className={`font-black w-10 text-right ${tone.text}`}>
                        {item.avg.toFixed(1)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 font-semibold w-10 text-right">
                        n={item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {analyticsPanelMode === "shift" && (
            <div className="flex-1 flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Clique em um turno para filtrar os relatos abaixo
                </span>
                {shiftFilter && (
                  <button
                    type="button"
                    onClick={() => onChangeShiftFilter("")}
                    className="font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Limpar turno
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {shiftBreakdown.map((item) => {
                  const tone = getSentimentTone(item.avg);
                  const isActive = shiftFilter === item.label;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => onChangeShiftFilter(isActive ? "" : item.label)}
                      className={`w-full px-3 py-2 rounded-xl flex items-center gap-3 text-xs tabular-nums transition-colors cursor-pointer ${
                        isActive
                          ? "bg-indigo-50 dark:bg-indigo-950/60 ring-1 ring-indigo-300 dark:ring-indigo-700"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <span className="w-36 sm:w-40 text-left font-bold text-slate-800 dark:text-slate-100 truncate shrink-0">
                        {item.label}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${tone.bar}`}
                          style={{ width: `${Math.min(100, (item.avg / 5) * 100)}%` }}
                        />
                      </div>
                      <span className={`font-black w-10 text-right ${tone.text}`}>
                        {item.avg.toFixed(1)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 font-semibold w-10 text-right">
                        n={item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
};
