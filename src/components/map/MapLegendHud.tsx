import React from "react";
import type { BrazilRegion, UFState } from "../../types";
import { BRAZIL_REGIONS } from "../../data/brazilLocations";
import {
  DENSITY_TIERS,
  PROPORTIONAL_BENCHMARKS,
  RATING_TIERS,
  REGION_MAP_PALETTE,
  type DensityTierId,
  type MapColorMode,
  type MapThemeMode,
  type RatingTierId,
} from "./mapPalettes";

interface MapLegendHudProps {
  mapMode: MapColorMode;
  theme: MapThemeMode;
  hasStateSelected: boolean;
  selectedUf: UFState | null;
  selectedStateName?: string;
  pinnedRegion: BrazilRegion | null;
  onTogglePinnedRegion: (region: BrazilRegion) => void;
  onHoverRegion: (region: BrazilRegion | null) => void;
  pinnedRatingTier: RatingTierId | null;
  onTogglePinnedRatingTier: (tier: RatingTierId) => void;
  onHoverRatingTier: (tier: RatingTierId | null) => void;
  pinnedDensityTier: DensityTierId | null;
  onTogglePinnedDensityTier: (tier: DensityTierId) => void;
  onHoverDensityTier: (tier: DensityTierId | null) => void;
  onClearPinned: () => void;
  onResetToBrazil: () => void;
}

export const MapLegendHud: React.FC<MapLegendHudProps> = ({
  mapMode,
  theme,
  hasStateSelected,
  selectedUf,
  selectedStateName,
  pinnedRegion,
  onTogglePinnedRegion,
  onHoverRegion,
  pinnedRatingTier,
  onTogglePinnedRatingTier,
  onHoverRatingTier,
  pinnedDensityTier,
  onTogglePinnedDensityTier,
  onHoverDensityTier,
  onClearPinned,
  onResetToBrazil,
}) => {
  const isDark = theme === "dark";

  return (
    <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95 flex flex-wrap items-center justify-between gap-2.5 text-xs">
      {mapMode === "rating" ? (
        <>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Legenda interativa de nota média"
          >
            <span className="font-display font-bold text-slate-900 dark:text-slate-100 mr-1">
              {hasStateSelected ? `Municípios (${selectedUf}) · Nota:` : "Nota Média:"}
            </span>
            {RATING_TIERS.map((tier) => {
              const isPinned = pinnedRatingTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => onTogglePinnedRatingTier(tier.id)}
                  onMouseEnter={() => onHoverRatingTier(tier.id)}
                  onMouseLeave={() => onHoverRatingTier(null)}
                  aria-pressed={isPinned}
                  className={`min-h-7 px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isPinned
                      ? "bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500"
                      : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/15 dark:border-white/20"
                    style={{ backgroundColor: isDark ? tier.darkFill : tier.fill }}
                  />
                  <span>{tier.label}</span>
                </button>
              );
            })}
          </div>
          {pinnedRatingTier ? (
            <button
              type="button"
              onClick={onClearPinned}
              className="text-xs font-bold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Limpar destaque
            </button>
          ) : hasStateSelected ? (
            <button
              type="button"
              onClick={onResetToBrazil}
              className="text-xs font-bold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Ver mapa completo do Brasil
            </button>
          ) : null}
        </>
      ) : !hasStateSelected && mapMode === "regions" ? (
        <>
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Legenda interativa das 5 regiões do Brasil"
          >
            <span className="font-display font-bold text-slate-900 dark:text-slate-100 mr-1">
              Regiões:
            </span>
            {BRAZIL_REGIONS.map((region) => {
              const palette = REGION_MAP_PALETTE[region];
              const isPinned = pinnedRegion === region;
              return (
                <button
                  key={region}
                  type="button"
                  onClick={() => onTogglePinnedRegion(region)}
                  onMouseEnter={() => onHoverRegion(region)}
                  onMouseLeave={() => onHoverRegion(null)}
                  aria-pressed={isPinned}
                  className={`min-h-8 px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isPinned
                      ? "bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500"
                      : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-xs shrink-0 border border-black/15 dark:border-white/20"
                    style={{ backgroundColor: isDark ? palette.darkFill : palette.fill }}
                  />
                  <span>{palette.label}</span>
                </button>
              );
            })}
          </div>
          {pinnedRegion ? (
            <button
              type="button"
              onClick={onClearPinned}
              className="text-xs font-bold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Mostrar todas
            </button>
          ) : (
            <span className="text-slate-500 dark:text-slate-400 font-medium hidden md:inline">
              Passe o mouse ou clique em um estado para explorar municípios
            </span>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Legenda interativa de concentração de empresas"
            >
              <span className="font-display font-bold text-slate-900 dark:text-slate-100 mr-1">
                {hasStateSelected
                  ? `Municípios de ${selectedStateName || selectedUf}:`
                  : "Empresas por UF:"}
              </span>
              {DENSITY_TIERS.map((tier) => {
                const isPinned = pinnedDensityTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => onTogglePinnedDensityTier(tier.id)}
                    onMouseEnter={() => onHoverDensityTier(tier.id)}
                    onMouseLeave={() => onHoverDensityTier(null)}
                    aria-pressed={isPinned}
                    className={`min-h-7 px-2.5 py-1 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      isPinned
                        ? "bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500"
                        : "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: isDark ? tier.darkFill : tier.fill }}
                    />
                    <span>{tier.label}</span>
                  </button>
                );
              })}
            </div>

            {!hasStateSelected && (
              <div
                className="hidden sm:inline-flex items-center gap-2 pl-2.5 border-l border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums"
                aria-label="Referência proporcional de polos por cidade"
              >
                <span className="text-slate-500 dark:text-slate-400">Polos:</span>
                {PROPORTIONAL_BENCHMARKS.map((bm) => (
                  <span key={bm.label} className="inline-flex items-center gap-1">
                    <span
                      className="inline-block rounded-full bg-amber-500 dark:bg-amber-400 border border-white dark:border-slate-900 shadow-xs shrink-0"
                      style={{ width: bm.diameterPx, height: bm.diameterPx }}
                    />
                    <span>{bm.label}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {pinnedDensityTier ? (
            <button
              type="button"
              onClick={onClearPinned}
              className="text-xs font-bold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Limpar destaque
            </button>
          ) : hasStateSelected ? (
            <button
              type="button"
              onClick={onResetToBrazil}
              className="text-xs font-bold text-blue-700 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Ver mapa completo do Brasil
            </button>
          ) : (
            <span className="text-slate-500 dark:text-slate-400 font-medium hidden lg:inline">
              Clique em um estado ou polo para ver empresas e unidades
            </span>
          )}
        </>
      )}
    </div>
  );
};
