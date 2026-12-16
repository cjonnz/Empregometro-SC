import { BRAZIL_STATES } from "../data/brazilLocations";
import { normalizeLocationName } from "./companyMetrics";
import { Company } from "../types";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface GeoPosition extends GeoPoint {
  accuracyMeters?: number;
}

export interface ResolvedCoordinates extends GeoPoint {
  precision: "unidade" | "bairro" | "municipio" | "estado";
}

export interface NearbyCompanyMatch {
  company: Company;
  distanceKm: number;
  coordinates: ResolvedCoordinates;
}

const KNOWN_CITY_COORDS: Record<string, GeoPoint> = {
  "SC::joinville": { lat: -26.3044, lng: -48.8464 },
  "SC::florianopolis": { lat: -27.5954, lng: -48.5482 },
  "SC::blumenau": { lat: -26.9194, lng: -49.0661 },
  "SC::itajai": { lat: -26.9078, lng: -48.6619 },
  "SC::jaragua do sul": { lat: -26.4851, lng: -49.0713 },
  "PR::curitiba": { lat: -25.4284, lng: -49.2733 },
  "SP::sao paulo": { lat: -23.5505, lng: -46.6333 },
  "RJ::rio de janeiro": { lat: -22.9068, lng: -43.1729 },
  "MG::belo horizonte": { lat: -19.9191, lng: -43.9378 },
  "RS::porto alegre": { lat: -30.0346, lng: -51.2177 },
};

export function resolveCompanyCoordinates(company: Company): ResolvedCoordinates | null {
  if (
    company.coordinates &&
    Number.isFinite(company.coordinates.lat) &&
    Number.isFinite(company.coordinates.lng)
  ) {
    return {
      lat: company.coordinates.lat,
      lng: company.coordinates.lng,
      precision: company.coordinates.precision,
    };
  }

  const cityKey = `${company.state}::${normalizeLocationName(company.cityName)}`;
  if (KNOWN_CITY_COORDS[cityKey]) {
    return {
      ...KNOWN_CITY_COORDS[cityKey],
      precision: "municipio",
    };
  }

  const st = BRAZIL_STATES.find((s) => s.uf === company.state);
  if (st?.capitalCoords) {
    return {
      lng: st.capitalCoords[0],
      lat: st.capitalCoords[1],
      precision: "estado",
    };
  }

  return null;
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateHaversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function formatDistanceKm(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.max(50, Math.round(distanceKm * 1000))} m`;
  }
  if (distanceKm < 10) {
    return `${distanceKm.toFixed(1).replace(".", ",")} km`;
  }
  return `${Math.round(distanceKm)} km`;
}

export function findNearestCompanies(
  companies: Company[],
  position: GeoPosition,
  options?: { radiusKm?: number | null; limit?: number }
): NearbyCompanyMatch[] {
  const radiusKm = options?.radiusKm ?? null;
  const limit = options?.limit ?? 6;

  const matches: NearbyCompanyMatch[] = [];
  for (const company of companies) {
    const coords = resolveCompanyCoordinates(company);
    if (!coords) continue;
    const distanceKm = calculateHaversineDistanceKm(position, coords);
    if (radiusKm !== null && radiusKm > 0 && distanceKm > radiusKm) continue;
    matches.push({
      company,
      distanceKm,
      coordinates: coords,
    });
  }

  matches.sort((a, b) => {
    const distDiff = a.distanceKm - b.distanceKm;
    if (Math.abs(distDiff) > 0.05) return distDiff;
    if ((b.company.ratingsCount || 0) !== (a.company.ratingsCount || 0)) {
      return (b.company.ratingsCount || 0) - (a.company.ratingsCount || 0);
    }
    return (b.company.overallRating || 0) - (a.company.overallRating || 0);
  });

  return matches.slice(0, limit);
}
