import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Review, SalaryReport } from "../../types";
import { TrendingUp, Calendar, Banknote, MessageSquare } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";

interface AdminMarketTrendsWidgetProps {
  reviews: Review[];
  salaries: SalaryReport[];
}

export interface MonthlyMarketTrendPoint {
  monthKey: string;
  label: string;
  avaliacoes: number;
  salarios: number;
  acumulado: number;
}

const MONTH_ABBR_PT = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

function formatMonthLabel(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const monthIdx = Number(monthStr) - 1;
  const abbr = MONTH_ABBR_PT[monthIdx] || monthStr;
  return `${abbr}/${yearStr.slice(-2)}`;
}

function toMonthKey(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const yr = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${yr}-${mo}`;
}

export function buildMonthlyMarketSeries(
  reviews: Review[],
  salaries: SalaryReport[],
  range: "6m" | "12m" | "all"
): MonthlyMarketTrendPoint[] {
  const bucket = new Map<string, { avaliacoes: number; salarios: number }>();

  for (const rev of reviews) {
    if (rev.status === "rejected" || rev.isSimulated || rev.excludedFromMetrics) continue;
    const key = toMonthKey(rev.createdAt);
    if (!key) continue;
    const curr = bucket.get(key) || { avaliacoes: 0, salarios: 0 };
    curr.avaliacoes += 1;
    bucket.set(key, curr);
  }

  for (const sal of salaries) {
    if (sal.status === "rejected") continue;
    const key = toMonthKey(sal.createdAt);
    if (!key) continue;
    const curr = bucket.get(key) || { avaliacoes: 0, salarios: 0 };
    curr.salarios += 1;
    bucket.set(key, curr);
  }

  const keys = Array.from(bucket.keys()).sort();
  if (keys.length === 0) return [];

  // Fill continuous months between first and last recorded month (max 24 months)
  const [startY, startM] = keys[0].split("-").map(Number);
  const [endY, endM] = keys[keys.length - 1].split("-").map(Number);
  const fullSeries: MonthlyMarketTrendPoint[] = [];

  let curY = startY;
  let curM = startM;
  let running = 0;
  let guard = 0;

  while ((curY < endY || (curY === endY && curM <= endM)) && guard < 36) {
    const key = `${curY}-${String(curM).padStart(2, "0")}`;
    const entry = bucket.get(key) || { avaliacoes: 0, salarios: 0 };
    running += entry.avaliacoes + entry.salarios;
    fullSeries.push({
      monthKey: key,
      label: formatMonthLabel(key),
      avaliacoes: entry.avaliacoes,
      salarios: entry.salarios,
      acumulado: running,
    });
    curM += 1;
    if (curM > 12) {
      curM = 1;
      curY += 1;
    }
    guard += 1;
  }

  if (range === "6m") return fullSeries.slice(-6);
  if (range === "12m") return fullSeries.slice(-12);
  return fullSeries;
}

export const AdminMarketTrendsWidget: React.FC<AdminMarketTrendsWidgetProps> = ({
  reviews,
  salaries,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [range, setRange] = useState<"6m" | "12m" | "all">("12m");

  const series = useMemo(
    () => buildMonthlyMarketSeries(reviews, salaries, range),
    [reviews, salaries, range]
  );

  const summary = useMemo(() => {
    const totalReviewsInPeriod = series.reduce((acc, p) => acc + p.avaliacoes, 0);
    const totalSalariesInPeriod = series.reduce((acc, p) => acc + p.salarios, 0);
    const peakPoint = series.reduce<MonthlyMarketTrendPoint | null>(
      (best, p) =>
        !best || p.avaliacoes + p.salarios > best.avaliacoes + best.salarios ? p : best,
      null
    );
    const approvedSalValues = salaries
      .filter((s) => s.status !== "rejected" && s.monthlySalary > 0)
      .map((s) => s.monthlySalary);
    const avgSalary =
      approvedSalValues.length > 0
        ? Math.round(
            approvedSalValues.reduce((sum, v) => sum + v, 0) / approvedSalValues.length
          )
        : 0;

    return {
      totalReviewsInPeriod,
      totalSalariesInPeriod,
      peakLabel: peakPoint ? `${peakPoint.label} (${peakPoint.avaliacoes + peakPoint.salarios})` : "—",
      avgSalary,
    };
  }, [series, salaries]);

  return (
    <section
      aria-label="Tendências de Mercado — Evolução Mensal"
      className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <h2 className="font-black text-lg text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Tendências de Mercado — Evolução Mensal</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Volume mensal de novas avaliações de trabalhadores e salários cadastrados na plataforma.
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1 self-start sm:self-auto">
          {(
            [
              { id: "6m", label: "6 meses" },
              { id: "12m", label: "12 meses" },
              { id: "all", label: "Histórico completo" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                range === opt.id
                  ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/50 border border-blue-100 dark:border-blue-900/60 space-y-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 flex items-center gap-1">
            <MessageSquare className="w-3.5 h-3.5" />
            Avaliações no período
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
            {summary.totalReviewsInPeriod}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/50 border border-emerald-100 dark:border-emerald-900/60 space-y-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
            <Banknote className="w-3.5 h-3.5" />
            Salários no período
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
            {summary.totalSalariesInPeriod}
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            Pico mensal
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-slate-50 tabular-nums">{summary.peakLabel}</p>
        </div>

        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/50 border border-amber-100 dark:border-amber-900/60 space-y-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            Média salarial registrada
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-slate-50 tabular-nums">
            {summary.avgSalary > 0
              ? summary.avgSalary.toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                  maximumFractionDigits: 0,
                })
              : "—"}
          </p>
        </div>
      </div>

      {series.length === 0 ? (
        <div className="h-56 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 font-medium">
          Ainda não há avaliações ou salários datados para gerar a série mensal.
        </div>
      ) : (
        <div className="w-full h-72" data-testid="admin-market-trends-chart">
          <ResponsiveContainer width="100%" height="100%" minWidth={280} minHeight={240}>
            <ComposedChart
              data={series}
              margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? "#334155" : "#e2e8f0"} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: isDark ? "#94a3b8" : "#475569", fontWeight: 600 }}
                axisLine={{ stroke: isDark ? "#475569" : "#cbd5e1" }}
              />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                tick={{ fontSize: 12, fill: isDark ? "#94a3b8" : "#475569", fontWeight: 600 }}
                axisLine={{ stroke: isDark ? "#475569" : "#cbd5e1" }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: isDark ? "#94a3b8" : "#64748b" }}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? "#0f172a" : "#ffffff",
                  borderColor: isDark ? "#334155" : "#cbd5e1",
                  color: isDark ? "#f8fafc" : "#0f172a",
                  borderRadius: "12px",
                  boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.08)",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px", color: isDark ? "#cbd5e1" : "#334155" }} />
              <Bar
                yAxisId="left"
                dataKey="avaliacoes"
                name="Avaliações"
                fill={isDark ? "#3b82f6" : "#2563eb"}
                radius={[6, 6, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                yAxisId="left"
                dataKey="salarios"
                name="Salários"
                fill={isDark ? "#10b981" : "#059669"}
                radius={[6, 6, 0, 0]}
                maxBarSize={32}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="acumulado"
                name="Acumulado Total"
                stroke={isDark ? "#fbbf24" : "#d97706"}
                strokeWidth={2.5}
                dot={{ r: 3, fill: isDark ? "#fbbf24" : "#d97706" }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};
