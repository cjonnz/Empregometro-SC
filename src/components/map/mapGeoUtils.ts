import type { LngLatBoundsLike } from "maplibre-gl";
import type {
  BrazilRegion,
  Company,
  NationalDirectoryDataset,
  UFState,
} from "../../types";
import { BRAZIL_STATES } from "../../data/brazilLocations";
import { getCompanyDisplayScore, normalizeLocationName } from "../../lib/companyMetrics";
import { computeProportionalBubbleRadius, getMarkerDotColor, type MapThemeMode } from "./mapPalettes";

export interface StateAggMetrics {
  uf: UFState;
  name: string;
  region: BrazilRegion;
  capital: string;
  ibgeCode: string;
  companiesCount: number;
  establishmentsCount: number;
  approvedReviewsCount: number;
  municipalitiesWithRecords: number;
  avgRating: number;
}

export interface MunicipalityAggMetrics {
  key: string;
  uf: UFState;
  cityName: string;
  cityIbgeId?: string;
  companiesCount: number;
  establishmentsCount: number;
  approvedReviewsCount: number;
  avgRating: number;
}

export interface HoverTip {
  title: string;
  companiesCount: number;
  unitsCount?: number;
  avgRating?: number;
  x: number;
  y: number;
  containerWidth: number;
  containerHeight: number;
}

export interface ProjectedUfLabel {
  uf: UFState;
  stateName: string;
  region: BrazilRegion;
  companiesCount: number;
  establishmentsCount: number;
  avgRating: number;
  x: number;
  y: number;
}

export interface ProjectedCityLabel {
  key: string;
  uf: UFState;
  cityName: string;
  cityIbgeId?: string;
  companiesCount: number;
  avgRating: number;
  isCapital: boolean;
  x: number;
  y: number;
}

export interface HubBubblePoint {
  key: string;
  uf: UFState;
  cityName: string;
  cityIbgeId?: string;
  lng: number;
  lat: number;
  companiesCount: number;
  unitsCount: number;
  totalPresence: number;
  avgRating: number;
  radius: number;
}

export interface GlobalSearchOption {
  id: string;
  type: "uf" | "city" | "company";
  label: string;
  sublabel: string;
  uf: UFState;
  cityName?: string;
  cityIbgeId?: string;
  companyId?: string;
  rating?: number;
}

export type MapLevel = "brasil" | "estado" | "municipio" | "empresa";

export const BRAZIL_DEFAULT_BOUNDS: LngLatBoundsLike = [
  [-74.4, -34.1],
  [-34.3, 5.6],
];

export const CAPITAL_ZOOM_DELTA = 0.45;
export const CITY_ZOOM_DELTA = 1.05;

export function getBrazilFitPadding(containerWidth: number) {
  if (containerWidth > 0 && containerWidth < 640) {
    return { top: 20, bottom: 20, left: 16, right: 16 };
  }
  if (containerWidth > 0 && containerWidth < 768) {
    return { top: 24, bottom: 24, left: 24, right: 24 };
  }
  return { top: 28, bottom: 28, left: 32, right: 56 };
}

export function formatCompaniesCountLabel(count: number, unitsCount?: number): string {
  const empStr =
    count === 0
      ? "0 empresas cadastradas"
      : count === 1
      ? "1 empresa cadastrada"
      : `${count} empresas cadastradas`;
  if (unitsCount && unitsCount > 0) {
    const unitStr = unitsCount === 1 ? "1 unidade" : `${unitsCount} unidades`;
    return `${empStr} · ${unitStr}`;
  }
  return empStr;
}

export function computeFeatureBounds(geometry: any): [[number, number], [number, number]] | null {
  if (!geometry || !geometry.coordinates) return null;
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (coords: any) => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const [lng, lat] = coords;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      return;
    }
    for (const child of coords) {
      visit(child);
    }
  };

  visit(geometry.coordinates);
  if (!Number.isFinite(minLng) || !Number.isFinite(minLat)) return null;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

export function computeLargestRingCenterAndArea(
  geometry: any
): { lng: number; lat: number; area: number } | null {
  if (!geometry || !geometry.coordinates) return null;
  const polygons: number[][][][] =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;

  let bestArea = -1;
  let bestLng = 0;
  let bestLat = 0;

  for (const poly of polygons) {
    if (!Array.isArray(poly) || poly.length === 0) continue;
    const outer = poly[0];
    if (!Array.isArray(outer) || outer.length === 0) continue;
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;

    for (const pt of outer) {
      if (!Array.isArray(pt) || pt.length < 2) continue;
      const [lng, lat] = pt;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    if (!Number.isFinite(minLng)) continue;
    const area = (maxLng - minLng) * (maxLat - minLat);
    if (area > bestArea) {
      bestArea = area;
      bestLng = (minLng + maxLng) / 2;
      bestLat = (minLat + maxLat) / 2;
    }
  }

  return bestArea >= 0 ? { lng: bestLng, lat: bestLat, area: bestArea } : null;
}

export function buildHubBubbles(
  approvedCompanies: Company[],
  directoryDataset: NationalDirectoryDataset | undefined,
  stateCentroidsByUf: Map<UFState, { lng: number; lat: number }>
): HubBubblePoint[] {
  const capitalCoordsByKey = new Map<string, { lng: number; lat: number }>();
  for (const st of BRAZIL_STATES) {
    capitalCoordsByKey.set(`${st.uf}::${normalizeLocationName(st.capital)}`, {
      lng: st.capitalCoords[0],
      lat: st.capitalCoords[1],
    });
  }

  const buckets = new Map<
    string,
    {
      key: string;
      uf: UFState;
      cityName: string;
      cityIbgeId?: string;
      lngSum: number;
      latSum: number;
      coordSamples: number;
      companiesSet: Set<string>;
      unitsCount: number;
      ratingWeightedSum: number;
      ratingWeightTotal: number;
    }
  >();

  const ensureBucket = (uf: UFState, cityName: string, ibgeId?: string) => {
    const norm = normalizeLocationName(cityName);
    if (!norm) return null;
    const key = `${uf}::${norm}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        key,
        uf,
        cityName,
        cityIbgeId: ibgeId,
        lngSum: 0,
        latSum: 0,
        coordSamples: 0,
        companiesSet: new Set<string>(),
        unitsCount: 0,
        ratingWeightedSum: 0,
        ratingWeightTotal: 0,
      };
      buckets.set(key, b);
    } else if (!b.cityIbgeId && ibgeId) {
      b.cityIbgeId = ibgeId;
    }
    return b;
  };

  for (const comp of approvedCompanies) {
    const b = ensureBucket(comp.state, comp.cityName, comp.cityIbgeId);
    if (!b) continue;
    b.companiesSet.add(comp.id);
    if (
      comp.coordinates &&
      Number.isFinite(comp.coordinates.lng) &&
      Number.isFinite(comp.coordinates.lat)
    ) {
      b.lngSum += comp.coordinates.lng;
      b.latSum += comp.coordinates.lat;
      b.coordSamples += 1;
    }
    const ds = getCompanyDisplayScore(comp);
    if (ds.score !== null && ds.score > 0) {
      const w = Math.max(1, Number(comp.ratingsCount || 0));
      b.ratingWeightedSum += ds.score * w;
      b.ratingWeightTotal += w;
    }
  }

  if (directoryDataset?.establishments) {
    for (const est of directoryDataset.establishments) {
      if (est.operationalStatus === "encerrado" || est.operationalStatus === "desativado") {
        continue;
      }
      const b = ensureBucket(est.state, est.city, est.cityIbgeId);
      if (!b) continue;
      b.unitsCount += 1;
      if (
        est.coordinates &&
        est.locationAccuracy !== "pendente" &&
        Number.isFinite(est.coordinates.lng) &&
        Number.isFinite(est.coordinates.lat)
      ) {
        b.lngSum += est.coordinates.lng;
        b.latSum += est.coordinates.lat;
        b.coordSamples += 1;
      }
    }
  }

  const out: HubBubblePoint[] = [];
  for (const b of buckets.values()) {
    const capFallback = capitalCoordsByKey.get(b.key);
    const ufFallback = !capFallback ? stateCentroidsByUf.get(b.uf) : undefined;
    let lng: number | null = null;
    let lat: number | null = null;
    if (b.coordSamples > 0) {
      lng = b.lngSum / b.coordSamples;
      lat = b.latSum / b.coordSamples;
    } else if (capFallback) {
      lng = capFallback.lng;
      lat = capFallback.lat;
    } else if (ufFallback && b.unitsCount > 0) {
      lng = ufFallback.lng;
      lat = ufFallback.lat;
    }
    if (lng === null || lat === null) continue;

    const companiesCount = b.companiesSet.size;
    const totalPresence = Math.max(companiesCount, b.unitsCount);
    const avgRating =
      b.ratingWeightTotal > 0
        ? Number((b.ratingWeightedSum / b.ratingWeightTotal).toFixed(2))
        : 0;

    out.push({
      key: b.key,
      uf: b.uf,
      cityName: b.cityName,
      cityIbgeId: b.cityIbgeId,
      lng,
      lat,
      companiesCount,
      unitsCount: b.unitsCount,
      totalPresence,
      avgRating,
      radius: computeProportionalBubbleRadius(totalPresence),
    });
  }

  return out.sort((a, b) => b.totalPresence - a.totalPresence);
}

export function buildHubsGeoJson(
  hubs: HubBubblePoint[],
  theme: MapThemeMode
) {
  return {
    type: "FeatureCollection" as const,
    features: hubs.map((h) => ({
      type: "Feature" as const,
      id: h.key,
      geometry: {
        type: "Point" as const,
        coordinates: [h.lng, h.lat],
      },
      properties: {
        key: h.key,
        uf: h.uf,
        cityName: h.cityName,
        cityIbgeId: h.cityIbgeId || "",
        companiesCount: h.companiesCount,
        unitsCount: h.unitsCount,
        totalPresence: h.totalPresence,
        avgRating: h.avgRating,
        radius: h.radius,
        dotColor: getMarkerDotColor(h.totalPresence, h.avgRating, theme),
      },
    })),
  };
}

export function buildEstablishmentsPointsGeoJson(
  directoryDataset: NationalDirectoryDataset | undefined
) {
  const ests = directoryDataset?.establishments || [];
  const features = ests
    .filter(
      (est) =>
        est.operationalStatus !== "encerrado" &&
        est.operationalStatus !== "desativado" &&
        est.coordinates &&
        est.locationAccuracy !== "pendente" &&
        Number.isFinite(est.coordinates.lng) &&
        Number.isFinite(est.coordinates.lat)
    )
    .map((est) => ({
      type: "Feature" as const,
      id: est.id,
      geometry: {
        type: "Point" as const,
        coordinates: [est.coordinates!.lng, est.coordinates!.lat],
      },
      properties: {
        id: est.id,
        slug: est.slug || est.id,
        unitName: est.unitName,
        companyId: est.companyId || "",
        cityName: est.city,
        cityIbgeId: est.cityIbgeId || "",
        uf: est.state,
        categoryGroup: est.categoryGroup,
      },
    }));

  return {
    type: "FeatureCollection" as const,
    features,
  };
}
