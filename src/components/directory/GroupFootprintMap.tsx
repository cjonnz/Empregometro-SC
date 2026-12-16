import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  MapPin,
  AlertTriangle,
  ArrowUpRight,
  Factory,
  Store,
  Building2,
  Warehouse,
  Wrench,
  CheckCircle2,
  Clock,
} from "lucide-react";
import type { Brand, Establishment, EstablishmentCategoryGroup, UFState } from "../../types";
import brazilStatesRaw from "../../data/brazilStatesGeo.json";
import { IBGE_CODE_TO_UF, getStateMeta } from "../../data/brazilLocations";
import {
  getOperationalStatusLabel,
  getRelationshipTypeLabel,
} from "../../data/economicTaxonomy";
import {
  getEstablishmentCategoryMeta,
  getLocationAccuracyLabel,
} from "../../lib/directorySearch";

interface GroupFootprintMapProps {
  groupTradeName: string;
  establishments: Establishment[];
  brands: Brand[];
}

interface GeoFeature {
  type: string;
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: any;
  };
  properties: Record<string, any>;
}

const SVG_WIDTH = 560;
const SVG_HEIGHT = 540;
const PADDING = 24;

function toMercatorY(lat: number): number {
  const rad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function getAllBounds(features: GeoFeature[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const visitRing = (ring: number[][]) => {
    for (const pt of ring) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const x = pt[0];
      const y = toMercatorY(pt[1]);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  };

  for (const f of features) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys) {
      if (!Array.isArray(poly)) continue;
      for (const ring of poly) visitRing(ring);
    }
  }
  return { minX, maxX, minY, maxY };
}

function renderCategoryIcon(cat: EstablishmentCategoryGroup, className = "w-3.5 h-3.5") {
  if (cat === "industrial") return <Factory className={className} />;
  if (cat === "comercial") return <Store className={className} />;
  if (cat === "logistica") return <Warehouse className={className} />;
  if (cat === "tecnologia_pesquisa") return <Wrench className={className} />;
  return <Building2 className={className} />;
}

export const GroupFootprintMap: React.FC<GroupFootprintMapProps> = ({
  groupTradeName,
  establishments,
  brands,
}) => {
  const [selectedEstId, setSelectedEstId] = useState<string | null>(() => {
    const firstWithCoords = establishments.find((e) => e.coordinates);
    return firstWithCoords?.id || establishments[0]?.id || null;
  });
  const [stateFilter, setStateFilter] = useState<UFState | "">("");

  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);

  const { stateShapes, projectPoint } = useMemo(() => {
    const fc = brazilStatesRaw as { features: GeoFeature[] };
    const bounds = getAllBounds(fc.features);
    const spanX = bounds.maxX - bounds.minX || 1;
    const spanY = bounds.maxY - bounds.minY || 1;
    const scale = Math.min(
      (SVG_WIDTH - PADDING * 2) / spanX,
      (SVG_HEIGHT - PADDING * 2) / spanY
    );
    const offsetX = (SVG_WIDTH - spanX * scale) / 2;
    const offsetY = (SVG_HEIGHT - spanY * scale) / 2;

    const project = (lng: number, lat: number): [number, number] => {
      const px = offsetX + (lng - bounds.minX) * scale;
      const py = offsetY + (bounds.maxY - toMercatorY(lat)) * scale;
      return [px, py];
    };

    const shapes = fc.features.map((f) => {
      const polys =
        f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      const segs: string[] = [];
      for (const poly of polys) {
        for (const ring of poly) {
          let cmd = "";
          for (let i = 0; i < ring.length; i++) {
            const [px, py] = project(ring[i][0], ring[i][1]);
            cmd += `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
          }
          if (cmd) segs.push(`${cmd}Z`);
        }
      }
      const codarea = String(f.properties?.codarea || "");
      const uf = (
        IBGE_CODE_TO_UF[codarea] ||
        String(f.properties?.sigla || f.properties?.UF || f.properties?.uf || f.properties?.id || "").toUpperCase()
      ) as UFState;
      const meta = uf ? getStateMeta(uf) : undefined;
      return {
        uf,
        codarea,
        name: meta?.name || String(f.properties?.name || f.properties?.NM_UF || uf || codarea),
        path: segs.join(" "),
      };
    });

    return { stateShapes: shapes, projectPoint: project };
  }, []);

  const visibleEstablishments = useMemo(
    () =>
      stateFilter
        ? establishments.filter((e) => e.state === stateFilter)
        : establishments,
    [establishments, stateFilter]
  );

  const geocodedUnits = useMemo(
    () => visibleEstablishments.filter((e) => Boolean(e.coordinates)),
    [visibleEstablishments]
  );

  const pendingCoordUnits = useMemo(
    () => visibleEstablishments.filter((e) => !e.coordinates),
    [visibleEstablishments]
  );

  const activeStates = useMemo(
    () =>
      Array.from(new Set(establishments.map((e) => e.state))).sort((a, b) =>
        a.localeCompare(b, "pt-BR")
      ),
    [establishments]
  );

  const selectedUnit =
    visibleEstablishments.find((e) => e.id === selectedEstId) ||
    geocodedUnits[0] ||
    visibleEstablishments[0] ||
    null;

  const categoriesPresent = useMemo(() => {
    const set = new Set<EstablishmentCategoryGroup>();
    for (const u of geocodedUnits) set.add(u.categoryGroup);
    return Array.from(set);
  }, [geocodedUnits]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-50">
            Mapa de Unidades — {groupTradeName}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {geocodedUnits.length} unidade(s) georreferenciada(s) no mapa
            {pendingCoordUnits.length > 0
              ? ` · ${pendingCoordUnits.length} unidade(s) com coordenada pendente listada(s) à parte`
              : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as UFState | "")}
            aria-label="Filtrar mapa do grupo por estado"
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="">Todos os estados ({establishments.length})</option>
            {activeStates.map((uf) => (
              <option key={uf} value={uf}>
                {getStateMeta(uf)?.name || uf} ({uf})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* SVG Map Canvas */}
        <div className="lg:col-span-7 p-4 bg-slate-50 dark:bg-slate-950/60 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
          <div className="relative w-full">
            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              className="w-full max-h-[430px] h-auto select-none"
              role="img"
              aria-label={`Mapa das unidades georreferenciadas de ${groupTradeName}`}
            >
              {stateShapes.map((shape) => {
                const hasUnits = establishments.some((e) => e.state === shape.uf);
                const isSelectedState = stateFilter === shape.uf;
                return (
                  <path
                    key={shape.uf || shape.codarea || shape.name}
                    d={shape.path}
                    onClick={() => {
                      if (!hasUnits) return;
                      setStateFilter((prev) => (prev === shape.uf ? "" : shape.uf));
                    }}
                    className={
                      hasUnits
                        ? "cursor-pointer transition-colors"
                        : "transition-colors"
                    }
                    fill={
                      isSelectedState
                        ? "#DBEAFE"
                        : hasUnits
                        ? "#E2E8F0"
                        : "#F1F5F9"
                    }
                    stroke="#94A3B8"
                    strokeWidth={isSelectedState ? 1.5 : 0.75}
                  />
                );
              })}

              {geocodedUnits.map((est) => {
                if (!est.coordinates) return null;
                const [cx, cy] = projectPoint(est.coordinates.lng, est.coordinates.lat);
                const catMeta = getEstablishmentCategoryMeta(est.categoryGroup);
                const isSelected = selectedUnit?.id === est.id;
                const isExact = est.locationAccuracy === "exata";
                const isClosed =
                  est.operationalStatus === "encerrado" ||
                  est.operationalStatus === "desativado" ||
                  est.operationalStatus === "pendente_confirmacao";

                return (
                  <g
                    key={est.id}
                    transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}
                    onClick={() => setSelectedEstId(est.id)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-label={`${est.unitName} — ${est.city}/${est.state}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedEstId(est.id);
                      }
                    }}
                  >
                    {isSelected && (
                      <circle
                        r={13}
                        fill="none"
                        stroke={catMeta.markerFill}
                        strokeWidth={2}
                        strokeOpacity={0.5}
                      />
                    )}
                    <circle
                      r={isSelected ? 7.5 : 5.5}
                      fill={isClosed ? "#64748B" : catMeta.markerFill}
                      stroke="#FFFFFF"
                      strokeWidth={1.8}
                      strokeDasharray={isExact ? undefined : "2,1.5"}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Map Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              {categoriesPresent.map((cat) => {
                const meta = getEstablishmentCategoryMeta(cat);
                return (
                  <span key={cat} className="inline-flex items-center gap-1.5 font-semibold">
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block border border-white"
                      style={{ backgroundColor: meta.markerFill }}
                    />
                    <span>{meta.shortLabel}</span>
                  </span>
                );
              })}
            </div>
            <span className="font-medium">
              Contorno contínuo: coordenada exata · Tracejado: aproximada no município
            </span>
          </div>
        </div>

        {/* Selected Card + Synchronized List */}
        <div className="lg:col-span-5 flex flex-col divide-y divide-slate-200 dark:divide-slate-800 max-h-[510px]">
          {selectedUnit && (
            <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5 shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                    Unidade selecionada
                  </span>
                  <h3 className="text-sm font-black text-slate-900 dark:text-slate-100 leading-snug">
                    {selectedUnit.unitName}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {selectedUnit.city}, {selectedUnit.state}
                    </span>
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-bold shrink-0 ${
                    getEstablishmentCategoryMeta(selectedUnit.categoryGroup).badgeClass
                  }`}
                >
                  {selectedUnit.establishmentType}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1 font-medium">
                  {selectedUnit.locationAccuracy === "exata" ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : selectedUnit.locationAccuracy === "aproximada" ? (
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>{getLocationAccuracyLabel(selectedUnit.locationAccuracy)}</span>
                </span>
                <span>·</span>
                <span>{getRelationshipTypeLabel(selectedUnit.relationshipType)}</span>
                <span>·</span>
                <span>{getOperationalStatusLabel(selectedUnit.operationalStatus)}</span>
              </div>

              {selectedUnit.brandIds.length > 0 && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Marcas vinculadas:{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {selectedUnit.brandIds
                      .map((id) => brandMap.get(id)?.name)
                      .filter(Boolean)
                      .join(", ")}
                  </strong>
                </p>
              )}

              <Link
                to={`/unidade/${selectedUnit.slug || selectedUnit.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
              >
                <span>Abrir página da unidade</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Scrollable Synchronized List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {visibleEstablishments.map((est) => {
              const isSelected = selectedUnit?.id === est.id;
              const meta = getEstablishmentCategoryMeta(est.categoryGroup);
              return (
                <div
                  key={est.id}
                  onClick={() => setSelectedEstId(est.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedEstId(est.id);
                    }
                  }}
                  className={`px-4 py-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-blue-50/70 dark:bg-blue-950/40"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">
                        {renderCategoryIcon(est.categoryGroup, "w-3.5 h-3.5")}
                      </span>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {est.unitName}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {est.city}/{est.state} · {est.establishmentType}
                      {!est.coordinates ? " · Mapa pendente" : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}>
                      {meta.shortLabel}
                    </span>
                    <Link
                      to={`/unidade/${est.slug || est.id}`}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Abrir ${est.unitName}`}
                      className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
