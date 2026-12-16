import React, { useEffect, useMemo, useRef, useState } from "react";
import type { BrazilRegion, UFState } from "../types";
import { BRAZIL_STATES } from "../data/brazilLocations";
import { useTheme } from "../context/ThemeContext";
import type { HubBubblePoint } from "./map/mapGeoUtils";
import {
  DENSITY_TIERS,
  RATING_TIERS,
  REGION_MAP_PALETTE,
  getDensityTierId,
  getMarkerDotColor,
  getRatingTierId,
  type DensityTierId,
  type MapColorMode,
  type RatingTierId,
} from "./map/mapPalettes";

export {
  DENSITY_TIERS,
  RATING_TIERS,
  REGION_MAP_PALETTE,
  getDensityTierId,
  getMarkerDotColor,
  getRatingTierId,
  type DensityTierId,
  type MapColorMode,
  type RatingTierId,
};

interface GeoFeature {
  type: string;
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: any;
  };
  properties: Record<string, any>;
}

interface FeatureCollection {
  type: string;
  features: GeoFeature[];
}

interface BrazilVectorSvgMapProps {
  statesGeoJson: FeatureCollection;
  municipalGeoJson: FeatureCollection;
  hubBubbles?: HubBubblePoint[];
  selectedUf: UFState | null;
  selectedCityIbgeId?: string;
  hoveredCityKey?: string | null;
  mapMode?: MapColorMode;
  highlightedRegion?: BrazilRegion | null;
  highlightedRatingTier?: RatingTierId | null;
  highlightedDensityTier?: DensityTierId | null;
  svgZoom?: number;
  onSelectUf: (uf: UFState) => void;
  onSelectCity: (cityName: string, ibgeId?: string, ufOverride?: UFState) => void;
  onHoverCityKey?: (key: string | null) => void;
  onBackgroundClick: () => void;
}

interface HoverState {
  title: string;
  companiesCount: number;
  unitsCount?: number;
  x: number;
  y: number;
  containerWidth: number;
  containerHeight: number;
}

function formatCompaniesCountLabel(count: number, unitsCount?: number): string {
  const empLabel =
    count === 0
      ? "0 empresas cadastradas"
      : count === 1
      ? "1 empresa cadastrada"
      : `${count} empresas cadastradas`;
  if (unitsCount && unitsCount > 0) {
    return `${empLabel} · ${unitsCount} unidade(s)`;
  }
  return empLabel;
}

const SVG_WIDTH = 760;
const SVG_HEIGHT = 590;
const SVG_SIDE_PAD = 24;
const SVG_TOP_PAD = 20;
const SVG_BOTTOM_PAD = 22;

function toMercatorY(latDeg: number): number {
  const clamped = Math.max(-85, Math.min(85, latDeg));
  const rad = (clamped * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function getRingBounds(ring: number[][]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const pt of ring) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const x = (pt[0] * Math.PI) / 180;
    const y = toMercatorY(pt[1]);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  return { minX, maxX, minY, maxY };
}

function getFeatureBoundsAndAnchor(feature: GeoFeature) {
  const geom = feature.geometry;
  if (!geom || !geom.coordinates) return null;

  const polygons: number[][][][] =
    geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  let bestArea = -1;
  let anchorX = 0;
  let anchorY = 0;

  for (const poly of polygons) {
    if (!Array.isArray(poly) || poly.length === 0) continue;
    const outerRing = poly[0];
    if (!Array.isArray(outerRing) || outerRing.length === 0) continue;
    const rb = getRingBounds(outerRing);
    if (!Number.isFinite(rb.minX)) continue;

    minX = Math.min(minX, rb.minX);
    maxX = Math.max(maxX, rb.maxX);
    minY = Math.min(minY, rb.minY);
    maxY = Math.max(maxY, rb.maxY);

    const area = (rb.maxX - rb.minX) * (rb.maxY - rb.minY);
    if (area > bestArea) {
      bestArea = area;
      anchorX = (rb.minX + rb.maxX) / 2;
      anchorY = (rb.minY + rb.maxY) / 2;
    }
  }

  if (!Number.isFinite(minX)) return null;
  return {
    minX,
    maxX,
    minY,
    maxY,
    anchorX,
    anchorY,
    bestArea,
    spanX: maxX - minX,
  };
}

function buildSvgPath(
  feature: GeoFeature,
  projectPoint: (lng: number, lat: number) => [number, number]
): string {
  const geom = feature.geometry;
  if (!geom || !geom.coordinates) return "";

  const polygons: number[][][][] =
    geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;

  const segments: string[] = [];

  for (const poly of polygons) {
    if (!Array.isArray(poly)) continue;
    for (const ring of poly) {
      if (!Array.isArray(ring) || ring.length < 2) continue;
      let ringCmd = "";
      for (let i = 0; i < ring.length; i++) {
        const pt = ring[i];
        if (!Array.isArray(pt) || pt.length < 2) continue;
        const [px, py] = projectPoint(pt[0], pt[1]);
        ringCmd += `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
      }
      if (ringCmd) {
        segments.push(`${ringCmd}Z`);
      }
    }
  }

  return segments.join(" ");
}

function getMunicipalityFillColor(
  companiesCount: number,
  avgRating: number,
  mapMode: MapColorMode,
  isHovered: boolean,
  isSelected: boolean,
  isDark: boolean
): string {
  if (isSelected) return isDark ? "#38BDF8" : "#1E40AF";
  if (mapMode === "rating") {
    const tierId = getRatingTierId(companiesCount, avgRating);
    const tier = RATING_TIERS.find((t) => t.id === tierId) || RATING_TIERS[0];
    if (isDark) return isHovered ? tier.darkHoverFill : tier.darkFill;
    return isHovered ? tier.hoverFill : tier.fill;
  }
  const dTierId = getDensityTierId(companiesCount);
  const dTier = DENSITY_TIERS.find((t) => t.id === dTierId) || DENSITY_TIERS[0];
  if (isDark) return isHovered ? dTier.darkHoverFill : dTier.darkFill;
  return isHovered ? dTier.hoverFill : dTier.fill;
}

export const BrazilVectorSvgMap: React.FC<BrazilVectorSvgMapProps> = ({
  statesGeoJson,
  municipalGeoJson,
  hubBubbles = [],
  selectedUf,
  selectedCityIbgeId,
  hoveredCityKey,
  mapMode = "density",
  highlightedRegion,
  highlightedRatingTier,
  highlightedDensityTier,
  svgZoom = 1,
  onSelectUf,
  onSelectCity,
  onHoverCityKey,
  onBackgroundClick,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hoverTip, setHoverTip] = useState<HoverState | null>(null);

  useEffect(() => {
    setHoverTip(null);
    setHoveredKey(null);
  }, [selectedUf, selectedCityIbgeId]);

  const clampedZoom = Math.max(1, svgZoom);

  const showMunicipalities = Boolean(
    municipalGeoJson?.features &&
      municipalGeoJson.features.length > 0 &&
      (selectedUf || clampedZoom >= 1.55)
  );

  const selectedStateFeatures = useMemo(() => {
    if (!selectedUf) return [];
    return statesGeoJson.features.filter((f) => f.properties?.uf === selectedUf);
  }, [statesGeoJson, selectedUf]);

  const projection = useMemo(() => {
    const scopeFeatures =
      selectedUf && showMunicipalities
        ? municipalGeoJson.features
        : selectedUf && selectedStateFeatures.length > 0
        ? selectedStateFeatures
        : statesGeoJson.features;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const feat of scopeFeatures) {
      const b = getFeatureBoundsAndAnchor(feat);
      if (!b) continue;
      minX = Math.min(minX, b.minX);
      maxX = Math.max(maxX, b.maxX);
      minY = Math.min(minY, b.minY);
      maxY = Math.max(maxY, b.maxY);
    }

    if (!Number.isFinite(minX) || maxX === minX || maxY === minY) {
      minX = (-74 * Math.PI) / 180;
      maxX = (-34 * Math.PI) / 180;
      minY = toMercatorY(-34);
      maxY = toMercatorY(5.5);
    }

    const innerW = SVG_WIDTH - SVG_SIDE_PAD * 2;
    const innerH = SVG_HEIGHT - SVG_TOP_PAD - SVG_BOTTOM_PAD;
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const baseScale = Math.min(innerW / spanX, innerH / spanY);
    const scale = selectedUf ? baseScale : baseScale * clampedZoom;

    const offsetX = (SVG_WIDTH - spanX * scale) / 2;
    const offsetY = SVG_TOP_PAD + (innerH - spanY * scale) / 2;

    const projectPoint = (lng: number, lat: number): [number, number] => {
      const mx = (lng * Math.PI) / 180;
      const my = toMercatorY(lat);
      const px = offsetX + (mx - minX) * scale;
      const py = offsetY + (maxY - my) * scale;
      return [px, py];
    };

    const projectMercator = (mx: number, my: number): [number, number] => {
      const px = offsetX + (mx - minX) * scale;
      const py = offsetY + (maxY - my) * scale;
      return [px, py];
    };

    return { projectPoint, projectMercator };
  }, [
    statesGeoJson,
    municipalGeoJson,
    selectedUf,
    selectedStateFeatures,
    showMunicipalities,
    clampedZoom,
  ]);

  const projectedStates = useMemo(() => {
    return statesGeoJson.features.map((feat) => {
      const uf = String(feat.properties?.uf || "") as UFState;
      const stateName = String(feat.properties?.stateName || uf);
      const region = (feat.properties?.region || "Sudeste") as BrazilRegion;
      const companiesCount = Number(feat.properties?.companiesCount || 0);
      const approvedReviewsCount = Number(feat.properties?.approvedReviewsCount || 0);
      const avgRating = Number(feat.properties?.avgRating || 0);
      const bounds = getFeatureBoundsAndAnchor(feat);
      const [labelX, labelY] = bounds
        ? projection.projectMercator(bounds.anchorX, bounds.anchorY)
        : [0, 0];
      const d = buildSvgPath(feat, projection.projectPoint);
      const smallState = bounds ? bounds.spanX < 0.065 : false;

      return {
        uf,
        stateName,
        region,
        companiesCount,
        approvedReviewsCount,
        avgRating,
        d,
        labelX,
        labelY,
        smallState,
      };
    });
  }, [statesGeoJson, projection]);

  const projectedMunicipalities = useMemo(() => {
    if (!showMunicipalities) return [];
    const majorSet = new Set<string>();
    for (const st of BRAZIL_STATES) {
      if (!selectedUf || st.uf === selectedUf) {
        majorSet.add(st.capital.toLowerCase());
        st.majorCities.slice(0, 4).forEach((c) => majorSet.add(c.toLowerCase()));
      }
    }

    return municipalGeoJson.features.map((feat) => {
      const codarea = String(feat.properties?.codarea || "");
      const uf = String(feat.properties?.uf || selectedUf || "") as UFState;
      const normName = String(feat.properties?.normName || "");
      const cityName = String(feat.properties?.cityName || `Município ${codarea}`);
      const companiesCount = Number(feat.properties?.companiesCount || 0);
      const approvedReviewsCount = Number(feat.properties?.approvedReviewsCount || 0);
      const avgRating = Number(feat.properties?.avgRating || 0);
      const bounds = getFeatureBoundsAndAnchor(feat);
      const [labelX, labelY] = bounds
        ? projection.projectMercator(bounds.anchorX, bounds.anchorY)
        : [0, 0];
      const d = buildSvgPath(feat, projection.projectPoint);
      const isMajor = majorSet.has(cityName.toLowerCase());

      return {
        codarea,
        uf,
        normName,
        cityKey: `${uf}::${normName}`,
        cityName,
        companiesCount,
        approvedReviewsCount,
        avgRating,
        d,
        labelX,
        labelY,
        area: bounds ? bounds.bestArea : 0,
        isMajor,
      };
    });
  }, [showMunicipalities, municipalGeoJson, projection, selectedUf]);

  const projectedHubs = useMemo(() => {
    if (showMunicipalities || selectedUf || hubBubbles.length === 0) return [];
    return hubBubbles
      .map((hub) => {
        const [x, y] = projection.projectPoint(hub.lng, hub.lat);
        if (x < 16 || x > SVG_WIDTH - 16 || y < 16 || y > SVG_HEIGHT - 16) return null;
        return {
          ...hub,
          x,
          y,
          svgRadius: Math.max(3.4, Math.min(11.5, 2.5 + Math.sqrt(hub.totalPresence) * 2.0)),
          fill: getMarkerDotColor(hub.totalPresence, hub.avgRating, theme),
        };
      })
      .filter((h): h is NonNullable<typeof h> => Boolean(h));
  }, [showMunicipalities, selectedUf, hubBubbles, projection, theme]);

  const visibleCityLabels = useMemo(() => {
    if (!showMunicipalities || projectedMunicipalities.length === 0) return [];
    const sorted = [...projectedMunicipalities].sort((a, b) => {
      if (b.companiesCount !== a.companiesCount) return b.companiesCount - a.companiesCount;
      if (a.isMajor !== b.isMajor) return a.isMajor ? -1 : 1;
      return b.area - a.area;
    });

    const placed: typeof sorted = [];
    const minDx = 66;
    const minDy = 18;

    for (const item of sorted) {
      if (
        item.labelX < 28 ||
        item.labelX > SVG_WIDTH - 28 ||
        item.labelY < 24 ||
        item.labelY > SVG_HEIGHT - 58
      ) {
        continue;
      }
      const overlaps = placed.some(
        (p) => Math.abs(p.labelX - item.labelX) < minDx && Math.abs(p.labelY - item.labelY) < minDy
      );
      if (!overlaps) {
        placed.push(item);
        if (placed.length >= 26) break;
      }
    }
    return placed;
  }, [showMunicipalities, projectedMunicipalities]);

  const visibleCapitals = useMemo(() => {
    if (selectedUf || showMunicipalities || clampedZoom < 1.25) return [];
    const placed: Array<{ uf: UFState; capital: string; x: number; y: number }> = [];
    for (const st of BRAZIL_STATES) {
      if (highlightedRegion && highlightedRegion !== st.region) continue;
      const [x, y] = projection.projectPoint(st.capitalCoords[0], st.capitalCoords[1]);
      if (x < 24 || x > SVG_WIDTH - 24 || y < 24 || y > SVG_HEIGHT - 56) continue;
      const overlaps = placed.some(
        (p) => Math.abs(p.x - x) < 58 && Math.abs(p.y - y) < 16
      );
      if (!overlaps) {
        placed.push({ uf: st.uf, capital: st.capital, x, y });
      }
    }
    return placed;
  }, [selectedUf, showMunicipalities, clampedZoom, highlightedRegion, projection]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full flex items-center justify-center select-none bg-[#EBF2F7] dark:bg-[#0B1324]"
      onMouseLeave={() => {
        setHoveredKey(null);
        setHoverTip(null);
        if (onHoverCityKey) onHoverCityKey(null);
      }}
    >
      <svg
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full max-h-[640px]"
        role="img"
        aria-label={
          selectedUf
            ? `Mapa do estado ${selectedUf} dividido por municípios do IBGE`
            : "Mapa real do Brasil dividido pelos 27 estados e 5 regiões"
        }
        onClick={(e) => {
          if (e.target === e.currentTarget && selectedUf) {
            onBackgroundClick();
          }
        }}
      >
        <defs>
          <filter id="brazilCoastShadow" x="-6%" y="-6%" width="112%" height="112%">
            <feDropShadow
              dx="0"
              dy="4"
              stdDeviation="6"
              floodColor={isDark ? "#020617" : "#64748B"}
              floodOpacity={isDark ? "0.5" : "0.16"}
            />
          </filter>
        </defs>

        <rect
          x={0}
          y={0}
          width={SVG_WIDTH}
          height={SVG_HEIGHT}
          fill="transparent"
          onMouseEnter={() => {
            setHoveredKey(null);
            setHoverTip(null);
            if (onHoverCityKey) onHoverCityKey(null);
          }}
          onClick={() => {
            if (selectedUf) onBackgroundClick();
          }}
        />

        {/* Level 1 or Level 2 State Polygons */}
        <g filter={!showMunicipalities && !selectedUf ? "url(#brazilCoastShadow)" : undefined}>
        {!showMunicipalities &&
          projectedStates.map((st) => {
            if (!st.d) return null;
            const palette = REGION_MAP_PALETTE[st.region] || REGION_MAP_PALETTE.Sudeste;
            const isSelected = selectedUf === st.uf;
            const isHovered = hoveredKey === `uf:${st.uf}`;

            const ratingTier = getRatingTierId(st.companiesCount, st.avgRating);
            const densityTier = getDensityTierId(st.companiesCount);

            let isDimmed = false;
            if (!selectedUf) {
              if (mapMode === "regions" && highlightedRegion && highlightedRegion !== st.region) {
                isDimmed = true;
              } else if (
                mapMode === "rating" &&
                highlightedRatingTier &&
                highlightedRatingTier !== ratingTier
              ) {
                isDimmed = true;
              } else if (
                mapMode === "density" &&
                highlightedDensityTier &&
                highlightedDensityTier !== densityTier
              ) {
                isDimmed = true;
              }
            }

            let fill = isDark ? palette.darkFill : palette.fill;
            if (mapMode === "regions") {
              if (isDark) {
                fill = isSelected
                  ? palette.darkSelectedFill
                  : isHovered
                  ? palette.darkHoverFill
                  : palette.darkFill;
              } else {
                fill = isSelected
                  ? palette.selectedFill
                  : isHovered
                  ? palette.hoverFill
                  : palette.fill;
              }
            } else if (mapMode === "rating") {
              const tier = RATING_TIERS.find((t) => t.id === ratingTier) || RATING_TIERS[0];
              fill = isDark
                ? isHovered
                  ? tier.darkHoverFill
                  : tier.darkFill
                : isHovered
                ? tier.hoverFill
                : tier.fill;
            } else {
              const dTier = DENSITY_TIERS.find((t) => t.id === densityTier) || DENSITY_TIERS[0];
              fill = isDark
                ? isHovered
                  ? dTier.darkHoverFill
                  : dTier.darkFill
                : isHovered
                ? dTier.hoverFill
                : dTier.fill;
            }

            const showLabel = !selectedUf || isSelected;
            const highContrastDarkSurface =
              isDark ||
              (mapMode === "rating" && (ratingTier === "excellent" || ratingTier === "critical")) ||
              (mapMode === "density" && (densityTier === "mid" || densityTier === "high"));

            const stateStroke = isSelected
              ? isDark
                ? "#F8FAFC"
                : "#0F172A"
              : isHovered
              ? isDark
                ? "#38BDF8"
                : "#0F172A"
              : isDark
              ? "#0F172A"
              : "#FFFFFF";

            return (
              <g
                key={st.uf || st.stateName}
                className="cursor-pointer transition-opacity duration-150"
                style={{ opacity: isDimmed ? 0.22 : 1 }}
                tabIndex={0}
                role="button"
                aria-label={`Selecionar estado ${st.stateName} (${st.uf})`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (st.uf) onSelectUf(st.uf);
                }}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && st.uf) {
                    e.preventDefault();
                    onSelectUf(st.uf);
                  }
                }}
                onMouseEnter={(e) => {
                  const rect =
                    containerRef.current?.getBoundingClientRect() ||
                    e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                  setHoveredKey(`uf:${st.uf}`);
                  setHoverTip({
                    title: st.stateName,
                    companiesCount: st.companiesCount,
                    x: rect ? e.clientX - rect.left : st.labelX,
                    y: rect ? e.clientY - rect.top : st.labelY,
                    containerWidth: rect?.width || 640,
                    containerHeight: rect?.height || 520,
                  });
                }}
                onMouseMove={(e) => {
                  const rect =
                    containerRef.current?.getBoundingClientRect() ||
                    e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                  setHoveredKey(`uf:${st.uf}`);
                  setHoverTip({
                    title: st.stateName,
                    companiesCount: st.companiesCount,
                    x: rect ? e.clientX - rect.left : st.labelX,
                    y: rect ? e.clientY - rect.top : st.labelY,
                    containerWidth: rect?.width || 640,
                    containerHeight: rect?.height || 520,
                  });
                }}
                onMouseLeave={() => {
                  setHoveredKey(null);
                  setHoverTip(null);
                }}
              >
                <path
                  d={st.d}
                  fill={fill}
                  fillOpacity={selectedUf && !isSelected ? 0.2 : 0.96}
                  stroke={stateStroke}
                  strokeWidth={isSelected ? 2.4 : isHovered ? 2 : 1.35}
                  strokeLinejoin="round"
                />
                {showLabel && st.uf && (
                  <text
                    x={st.labelX}
                    y={st.labelY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    pointerEvents="none"
                    fontFamily="'Outfit', 'Plus Jakarta Sans', sans-serif"
                    fontSize={st.smallState && !isSelected ? 9 : 11.5}
                    fontWeight={800}
                    letterSpacing="-0.02em"
                    fill={isSelected || highContrastDarkSurface ? "#F8FAFC" : "#0F172A"}
                    stroke={
                      isSelected || highContrastDarkSurface
                        ? "rgba(15,23,42,0.9)"
                        : "rgba(255,255,255,0.96)"
                    }
                    strokeWidth={3.4}
                    paintOrder="stroke"
                  >
                    {st.uf}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* Proportional Hub Bubbles across Brazil */}
        {projectedHubs.map((hub) => (
          <g
            key={`svg-hub-${hub.key}`}
            className="cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onSelectCity(hub.cityName, hub.cityIbgeId, hub.uf);
            }}
            onMouseEnter={(e) => {
              const rect =
                containerRef.current?.getBoundingClientRect() ||
                e.currentTarget.ownerSVGElement?.getBoundingClientRect();
              setHoverTip({
                title: `${hub.cityName} (${hub.uf})`,
                companiesCount: hub.companiesCount,
                unitsCount: hub.unitsCount,
                x: rect ? e.clientX - rect.left : hub.x,
                y: rect ? e.clientY - rect.top : hub.y,
                containerWidth: rect?.width || 640,
                containerHeight: rect?.height || 520,
              });
            }}
            onMouseLeave={() => setHoverTip(null)}
          >
            <circle
              cx={hub.x}
              cy={hub.y}
              r={hub.svgRadius}
              fill={hub.fill}
              fillOpacity={0.9}
              stroke={isDark ? "#0F172A" : "#FFFFFF"}
              strokeWidth={1.8}
            />
          </g>
        ))}

        {/* Capitals Layer when zooming into National View */}
        {visibleCapitals.map((cap) => (
          <g key={`cap-${cap.uf}`} pointerEvents="none">
            <circle
              cx={cap.x}
              cy={cap.y}
              r={2.8}
              fill={isDark ? "#F8FAFC" : "#0F172A"}
              stroke={isDark ? "#0F172A" : "#FFFFFF"}
              strokeWidth={1.3}
            />
            <text
              x={cap.x}
              y={cap.y - 7}
              textAnchor="middle"
              fontFamily="'Plus Jakarta Sans', sans-serif"
              fontSize={9.5}
              fontWeight={700}
              fill={isDark ? "#F8FAFC" : "#0F172A"}
              stroke={isDark ? "rgba(15,23,42,0.9)" : "rgba(255,255,255,0.94)"}
              strokeWidth={2.8}
              paintOrder="stroke"
            >
              {cap.capital}
            </text>
          </g>
        ))}

        {/* Level 2 / 3 Municipal Polygons & Borders */}
        {showMunicipalities && (
          <g>
            {projectedMunicipalities.map((m) => {
              if (!m.d) return null;
              const isSelected = selectedCityIbgeId === m.codarea;
              const isHovered =
                hoveredKey === `city:${m.codarea}` ||
                Boolean(hoveredCityKey && hoveredCityKey === m.cityKey);
              const fill = getMunicipalityFillColor(
                m.companiesCount,
                m.avgRating,
                mapMode,
                isHovered,
                isSelected,
                isDark
              );

              const rTier = getRatingTierId(m.companiesCount, m.avgRating);
              const dTier = getDensityTierId(m.companiesCount);
              const isDimmed =
                (mapMode === "rating" &&
                  highlightedRatingTier &&
                  highlightedRatingTier !== rTier) ||
                (mapMode !== "rating" &&
                  highlightedDensityTier &&
                  highlightedDensityTier !== dTier);

              const muniStroke = isSelected
                ? isDark
                  ? "#F8FAFC"
                  : "#0F172A"
                : isHovered
                ? isDark
                  ? "#38BDF8"
                  : "#1D4ED8"
                : isDark
                ? "#334155"
                : "#94A3B8";

              return (
                <path
                  key={m.codarea}
                  d={m.d}
                  fill={fill}
                  fillOpacity={isDimmed ? 0.2 : 0.95}
                  stroke={muniStroke}
                  strokeWidth={isSelected ? 2.4 : isHovered ? 1.8 : 0.75}
                  strokeLinejoin="round"
                  className="cursor-pointer transition-opacity duration-150"
                  tabIndex={0}
                  role="button"
                  aria-label={`Selecionar município ${m.cityName}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectCity(m.cityName, m.codarea, m.uf);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectCity(m.cityName, m.codarea, m.uf);
                    }
                  }}
                  onMouseEnter={(e) => {
                    const rect =
                      containerRef.current?.getBoundingClientRect() ||
                      e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    setHoveredKey(`city:${m.codarea}`);
                    if (onHoverCityKey) onHoverCityKey(m.cityKey);
                    setHoverTip({
                      title: m.cityName,
                      companiesCount: m.companiesCount,
                      x: rect ? e.clientX - rect.left : m.labelX,
                      y: rect ? e.clientY - rect.top : m.labelY,
                      containerWidth: rect?.width || 640,
                      containerHeight: rect?.height || 520,
                    });
                  }}
                  onMouseMove={(e) => {
                    const rect =
                      containerRef.current?.getBoundingClientRect() ||
                      e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                    setHoveredKey(`city:${m.codarea}`);
                    if (onHoverCityKey) onHoverCityKey(m.cityKey);
                    setHoverTip({
                      title: m.cityName,
                      companiesCount: m.companiesCount,
                      x: rect ? e.clientX - rect.left : m.labelX,
                      y: rect ? e.clientY - rect.top : m.labelY,
                      containerWidth: rect?.width || 640,
                      containerHeight: rect?.height || 520,
                    });
                  }}
                  onMouseLeave={() => {
                    setHoveredKey(null);
                    setHoverTip(null);
                    if (onHoverCityKey) onHoverCityKey(null);
                  }}
                />
              );
            })}

            {visibleCityLabels.map((m) => {
              const dotColor = getMarkerDotColor(m.companiesCount, m.avgRating, theme);
              return (
                <g key={`city-lbl-${m.codarea}`} pointerEvents="none">
                  <circle
                    cx={m.labelX}
                    cy={m.labelY}
                    r={m.companiesCount >= 3 ? 4.2 : m.companiesCount > 0 ? 3.4 : 2}
                    fill={dotColor}
                    stroke={isDark ? "#0F172A" : "#FFFFFF"}
                    strokeWidth={1.4}
                  />
                  <text
                    x={m.labelX}
                    y={m.labelY - 8}
                    textAnchor="middle"
                    fontFamily="'Plus Jakarta Sans', sans-serif"
                    fontSize={m.companiesCount > 0 ? 10 : 9}
                    fontWeight={m.companiesCount > 0 ? 800 : 600}
                    fill={
                      isDark
                        ? m.companiesCount > 0
                          ? "#F8FAFC"
                          : "#CBD5E1"
                        : m.companiesCount > 0
                        ? "#0F172A"
                        : "#334155"
                    }
                    stroke={isDark ? "rgba(15,23,42,0.92)" : "rgba(255,255,255,0.96)"}
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {m.companiesCount > 0 && m.avgRating > 0
                      ? `${m.cityName} (${m.avgRating.toFixed(1)})`
                      : m.cityName}
                  </text>
                </g>
              );
            })}
          </g>
        )}
      </svg>

      {hoverTip && (
        <div
          data-testid="map-hover-tooltip"
          className="pointer-events-none absolute z-30 px-3 py-2 rounded-xl bg-white/95 dark:bg-slate-800/95 backdrop-blur-md text-slate-900 dark:text-slate-100 text-xs shadow-lg max-w-[230px] border border-slate-200/90 dark:border-slate-700"
          style={{
            left: Math.min(
              Math.max(12, hoverTip.x + 14),
              Math.max(12, hoverTip.containerWidth - 210)
            ),
            top:
              hoverTip.y < 76
                ? Math.min(hoverTip.containerHeight - 64, hoverTip.y + 16)
                : Math.max(12, hoverTip.y - 52),
          }}
        >
          <p className="font-display font-bold text-[13px] leading-tight text-slate-900 dark:text-slate-100 truncate">
            {hoverTip.title}
          </p>
          <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums whitespace-nowrap">
            {formatCompaniesCountLabel(hoverTip.companiesCount, hoverTip.unitsCount)}
          </p>
        </div>
      )}
    </div>
  );
};
