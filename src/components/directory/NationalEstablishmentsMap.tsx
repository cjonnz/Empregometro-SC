import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  MapPin,
  Filter,
  List,
  Map as MapIcon,
  Factory,
  Store,
  Building2,
  Warehouse,
  Wrench,
  Stethoscope,
  Briefcase,
  ArrowUpRight,
  X,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Layers,
  Tag,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import type {
  BrazilRegion,
  EstablishmentCategoryGroup,
  EstablishmentOperationalStatus,
  NationalDirectoryDataset,
  OperationRelationshipType,
  UFState,
} from "../../types";
import brazilStatesRaw from "../../data/brazilStatesGeo.json";
import { BRAZIL_REGIONS, BRAZIL_STATES, IBGE_CODE_TO_UF, getStateMeta } from "../../data/brazilLocations";
import {
  getOperationalStatusLabel,
  getRelationshipTypeLabel,
} from "../../data/economicTaxonomy";
import {
  clusterProjectedEstablishments,
  filterDirectoryEstablishments,
  getEstablishmentCategoryMeta,
  getLocationAccuracyLabel,
  type DirectoryFilterCriteria,
  type EnrichedEstablishmentEntry,
} from "../../lib/directorySearch";

interface NationalEstablishmentsMapProps {
  dataset: NationalDirectoryDataset;
  initialCriteria?: DirectoryFilterCriteria;
  onCriteriaChange?: (criteria: DirectoryFilterCriteria) => void;
}

interface GeoFeature {
  type: string;
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: any;
  };
  properties: Record<string, any>;
}

const SVG_WIDTH = 620;
const SVG_HEIGHT = 560;
const SVG_PADDING = 22;

const DEFAULT_BRAZIL_CENTER = { lng: -53.2, lat: -14.8 };
const LIST_PAGE_SIZE = 24;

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

function getFeatureGeoCenter(feature: GeoFeature): { lng: number; lat: number } | null {
  const geom = feature.geometry;
  if (!geom?.coordinates) return null;
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const poly of polys) {
    for (const ring of poly) {
      for (const pt of ring) {
        if (!Array.isArray(pt) || pt.length < 2) continue;
        if (pt[0] < minLng) minLng = pt[0];
        if (pt[0] > maxLng) maxLng = pt[0];
        if (pt[1] < minLat) minLat = pt[1];
        if (pt[1] > maxLat) maxLat = pt[1];
      }
    }
  }
  if (!Number.isFinite(minLng)) return null;
  return { lng: (minLng + maxLng) / 2, lat: (minLat + maxLat) / 2 };
}

function renderCategoryIcon(cat: EstablishmentCategoryGroup, className = "w-3.5 h-3.5") {
  if (cat === "industrial") return <Factory className={className} />;
  if (cat === "comercial") return <Store className={className} />;
  if (cat === "logistica") return <Warehouse className={className} />;
  if (cat === "tecnologia_pesquisa") return <Wrench className={className} />;
  if (cat === "saude_educacao") return <Stethoscope className={className} />;
  if (cat === "servicos") return <Briefcase className={className} />;
  return <Building2 className={className} />;
}

const ALL_LEGEND_CATEGORIES: EstablishmentCategoryGroup[] = [
  "industrial",
  "comercial",
  "logistica",
  "administrativo",
  "tecnologia_pesquisa",
  "servicos",
  "saude_educacao",
];

export const NationalEstablishmentsMap: React.FC<NationalEstablishmentsMapProps> = ({
  dataset,
  initialCriteria,
  onCriteriaChange,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [criteria, setCriteria] = useState<DirectoryFilterCriteria>(() => ({
    region: "all",
    includeHistorical: false,
    ...initialCriteria,
  }));

  useEffect(() => {
    if (!initialCriteria) return;
    setCriteria((prev) => ({
      ...prev,
      ...initialCriteria,
    }));
  }, [
    initialCriteria?.businessGroupId,
    initialCriteria?.companyId,
    initialCriteria?.brandId,
    initialCriteria?.state,
    initialCriteria?.city,
    initialCriteria?.sector,
    initialCriteria?.categoryGroup,
    initialCriteria?.query,
  ]);

  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [selectedEstId, setSelectedEstId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState<number>(LIST_PAGE_SIZE);
  const [mobileListExpanded, setMobileListExpanded] = useState(true);
  const [mapNotice, setMapNotice] = useState<string | null>(null);

  // Estado de câmera do mapa (centro geográfico + zoom)
  const [zoom, setZoom] = useState<number>(1);
  const [viewportCenter, setViewportCenter] = useState<{ lng: number; lat: number }>(
    DEFAULT_BRAZIL_CENTER
  );

  // Panning state via pointer drag
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startClientX: number;
    startClientY: number;
    startCenter: { lng: number; lat: number };
    moved: boolean;
  } | null>(null);

  const updateCriteria = useCallback(
    (patch: Partial<DirectoryFilterCriteria>) => {
      setCriteria((prev) => {
        const next = { ...prev, ...patch };
        if (onCriteriaChange) onCriteriaChange(next);
        return next;
      });
      setVisibleLimit(LIST_PAGE_SIZE);
    },
    [onCriteriaChange]
  );

  const clearAllFilters = useCallback(() => {
    const clean: DirectoryFilterCriteria = {
      region: "all",
      includeHistorical: false,
    };
    setCriteria(clean);
    setVisibleLimit(LIST_PAGE_SIZE);
    setSelectedEstId(null);
    setMapNotice(null);
    setZoom(1);
    setViewportCenter(DEFAULT_BRAZIL_CENTER);
    if (onCriteriaChange) onCriteriaChange(clean);
  }, [onCriteriaChange]);

  const filtered = useMemo(
    () => filterDirectoryEstablishments(dataset, criteria),
    [dataset, criteria]
  );

  // Base projection constants matching Brazil geojson bounds
  const { stateShapes, stateCenterMap, projectBasePoint, unprojectBaseOffset } = useMemo(() => {
    const fc = brazilStatesRaw as { features: GeoFeature[] };
    const bounds = getAllBounds(fc.features);
    const spanX = bounds.maxX - bounds.minX || 1;
    const spanY = bounds.maxY - bounds.minY || 1;
    const scale = Math.min(
      (SVG_WIDTH - SVG_PADDING * 2) / spanX,
      (SVG_HEIGHT - SVG_PADDING * 2) / spanY
    );
    const offsetX = (SVG_WIDTH - spanX * scale) / 2;
    const offsetY = (SVG_HEIGHT - spanY * scale) / 2;

    const project = (lng: number, lat: number): [number, number] => {
      const px = offsetX + (lng - bounds.minX) * scale;
      const py = offsetY + (bounds.maxY - toMercatorY(lat)) * scale;
      return [px, py];
    };

    const unprojectDelta = (dxSvg: number, dySvg: number) => ({
      dLng: dxSvg / scale,
      dLat: (dySvg / scale) * 57.29578,
    });

    const centers = new Map<UFState, { lng: number; lat: number }>();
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
      const c = getFeatureGeoCenter(f);
      if (uf && c) centers.set(uf, c);

      return {
        uf,
        codarea,
        name: meta?.name || String(f.properties?.name || f.properties?.NM_UF || uf || codarea),
        path: segs.join(" "),
      };
    });

    return {
      stateShapes: shapes,
      stateCenterMap: centers,
      projectBasePoint: project,
      unprojectBaseOffset: unprojectDelta,
    };
  }, []);

  // Compute dynamic SVG viewBox from viewportCenter + zoom
  const viewBox = useMemo(() => {
    const z = Math.max(1, Math.min(16, zoom));
    if (z <= 1.02) {
      return { x: 0, y: 0, width: SVG_WIDTH, height: SVG_HEIGHT };
    }
    const [cx, cy] = projectBasePoint(viewportCenter.lng, viewportCenter.lat);
    const width = SVG_WIDTH / z;
    const height = SVG_HEIGHT / z;
    const x = Math.max(-40, Math.min(SVG_WIDTH - width + 40, cx - width / 2));
    const y = Math.max(-40, Math.min(SVG_HEIGHT - height + 40, cy - height / 2));
    return { x, y, width, height };
  }, [zoom, viewportCenter, projectBasePoint]);

  // Project geocoded units into current normalized screen coordinates (0..SVG_WIDTH) so clustering responds dynamically to zoom!
  const markerItems = useMemo(() => {
    const projectedPoints = filtered.geocodedEstablishments
      .map((entry) => {
        const coords = entry.establishment.coordinates;
        if (!coords) return null;
        const [rawX, rawY] = projectBasePoint(coords.lng, coords.lat);
        const screenX = ((rawX - viewBox.x) / viewBox.width) * SVG_WIDTH;
        const screenY = ((rawY - viewBox.y) / viewBox.height) * SVG_HEIGHT;
        return {
          entry,
          x: screenX,
          y: screenY,
          lng: coords.lng,
          lat: coords.lat,
        };
      })
      .filter((pt): pt is NonNullable<typeof pt> => Boolean(pt));

    const disableClustering = zoom >= 3.6 || projectedPoints.length <= 12;
    const clusteredScreen = clusterProjectedEstablishments(
      projectedPoints,
      zoom >= 2 ? 18 : 24,
      disableClustering
    );

    // Converte de volta para coordenadas SVG dentro do viewBox atual para renderização exata
    return clusteredScreen.map((item) => ({
      ...item,
      svgX: viewBox.x + (item.x / SVG_WIDTH) * viewBox.width,
      svgY: viewBox.y + (item.y / SVG_HEIGHT) * viewBox.height,
    }));
  }, [filtered.geocodedEstablishments, projectBasePoint, viewBox, zoom]);

  const selectedEntry: EnrichedEstablishmentEntry | null = useMemo(() => {
    if (selectedEstId) {
      const found = filtered.establishments.find(
        (e) => e.establishment.id === selectedEstId
      );
      if (found) return found;
    }
    return filtered.geocodedEstablishments[0] || filtered.establishments[0] || null;
  }, [selectedEstId, filtered.establishments, filtered.geocodedEstablishments]);

  const centerMapOnEntry = useCallback(
    (entry: EnrichedEstablishmentEntry) => {
      setSelectedEstId(entry.establishment.id);
      const coords = entry.establishment.coordinates;
      if (coords && entry.establishment.locationAccuracy !== "pendente") {
        setViewportCenter({ lng: coords.lng, lat: coords.lat });
        setZoom((prev) => Math.max(prev, entry.establishment.locationAccuracy === "exata" ? 5.2 : 3.8));
        setMapNotice(null);
      } else {
        const stCenter = stateCenterMap.get(entry.establishment.state);
        if (stCenter) {
          setViewportCenter(stCenter);
          setZoom(2.4);
        }
        setMapNotice(
          `"${entry.establishment.unitName}" está com coordenadas pendentes; mapa centralizado em ${entry.establishment.state} sem inventar marcador.`
        );
      }
    },
    [stateCenterMap]
  );

  // Auto-center when narrowing explicitly to a single state filter
  useEffect(() => {
    if (criteria.state && !selectedEstId) {
      const center = stateCenterMap.get(criteria.state);
      if (center) {
        setViewportCenter(center);
        setZoom(2.8);
      }
    }
  }, [criteria.state, selectedEstId, stateCenterMap]);

  const handleSelectStateOnMap = useCallback(
    (uf: UFState) => {
      const nextUf = criteria.state === uf ? "" : uf;
      updateCriteria({ state: nextUf, city: "" });
      if (nextUf) {
        const center = stateCenterMap.get(nextUf);
        if (center) {
          setViewportCenter(center);
          setZoom(2.8);
        }
      } else {
        setViewportCenter(DEFAULT_BRAZIL_CENTER);
        setZoom(1);
      }
    },
    [criteria.state, stateCenterMap, updateCriteria]
  );

  const handleResetView = useCallback(() => {
    setZoom(1);
    setViewportCenter(DEFAULT_BRAZIL_CENTER);
    setMapNotice(null);
  }, []);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (zoom <= 1.05) return;
    dragStateRef.current = {
      active: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCenter: { ...viewportCenter },
      moved: false,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !drag.active || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
      drag.moved = true;
    }
    const dxSvg = (dxPx / rect.width) * viewBox.width;
    const dySvg = (dyPx / rect.height) * viewBox.height;
    const { dLng, dLat } = unprojectBaseOffset(dxSvg, dySvg);
    setViewportCenter({
      lng: Math.max(-74, Math.min(-34, drag.startCenter.lng - dLng)),
      lat: Math.max(-33, Math.min(5, drag.startCenter.lat + dLat)),
    });
  };

  const handleSvgPointerUp = () => {
    dragStateRef.current = null;
  };

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
    if (criteria.query) {
      chips.push({
        key: "query",
        label: `Busca: "${criteria.query}"`,
        onClear: () => updateCriteria({ query: "" }),
      });
    }
    if (criteria.businessGroupId) {
      const grp = dataset.groups.find((g) => g.id === criteria.businessGroupId);
      chips.push({
        key: "group",
        label: `Grupo: ${grp?.tradeName || criteria.businessGroupId}`,
        onClear: () => updateCriteria({ businessGroupId: "" }),
      });
    }
    if (criteria.companyId) {
      const comp = dataset.companies.find((c) => c.id === criteria.companyId);
      chips.push({
        key: "company",
        label: `Empresa: ${comp?.name || criteria.companyId}`,
        onClear: () => updateCriteria({ companyId: "" }),
      });
    }
    if (criteria.brandId) {
      const br = dataset.brands.find((b) => b.id === criteria.brandId);
      chips.push({
        key: "brand",
        label: `Marca: ${br?.name || criteria.brandId}`,
        onClear: () => updateCriteria({ brandId: "" }),
      });
    }
    if (criteria.region && criteria.region !== "all") {
      chips.push({
        key: "region",
        label: `Região: ${criteria.region}`,
        onClear: () => updateCriteria({ region: "all" }),
      });
    }
    if (criteria.state) {
      chips.push({
        key: "state",
        label: `UF: ${criteria.state}`,
        onClear: () => updateCriteria({ state: "", city: "" }),
      });
    }
    if (criteria.city) {
      chips.push({
        key: "city",
        label: `Município: ${criteria.city}`,
        onClear: () => updateCriteria({ city: "" }),
      });
    }
    if (criteria.sector) {
      chips.push({
        key: "sector",
        label: `Setor: ${criteria.sector}`,
        onClear: () => updateCriteria({ sector: "", segment: "", specialty: "" }),
      });
    }
    if (criteria.segment) {
      chips.push({
        key: "segment",
        label: `Segmento: ${criteria.segment}`,
        onClear: () => updateCriteria({ segment: "", specialty: "" }),
      });
    }
    if (criteria.specialty) {
      chips.push({
        key: "specialty",
        label: `Especialidade: ${criteria.specialty}`,
        onClear: () => updateCriteria({ specialty: "" }),
      });
    }
    if (criteria.categoryGroup) {
      chips.push({
        key: "categoryGroup",
        label: `Tipo: ${getEstablishmentCategoryMeta(criteria.categoryGroup).shortLabel}`,
        onClear: () => updateCriteria({ categoryGroup: "" }),
      });
    }
    if (criteria.relationshipType) {
      chips.push({
        key: "relationshipType",
        label: `Vínculo: ${getRelationshipTypeLabel(criteria.relationshipType)}`,
        onClear: () => updateCriteria({ relationshipType: "" }),
      });
    }
    if (criteria.operationalStatus) {
      chips.push({
        key: "operationalStatus",
        label: `Situação: ${getOperationalStatusLabel(criteria.operationalStatus)}`,
        onClear: () => updateCriteria({ operationalStatus: "" }),
      });
    }
    if (criteria.includeHistorical) {
      chips.push({
        key: "includeHistorical",
        label: "Incluindo encerradas/históricas",
        onClear: () => updateCriteria({ includeHistorical: false }),
      });
    }
    return chips;
  }, [criteria, dataset.groups, dataset.companies, dataset.brands, updateCriteria]);

  const establishmentCountByGroup = useMemo(() => {
    const map = new Map<string, number>();
    for (const est of filtered.establishments) {
      if (est.establishment.businessGroupId) {
        map.set(
          est.establishment.businessGroupId,
          (map.get(est.establishment.businessGroupId) || 0) + 1
        );
      }
    }
    return map;
  }, [filtered.establishments]);

  const pinScaleFactor = 1 / Math.max(1, Math.sqrt(zoom));

  return (
    <section
      aria-label="Mapa Nacional de Estabelecimentos e Diretório Multi-Unidades"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
    >
      {/* Top Filter & View Control Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-slate-50 tracking-tight">
              Mapa Nacional de Unidades &amp; Grupos Empresariais
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 tabular-nums mt-0.5">
              {filtered.establishments.length}{" "}
              {filtered.establishments.length === 1 ? "unidade encontrada" : "unidades encontradas"} ·{" "}
              {filtered.geocodedEstablishments.length} com marcador no mapa ·{" "}
              {filtered.matchedGroups.length} grupo(s) · {filtered.matchedCompanies.length} empresa(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* List vs Map View Switcher (§21.1) */}
            <div
              className="inline-flex items-center p-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-bold"
              role="group"
              aria-label="Alternar visualização entre mapa e lista"
            >
              <button
                type="button"
                aria-pressed={viewMode === "map"}
                onClick={() => setViewMode("map")}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === "map"
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>Mapa</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewMode === "list"
                    ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              aria-expanded={advancedOpen}
              className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Filter className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Filtros avançados</span>
              {advancedOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Primary Search & Quick Select Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={criteria.query || ""}
              onChange={(e) => updateCriteria({ query: e.target.value })}
              placeholder="Buscar grupo, empresa, marca, unidade, cidade..."
              aria-label="Buscar no mapa nacional de estabelecimentos"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            aria-label="Filtrar por grupo empresarial"
            value={criteria.businessGroupId || ""}
            onChange={(e) => {
              setSelectedEstId(null);
              updateCriteria({ businessGroupId: e.target.value });
            }}
            className="lg:col-span-2 h-9 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <option value="">Todos os grupos ({filtered.availableOptions.groups.length})</option>
            {filtered.availableOptions.groups.map((grp) => (
              <option key={grp.id} value={grp.id}>
                {grp.tradeName}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por tipo de estabelecimento"
            value={criteria.categoryGroup || ""}
            onChange={(e) => {
              setSelectedEstId(null);
              updateCriteria({
                categoryGroup: e.target.value as EstablishmentCategoryGroup | "",
              });
            }}
            className="lg:col-span-2 h-9 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <option value="">Todos os tipos</option>
            {filtered.availableOptions.categoryGroups.map((cat) => (
              <option key={cat} value={cat}>
                {getEstablishmentCategoryMeta(cat).label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por estado"
            value={criteria.state || ""}
            onChange={(e) => {
              setSelectedEstId(null);
              updateCriteria({ state: e.target.value as UFState | "", city: "" });
            }}
            className="lg:col-span-2 h-9 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <option value="">Todos os estados</option>
            {filtered.availableOptions.states.map((uf) => (
              <option key={uf} value={uf}>
                {getStateMeta(uf)?.name || uf} ({uf})
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por município"
            value={criteria.city || ""}
            onChange={(e) => {
              setSelectedEstId(null);
              updateCriteria({ city: e.target.value });
            }}
            className="lg:col-span-2 h-9 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <option value="">Todos os municípios</option>
            {filtered.availableOptions.cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Advanced Multi-Criteria Filter Panel (§16) */}
        {advancedOpen && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              aria-label="Filtrar por empresa"
              value={criteria.companyId || ""}
              onChange={(e) => updateCriteria({ companyId: e.target.value })}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Todas as empresas ({filtered.availableOptions.companies.length})</option>
              {filtered.availableOptions.companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por marca"
              value={criteria.brandId || ""}
              onChange={(e) => updateCriteria({ brandId: e.target.value })}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Todas as marcas ({filtered.availableOptions.brands.length})</option>
              {filtered.availableOptions.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por região do país"
              value={criteria.region || "all"}
              onChange={(e) =>
                updateCriteria({
                  region: e.target.value as BrazilRegion | "all",
                  state: "",
                  city: "",
                })
              }
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="all">Todas as regiões</option>
              {BRAZIL_REGIONS.map((reg) => (
                <option key={reg} value={reg}>
                  Região {reg}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por setor econômico"
              value={criteria.sector || ""}
              onChange={(e) =>
                updateCriteria({ sector: e.target.value, segment: "", specialty: "" })
              }
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Todos os setores econômicos</option>
              {filtered.availableOptions.sectors.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por segmento"
              value={criteria.segment || ""}
              onChange={(e) => updateCriteria({ segment: e.target.value, specialty: "" })}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Todos os segmentos</option>
              {filtered.availableOptions.segments.map((seg) => (
                <option key={seg} value={seg}>
                  {seg}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por especialidade"
              value={criteria.specialty || ""}
              onChange={(e) => updateCriteria({ specialty: e.target.value })}
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Todas as especialidades</option>
              {filtered.availableOptions.specialties.map((esp) => (
                <option key={esp} value={esp}>
                  {esp}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por vínculo operacional"
              value={criteria.relationshipType || ""}
              onChange={(e) =>
                updateCriteria({
                  relationshipType: e.target.value as OperationRelationshipType | "",
                })
              }
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Todos os vínculos (própria / franquia)</option>
              {filtered.availableOptions.relationshipTypes.map((rel) => (
                <option key={rel} value={rel}>
                  {getRelationshipTypeLabel(rel)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por situação operacional"
              value={criteria.operationalStatus || ""}
              onChange={(e) =>
                updateCriteria({
                  operationalStatus: e.target.value as EstablishmentOperationalStatus | "",
                })
              }
              className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <option value="">Todas as situações ativas / em verificação</option>
              {filtered.availableOptions.operationalStatuses.map((st) => (
                <option key={st} value={st}>
                  {getOperationalStatusLabel(st)}
                </option>
              ))}
            </select>

            <label className="sm:col-span-2 lg:col-span-4 inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(criteria.includeHistorical)}
                onChange={(e) => updateCriteria({ includeHistorical: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>
                Incluir unidades encerradas ou desativadas no mapa e lista
                {filtered.historicalHiddenCount > 0 && !criteria.includeHistorical
                  ? ` (${filtered.historicalHiddenCount} histórica(s) preservada(s) separadamente)`
                  : ""}
              </span>
            </label>
          </div>
        )}

        {/* Active Filter Chips */}
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-500 dark:text-slate-400 mr-1">
              Filtros ativos:
            </span>
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/60"
              >
                <span>{chip.label}</span>
                <X className="w-3 h-3" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-2 py-1 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
            >
              Limpar tudo
            </button>
          </div>
        )}
      </div>

      {/* Main Content Area: Map + Synchronized Panel OR Full Directory List */}
      {viewMode === "map" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Interactive National Vector Map */}
          <div className="lg:col-span-7 p-4 bg-slate-50 dark:bg-slate-950/70 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3 relative">
            {/* Map Zoom Controls */}
            <div className="absolute top-6 right-6 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                aria-label="Aproximar mapa de unidades"
                onClick={() => setZoom((z) => Math.min(12, Number((z * 1.5).toFixed(2))))}
                className="w-11 h-11 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Afastar mapa de unidades"
                disabled={zoom <= 1.05}
                onClick={() =>
                  setZoom((z) => {
                    const next = Math.max(1, Number((z / 1.5).toFixed(2)));
                    if (next <= 1.05) setViewportCenter(DEFAULT_BRAZIL_CENTER);
                    return next;
                  })
                }
                className="w-11 h-11 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              {zoom > 1.05 && (
                <button
                  type="button"
                  aria-label="Centralizar mapa de unidades no Brasil"
                  onClick={handleResetView}
                  className="w-11 h-11 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>

            {mapNotice && (
              <div
                role="status"
                className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2"
              >
                <span>{mapNotice}</span>
                <button
                  type="button"
                  onClick={() => setMapNotice(null)}
                  className="text-amber-700 dark:text-amber-300 hover:underline font-bold cursor-pointer shrink-0"
                >
                  Fechar
                </button>
              </div>
            )}

            <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-[#EEF4FA] dark:bg-[#0B1120]">
              <svg
                ref={svgRef}
                viewBox={`${viewBox.x.toFixed(2)} ${viewBox.y.toFixed(2)} ${viewBox.width.toFixed(2)} ${viewBox.height.toFixed(2)}`}
                data-center-lng={viewportCenter.lng.toFixed(4)}
                data-center-lat={viewportCenter.lat.toFixed(4)}
                data-zoom={zoom.toFixed(2)}
                onPointerDown={handleSvgPointerDown}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                onPointerLeave={handleSvgPointerUp}
                className={`w-full h-[380px] sm:h-[460px] lg:h-[510px] select-none touch-none ${
                  zoom > 1.05 ? "cursor-grab active:cursor-grabbing" : ""
                }`}
                role="img"
                aria-label="Mapa nacional interativo de estabelecimentos empresariais do Brasil"
              >
                {/* 27 States Base Layer */}
                {stateShapes.map((shape) => {
                  const isSelectedState = criteria.state === shape.uf;
                  const stateCount = filtered.geocodedEstablishments.filter(
                    (e) => e.establishment.state === shape.uf
                  ).length;

                  const lightFill = isSelectedState
                    ? "#DBEAFE"
                    : stateCount > 0
                    ? "#E2E8F0"
                    : "#F1F5F9";
                  const darkFill = isSelectedState
                    ? "#1E3A8A"
                    : stateCount > 0
                    ? "#1E293B"
                    : "#0F172A";

                  return (
                    <path
                      key={shape.uf || shape.codarea || shape.name}
                      d={shape.path}
                      onClick={() => {
                        if (dragStateRef.current?.moved) return;
                        if (shape.uf) handleSelectStateOnMap(shape.uf);
                      }}
                      fill={isDark ? darkFill : lightFill}
                      stroke={isDark ? "#475569" : "#94A3B8"}
                      strokeWidth={(isSelectedState ? 1.6 : 0.7) * pinScaleFactor}
                      className="cursor-pointer transition-colors hover:fill-blue-100 dark:hover:fill-blue-900/60"
                    />
                  );
                })}

                {/* Clusters and Individual Establishment Pins */}
                {markerItems.map((item) => {
                  if (item.kind === "cluster") {
                    return (
                      <g
                        key={item.id}
                        transform={`translate(${item.svgX.toFixed(2)}, ${item.svgY.toFixed(2)}) scale(${pinScaleFactor.toFixed(3)})`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const midLng = (item.minLng + item.maxLng) / 2;
                          const midLat = (item.minLat + item.maxLat) / 2;
                          setViewportCenter({ lng: midLng, lat: midLat });
                          setZoom((z) => Math.max(z * 1.8, 3.8));
                          if (item.entries[0]) {
                            setSelectedEstId(item.entries[0].establishment.id);
                          }
                        }}
                        className="cursor-pointer"
                        role="button"
                        tabIndex={0}
                        aria-label={`Agrupamento com ${item.entries.length} unidades`}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            const midLng = (item.minLng + item.maxLng) / 2;
                            const midLat = (item.minLat + item.maxLat) / 2;
                            setViewportCenter({ lng: midLng, lat: midLat });
                            setZoom((z) => Math.max(z * 1.8, 3.8));
                          }
                        }}
                      >
                        <rect
                          x={-11}
                          y={-11}
                          width={22}
                          height={22}
                          rx={5}
                          fill="#1D4ED8"
                          stroke="#FFFFFF"
                          strokeWidth={1.6}
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill="#FFFFFF"
                          fontSize={9}
                          fontWeight={800}
                        >
                          {item.entries.length}
                        </text>
                      </g>
                    );
                  }

                  const { entry } = item;
                  const est = entry.establishment;
                  const catMeta = getEstablishmentCategoryMeta(est.categoryGroup);
                  const isSelected = selectedEntry?.establishment.id === est.id;
                  const isExact = est.locationAccuracy === "exata";
                  const isHistorical =
                    est.operationalStatus === "encerrado" ||
                    est.operationalStatus === "desativado";
                  const halfSize = isSelected ? 6.5 : 4.8;

                  return (
                    <g
                      key={est.id}
                      transform={`translate(${item.svgX.toFixed(2)}, ${item.svgY.toFixed(2)}) scale(${pinScaleFactor.toFixed(3)})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEstId(est.id);
                        setMapNotice(null);
                      }}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-label={`Marcador ${est.unitName} — ${est.city}/${est.state}`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedEstId(est.id);
                        }
                      }}
                    >
                      {isSelected && (
                        <rect
                          x={-10}
                          y={-10}
                          width={20}
                          height={20}
                          rx={4}
                          fill="none"
                          stroke={catMeta.markerFill}
                          strokeWidth={2}
                          strokeOpacity={0.75}
                        />
                      )}
                      <rect
                        x={-halfSize}
                        y={-halfSize}
                        width={halfSize * 2}
                        height={halfSize * 2}
                        rx={2.5}
                        fill={isHistorical ? "#64748B" : catMeta.markerFill}
                        stroke="#FFFFFF"
                        strokeWidth={1.6}
                        strokeDasharray={isExact ? undefined : "2.2,1.5"}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Category & Accuracy Legend */}
            <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {ALL_LEGEND_CATEGORIES.map((cat) => {
                  const meta = getEstablishmentCategoryMeta(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        updateCriteria({
                          categoryGroup: criteria.categoryGroup === cat ? "" : cat,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer hover:text-slate-900 dark:hover:text-white ${
                        criteria.categoryGroup === cat
                          ? "text-blue-700 dark:text-blue-400 underline"
                          : ""
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-xs inline-block border border-white"
                        style={{ backgroundColor: meta.markerFill }}
                      />
                      <span>{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                <span>
                  Borda contínua: endereço exato · Borda tracejada: município aproximado · Bloco numerado: agrupamento
                </span>
                {filtered.pendingLocationEstablishments.length > 0 && (
                  <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                    {filtered.pendingLocationEstablishments.length} unidade(s) com mapa pendente listada(s) ao lado (sem marcador inventado)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Synchronized Drawer: Selected Unit Card + Scrollable Units List */}
          <aside
            aria-label="Unidades filtradas no mapa nacional"
            className="lg:col-span-5 flex flex-col divide-y divide-slate-200 dark:divide-slate-800 lg:max-h-[640px]"
          >
            {/* Mobile Toggle */}
            <div className="lg:hidden px-4 py-2.5 bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
                Unidades listadas ({filtered.establishments.length})
              </span>
              <button
                type="button"
                onClick={() => setMobileListExpanded((v) => !v)}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-100 inline-flex items-center gap-1 cursor-pointer"
              >
                {mobileListExpanded ? "Recolher" : "Expandir"}
              </button>
            </div>

            <div className={`${mobileListExpanded ? "flex" : "hidden lg:flex"} flex-col flex-1 overflow-hidden divide-y divide-slate-200 dark:divide-slate-800`}>
              {/* Selected Establishment Summary Card (§10.2) */}
              {selectedEntry && (
                <div
                  data-testid="selected-establishment-card"
                  className="p-4 bg-slate-50/70 dark:bg-slate-800/40 space-y-3 shrink-0"
                >
                  <div className="flex items-start gap-3">
                    {(() => {
                      const logoUrl =
                        selectedEntry.group?.officialLogoUrl || selectedEntry.company?.logoUrl;
                      const displayName =
                        selectedEntry.group?.tradeName ||
                        selectedEntry.company?.name ||
                        selectedEntry.establishment.unitName;
                      if (logoUrl) {
                        return (
                          <img
                            src={logoUrl}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-xl object-contain bg-white border border-slate-200 dark:border-slate-700 p-1 shrink-0"
                          />
                        );
                      }
                      return (
                        <div className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-black text-xs shrink-0">
                          {displayName.slice(0, 2).toUpperCase()}
                        </div>
                      );
                    })()}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                          Unidade selecionada
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${
                            getEstablishmentCategoryMeta(
                              selectedEntry.establishment.categoryGroup
                            ).badgeClass
                          }`}
                        >
                          {selectedEntry.establishment.establishmentType}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-50 leading-snug">
                        {selectedEntry.establishment.unitName}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {selectedEntry.establishment.city}, {selectedEntry.establishment.state}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Relations & Operational Details */}
                  <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {selectedEntry.group && (
                        <Link
                          to={`/grupo/${selectedEntry.group.slug}`}
                          className="inline-flex items-center gap-1 font-bold text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          <Layers className="w-3 h-3" />
                          <span>{selectedEntry.group.tradeName}</span>
                        </Link>
                      )}
                      {selectedEntry.company && (
                        <>
                          {selectedEntry.group && <span aria-hidden="true">·</span>}
                          <Link
                            to={`/empresa/${selectedEntry.company.slug || selectedEntry.company.id}`}
                            className="font-semibold hover:underline"
                          >
                            {selectedEntry.company.name}
                          </Link>
                        </>
                      )}
                    </div>

                    {selectedEntry.brands.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-600 dark:text-slate-400">
                        <Tag className="w-3 h-3 shrink-0" />
                        <span>Marcas:</span>
                        {selectedEntry.brands.map((b, idx) => (
                          <React.Fragment key={b.id}>
                            {idx > 0 && <span aria-hidden="true">·</span>}
                            <Link
                              to={`/marca/${b.slug || b.id}`}
                              className="font-bold text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              {b.name}
                            </Link>
                          </React.Fragment>
                        ))}
                      </div>
                    )}

                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        Atividade principal:{" "}
                      </span>
                      {selectedEntry.principalActivity?.activityName ||
                        selectedEntry.establishment.economicTaxonomy.segment}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        {selectedEntry.establishment.locationAccuracy === "exata" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : selectedEntry.establishment.locationAccuracy === "aproximada" ? (
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>
                          {getLocationAccuracyLabel(selectedEntry.establishment.locationAccuracy)}
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {getRelationshipTypeLabel(selectedEntry.establishment.relationshipType)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {getOperationalStatusLabel(selectedEntry.establishment.operationalStatus)}
                      </span>
                    </div>

                    <Link
                      to={`/unidade/${selectedEntry.establishment.slug || selectedEntry.establishment.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shrink-0"
                    >
                      <span>Abrir página da unidade</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}

              {/* Scrollable Synchronized List */}
              {filtered.establishments.length > 0 ? (
                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.establishments.slice(0, visibleLimit).map((entry) => {
                    const est = entry.establishment;
                    const isSelected = selectedEntry?.establishment.id === est.id;
                    const catMeta = getEstablishmentCategoryMeta(est.categoryGroup);
                    const isPendingLoc = !est.coordinates || est.locationAccuracy === "pendente";

                    return (
                      <div
                        key={est.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => centerMapOnEntry(entry)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            centerMapOnEntry(entry);
                          }
                        }}
                        className={`px-4 py-3 flex items-center justify-between gap-2.5 cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-blue-50/75 dark:bg-blue-950/40"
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
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                            {entry.group?.tradeName || entry.company?.name || ""} · {est.city}/{est.state}
                            {" · "}
                            {est.establishmentType}
                            {isPendingLoc ? " · Mapa pendente" : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${catMeta.badgeClass}`}>
                            {catMeta.shortLabel}
                          </span>
                          <Link
                            to={`/unidade/${est.slug || est.id}`}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Abrir página de ${est.unitName}`}
                            className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}

                  {visibleLimit < filtered.establishments.length && (
                    <div className="p-3 text-center bg-slate-50/50 dark:bg-slate-900">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((v) => v + LIST_PAGE_SIZE)}
                        className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer tabular-nums"
                      >
                        Carregar mais unidades ({filtered.establishments.length - visibleLimit} restantes)
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-8 text-center space-y-2.5">
                  <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Nenhuma unidade encontrada com estes filtros
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Ajuste os critérios de busca ou limpe os filtros para visualizar todas as unidades mapeadas.
                  </p>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : (
        /* Full Directory List Mode (§21.1) */
        <div className="p-4 sm:p-6 space-y-6">
          {/* Matched Business Groups Strip */}
          {filtered.matchedGroups.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Grupos empresariais correspondentes ({filtered.matchedGroups.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filtered.matchedGroups.slice(0, 12).map((grp) => (
                  <Link
                    key={grp.id}
                    to={`/grupo/${grp.slug}`}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-blue-400 dark:hover:border-blue-600 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {grp.officialLogoUrl ? (
                        <img
                          src={grp.officialLogoUrl}
                          alt={grp.tradeName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-1 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center font-black text-xs shrink-0">
                          {grp.tradeName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-900 dark:text-slate-50 truncate">
                          {grp.tradeName}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                          Grupo Empresarial · {grp.economicSectors[0] || "Multissetorial"} ·{" "}
                          {establishmentCountByGroup.get(grp.id) || 0} unidade(s) neste filtro
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Establishments Grid */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Unidades e estabelecimentos ({filtered.establishments.length})
            </h3>
            {filtered.establishments.length > 0 ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {filtered.establishments.slice(0, visibleLimit).map((entry) => {
                    const est = entry.establishment;
                    const catMeta = getEstablishmentCategoryMeta(est.categoryGroup);
                    return (
                      <div
                        key={est.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-bold ${catMeta.badgeClass}`}
                            >
                              {est.establishmentType}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {getRelationshipTypeLabel(est.relationshipType)}
                            </span>
                          </div>
                          <h4 className="text-sm font-black text-slate-900 dark:text-slate-50 leading-snug">
                            {est.unitName}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {entry.company?.name || ""}
                            {entry.group ? ` · ${entry.group.tradeName}` : ""}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {est.city}, {est.state}
                            </span>
                          </p>
                          <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                            {entry.principalActivity?.activityName || est.economicTaxonomy.segment}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-500 dark:text-slate-400">
                            {getOperationalStatusLabel(est.operationalStatus)}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setViewMode("map");
                                centerMapOnEntry(entry);
                              }}
                              className="text-blue-700 dark:text-blue-400 font-bold hover:underline cursor-pointer"
                            >
                              Ver no mapa
                            </button>
                            <Link
                              to={`/unidade/${est.slug || est.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold"
                            >
                              <span>Abrir</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {visibleLimit < filtered.establishments.length && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((v) => v + LIST_PAGE_SIZE)}
                      className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer tabular-nums"
                    >
                      Carregar mais unidades ({filtered.establishments.length - visibleLimit} restantes)
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Nenhuma unidade correspondente encontrada
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  Limpar filtros
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
