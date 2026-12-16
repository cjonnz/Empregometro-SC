import React, { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { ThermometerSun, SmilePlus, Meh, Frown } from "lucide-react";
import {
  CompanySentimentSummary,
  SentimentPolarity,
} from "../lib/sentimentAnalysis";
import { useTheme } from "../context/ThemeContext";

interface SentimentThermometerProps {
  companyName: string;
  summary: CompanySentimentSummary;
  activePolarity?: SentimentPolarity | null;
  onSelectPolarity?: (polarity: SentimentPolarity | null) => void;
  onSelectKeyword?: (keyword: string) => void;
}

const DOMINANT_CONFIG: Record<
  SentimentPolarity,
  { label: string; textClass: string; badgeClass: string }
> = {
  positive: {
    label: "Predomínio Positivo",
    textClass: "text-emerald-700 dark:text-emerald-400",
    badgeClass: "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300",
  },
  neutral: {
    label: "Equilíbrio / Neutro",
    textClass: "text-amber-700 dark:text-amber-400",
    badgeClass: "bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300",
  },
  negative: {
    label: "Predomínio Negativo",
    textClass: "text-rose-700 dark:text-rose-400",
    badgeClass: "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300",
  },
};

export const SentimentThermometer: React.FC<SentimentThermometerProps> = ({
  companyName,
  summary,
  activePolarity = null,
  onSelectPolarity,
  onSelectKeyword,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const chartData = useMemo(
    () => [
      {
        key: "positive" as SentimentPolarity,
        name: "Positivo",
        pct: summary.positivePct,
        count: summary.positiveCount,
        color: "#059669",
      },
      {
        key: "neutral" as SentimentPolarity,
        name: "Neutro",
        pct: summary.neutralPct,
        count: summary.neutralCount,
        color: "#D97706",
      },
      {
        key: "negative" as SentimentPolarity,
        name: "Negativo",
        pct: summary.negativePct,
        count: summary.negativeCount,
        color: "#E11D48",
      },
    ],
    [summary]
  );

  const dominantCfg = DOMINANT_CONFIG[summary.dominantSentiment];

  return (
    <section
      aria-label={`Termômetro de Sentimento de ${companyName}`}
      className="p-6 sm:p-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ThermometerSun className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-50">
              Termômetro de Sentimento
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Processamento linguístico automático sobre títulos, prós, contras e relatos livres (
            <span className="font-bold tabular-nums">{summary.totalAnalyzed}</span>{" "}
            {summary.totalAnalyzed === 1 ? "avaliação" : "avaliações"}).
          </p>
        </div>

        {summary.totalAnalyzed > 0 && (
          <div className="flex items-center gap-3 self-start sm:self-auto shrink-0">
            <span
              className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold whitespace-nowrap ${dominantCfg.badgeClass}`}
            >
              {dominantCfg.label}
            </span>
            <div className="text-right tabular-nums">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                Saldo Textual
              </span>
              <span className={`text-base font-black ${dominantCfg.textClass}`}>
                {summary.polarityIndex > 0 ? `+${summary.polarityIndex}` : summary.polarityIndex}
              </span>
            </div>
          </div>
        )}
      </div>

      {summary.totalAnalyzed === 0 ? (
        <div className="py-8 px-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-center text-sm text-slate-600 dark:text-slate-300">
          Ainda não há avaliações textuais publicadas para gerar o Termômetro de Sentimento desta empresa.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left 7 cols: Recharts Visual Bar Chart */}
          <div className="lg:col-span-7 space-y-4">
            <div className="h-52 w-full min-w-0">
              <ResponsiveContainer width="100%" height={204}>
                <BarChart
                  data={chartData}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#334155" : "#e2e8f0"} horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: isDark ? "#94a3b8" : "#64748b", fontSize: 11, fontWeight: 600 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={72}
                    tick={{ fill: isDark ? "#f1f5f9" : "#0f172a", fontSize: 12, fontWeight: 800 }}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? "#1e293b" : "#f8fafc" }}
                    formatter={(value: unknown, _name: unknown, item: any) => [
                      `${Number(value ?? 0)}% (${item?.payload?.count ?? 0} relatos)`,
                      "Predominância",
                    ]}
                    contentStyle={{
                      backgroundColor: isDark ? "#0f172a" : "#ffffff",
                      borderColor: isDark ? "#334155" : "#cbd5e1",
                      borderRadius: "10px",
                      color: isDark ? "#f8fafc" : "#0f172a",
                      fontWeight: 700,
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="pct" radius={[0, 8, 8, 0]} barSize={26}>
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={entry.color}
                        fillOpacity={
                          activePolarity && activePolarity !== entry.key ? 0.35 : 0.92
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Unified Thermometer Proportion Gauge */}
            <div className="space-y-1.5">
              <div
                className="w-full h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex"
                aria-label="Barra proporcional do termômetro de sentimento"
              >
                {summary.positivePct > 0 && (
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${summary.positivePct}%` }}
                  />
                )}
                {summary.neutralPct > 0 && (
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${summary.neutralPct}%` }}
                  />
                )}
                {summary.negativePct > 0 && (
                  <div
                    className="h-full bg-rose-600 transition-all duration-300"
                    style={{ width: `${summary.negativePct}%` }}
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Positivo: {summary.positivePct}%</span>
                <span>Neutro: {summary.neutralPct}%</span>
                <span>Negativo: {summary.negativePct}%</span>
              </div>
            </div>
          </div>

          {/* Right 5 cols: Interactive Polarity Filters & Extracted Text Signals */}
          <div className="lg:col-span-5 space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {chartData.map((item) => {
                const isActive = activePolarity === item.key;
                const Icon =
                  item.key === "positive"
                    ? SmilePlus
                    : item.key === "neutral"
                    ? Meh
                    : Frown;
                const activeStyles =
                  item.key === "positive"
                    ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-300 dark:ring-emerald-700"
                    : item.key === "neutral"
                    ? "border-amber-500 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 ring-1 ring-amber-300 dark:ring-amber-700"
                    : "border-rose-500 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 ring-1 ring-rose-300 dark:ring-rose-700";
                const iconColor =
                  item.key === "positive"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : item.key === "neutral"
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-rose-600 dark:text-rose-400";

                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() =>
                      onSelectPolarity?.(isActive ? null : item.key)
                    }
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isActive
                        ? activeStyles
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
                      <span className="text-base font-black tabular-nums">
                        {item.pct}%
                      </span>
                    </div>
                    <span className="text-xs font-extrabold block mt-1.5">
                      {item.name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                      {item.count} {item.count === 1 ? "relato" : "relatos"}
                    </span>
                  </button>
                );
              })}
            </div>

            {(summary.topPositiveTerms.length > 0 || summary.topNegativeTerms.length > 0) && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                {summary.topPositiveTerms.length > 0 && (
                  <div className="space-y-1">
                    <span className="font-bold text-emerald-800 dark:text-emerald-300 block">
                      Expressões positivas detectadas:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {summary.topPositiveTerms.map((t) => (
                        <button
                          key={t.term}
                          type="button"
                          onClick={() => onSelectKeyword?.(t.term)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-semibold cursor-pointer tabular-nums whitespace-nowrap"
                        >
                          {t.term} ({t.count})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {summary.topNegativeTerms.length > 0 && (
                  <div className="space-y-1">
                    <span className="font-bold text-rose-800 dark:text-rose-300 block">
                      Expressões críticas detectadas:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {summary.topNegativeTerms.map((t) => (
                        <button
                          key={t.term}
                          type="button"
                          onClick={() => onSelectKeyword?.(t.term)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 font-semibold cursor-pointer tabular-nums whitespace-nowrap"
                        >
                          {t.term} ({t.count})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
