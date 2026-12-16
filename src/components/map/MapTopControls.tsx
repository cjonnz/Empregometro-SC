import React, { useEffect, useRef } from "react";
import { Layers, Loader2, RotateCcw, Search, X, ZoomIn, ZoomOut } from "lucide-react";
import type { MapColorMode } from "./mapPalettes";
import type { GlobalSearchOption } from "./mapGeoUtils";

interface MapTopControlsProps {
  globalSearchQuery: string;
  onSearchQueryChange: (val: string) => void;
  globalSearchOpen: boolean;
  onSearchOpenChange: (open: boolean) => void;
  globalSearchResults: GlobalSearchOption[];
  onPickGlobalResult: (opt: GlobalSearchOption) => void;
  mapMode: MapColorMode;
  onChangeMapMode: (mode: MapColorMode) => void;
  loadingUfGeometry: boolean;
  selectedUfLabel?: string | null;
  selectedCityLabel?: string | null;
  onResetToBrazil?: () => void;
}

interface MapZoomControlsProps {
  isAtMinZoom: boolean;
  hasStateSelected: boolean;
  zoomPercent?: number;
  activeScopeLabel?: string;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetToBrazil: () => void;
}

const MODE_OPTIONS: Array<{ id: MapColorMode; label: string }> = [
  { id: "density", label: "Concentração" },
  { id: "rating", label: "Nota Média" },
  { id: "regions", label: "Regiões" },
];

export const MapTopControls: React.FC<MapTopControlsProps> = ({
  globalSearchQuery,
  onSearchQueryChange,
  globalSearchOpen,
  onSearchOpenChange,
  globalSearchResults,
  onPickGlobalResult,
  mapMode,
  onChangeMapMode,
  loadingUfGeometry,
  selectedUfLabel,
  selectedCityLabel,
  onResetToBrazil,
}) => {
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!globalSearchOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(e.target as Node)
      ) {
        onSearchOpenChange(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [globalSearchOpen, onSearchOpenChange]);

  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Left: Search Box + Active Territory Context */}
      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
        <div ref={searchWrapperRef} className="relative w-full sm:w-72 md:w-80">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={globalSearchQuery}
            onFocus={() => onSearchOpenChange(true)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onSearchOpenChange(false);
              }
            }}
            onChange={(e) => {
              onSearchQueryChange(e.target.value);
              onSearchOpenChange(true);
            }}
            placeholder="Buscar cidade, estado ou empresa..."
            aria-label="Buscar cidade, estado ou empresa no mapa"
            className="w-full min-h-[42px] pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-600 transition-colors"
          />
          {globalSearchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchQueryChange("");
                onSearchOpenChange(false);
              }}
              aria-label="Limpar busca no mapa"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {globalSearchOpen && globalSearchResults.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-40 max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {globalSearchResults.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onPickGlobalResult(opt)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-blue-50/80 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                      {opt.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {opt.sublabel}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-blue-700 dark:text-sky-400 shrink-0 tabular-nums">
                    {opt.rating && opt.rating > 0
                      ? `★ ${opt.rating.toFixed(1)}`
                      : opt.type === "uf"
                      ? "UF"
                      : opt.type === "city"
                      ? "Cidade"
                      : "Empresa"}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {selectedUfLabel && (
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2">
            <span className="truncate max-w-[200px]">
              {selectedCityLabel ? `${selectedCityLabel} · ${selectedUfLabel}` : selectedUfLabel}
            </span>
            {onResetToBrazil && (
              <button
                type="button"
                onClick={onResetToBrazil}
                aria-label="Voltar ao território nacional"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {loadingUfGeometry && (
          <div className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center gap-2 text-xs font-bold text-blue-800 dark:text-sky-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Carregando malha IBGE...</span>
          </div>
        )}
      </div>

      {/* Right: Thematic Layer Switcher */}
      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold w-full sm:w-auto justify-between sm:justify-start"
          role="group"
          aria-label="Camada visual do mapa"
        >
          <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 text-slate-500 dark:text-slate-400 font-semibold">
            <Layers className="w-3.5 h-3.5" />
            <span>Camada:</span>
          </span>
          {MODE_OPTIONS.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mapMode === m.id}
              onClick={() => onChangeMapMode(m.id)}
              className={`min-h-[34px] px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap flex-1 sm:flex-initial text-center ${
                mapMode === m.id
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const MapZoomControls: React.FC<MapZoomControlsProps> = ({
  isAtMinZoom,
  hasStateSelected,
  zoomPercent = 100,
  activeScopeLabel = "Brasil",
  onZoomIn,
  onZoomOut,
  onResetToBrazil,
}) => {
  const gaugeFillPct = Math.min(100, Math.max(12, Math.round(((zoomPercent - 100) / 700) * 100 + 12)));

  return (
    <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-1.5">
      <div
        className="flex flex-col items-center rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-300/90 dark:border-slate-700 shadow-sm overflow-hidden"
        role="group"
        aria-label="Controles progressivos de zoom no mapa"
      >
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Aproximar mapa"
          title="Aproximar para explorar estados e municípios"
          className="w-11 h-11 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <div className="w-full px-1.5 py-1.5 border-y border-slate-200 dark:border-slate-800 flex flex-col items-center gap-1 bg-slate-50/80 dark:bg-slate-950/60">
          <div className="w-1.5 h-10 rounded-xs bg-slate-200 dark:bg-slate-800 overflow-hidden flex flex-col justify-end">
            <div
              className="w-full bg-blue-600 dark:bg-sky-400 transition-all duration-200"
              style={{ height: `${gaugeFillPct}%` }}
            />
          </div>
          <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-200 tabular-nums leading-none">
            {zoomPercent}%
          </span>
          <span className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 max-w-[44px] truncate leading-none">
            {activeScopeLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onZoomOut}
          disabled={isAtMinZoom}
          aria-label="Afastar mapa"
          title={
            isAtMinZoom
              ? "Já está no enquadramento nacional completo"
              : "Afastar para visão regional"
          }
          className="w-11 h-11 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
      </div>

      {(!isAtMinZoom || hasStateSelected) && (
        <button
          type="button"
          onClick={onResetToBrazil}
          aria-label="Centralizar no Brasil"
          title="Voltar ao enquadramento nacional completo"
          className="w-11 h-11 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-300/90 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
