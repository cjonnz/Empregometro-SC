import type { BrazilRegion } from "../../types";

export type MapColorMode = "density" | "rating" | "regions";
export type RatingTierId = "none" | "critical" | "mixed" | "good" | "excellent";
export type DensityTierId = "none" | "one" | "two" | "mid" | "high";
export type MapThemeMode = "light" | "dark";

export const REGION_MAP_PALETTE: Record<
  BrazilRegion,
  {
    label: string;
    fill: string;
    hoverFill: string;
    selectedFill: string;
    darkFill: string;
    darkHoverFill: string;
    darkSelectedFill: string;
    swatch: string;
    badgeClass: string;
  }
> = {
  Norte: {
    label: "Norte",
    fill: "#5EEAD4",
    hoverFill: "#2DD4BF",
    selectedFill: "#0D9488",
    darkFill: "#0F766E",
    darkHoverFill: "#0D9488",
    darkSelectedFill: "#14B8A6",
    swatch: "#0D9488",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800",
  },
  Nordeste: {
    label: "Nordeste",
    fill: "#FCD34D",
    hoverFill: "#FBBF24",
    selectedFill: "#D97706",
    darkFill: "#B45309",
    darkHoverFill: "#D97706",
    darkSelectedFill: "#F59E0B",
    swatch: "#D97706",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
  },
  "Centro-Oeste": {
    label: "Centro-Oeste",
    fill: "#C4B5FD",
    hoverFill: "#A78BFA",
    selectedFill: "#7C3AED",
    darkFill: "#6D28D9",
    darkHoverFill: "#7C3AED",
    darkSelectedFill: "#8B5CF6",
    swatch: "#7C3AED",
    badgeClass: "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-800",
  },
  Sudeste: {
    label: "Sudeste",
    fill: "#93C5FD",
    hoverFill: "#60A5FA",
    selectedFill: "#2563EB",
    darkFill: "#1D4ED8",
    darkHoverFill: "#2563EB",
    darkSelectedFill: "#3B82F6",
    swatch: "#2563EB",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800",
  },
  Sul: {
    label: "Sul",
    fill: "#7DD3FC",
    hoverFill: "#38BDF8",
    selectedFill: "#0284C7",
    darkFill: "#0369A1",
    darkHoverFill: "#0284C7",
    darkSelectedFill: "#0EA5E9",
    swatch: "#0284C7",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800",
  },
};

// Paleta divergente segura para daltonismo (Coral/Amber -> Sky/Royal Indigo)
export const RATING_TIERS: Array<{
  id: RatingTierId;
  label: string;
  shortLabel: string;
  fill: string;
  hoverFill: string;
  darkFill: string;
  darkHoverFill: string;
}> = [
  {
    id: "none",
    label: "Sem notas",
    shortLabel: "Sem dados",
    fill: "#E2E8F0",
    hoverFill: "#CBD5E1",
    darkFill: "#1E293B",
    darkHoverFill: "#334155",
  },
  {
    id: "critical",
    label: "< 2,6 Crítica",
    shortLabel: "< 2,6",
    fill: "#FB7185",
    hoverFill: "#F43F5E",
    darkFill: "#BE123C",
    darkHoverFill: "#E11D48",
  },
  {
    id: "mixed",
    label: "2,6–3,5 Mista",
    shortLabel: "2,6–3,5",
    fill: "#FBBF24",
    hoverFill: "#F59E0B",
    darkFill: "#B45309",
    darkHoverFill: "#D97706",
  },
  {
    id: "good",
    label: "3,6–4,1 Boa",
    shortLabel: "3,6–4,1",
    fill: "#38BDF8",
    hoverFill: "#0EA5E9",
    darkFill: "#0284C7",
    darkHoverFill: "#0EA5E9",
  },
  {
    id: "excellent",
    label: "4,2+ Excelente",
    shortLabel: "4,2+",
    fill: "#1D4ED8",
    hoverFill: "#1E3A8A",
    darkFill: "#2563EB",
    darkHoverFill: "#60A5FA",
  },
];

// Escala sequencial com saltos perceptuais nítidos entre tiers
export const DENSITY_TIERS: Array<{
  id: DensityTierId;
  label: string;
  fill: string;
  hoverFill: string;
  darkFill: string;
  darkHoverFill: string;
}> = [
  {
    id: "none",
    label: "0 emp.",
    fill: "#E2E8F0",
    hoverFill: "#CBD5E1",
    darkFill: "#1E293B",
    darkHoverFill: "#334155",
  },
  {
    id: "one",
    label: "1 emp.",
    fill: "#BAE6FD",
    hoverFill: "#7DD3FC",
    darkFill: "#0C4A6E",
    darkHoverFill: "#075985",
  },
  {
    id: "two",
    label: "2–4 emp.",
    fill: "#38BDF8",
    hoverFill: "#0EA5E9",
    darkFill: "#0369A1",
    darkHoverFill: "#0284C7",
  },
  {
    id: "mid",
    label: "5–14 emp.",
    fill: "#0284C7",
    hoverFill: "#0369A1",
    darkFill: "#0EA5E9",
    darkHoverFill: "#38BDF8",
  },
  {
    id: "high",
    label: "15+ emp.",
    fill: "#1E3A8A",
    hoverFill: "#172554",
    darkFill: "#38BDF8",
    darkHoverFill: "#7DD3FC",
  },
];

export const PROPORTIONAL_BENCHMARKS = [
  { count: 1, label: "1", diameterPx: 8 },
  { count: 5, label: "5", diameterPx: 14 },
  { count: 15, label: "15+", diameterPx: 21 },
] as const;

export function getRatingTierId(companiesCount: number, avgRating: number): RatingTierId {
  if (companiesCount <= 0 || avgRating <= 0) return "none";
  if (avgRating < 2.6) return "critical";
  if (avgRating < 3.6) return "mixed";
  if (avgRating < 4.2) return "good";
  return "excellent";
}

export function getDensityTierId(companiesCount: number): DensityTierId {
  if (companiesCount <= 0) return "none";
  if (companiesCount === 1) return "one";
  if (companiesCount <= 4) return "two";
  if (companiesCount <= 14) return "mid";
  return "high";
}

// Polos em cores quentes / esmeralda de alto contraste para destacar sobre o mapa azul
export function getMarkerDotColor(
  companiesCount: number,
  avgRating: number,
  theme: MapThemeMode = "light"
): string {
  if (companiesCount <= 0) return theme === "dark" ? "#94A3B8" : "#64748B";
  if (avgRating <= 0) return theme === "dark" ? "#FBBF24" : "#D97706";
  if (avgRating < 2.6) return theme === "dark" ? "#FB7185" : "#E11D48";
  if (avgRating < 3.6) return theme === "dark" ? "#FBBF24" : "#D97706";
  if (avgRating < 4.2) return theme === "dark" ? "#34D399" : "#059669";
  return theme === "dark" ? "#2DD4BF" : "#0F766E";
}

export function getRatingChipColor(rating: number): string {
  if (rating >= 4.0) return "text-blue-700 dark:text-sky-400";
  if (rating >= 2.8) return "text-amber-700 dark:text-amber-400";
  return "text-rose-700 dark:text-rose-400";
}

export function getMiniBarColor(score: number): string {
  if (score >= 4.0) return "bg-blue-600 dark:bg-sky-500";
  if (score >= 2.8) return "bg-amber-500";
  return "bg-rose-500";
}

export function computeProportionalBubbleRadius(totalCount: number): number {
  const safe = Math.max(1, totalCount);
  return Math.min(20, Number((4.5 + Math.sqrt(safe) * 2.8).toFixed(2)));
}
