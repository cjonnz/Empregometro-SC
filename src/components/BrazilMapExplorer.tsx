import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Map as MapLibreMap, setWorkerUrl, type ExpressionSpecification } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { useTheme } from "../context/ThemeContext";
import { BrazilVectorSvgMap } from "./BrazilVectorSvgMap";
import {
  BrazilRegion,
  Company,
  NationalDirectoryDataset,
  UFState,
  SearchFilters,
} from "../types";
import brazilStatesRaw from "../data/brazilStatesGeo.json";
import {
  BRAZIL_STATES,
  IBGE_CODE_TO_UF,
  IBGE_UF_CODE_MAP,
  IbgeCityRecord,
  fetchCityRecordsByUF,
  fetchUfMunicipalitiesGeoJson,
} from "../data/brazilLocations";
import {
  normalizeLocationName,
  getCompanyDisplayScore,
} from "../lib/companyMetrics";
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
import {
  BRAZIL_DEFAULT_BOUNDS,
  CAPITAL_ZOOM_DELTA,
  CITY_ZOOM_DELTA,
  buildEstablishmentsPointsGeoJson,
  buildHubBubbles,
  buildHubsGeoJson,
  computeFeatureBounds,
  computeLargestRingCenterAndArea,
  formatCompaniesCountLabel,
  getBrazilFitPadding,
  type GlobalSearchOption,
  type HoverTip,
  type MapLevel,
  type MunicipalityAggMetrics,
  type ProjectedCityLabel,
  type ProjectedUfLabel,
  type StateAggMetrics,
} from "./map/mapGeoUtils";
import { MapTopControls, MapZoomControls } from "./map/MapTopControls";
import { MapLegendHud } from "./map/MapLegendHud";
import { MapStateDrawer } from "./map/MapStateDrawer";

interface BrazilMapExplorerProps {
  companies: Company[];
  directoryDataset?: NationalDirectoryDataset;
  onNavigateToSearch: (filters?: Partial<SearchFilters>) => void;
  externalSelectedUf?: UFState | null;
  externalSelectedCity?: { name: string; ibgeId?: string } | null;
  onLocationChange?: (location: {
    uf: UFState | null;
    city: { name: string; ibgeId?: string } | null;
  }) => void;
  onOpenNewReview?: (companyId?: string) => void;
  onOpenNewCompanyModal?: () => void;
}

export const BrazilMapExplorer: React.FC<BrazilMapExplorerProps> = ({
  companies,
  directoryDataset,
  onNavigateToSearch,
  externalSelectedUf,
  externalSelectedCity,
  onLocationChange,
  onOpenNewReview,
  onOpenNewCompanyModal,
}) => {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const minBrazilZoomRef = useRef(3.5);
  const hoveredStateIdRef = useRef<string | null>(null);
  const hoveredMuniIdRef = useRef<string | null>(null);
  const listHoveredMuniIdRef = useRef<string | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [minBrazilZoom, setMinBrazilZoom] = useState(3.5);
  const [mapZoom, setMapZoom] = useState(3.5);
  const [svgZoom, setSvgZoom] = useState(1);

  // Camada inicial orientada a dados (concentração + polos proporcionais)
  const [mapMode, setMapMode] = useState<MapColorMode>("density");
  const [selectedUf, setSelectedUf] = useState<UFState | null>(externalSelectedUf ?? null);
  const [selectedCity, setSelectedCity] = useState<{
    name: string;
    ibgeId?: string;
  } | null>(externalSelectedCity ?? null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);

  // Interactive Legend Cross-Highlighting
  const [pinnedRegion, setPinnedRegion] = useState<BrazilRegion | null>(null);
  const [hoveredRegion, setHoveredRegion] = useState<BrazilRegion | null>(null);
  const highlightedRegion = hoveredRegion ?? pinnedRegion;

  const [pinnedRatingTier, setPinnedRatingTier] = useState<RatingTierId | null>(null);
  const [hoveredRatingTier, setHoveredRatingTier] = useState<RatingTierId | null>(null);
  const highlightedRatingTier = hoveredRatingTier ?? pinnedRatingTier;

  const [pinnedDensityTier, setPinnedDensityTier] = useState<DensityTierId | null>(null);
  const [hoveredDensityTier, setHoveredDensityTier] = useState<DensityTierId | null>(null);
  const highlightedDensityTier = hoveredDensityTier ?? pinnedDensityTier;

  const [hoveredCityKey, setHoveredCityKey] = useState<string | null>(null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);

  const [stateDrawerTab, setStateDrawerTab] = useState<"cities" | "companies">("cities");
  const [stateSegmentFilter, setStateSegmentFilter] = useState<string>("");
  const [cityCompanySort, setCityCompanySort] = useState<
    "highest" | "lowest" | "most_reviewed"
  >("highest");

  const [projectedUfLabels, setProjectedUfLabels] = useState<ProjectedUfLabel[]>([]);
  const [projectedCityLabels, setProjectedCityLabels] = useState<ProjectedCityLabel[]>([]);

  const [searchTerm, setSearchTerm] = useState("");
  const [cityListFilter, setCityListFilter] = useState<"all" | "with_companies">("all");
  const [hoverTip, setHoverTip] = useState<HoverTip | null>(null);
  const [loadingUfGeometry, setLoadingUfGeometry] = useState(false);
  const [ufGeoError, setUfGeoError] = useState<string | null>(null);

  const ufGeoCacheRef = useRef<Map<UFState, { records: IbgeCityRecord[]; geoJson: any }>>(
    new Map()
  );
  const fetchingUfsRef = useRef<Set<UFState>>(new Set());
  const [visibleZoomUfs, setVisibleZoomUfs] = useState<UFState[]>([]);
  const [geoCacheRevision, setGeoCacheRevision] = useState(0);

  const [serverSummary, setServerSummary] = useState<{
    available: boolean;
    states?: Array<{
      uf: string;
      companiesCount: number;
      approvedReviewsCount: number;
      municipalitiesCount: number;
    }>;
    municipalities?: Array<{
      uf: string;
      cityName: string;
      cityIbgeId?: string;
      companiesCount: number;
      approvedReviewsCount: number;
    }>;
  } | null>(null);

  const approvedCompanies = useMemo(
    () => companies.filter((c) => !c.status || c.status === "approved"),
    [companies]
  );

  const { capitalNormSet, majorCityNormSet } = useMemo(() => {
    const caps = new Set<string>();
    const majors = new Set<string>();
    for (const st of BRAZIL_STATES) {
      caps.add(`${st.uf}::${normalizeLocationName(st.capital)}`);
      for (const mc of st.majorCities) {
        majors.add(`${st.uf}::${normalizeLocationName(mc)}`);
      }
    }
    return { capitalNormSet: caps, majorCityNormSet: majors };
  }, []);

  useEffect(() => {
    if (externalSelectedUf !== undefined && externalSelectedUf !== selectedUf) {
      setSelectedUf(externalSelectedUf);
      setSelectedCompanyId(null);
      setStateDrawerTab("cities");
      if (!externalSelectedUf) {
        setSelectedCity(null);
      }
    }
  }, [externalSelectedUf]);

  useEffect(() => {
    if (externalSelectedCity !== undefined) {
      const curName = selectedCity?.name || null;
      const extName = externalSelectedCity?.name || null;
      if (curName !== extName) {
        setSelectedCity(externalSelectedCity);
        setSelectedCompanyId(null);
      }
    }
  }, [externalSelectedCity]);

  const notifyLocation = useCallback(
    (uf: UFState | null, city: { name: string; ibgeId?: string } | null) => {
      if (onLocationChange) {
        onLocationChange({ uf, city });
      }
    },
    [onLocationChange]
  );

  useEffect(() => {
    let active = true;
    fetch("/api/explore/summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.available === "boolean") {
          setServerSummary(data);
        }
      })
      .catch(() => {
        // Fallback silencioso
      });
    return () => {
      active = false;
    };
  }, [approvedCompanies.length]);

  const stateCentroidsByUf = useMemo(() => {
    const base = brazilStatesRaw as { type: string; features: any[] };
    const centroids = new Map<UFState, { lng: number; lat: number }>();
    for (const feat of base.features) {
      const codarea = String(feat.properties?.codarea || "");
      const uf = IBGE_CODE_TO_UF[codarea] as UFState | undefined;
      if (!uf) continue;
      const c = computeLargestRingCenterAndArea(feat.geometry);
      if (c) centroids.set(uf, { lng: c.lng, lat: c.lat });
    }
    return centroids;
  }, []);

  const stateMetricsMap = useMemo(() => {
    const map = new Map<UFState, StateAggMetrics>();
    const citySets = new Map<UFState, Set<string>>();
    const ratingAccum = new Map<
      UFState,
      { weightedSum: number; weightTotal: number; fallbackSum: number; fallbackCount: number }
    >();

    for (const st of BRAZIL_STATES) {
      map.set(st.uf, {
        uf: st.uf,
        name: st.name,
        region: st.region,
        capital: st.capital,
        ibgeCode: IBGE_UF_CODE_MAP[st.uf],
        companiesCount: 0,
        establishmentsCount: 0,
        approvedReviewsCount: 0,
        municipalitiesWithRecords: 0,
        avgRating: 0,
      });
      citySets.set(st.uf, new Set<string>());
      ratingAccum.set(st.uf, {
        weightedSum: 0,
        weightTotal: 0,
        fallbackSum: 0,
        fallbackCount: 0,
      });
    }

    for (const c of approvedCompanies) {
      const entry = map.get(c.state);
      const acc = ratingAccum.get(c.state);
      if (!entry || !acc) continue;
      entry.companiesCount += 1;
      entry.approvedReviewsCount += Number(c.ratingsCount || 0);
      const normCity = normalizeLocationName(c.cityName);
      if (normCity) citySets.get(c.state)?.add(normCity);

      const displayScore = getCompanyDisplayScore(c);
      if (displayScore.score !== null && displayScore.score > 0) {
        const w = Math.max(1, Number(c.ratingsCount || 0));
        acc.weightedSum += displayScore.score * w;
        acc.weightTotal += w;
        acc.fallbackSum += displayScore.score;
        acc.fallbackCount += 1;
      }
    }

    if (directoryDataset?.establishments) {
      for (const est of directoryDataset.establishments) {
        if (est.operationalStatus === "encerrado" || est.operationalStatus === "desativado") {
          continue;
        }
        const entry = map.get(est.state);
        if (!entry) continue;
        entry.establishmentsCount += 1;
        const normCity = normalizeLocationName(est.city);
        if (normCity) citySets.get(est.state)?.add(normCity);
      }
    }

    for (const [uf, set] of citySets.entries()) {
      const entry = map.get(uf);
      const acc = ratingAccum.get(uf);
      if (entry) {
        entry.municipalitiesWithRecords = set.size;
        if (acc) {
          entry.avgRating =
            acc.weightTotal > 0
              ? Number((acc.weightedSum / acc.weightTotal).toFixed(2))
              : acc.fallbackCount > 0
              ? Number((acc.fallbackSum / acc.fallbackCount).toFixed(2))
              : 0;
        }
      }
    }

    if (serverSummary?.available && Array.isArray(serverSummary.states)) {
      for (const s of serverSummary.states) {
        const uf = String(s.uf || "").toUpperCase() as UFState;
        const entry = map.get(uf);
        if (entry && Number(s.companiesCount || 0) > entry.companiesCount) {
          entry.companiesCount = Number(s.companiesCount || 0);
          entry.approvedReviewsCount = Number(s.approvedReviewsCount || 0);
          entry.municipalitiesWithRecords = Math.max(
            entry.municipalitiesWithRecords,
            Number(s.municipalitiesCount || 0)
          );
        }
      }
    }

    return map;
  }, [approvedCompanies, directoryDataset?.establishments, serverSummary]);

  const { municipalityByKey, municipalityByIbgeId } = useMemo(() => {
    const byKey = new Map<string, MunicipalityAggMetrics>();
    const byIbge = new Map<string, MunicipalityAggMetrics>();
    const ratingAccum = new Map<string, { weightedSum: number; weightTotal: number }>();

    for (const c of approvedCompanies) {
      const norm = normalizeLocationName(c.cityName);
      if (!norm) continue;
      const key = `${c.state}::${norm}`;
      const existing = byKey.get(key) || {
        key,
        uf: c.state,
        cityName: c.cityName,
        cityIbgeId: c.cityIbgeId,
        companiesCount: 0,
        establishmentsCount: 0,
        approvedReviewsCount: 0,
        avgRating: 0,
      };
      existing.companiesCount += 1;
      existing.approvedReviewsCount += Number(c.ratingsCount || 0);
      if (!existing.cityIbgeId && c.cityIbgeId) {
        existing.cityIbgeId = c.cityIbgeId;
      }
      const displayScore = getCompanyDisplayScore(c);
      if (displayScore.score !== null && displayScore.score > 0) {
        const acc = ratingAccum.get(key) || { weightedSum: 0, weightTotal: 0 };
        const w = Math.max(1, Number(c.ratingsCount || 0));
        acc.weightedSum += displayScore.score * w;
        acc.weightTotal += w;
        ratingAccum.set(key, acc);
        existing.avgRating = Number((acc.weightedSum / acc.weightTotal).toFixed(2));
      }
      byKey.set(key, existing);
      if (existing.cityIbgeId) byIbge.set(existing.cityIbgeId, existing);
    }

    if (directoryDataset?.establishments) {
      for (const est of directoryDataset.establishments) {
        if (est.operationalStatus === "encerrado" || est.operationalStatus === "desativado") {
          continue;
        }
        const norm = normalizeLocationName(est.city);
        if (!norm) continue;
        const key = `${est.state}::${norm}`;
        const existing = byKey.get(key) || {
          key,
          uf: est.state,
          cityName: est.city,
          cityIbgeId: est.cityIbgeId,
          companiesCount: 0,
          establishmentsCount: 0,
          approvedReviewsCount: 0,
          avgRating: 0,
        };
        existing.establishmentsCount += 1;
        if (!existing.cityIbgeId && est.cityIbgeId) {
          existing.cityIbgeId = est.cityIbgeId;
        }
        byKey.set(key, existing);
        if (existing.cityIbgeId) byIbge.set(existing.cityIbgeId, existing);
      }
    }

    if (serverSummary?.available && Array.isArray(serverSummary.municipalities)) {
      for (const m of serverSummary.municipalities) {
        const uf = String(m.uf || "").toUpperCase() as UFState;
        const norm = normalizeLocationName(m.cityName);
        if (!uf || !norm) continue;
        const key = `${uf}::${norm}`;
        const existing = byKey.get(key);
        if (!existing || Number(m.companiesCount || 0) > existing.companiesCount) {
          const item: MunicipalityAggMetrics = {
            key,
            uf,
            cityName: m.cityName,
            cityIbgeId: m.cityIbgeId ? String(m.cityIbgeId) : existing?.cityIbgeId,
            companiesCount: Number(m.companiesCount || 0),
            establishmentsCount: existing?.establishmentsCount ?? 0,
            approvedReviewsCount: Number(m.approvedReviewsCount || 0),
            avgRating: existing?.avgRating ?? 0,
          };
          byKey.set(key, item);
          if (item.cityIbgeId) byIbge.set(item.cityIbgeId, item);
        }
      }
    }

    return { municipalityByKey: byKey, municipalityByIbgeId: byIbge };
  }, [approvedCompanies, directoryDataset?.establishments, serverSummary]);

  const hubBubbles = useMemo(
    () => buildHubBubbles(approvedCompanies, directoryDataset, stateCentroidsByUf),
    [approvedCompanies, directoryDataset, stateCentroidsByUf]
  );

  const hubsGeoJson = useMemo(
    () => buildHubsGeoJson(hubBubbles, theme),
    [hubBubbles, theme]
  );

  const establishmentsPointsGeoJson = useMemo(
    () => buildEstablishmentsPointsGeoJson(directoryDataset),
    [directoryDataset]
  );

  const enrichedStatesGeoJson = useMemo(() => {
    const base = brazilStatesRaw as { type: string; features: any[] };
    return {
      type: "FeatureCollection",
      features: base.features.map((feat) => {
        const codarea = String(feat.properties?.codarea || "");
        const uf = IBGE_CODE_TO_UF[codarea] || "";
        const meta = uf ? stateMetricsMap.get(uf) : undefined;
        const region: BrazilRegion = meta?.region || "Sudeste";
        const palette = REGION_MAP_PALETTE[region];
        const center = computeLargestRingCenterAndArea(feat.geometry);
        const companiesCount = meta?.companiesCount ?? 0;
        const establishmentsCount = meta?.establishmentsCount ?? 0;
        const effectivePresenceCount = Math.max(companiesCount, establishmentsCount > 0 ? 1 : 0);
        const avgRating = meta?.avgRating ?? 0;

        return {
          ...feat,
          id: uf || codarea,
          properties: {
            ...feat.properties,
            codarea,
            uf,
            stateName: meta?.name || uf,
            region,
            capital: meta?.capital || "",
            regionFill: palette.fill,
            regionHoverFill: palette.hoverFill,
            regionSelectedFill: palette.selectedFill,
            labelLng: center ? center.lng : null,
            labelLat: center ? center.lat : null,
            companiesCount,
            establishmentsCount,
            approvedReviewsCount: meta?.approvedReviewsCount ?? 0,
            municipalitiesWithRecords: meta?.municipalitiesWithRecords ?? 0,
            avgRating,
            ratingTier: getRatingTierId(companiesCount, avgRating),
            densityTier: getDensityTierId(effectivePresenceCount),
          },
        };
      }),
    };
  }, [stateMetricsMap]);

  const ensureUfMunicipalData = useCallback(async (uf: UFState) => {
    if (ufGeoCacheRef.current.has(uf) || fetchingUfsRef.current.has(uf)) {
      return;
    }
    fetchingUfsRef.current.add(uf);
    setLoadingUfGeometry(true);
    try {
      const [records, geoJson] = await Promise.all([
        fetchCityRecordsByUF(uf),
        fetchUfMunicipalitiesGeoJson(uf),
      ]);
      ufGeoCacheRef.current.set(uf, {
        records,
        geoJson: geoJson && Array.isArray(geoJson.features) ? geoJson : null,
      });
      setGeoCacheRevision((v) => v + 1);
    } catch {
      // Fallback não bloqueante
    } finally {
      fetchingUfsRef.current.delete(uf);
      if (fetchingUfsRef.current.size === 0) {
        setLoadingUfGeometry(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!selectedUf) {
      setUfGeoError(null);
      return;
    }
    let cancelled = false;
    setUfGeoError(null);

    if (!ufGeoCacheRef.current.has(selectedUf)) {
      setLoadingUfGeometry(true);
      Promise.all([
        fetchCityRecordsByUF(selectedUf),
        fetchUfMunicipalitiesGeoJson(selectedUf),
      ])
        .then(([records, geoJson]) => {
          if (cancelled) return;
          const validGeo = geoJson && Array.isArray(geoJson.features) ? geoJson : null;
          ufGeoCacheRef.current.set(selectedUf, { records, geoJson: validGeo });
          setGeoCacheRevision((v) => v + 1);
          if (!validGeo) {
            setUfGeoError(
              "Malha municipal do IBGE indisponível neste momento; usando lista de municípios."
            );
          }
        })
        .catch(() => {
          if (cancelled) return;
          setUfGeoError("Não foi possível carregar os polígonos municipais do IBGE.");
        })
        .finally(() => {
          if (!cancelled && fetchingUfsRef.current.size === 0) {
            setLoadingUfGeometry(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [selectedUf]);

  const ufCityRecords = useMemo(() => {
    if (!selectedUf) return [];
    return ufGeoCacheRef.current.get(selectedUf)?.records || [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUf, geoCacheRevision]);

  const cityRevealZoomThreshold = minBrazilZoom + CITY_ZOOM_DELTA;
  const capitalRevealZoomThreshold = minBrazilZoom + CAPITAL_ZOOM_DELTA;

  const enrichedMunicipalGeoJson = useMemo(() => {
    const activeUfs: UFState[] = selectedUf
      ? [selectedUf]
      : mapZoom >= cityRevealZoomThreshold || svgZoom >= 1.55
      ? visibleZoomUfs
      : [];

    if (activeUfs.length === 0) {
      return { type: "FeatureCollection", features: [] };
    }

    const features: any[] = [];
    for (const uf of activeUfs) {
      const cached = ufGeoCacheRef.current.get(uf);
      if (!cached?.geoJson || !Array.isArray(cached.geoJson.features)) continue;

      const nameByIbge = new Map<string, string>();
      for (const rec of cached.records) {
        if (rec.id && rec.nome) nameByIbge.set(String(rec.id), rec.nome);
      }

      for (const feat of cached.geoJson.features) {
        const codarea = String(feat.properties?.codarea || "");
        const cityName = nameByIbge.get(codarea) || `Município ${codarea}`;
        const norm = normalizeLocationName(cityName);
        const agg =
          municipalityByIbgeId.get(codarea) || municipalityByKey.get(`${uf}::${norm}`);
        const center = computeLargestRingCenterAndArea(feat.geometry);
        const ufKey = `${uf}::${norm}`;
        const companiesCount = agg?.companiesCount ?? 0;
        const establishmentsCount = agg?.establishmentsCount ?? 0;
        const effectivePresence = Math.max(companiesCount, establishmentsCount > 0 ? 1 : 0);
        const avgRating = agg?.avgRating ?? 0;

        features.push({
          ...feat,
          id: codarea,
          properties: {
            ...feat.properties,
            codarea,
            cityIbgeId: codarea,
            cityName,
            normName: norm,
            uf,
            cityKey: ufKey,
            labelLng: center ? center.lng : null,
            labelLat: center ? center.lat : null,
            ringArea: center ? center.area : 0,
            isCapital: capitalNormSet.has(ufKey),
            isMajor: majorCityNormSet.has(ufKey),
            companiesCount,
            establishmentsCount,
            approvedReviewsCount: agg?.approvedReviewsCount ?? 0,
            avgRating,
            ratingTier: getRatingTierId(companiesCount, avgRating),
            densityTier: getDensityTierId(effectivePresence),
          },
        });
      }
    }

    return { type: "FeatureCollection", features };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedUf,
    visibleZoomUfs,
    mapZoom,
    cityRevealZoomThreshold,
    svgZoom,
    geoCacheRevision,
    municipalityByIbgeId,
    municipalityByKey,
    capitalNormSet,
    majorCityNormSet,
  ]);

  const activeLevel: MapLevel = selectedCompanyId
    ? "empresa"
    : selectedCity
    ? "municipio"
    : selectedUf
    ? "estado"
    : "brasil";

  const selectedCompany = useMemo(
    () =>
      selectedCompanyId
        ? approvedCompanies.find((c) => c.id === selectedCompanyId) || null
        : null,
    [approvedCompanies, selectedCompanyId]
  );

  const selectedStateMeta = selectedUf ? stateMetricsMap.get(selectedUf) || null : null;

  const companiesInSelectedMunicipality = useMemo(() => {
    if (!selectedUf || !selectedCity) return [];
    const targetNorm = normalizeLocationName(selectedCity.name);
    const list = approvedCompanies.filter((c) => {
      if (c.state !== selectedUf) return false;
      if (selectedCity.ibgeId && c.cityIbgeId) {
        return String(c.cityIbgeId) === String(selectedCity.ibgeId);
      }
      return normalizeLocationName(c.cityName) === targetNorm;
    });

    return [...list].sort((a, b) => {
      const scoreA = getCompanyDisplayScore(a).score ?? -1;
      const scoreB = getCompanyDisplayScore(b).score ?? -1;
      if (cityCompanySort === "lowest") return scoreA - scoreB;
      if (cityCompanySort === "most_reviewed") return b.ratingsCount - a.ratingsCount;
      const diff = scoreB - scoreA;
      return diff !== 0 ? diff : b.ratingsCount - a.ratingsCount;
    });
  }, [approvedCompanies, selectedUf, selectedCity, cityCompanySort]);

  const municipalitySummary = useMemo(() => {
    if (companiesInSelectedMunicipality.length === 0) return null;
    const totalReviews = companiesInSelectedMunicipality.reduce(
      (acc, c) => acc + (c.ratingsCount || 0),
      0
    );
    const ratedCompanies = companiesInSelectedMunicipality
      .map((c) => getCompanyDisplayScore(c).score)
      .filter((s): s is number => s !== null && s > 0);
    const avgRating =
      ratedCompanies.length > 0
        ? ratedCompanies.reduce((acc, s) => acc + s, 0) / ratedCompanies.length
        : 0;
    const reviewedCompanies = companiesInSelectedMunicipality.filter((c) => c.ratingsCount > 0);
    const avgRec =
      reviewedCompanies.length > 0
        ? Math.round(
            reviewedCompanies.reduce((acc, c) => acc + (c.recommendationPercentage || 0), 0) /
              reviewedCompanies.length
          )
        : 0;
    const segments = Array.from(new Set(companiesInSelectedMunicipality.map((c) => c.segment)));
    return { totalReviews, avgRating, avgRec, segments };
  }, [companiesInSelectedMunicipality]);

  const companiesInSelectedUf = useMemo(() => {
    if (!selectedUf) return [];
    return approvedCompanies
      .filter((c) => c.state === selectedUf)
      .filter((c) => !stateSegmentFilter || c.segment === stateSegmentFilter)
      .sort((a, b) => {
        const diff =
          (getCompanyDisplayScore(b).score ?? -1) -
          (getCompanyDisplayScore(a).score ?? -1);
        return diff !== 0 ? diff : b.ratingsCount - a.ratingsCount;
      });
  }, [approvedCompanies, selectedUf, stateSegmentFilter]);

  const segmentsInSelectedUf = useMemo(() => {
    if (!selectedUf) return [];
    return Array.from(
      new Set(approvedCompanies.filter((c) => c.state === selectedUf).map((c) => c.segment))
    ).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [approvedCompanies, selectedUf]);

  const globalSearchResults = useMemo<GlobalSearchOption[]>(() => {
    const q = normalizeLocationName(globalSearchQuery);
    if (!q || q.length < 2) return [];

    const out: GlobalSearchOption[] = [];
    const seenIds = new Set<string>();

    for (const c of approvedCompanies) {
      if (
        normalizeLocationName(c.name).includes(q) ||
        normalizeLocationName(c.cityName).includes(q)
      ) {
        const id = `comp:${c.id}`;
        if (!seenIds.has(id)) {
          seenIds.add(id);
          out.push({
            id,
            type: "company",
            label: c.name,
            sublabel: `${c.cityName} - ${c.state} · ${c.segment}`,
            uf: c.state,
            cityName: c.cityName,
            cityIbgeId: c.cityIbgeId,
            companyId: c.id,
            rating: getCompanyDisplayScore(c).score ?? undefined,
          });
        }
      }
    }

    for (const st of BRAZIL_STATES) {
      if (normalizeLocationName(st.name).includes(q) || st.uf.toLowerCase() === q) {
        const meta = stateMetricsMap.get(st.uf);
        const id = `uf:${st.uf}`;
        seenIds.add(id);
        out.push({
          id,
          type: "uf",
          label: `${st.name} (${st.uf})`,
          sublabel: `Região ${st.region} · ${meta?.companiesCount ?? 0} empresa(s)`,
          uf: st.uf,
          rating: meta?.avgRating,
        });
      }
    }

    const cityCandidates = new Map<string, GlobalSearchOption>();
    for (const m of municipalityByKey.values()) {
      if (normalizeLocationName(m.cityName).includes(q)) {
        cityCandidates.set(m.key, {
          id: `city:${m.key}`,
          type: "city",
          label: `${m.cityName} (${m.uf})`,
          sublabel: `${m.companiesCount} empresa(s) · ${m.approvedReviewsCount} avaliação(ões)`,
          uf: m.uf,
          cityName: m.cityName,
          cityIbgeId: m.cityIbgeId,
          rating: m.avgRating,
        });
      }
    }

    for (const st of BRAZIL_STATES) {
      for (const cName of [st.capital, ...st.majorCities]) {
        const key = `${st.uf}::${normalizeLocationName(cName)}`;
        if (cityCandidates.has(key)) continue;
        if (normalizeLocationName(cName).includes(q)) {
          cityCandidates.set(key, {
            id: `city:${key}`,
            type: "city",
            label: `${cName} (${st.uf})`,
            sublabel: `Município em ${st.name}`,
            uf: st.uf,
            cityName: cName,
          });
        }
      }
    }

    for (const [uf, cached] of ufGeoCacheRef.current.entries()) {
      for (const rec of cached.records) {
        const key = `${uf}::${normalizeLocationName(rec.nome)}`;
        if (cityCandidates.has(key)) continue;
        if (normalizeLocationName(rec.nome).includes(q)) {
          cityCandidates.set(key, {
            id: `city:${key}`,
            type: "city",
            label: `${rec.nome} (${uf})`,
            sublabel: `Município IBGE em ${uf}`,
            uf,
            cityName: rec.nome,
            cityIbgeId: rec.id,
          });
        }
      }
    }

    for (const cityOpt of cityCandidates.values()) {
      out.push(cityOpt);
    }

    return out.slice(0, 8);
  }, [globalSearchQuery, approvedCompanies, stateMetricsMap, municipalityByKey, geoCacheRevision]);

  const fitMapToFeature = useCallback((feature: any, padding = 40) => {
    const map = mapRef.current;
    if (!map || !feature) return;
    const bounds = computeFeatureBounds(feature.geometry);
    if (bounds) {
      map.fitBounds(bounds, {
        padding,
        duration: 550,
        maxZoom: 10.5,
      });
    }
  }, []);

  const handleSelectUf = useCallback(
    (uf: UFState) => {
      setSelectedUf(uf);
      setSelectedCity(null);
      setSelectedCompanyId(null);
      setSearchTerm("");
      setCityListFilter("all");
      setStateSegmentFilter("");
      setStateDrawerTab("cities");
      setUfGeoError(null);
      setHoverTip(null);
      notifyLocation(uf, null);

      const feat = enrichedStatesGeoJson.features.find((f: any) => f.properties?.uf === uf);
      if (feat) {
        fitMapToFeature(feat, 40);
      }
    },
    [enrichedStatesGeoJson, fitMapToFeature, notifyLocation]
  );

  const handleSelectCity = useCallback(
    (cityName: string, ibgeId?: string, ufOverride?: UFState) => {
      const targetUf = ufOverride || selectedUf;
      if (!targetUf) return;

      if (ufOverride && ufOverride !== selectedUf) {
        setSelectedUf(ufOverride);
      }
      const nextCity = { name: cityName, ibgeId };
      setSelectedCity(nextCity);
      setSelectedCompanyId(null);
      setSearchTerm("");
      setHoverTip(null);
      notifyLocation(targetUf, nextCity);

      const norm = normalizeLocationName(cityName);
      const feat = enrichedMunicipalGeoJson.features.find(
        (f: any) =>
          f.properties?.uf === targetUf &&
          ((ibgeId && String(f.properties?.codarea) === String(ibgeId)) ||
            f.properties?.normName === norm)
      );
      if (feat) {
        fitMapToFeature(feat, 56);
      }
    },
    [selectedUf, enrichedMunicipalGeoJson, fitMapToFeature, notifyLocation]
  );

  const handlePickGlobalResult = useCallback(
    (opt: GlobalSearchOption) => {
      setGlobalSearchOpen(false);
      setGlobalSearchQuery("");

      if (opt.type === "uf") {
        handleSelectUf(opt.uf);
        return;
      }

      if (opt.type === "city" && opt.cityName) {
        handleSelectCity(opt.cityName, opt.cityIbgeId, opt.uf);
        return;
      }

      if (opt.type === "company" && opt.companyId) {
        const nextCity = opt.cityName
          ? { name: opt.cityName, ibgeId: opt.cityIbgeId }
          : null;
        setSelectedUf(opt.uf);
        setSelectedCity(nextCity);
        setSelectedCompanyId(opt.companyId);
        notifyLocation(opt.uf, nextCity);
        const feat = enrichedStatesGeoJson.features.find(
          (f: any) => f.properties?.uf === opt.uf
        );
        if (feat) fitMapToFeature(feat, 44);
      }
    },
    [handleSelectUf, handleSelectCity, notifyLocation, enrichedStatesGeoJson, fitMapToFeature]
  );

  const handleResetToBrazil = useCallback(() => {
    setSelectedUf(null);
    setSelectedCity(null);
    setSelectedCompanyId(null);
    setSearchTerm("");
    setCityListFilter("all");
    setStateSegmentFilter("");
    setUfGeoError(null);
    setHoveredCityKey(null);
    setHoverTip(null);
    setSvgZoom(1);
    notifyLocation(null, null);

    const map = mapRef.current;
    if (map) {
      const padding = getBrazilFitPadding(mapContainerRef.current?.clientWidth || 1024);
      if (typeof (map as any).setMinZoom === "function") {
        (map as any).setMinZoom(0);
      }
      const camera =
        typeof (map as any).cameraForBounds === "function"
          ? (map as any).cameraForBounds(BRAZIL_DEFAULT_BOUNDS, { padding })
          : null;
      const targetZoom =
        camera && typeof camera.zoom === "number"
          ? camera.zoom
          : minBrazilZoomRef.current;
      minBrazilZoomRef.current = targetZoom;
      setMinBrazilZoom(targetZoom);
      if (typeof (map as any).setMinZoom === "function") {
        (map as any).setMinZoom(targetZoom);
      }
      map.fitBounds(BRAZIL_DEFAULT_BOUNDS, {
        padding,
        duration: 420,
      });
    }
  }, [notifyLocation]);

  const handleStepBack = useCallback(() => {
    if (selectedCompanyId) {
      setSelectedCompanyId(null);
      return;
    }
    if (selectedCity) {
      setSelectedCity(null);
      if (selectedUf) {
        notifyLocation(selectedUf, null);
        const feat = enrichedStatesGeoJson.features.find(
          (f: any) => f.properties?.uf === selectedUf
        );
        if (feat) fitMapToFeature(feat, 40);
      }
      return;
    }
    if (selectedUf) {
      handleResetToBrazil();
    }
  }, [
    selectedCompanyId,
    selectedCity,
    selectedUf,
    enrichedStatesGeoJson,
    fitMapToFeature,
    handleResetToBrazil,
    notifyLocation,
  ]);

  useEffect(() => {
    if (!selectedUf) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setGlobalSearchOpen(false);
        handleStepBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedUf, handleStepBack]);

  const handleZoomIn = useCallback(() => {
    if (mapReady && !webglUnavailable && mapRef.current) {
      mapRef.current.zoomIn({ duration: 280 });
    } else {
      setSvgZoom((z) => {
        const next = Math.min(2.8, Number((z + 0.45).toFixed(2)));
        if (next >= 1.55 && !selectedUf && visibleZoomUfs.length === 0) {
          (["SP", "RJ", "MG"] as UFState[]).forEach((u) => ensureUfMunicipalData(u));
          setVisibleZoomUfs(["SP", "RJ", "MG"]);
        }
        return next;
      });
    }
  }, [mapReady, webglUnavailable, selectedUf, visibleZoomUfs.length, ensureUfMunicipalData]);

  const handleZoomOut = useCallback(() => {
    if (mapReady && !webglUnavailable && mapRef.current) {
      const map = mapRef.current;
      const cur =
        typeof (map as any).getZoom === "function"
          ? (map as any).getZoom()
          : minBrazilZoomRef.current;
      const targetZoom = Math.max(minBrazilZoomRef.current, cur - 0.85);
      if (targetZoom <= minBrazilZoomRef.current + 0.05 && !selectedUf) {
        const padding = getBrazilFitPadding(mapContainerRef.current?.clientWidth || 1024);
        map.fitBounds(BRAZIL_DEFAULT_BOUNDS, { padding, duration: 320 });
      } else if (typeof (map as any).easeTo === "function") {
        (map as any).easeTo({ zoom: targetZoom, duration: 260 });
      } else {
        map.zoomOut({ duration: 260 });
      }
    } else {
      setSvgZoom((z) => Math.max(1, Number((z - 0.45).toFixed(2))));
    }
  }, [mapReady, webglUnavailable, selectedUf]);

  const latestRef = useRef({
    selectedUf,
    selectedCity,
    handleSelectUf,
    handleSelectCity,
    handleResetToBrazil,
    setSelectedCity,
    setSelectedCompanyId,
    enrichedStatesGeoJson,
    fitMapToFeature,
    ensureUfMunicipalData,
    notifyLocation,
  });

  latestRef.current = {
    selectedUf,
    selectedCity,
    handleSelectUf,
    handleSelectCity,
    handleResetToBrazil,
    setSelectedCity,
    setSelectedCompanyId,
    enrichedStatesGeoJson,
    fitMapToFeature,
    ensureUfMunicipalData,
    notifyLocation,
  };

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    let map: MapLibreMap | null = null;
    try {
      if (typeof setWorkerUrl === "function") {
        const resolvedWorkerUrl =
          typeof window !== "undefined"
            ? import.meta.env.DEV
              ? `${window.location.origin}/assets/maplibre-gl-worker.mjs`
              : new URL(maplibreWorkerUrl, window.location.origin).href
            : maplibreWorkerUrl;
        if (resolvedWorkerUrl) {
          setWorkerUrl(resolvedWorkerUrl);
        }
      }

      const initialPadding = getBrazilFitPadding(container.clientWidth || 1024);

      map = new MapLibreMap({
        container,
        style: {
          version: 8,
          sources: {},
          layers: [
            {
              id: "canvas-bg",
              type: "background",
              paint: { "background-color": isDark ? "#0B1324" : "#EBF2F7" },
            },
          ],
        },
        bounds: BRAZIL_DEFAULT_BOUNDS,
        fitBoundsOptions: { padding: initialPadding },
        renderWorldCopies: false,
        pitch: 0,
        bearing: 0,
        maxPitch: 0,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    mapRef.current = map;
    let loadedSuccessfully = false;

    map.on("error", (ev: any) => {
      const msg = String(ev?.error?.message || ev?.message || "");
      if (!loadedSuccessfully && /worker|webgl|context|initialize/i.test(msg)) {
        setWebglUnavailable(true);
      }
    });

    map.on("load", () => {
      if (!map) return;
      loadedSuccessfully = true;

      // Progressive OpenFreeMap vector context beneath Brazil GeoJSON (non-fatal if offline)
      try {
        map.addSource("openfreemap-planet", {
          type: "vector",
          url: "https://tiles.openfreemap.org/planet",
        } as any);
        map.addLayer({
          id: "context-water",
          type: "fill",
          source: "openfreemap-planet",
          "source-layer": "water",
          paint: {
            "fill-color": isDark ? "#0F172A" : "#DDEBF7",
            "fill-opacity": 0.55,
          },
        });
        map.addLayer({
          id: "context-country-borders",
          type: "line",
          source: "openfreemap-planet",
          "source-layer": "boundary",
          filter: ["==", ["get", "admin_level"], 2],
          paint: {
            "line-color": isDark ? "#334155" : "#CBD5E1",
            "line-width": 1,
            "line-opacity": 0.65,
          },
        });
      } catch {
        // Offline / unsupported environment continues cleanly on vector GeoJSON
      }

      map.addSource("brazil-states", {
        type: "geojson",
        data: enrichedStatesGeoJson as any,
        promoteId: "uf",
      } as any);

      map.addSource("uf-municipalities", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] } as any,
        promoteId: "codarea",
      } as any);

      map.addSource("hubs-proportional", {
        type: "geojson",
        data: hubsGeoJson as any,
      } as any);

      map.addSource("establishments-points", {
        type: "geojson",
        data: establishmentsPointsGeoJson as any,
        cluster: true,
        clusterMaxZoom: 11,
        clusterRadius: 38,
      } as any);

      map.addLayer({
        id: "states-fill",
        type: "fill",
        source: "brazil-states",
        paint: {
          "fill-color": [
            "match",
            ["get", "densityTier"],
            "one",
            isDark ? "#0C4A6E" : "#BAE6FD",
            "two",
            isDark ? "#0369A1" : "#38BDF8",
            "mid",
            isDark ? "#0EA5E9" : "#0284C7",
            "high",
            isDark ? "#38BDF8" : "#1E3A8A",
            isDark ? "#1E293B" : "#E2E8F0",
          ],
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            1,
            0.94,
          ],
        },
      });

      map.addLayer({
        id: "states-outline",
        type: "line",
        source: "brazil-states",
        paint: {
          "line-color": isDark ? "#0F172A" : "#FFFFFF",
          "line-width": 1.4,
          "line-opacity": 0.96,
        },
      });

      map.addLayer({
        id: "states-hover-outline",
        type: "line",
        source: "brazil-states",
        paint: {
          "line-color": isDark ? "#38BDF8" : "#0F172A",
          "line-width": [
            "case",
            ["boolean", ["feature-state", "hover"], false],
            2.3,
            0,
          ],
        },
      });

      map.addLayer({
        id: "states-selected-outline",
        type: "line",
        source: "brazil-states",
        filter: ["==", ["get", "uf"], ""],
        paint: {
          "line-color": isDark ? "#F8FAFC" : "#0F172A",
          "line-width": 2.8,
        },
      });

      map.addLayer({
        id: "municipalities-fill",
        type: "fill",
        source: "uf-municipalities",
        paint: {
          "fill-color": [
            "match",
            ["get", "densityTier"],
            "one",
            isDark ? "#0C4A6E" : "#BAE6FD",
            "two",
            isDark ? "#0369A1" : "#38BDF8",
            "mid",
            isDark ? "#0EA5E9" : "#0284C7",
            "high",
            isDark ? "#38BDF8" : "#1E3A8A",
            isDark ? "#1E293B" : "#E2E8F0",
          ],
          "fill-opacity": 0.92,
        },
      });

      map.addLayer({
        id: "municipalities-outline",
        type: "line",
        source: "uf-municipalities",
        paint: {
          "line-color": isDark ? "#475569" : "#64748B",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4.5, 0.55, 7, 1.0, 10, 1.5],
          "line-opacity": 0.58,
        },
      });

      map.addLayer({
        id: "municipalities-hover-outline",
        type: "line",
        source: "uf-municipalities",
        paint: {
          "line-color": isDark ? "#38BDF8" : "#1D4ED8",
          "line-width": [
            "case",
            [
              "any",
              ["boolean", ["feature-state", "hover"], false],
              ["boolean", ["feature-state", "listHover"], false],
            ],
            2.2,
            0,
          ],
        },
      });

      map.addLayer({
        id: "municipalities-selected-fill",
        type: "fill",
        source: "uf-municipalities",
        filter: ["==", ["get", "codarea"], ""],
        paint: {
          "fill-color": isDark ? "#38BDF8" : "#1E40AF",
          "fill-opacity": 0.36,
        },
      });

      map.addLayer({
        id: "municipalities-selected-outline",
        type: "line",
        source: "uf-municipalities",
        filter: ["==", ["get", "codarea"], ""],
        paint: {
          "line-color": isDark ? "#F8FAFC" : "#0F172A",
          "line-width": 2.6,
        },
      });

      // Proportional Hub Symbols (national view)
      map.addLayer({
        id: "hubs-proportional-circles",
        type: "circle",
        source: "hubs-proportional",
        paint: {
          "circle-radius": ["get", "radius"],
          "circle-color": ["get", "dotColor"],
          "circle-opacity": 0.9,
          "circle-stroke-width": 1.8,
          "circle-stroke-color": isDark ? "#0F172A" : "#FFFFFF",
        },
      });

      // Native Clustered Establishment Points (state/city zoom view)
      map.addLayer({
        id: "establishments-clusters",
        type: "circle",
        source: "establishments-points",
        filter: ["has", "point_count"],
        layout: { visibility: "none" },
        paint: {
          "circle-color": isDark ? "#0EA5E9" : "#1D4ED8",
          "circle-radius": ["step", ["get", "point_count"], 12, 5, 16, 15, 20],
          "circle-opacity": 0.9,
          "circle-stroke-width": 2,
          "circle-stroke-color": isDark ? "#0F172A" : "#FFFFFF",
        },
      });

      map.addLayer({
        id: "establishments-cluster-count",
        type: "symbol",
        source: "establishments-points",
        filter: ["has", "point_count"],
        layout: {
          visibility: "none",
          "text-field": ["get", "point_count_abbreviated"],
          "text-size": 11,
        },
        paint: {
          "text-color": "#FFFFFF",
        },
      });

      map.addLayer({
        id: "establishments-unclustered-points",
        type: "circle",
        source: "establishments-points",
        filter: ["!", ["has", "point_count"]],
        layout: { visibility: "none" },
        paint: {
          "circle-color": isDark ? "#38BDF8" : "#2563EB",
          "circle-radius": 5.5,
          "circle-stroke-width": 1.6,
          "circle-stroke-color": isDark ? "#0F172A" : "#FFFFFF",
        },
      });

      map.resize();
      const loadPadding = getBrazilFitPadding(container.clientWidth || 1024);
      if (typeof (map as any).setMinZoom === "function") {
        (map as any).setMinZoom(0);
      }
      map.fitBounds(BRAZIL_DEFAULT_BOUNDS, { padding: loadPadding, duration: 0 });

      const openingZoom =
        typeof (map as any).getZoom === "function" ? (map as any).getZoom() : 3.0;
      minBrazilZoomRef.current = openingZoom;
      setMinBrazilZoom(openingZoom);
      setMapZoom(openingZoom);
      if (typeof (map as any).setMinZoom === "function") {
        (map as any).setMinZoom(openingZoom);
      }

      const clearHoverStates = () => {
        if (!map || typeof (map as any).setFeatureState !== "function") return;
        if (hoveredStateIdRef.current) {
          try {
            (map as any).setFeatureState(
              { source: "brazil-states", id: hoveredStateIdRef.current },
              { hover: false }
            );
          } catch {
            // ignore
          }
          hoveredStateIdRef.current = null;
        }
        if (hoveredMuniIdRef.current) {
          try {
            (map as any).setFeatureState(
              { source: "uf-municipalities", id: hoveredMuniIdRef.current },
              { hover: false }
            );
          } catch {
            // ignore
          }
          hoveredMuniIdRef.current = null;
        }
      };

      const handleHoverMove = (e: any) => {
        if (!map) return;
        const containerRect = mapContainerRef.current?.getBoundingClientRect();
        const containerWidth = containerRect?.width || 640;
        const containerHeight = containerRect?.height || 520;

        const hubFeatures = map.getLayer("hubs-proportional-circles")
          ? map.queryRenderedFeatures(e.point, {
              layers: ["hubs-proportional-circles"],
            })
          : [];
        if (hubFeatures.length > 0 && !latestRef.current.selectedUf) {
          const props = hubFeatures[0].properties || {};
          map.getCanvas().style.cursor = "pointer";
          setHoverTip({
            title: `${props.cityName || ""} (${props.uf || ""})`,
            companiesCount: Number(props.companiesCount || 0),
            unitsCount: Number(props.unitsCount || 0),
            x: e.point.x,
            y: e.point.y,
            containerWidth,
            containerHeight,
          });
          return;
        }

        const muniFeatures = map.queryRenderedFeatures(e.point, {
          layers: ["municipalities-fill"],
        });
        const z =
          typeof (map as any).getZoom === "function" ? (map as any).getZoom() : 3.5;
        const showCityInTip =
          Boolean(latestRef.current.selectedUf) ||
          z >= minBrazilZoomRef.current + CITY_ZOOM_DELTA;

        if (muniFeatures.length > 0 && showCityInTip) {
          const props = muniFeatures[0].properties || {};
          const codarea = String(props.codarea || "");
          const count = Number(props.companiesCount || 0);
          const unitsCount = Number(props.establishmentsCount || 0);
          const cityKey = String(props.cityKey || "");

          if (
            hoveredStateIdRef.current &&
            typeof (map as any).setFeatureState === "function"
          ) {
            try {
              (map as any).setFeatureState(
                { source: "brazil-states", id: hoveredStateIdRef.current },
                { hover: false }
              );
            } catch {
              // ignore
            }
            hoveredStateIdRef.current = null;
          }

          if (
            codarea &&
            hoveredMuniIdRef.current !== codarea &&
            typeof (map as any).setFeatureState === "function"
          ) {
            if (hoveredMuniIdRef.current) {
              try {
                (map as any).setFeatureState(
                  { source: "uf-municipalities", id: hoveredMuniIdRef.current },
                  { hover: false }
                );
              } catch {
                // ignore
              }
            }
            try {
              (map as any).setFeatureState(
                { source: "uf-municipalities", id: codarea },
                { hover: true }
              );
            } catch {
              // ignore
            }
            hoveredMuniIdRef.current = codarea;
          }

          setHoveredCityKey(cityKey || null);
          map.getCanvas().style.cursor = "pointer";

          setHoverTip({
            title: String(props.cityName || "Município"),
            companiesCount: count,
            unitsCount,
            x: e.point.x,
            y: e.point.y,
            containerWidth,
            containerHeight,
          });
          return;
        }

        setHoveredCityKey(null);
        const stateFeatures = map.queryRenderedFeatures(e.point, {
          layers: ["states-fill"],
        });
        if (stateFeatures.length > 0) {
          const props = stateFeatures[0].properties || {};
          const count = Number(props.companiesCount || 0);
          const unitsCount = Number(props.establishmentsCount || 0);
          const ufCode = String(props.uf || "");

          if (
            hoveredMuniIdRef.current &&
            typeof (map as any).setFeatureState === "function"
          ) {
            try {
              (map as any).setFeatureState(
                { source: "uf-municipalities", id: hoveredMuniIdRef.current },
                { hover: false }
              );
            } catch {
              // ignore
            }
            hoveredMuniIdRef.current = null;
          }

          if (
            ufCode &&
            hoveredStateIdRef.current !== ufCode &&
            typeof (map as any).setFeatureState === "function"
          ) {
            if (hoveredStateIdRef.current) {
              try {
                (map as any).setFeatureState(
                  { source: "brazil-states", id: hoveredStateIdRef.current },
                  { hover: false }
                );
              } catch {
                // ignore
              }
            }
            try {
              (map as any).setFeatureState(
                { source: "brazil-states", id: ufCode },
                { hover: true }
              );
            } catch {
              // ignore
            }
            hoveredStateIdRef.current = ufCode;
          }

          map.getCanvas().style.cursor = "pointer";
          setHoverTip({
            title: String(props.stateName || props.uf || ""),
            companiesCount: count,
            unitsCount,
            x: e.point.x,
            y: e.point.y,
            containerWidth,
            containerHeight,
          });
          return;
        }

        clearHoverStates();
        map.getCanvas().style.cursor = "";
        setHoverTip(null);
      };

      const handleCanvasMouseLeave = () => {
        clearHoverStates();
        setHoveredCityKey(null);
        setHoverTip(null);
      };

      map.on("mousemove", handleHoverMove);
      map.on("mouseleave", "states-fill", handleCanvasMouseLeave);
      map.on("mouseleave", "municipalities-fill", handleCanvasMouseLeave);
      const canvasEl = map.getCanvas();
      if (canvasEl && typeof canvasEl.addEventListener === "function") {
        canvasEl.addEventListener("mouseleave", handleCanvasMouseLeave);
      }

      const handleViewportMoveEnd = () => {
        if (!map) return;
        const z =
          typeof (map as any).getZoom === "function"
            ? (map as any).getZoom()
            : minBrazilZoomRef.current;
        setMapZoom(z);

        if (
          typeof (map as any).getCenter === "function" &&
          typeof (map as any).easeTo === "function" &&
          z > minBrazilZoomRef.current + 0.05
        ) {
          const c = (map as any).getCenter();
          if (c && typeof c.lng === "number" && typeof c.lat === "number") {
            const clampedLng = Math.min(-34.2, Math.max(-74.5, c.lng));
            const clampedLat = Math.min(5.5, Math.max(-34.0, c.lat));
            if (Math.abs(clampedLng - c.lng) > 0.25 || Math.abs(clampedLat - c.lat) > 0.25) {
              (map as any).easeTo({ center: [clampedLng, clampedLat], duration: 220 });
            }
          }
        }

        if (!latestRef.current.selectedUf && z >= minBrazilZoomRef.current + CITY_ZOOM_DELTA) {
          const rect = mapContainerRef.current?.getBoundingClientRect();
          const w = rect?.width || 800;
          const h = rect?.height || 580;
          const samplePoints: [number, number][] = [
            [w * 0.5, h * 0.5],
            [w * 0.35, h * 0.45],
            [w * 0.65, h * 0.45],
            [w * 0.5, h * 0.3],
            [w * 0.5, h * 0.68],
          ];
          const foundUfs = new Set<UFState>();
          for (const pt of samplePoints) {
            const feats = map.queryRenderedFeatures(pt as any, {
              layers: ["states-fill"],
            });
            for (const f of feats) {
              const ufCode = String(f.properties?.uf || "") as UFState;
              if (ufCode) foundUfs.add(ufCode);
            }
          }
          const topVisible = Array.from(foundUfs).slice(0, 2);
          if (topVisible.length > 0) {
            setVisibleZoomUfs(topVisible);
            topVisible.forEach((ufCode) => latestRef.current.ensureUfMunicipalData(ufCode));
          }
        }
      };

      map.on("moveend", handleViewportMoveEnd);
      map.on("zoomend", handleViewportMoveEnd);

      map.on("click", (e) => {
        if (!map) return;
        const cur = latestRef.current;
        const z =
          typeof (map as any).getZoom === "function"
            ? (map as any).getZoom()
            : minBrazilZoomRef.current;
        const canClickMuni =
          Boolean(cur.selectedUf) || z >= minBrazilZoomRef.current + CITY_ZOOM_DELTA;

        // 1. Click proportional city hub bubble in national view
        const hubFeatures = map.getLayer("hubs-proportional-circles")
          ? map.queryRenderedFeatures(e.point, {
              layers: ["hubs-proportional-circles"],
            })
          : [];
        if (hubFeatures.length > 0 && !cur.selectedUf) {
          const props = hubFeatures[0].properties || {};
          const hUf = String(props.uf || "") as UFState;
          const hCity = String(props.cityName || "");
          const hIbge = String(props.cityIbgeId || "") || undefined;
          if (hUf && hCity) {
            cur.handleSelectCity(hCity, hIbge, hUf);
            return;
          }
        }

        // 2. Click unclustered establishment pin when zoomed
        const estFeatures = map.getLayer("establishments-unclustered-points")
          ? map.queryRenderedFeatures(e.point, {
              layers: ["establishments-unclustered-points"],
            })
          : [];
        if (estFeatures.length > 0 && canClickMuni) {
          const props = estFeatures[0].properties || {};
          const eCity = String(props.cityName || "");
          const eUf = String(props.uf || "") as UFState;
          const eIbge = String(props.cityIbgeId || "") || undefined;
          if (eUf && eCity) {
            cur.handleSelectCity(eCity, eIbge, eUf);
            return;
          }
        }

        // 3. Click municipality polygon
        const muniFeatures = map.queryRenderedFeatures(e.point, {
          layers: ["municipalities-fill"],
        });
        if (canClickMuni && muniFeatures.length > 0) {
          const props = muniFeatures[0].properties || {};
          const cName = String(props.cityName || "");
          const cId = String(props.codarea || "");
          const cUf = String(props.uf || cur.selectedUf || "") as UFState;
          if (cName && cUf) {
            cur.handleSelectCity(cName, cId, cUf);
            return;
          }
        }

        // 4. Click state polygon
        const stateFeatures = map.queryRenderedFeatures(e.point, {
          layers: ["states-fill"],
        });
        if (stateFeatures.length > 0) {
          const uf = String(stateFeatures[0].properties?.uf || "") as UFState;
          if (uf) {
            cur.handleSelectUf(uf);
            return;
          }
        }

        if (cur.selectedCity) {
          cur.setSelectedCompanyId(null);
          cur.setSelectedCity(null);
          if (cur.selectedUf) {
            cur.notifyLocation(cur.selectedUf, null);
            const stFeat = cur.enrichedStatesGeoJson.features.find(
              (f: any) => f.properties?.uf === cur.selectedUf
            );
            if (stFeat) cur.fitMapToFeature(stFeat, 40);
          }
        } else if (cur.selectedUf) {
          cur.handleResetToBrazil();
        }
      });

      setMapReady(true);
    });

    return () => {
      if (map) map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep GeoJSON sources synced with live data
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglUnavailable) return;

    const statesSource: any = map.getSource("brazil-states");
    if (statesSource && typeof statesSource.setData === "function") {
      statesSource.setData(enrichedStatesGeoJson);
    }

    const muniSource: any = map.getSource("uf-municipalities");
    if (muniSource && typeof muniSource.setData === "function") {
      muniSource.setData(enrichedMunicipalGeoJson);
    }

    const hubsSource: any = map.getSource("hubs-proportional");
    if (hubsSource && typeof hubsSource.setData === "function") {
      hubsSource.setData(hubsGeoJson);
    }

    const estSource: any = map.getSource("establishments-points");
    if (estSource && typeof estSource.setData === "function") {
      estSource.setData(establishmentsPointsGeoJson);
    }
  }, [
    mapReady,
    webglUnavailable,
    enrichedStatesGeoJson,
    enrichedMunicipalGeoJson,
    hubsGeoJson,
    establishmentsPointsGeoJson,
  ]);

  // Sync MapLibre bidirectional list-hover highlight via feature-state
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglUnavailable || typeof (map as any).setFeatureState !== "function") {
      return;
    }

    if (listHoveredMuniIdRef.current) {
      try {
        (map as any).setFeatureState(
          { source: "uf-municipalities", id: listHoveredMuniIdRef.current },
          { listHover: false }
        );
      } catch {
        // ignore
      }
      listHoveredMuniIdRef.current = null;
    }

    if (hoveredCityKey && enrichedMunicipalGeoJson.features.length > 0) {
      const feat = enrichedMunicipalGeoJson.features.find(
        (f: any) => f.properties?.cityKey === hoveredCityKey
      );
      const id = feat?.properties?.codarea;
      if (id) {
        try {
          (map as any).setFeatureState(
            { source: "uf-municipalities", id: String(id) },
            { listHover: true }
          );
          listHoveredMuniIdRef.current = String(id);
        } catch {
          // ignore
        }
      }
    }
  }, [mapReady, webglUnavailable, hoveredCityKey, enrichedMunicipalGeoJson]);

  // Update MapLibre dynamic color modes, theme (light/dark), legend cross-highlighting & layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglUnavailable) return;

    const matchExpression = (
      tierList: Array<{ id: string; fill: string; darkFill: string }>,
      propName: string
    ): ExpressionSpecification => {
      const expr: any[] = ["match", ["get", propName]];
      for (const t of tierList) {
        if (t.id !== "none") {
          expr.push(t.id, isDark ? t.darkFill : t.fill);
        }
      }
      const noneTier = tierList.find((t) => t.id === "none");
      expr.push(noneTier ? (isDark ? noneTier.darkFill : noneTier.fill) : "#E9EEF4");
      return expr as ExpressionSpecification;
    };

    try {
      if (map.getLayer("canvas-bg")) {
        map.setPaintProperty("canvas-bg", "background-color", isDark ? "#0B1324" : "#EBF2F7");
      }
      if (map.getLayer("context-water")) {
        map.setPaintProperty("context-water", "fill-color", isDark ? "#0F172A" : "#DDEBF7");
      }
      if (map.getLayer("context-country-borders")) {
        map.setPaintProperty("context-country-borders", "line-color", isDark ? "#334155" : "#CBD5E1");
      }
      if (map.getLayer("states-outline")) {
        map.setPaintProperty("states-outline", "line-color", isDark ? "#0F172A" : "#FFFFFF");
      }
      if (map.getLayer("states-hover-outline")) {
        map.setPaintProperty("states-hover-outline", "line-color", isDark ? "#38BDF8" : "#0F172A");
      }
      if (map.getLayer("states-selected-outline")) {
        map.setPaintProperty("states-selected-outline", "line-color", isDark ? "#F8FAFC" : "#0F172A");
      }
      if (map.getLayer("municipalities-outline")) {
        map.setPaintProperty("municipalities-outline", "line-color", isDark ? "#475569" : "#64748B");
      }
      if (map.getLayer("municipalities-hover-outline")) {
        map.setPaintProperty("municipalities-hover-outline", "line-color", isDark ? "#38BDF8" : "#1D4ED8");
      }
      if (map.getLayer("municipalities-selected-fill")) {
        map.setPaintProperty("municipalities-selected-fill", "fill-color", isDark ? "#38BDF8" : "#1E40AF");
      }
      if (map.getLayer("municipalities-selected-outline")) {
        map.setPaintProperty("municipalities-selected-outline", "line-color", isDark ? "#F8FAFC" : "#0F172A");
      }
      if (map.getLayer("hubs-proportional-circles")) {
        map.setPaintProperty("hubs-proportional-circles", "circle-stroke-color", isDark ? "#0F172A" : "#FFFFFF");
      }
    } catch {
      // ignore if partial style
    }

    if (map.getLayer("states-fill")) {
      if (mapMode === "rating") {
        map.setPaintProperty("states-fill", "fill-color", matchExpression(RATING_TIERS, "ratingTier"));
      } else if (mapMode === "density") {
        map.setPaintProperty("states-fill", "fill-color", matchExpression(DENSITY_TIERS, "densityTier"));
      } else {
        map.setPaintProperty("states-fill", "fill-color", [
          "match",
          ["get", "region"],
          "Norte",
          isDark ? REGION_MAP_PALETTE.Norte.darkFill : REGION_MAP_PALETTE.Norte.fill,
          "Nordeste",
          isDark ? REGION_MAP_PALETTE.Nordeste.darkFill : REGION_MAP_PALETTE.Nordeste.fill,
          "Centro-Oeste",
          isDark
            ? REGION_MAP_PALETTE["Centro-Oeste"].darkFill
            : REGION_MAP_PALETTE["Centro-Oeste"].fill,
          "Sudeste",
          isDark ? REGION_MAP_PALETTE.Sudeste.darkFill : REGION_MAP_PALETTE.Sudeste.fill,
          "Sul",
          isDark ? REGION_MAP_PALETTE.Sul.darkFill : REGION_MAP_PALETTE.Sul.fill,
          isDark ? "#1E293B" : "#E9EEF4",
        ]);
      }

      if (selectedUf) {
        map.setPaintProperty("states-fill", "fill-opacity", [
          "case",
          ["==", ["get", "uf"], selectedUf],
          0.95,
          0.22,
        ]);
      } else if (mapMode === "regions" && highlightedRegion) {
        map.setPaintProperty("states-fill", "fill-opacity", [
          "case",
          ["==", ["get", "region"], highlightedRegion],
          0.98,
          0.2,
        ]);
      } else if (mapMode === "rating" && highlightedRatingTier) {
        map.setPaintProperty("states-fill", "fill-opacity", [
          "case",
          ["==", ["get", "ratingTier"], highlightedRatingTier],
          0.98,
          0.2,
        ]);
      } else if (mapMode === "density" && highlightedDensityTier) {
        map.setPaintProperty("states-fill", "fill-opacity", [
          "case",
          ["==", ["get", "densityTier"], highlightedDensityTier],
          0.98,
          0.2,
        ]);
      } else {
        map.setPaintProperty("states-fill", "fill-opacity", 0.94);
      }
    }

    if (map.getLayer("states-selected-outline")) {
      map.setFilter("states-selected-outline", ["==", ["get", "uf"], selectedUf || ""]);
    }

    if (map.getLayer("municipalities-fill")) {
      if (mapMode === "rating") {
        map.setPaintProperty("municipalities-fill", "fill-color", matchExpression(RATING_TIERS, "ratingTier"));
        map.setPaintProperty(
          "municipalities-fill",
          "fill-opacity",
          highlightedRatingTier
            ? ["case", ["==", ["get", "ratingTier"], highlightedRatingTier], 0.96, 0.2]
            : 0.9
        );
      } else {
        map.setPaintProperty("municipalities-fill", "fill-color", matchExpression(DENSITY_TIERS, "densityTier"));
        map.setPaintProperty(
          "municipalities-fill",
          "fill-opacity",
          highlightedDensityTier
            ? ["case", ["==", ["get", "densityTier"], highlightedDensityTier], 0.96, 0.2]
            : 0.9
        );
      }
    }

    const showClusteredEstablishments =
      Boolean(selectedUf) || mapZoom >= cityRevealZoomThreshold;
    const showNationalHubs = !selectedUf && mapZoom < cityRevealZoomThreshold;

    if (typeof (map as any).setLayoutProperty === "function") {
      try {
        if (map.getLayer("hubs-proportional-circles")) {
          map.setLayoutProperty(
            "hubs-proportional-circles",
            "visibility",
            showNationalHubs ? "visible" : "none"
          );
        }
        for (const layerId of [
          "establishments-clusters",
          "establishments-cluster-count",
          "establishments-unclustered-points",
        ]) {
          if (map.getLayer(layerId)) {
            map.setLayoutProperty(
              layerId,
              "visibility",
              showClusteredEstablishments ? "visible" : "none"
            );
          }
        }
      } catch {
        // ignore if unsupported in mock
      }
    }

    const activeCityIbge = selectedCity?.ibgeId || "";
    if (map.getLayer("municipalities-selected-fill")) {
      map.setFilter(
        "municipalities-selected-fill",
        activeCityIbge
          ? ["==", ["get", "codarea"], activeCityIbge]
          : ["==", ["get", "codarea"], ""]
      );
    }
    if (map.getLayer("municipalities-selected-outline")) {
      map.setFilter(
        "municipalities-selected-outline",
        activeCityIbge
          ? ["==", ["get", "codarea"], activeCityIbge]
          : ["==", ["get", "codarea"], ""]
      );
    }
  }, [
    mapReady,
    webglUnavailable,
    isDark,
    selectedUf,
    selectedCity,
    mapMode,
    mapZoom,
    cityRevealZoomThreshold,
    highlightedRegion,
    highlightedRatingTier,
    highlightedDensityTier,
  ]);

  // Project UF siglas & collision-culled Brazilian city names onto MapLibre viewport
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglUnavailable) return;

    const updateProjectedOverlays = () => {
      const rect = mapContainerRef.current?.getBoundingClientRect();
      const canvasW = rect?.width || 800;
      const canvasH = rect?.height || 580;
      const z =
        typeof (map as any).getZoom === "function"
          ? (map as any).getZoom()
          : minBrazilZoomRef.current;

      const ufLabels: ProjectedUfLabel[] = [];
      if (!selectedUf && z < cityRevealZoomThreshold) {
        for (const feat of enrichedStatesGeoJson.features) {
          const lng = feat.properties?.labelLng;
          const lat = feat.properties?.labelLat;
          const uf = feat.properties?.uf as UFState;
          if (!uf || typeof lng !== "number" || typeof lat !== "number") continue;
          const pt = (map as any).project([lng, lat]);
          if (
            !pt ||
            !Number.isFinite(pt.x) ||
            !Number.isFinite(pt.y) ||
            pt.x < 18 ||
            pt.x > canvasW - 18 ||
            pt.y < 18 ||
            pt.y > canvasH - 18
          ) {
            continue;
          }
          ufLabels.push({
            uf,
            stateName: String(feat.properties?.stateName || uf),
            region: feat.properties?.region as BrazilRegion,
            companiesCount: Number(feat.properties?.companiesCount || 0),
            establishmentsCount: Number(feat.properties?.establishmentsCount || 0),
            avgRating: Number(feat.properties?.avgRating || 0),
            x: pt.x,
            y: pt.y,
          });
        }
      }
      setProjectedUfLabels(ufLabels);

      const candidates: Array<ProjectedCityLabel & { isMajor: boolean; area: number }> = [];
      if (
        (selectedUf || z >= cityRevealZoomThreshold) &&
        enrichedMunicipalGeoJson.features.length > 0
      ) {
        for (const feat of enrichedMunicipalGeoJson.features) {
          const lng = feat.properties?.labelLng;
          const lat = feat.properties?.labelLat;
          const cityName = String(feat.properties?.cityName || "");
          const uf = String(feat.properties?.uf || selectedUf || "") as UFState;
          if (!cityName || typeof lng !== "number" || typeof lat !== "number") continue;
          const pt = (map as any).project([lng, lat]);
          if (
            !pt ||
            !Number.isFinite(pt.x) ||
            !Number.isFinite(pt.y) ||
            pt.x < 32 ||
            pt.x > canvasW - 32 ||
            pt.y < 24 ||
            pt.y > canvasH - 24
          ) {
            continue;
          }
          candidates.push({
            key: `${uf}::${feat.properties?.codarea || cityName}`,
            uf,
            cityName,
            cityIbgeId: String(feat.properties?.cityIbgeId || ""),
            companiesCount: Number(feat.properties?.companiesCount || 0),
            avgRating: Number(feat.properties?.avgRating || 0),
            isCapital: Boolean(feat.properties?.isCapital),
            isMajor: Boolean(feat.properties?.isMajor),
            area: Number(feat.properties?.ringArea || 0),
            x: pt.x,
            y: pt.y,
          });
        }
      } else if (!selectedUf && z >= capitalRevealZoomThreshold) {
        for (const st of BRAZIL_STATES) {
          if (highlightedRegion && highlightedRegion !== st.region) continue;
          const pt = (map as any).project(st.capitalCoords);
          if (
            !pt ||
            !Number.isFinite(pt.x) ||
            !Number.isFinite(pt.y) ||
            pt.x < 32 ||
            pt.x > canvasW - 32 ||
            pt.y < 24 ||
            pt.y > canvasH - 24
          ) {
            continue;
          }
          const agg = municipalityByKey.get(`${st.uf}::${normalizeLocationName(st.capital)}`);
          candidates.push({
            key: `cap::${st.uf}`,
            uf: st.uf,
            cityName: st.capital,
            cityIbgeId: agg?.cityIbgeId,
            companiesCount: agg?.companiesCount ?? 0,
            avgRating: agg?.avgRating ?? 0,
            isCapital: true,
            isMajor: true,
            area: 1,
            x: pt.x,
            y: pt.y,
          });
        }
      }

      candidates.sort((a, b) => {
        if (b.companiesCount !== a.companiesCount) return b.companiesCount - a.companiesCount;
        if (a.isCapital !== b.isCapital) return a.isCapital ? -1 : 1;
        if (a.isMajor !== b.isMajor) return a.isMajor ? -1 : 1;
        return b.area - a.area;
      });

      const placedCities: ProjectedCityLabel[] = [];
      const minDx = z >= minBrazilZoomRef.current + 2.5 ? 76 : 94;
      const minDy = z >= minBrazilZoomRef.current + 2.5 ? 20 : 24;
      const maxLabels = z >= minBrazilZoomRef.current + 2.5 ? 55 : 28;

      for (const c of candidates) {
        const collides = placedCities.some(
          (p) => Math.abs(p.x - c.x) < minDx && Math.abs(p.y - c.y) < minDy
        );
        if (!collides) {
          placedCities.push({
            key: c.key,
            uf: c.uf,
            cityName: c.cityName,
            cityIbgeId: c.cityIbgeId,
            companiesCount: c.companiesCount,
            avgRating: c.avgRating,
            isCapital: c.isCapital,
            x: c.x,
            y: c.y,
          });
          if (placedCities.length >= maxLabels) break;
        }
      }

      setProjectedCityLabels(placedCities);
    };

    updateProjectedOverlays();

    map.on("move", updateProjectedOverlays);
    map.on("resize", updateProjectedOverlays);
    map.on("zoom", updateProjectedOverlays);

    return () => {
      if (typeof (map as any).off === "function") {
        (map as any).off("move", updateProjectedOverlays);
        (map as any).off("resize", updateProjectedOverlays);
        (map as any).off("zoom", updateProjectedOverlays);
      }
    };
  }, [
    mapReady,
    webglUnavailable,
    selectedUf,
    mapZoom,
    capitalRevealZoomThreshold,
    cityRevealZoomThreshold,
    highlightedRegion,
    enrichedStatesGeoJson,
    enrichedMunicipalGeoJson,
    municipalityByKey,
  ]);

  // Smoothly resize MapLibre container whenever split drawer opens or closes
  const prevHasStateRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    const hasState = Boolean(selectedUf);
    if (!map || !mapReady || webglUnavailable) {
      prevHasStateRef.current = hasState;
      return;
    }

    if (prevHasStateRef.current !== hasState) {
      prevHasStateRef.current = hasState;
      const resizeTimer = window.setTimeout(() => {
        if (typeof (map as any).resize === "function") {
          (map as any).resize();
        }
        if (selectedUf) {
          const stFeat = enrichedStatesGeoJson.features.find(
            (f: any) => f.properties?.uf === selectedUf
          );
          if (stFeat) fitMapToFeature(stFeat, 40);
        } else {
          const restorePadding = getBrazilFitPadding(mapContainerRef.current?.clientWidth || 1024);
          if (typeof (map as any).setMinZoom === "function") {
            (map as any).setMinZoom(0);
          }
          const camera =
            typeof (map as any).cameraForBounds === "function"
              ? (map as any).cameraForBounds(BRAZIL_DEFAULT_BOUNDS, { padding: restorePadding })
              : null;
          const restoredZoom =
            camera && typeof camera.zoom === "number"
              ? camera.zoom
              : minBrazilZoomRef.current;
          minBrazilZoomRef.current = restoredZoom;
          setMinBrazilZoom(restoredZoom);
          if (typeof (map as any).setMinZoom === "function") {
            (map as any).setMinZoom(restoredZoom);
          }
          map.fitBounds(BRAZIL_DEFAULT_BOUNDS, { padding: restorePadding, duration: 380 });
        }
      }, 60);

      return () => window.clearTimeout(resizeTimer);
    }
  }, [selectedUf, mapReady, webglUnavailable, enrichedStatesGeoJson, fitMapToFeature]);

  useEffect(() => {
    if (!selectedUf || !selectedCity || enrichedMunicipalGeoJson.features.length === 0) {
      return;
    }
    const norm = normalizeLocationName(selectedCity.name);
    const feat = enrichedMunicipalGeoJson.features.find(
      (f: any) =>
        f.properties?.uf === selectedUf &&
        ((selectedCity.ibgeId &&
          String(f.properties?.codarea) === String(selectedCity.ibgeId)) ||
          f.properties?.normName === norm)
    );
    if (feat) fitMapToFeature(feat, 52);
  }, [enrichedMunicipalGeoJson, selectedUf, selectedCity, fitMapToFeature]);

  const stateMunicipalitiesList = useMemo(() => {
    if (!selectedUf) return [];
    const q = normalizeLocationName(searchTerm);
    const combinedMap = new Map<string, MunicipalityAggMetrics>();

    for (const rec of ufCityRecords) {
      const norm = normalizeLocationName(rec.nome);
      if (!norm) continue;
      const existing =
        municipalityByIbgeId.get(rec.id) || municipalityByKey.get(`${selectedUf}::${norm}`);
      combinedMap.set(norm, {
        key: `${selectedUf}::${norm}`,
        uf: selectedUf,
        cityName: rec.nome,
        cityIbgeId: rec.id || existing?.cityIbgeId,
        companiesCount: existing?.companiesCount ?? 0,
        establishmentsCount: existing?.establishmentsCount ?? 0,
        approvedReviewsCount: existing?.approvedReviewsCount ?? 0,
        avgRating: existing?.avgRating ?? 0,
      });
    }

    for (const m of municipalityByKey.values()) {
      if (m.uf !== selectedUf) continue;
      const norm = normalizeLocationName(m.cityName);
      if (!combinedMap.has(norm)) {
        combinedMap.set(norm, m);
      }
    }

    let items = Array.from(combinedMap.values());
    if (cityListFilter === "with_companies") {
      items = items.filter((m) => m.companiesCount > 0 || m.establishmentsCount > 0);
    }
    if (q) {
      items = items.filter((m) => normalizeLocationName(m.cityName).includes(q));
    }

    return items
      .sort((a, b) => {
        const weightA = a.companiesCount + a.establishmentsCount * 0.1;
        const weightB = b.companiesCount + b.establishmentsCount * 0.1;
        if (weightB !== weightA) return weightB - weightA;
        return a.cityName.localeCompare(b.cityName, "pt-BR");
      })
      .slice(0, q ? 60 : 50);
  }, [
    selectedUf,
    ufCityRecords,
    municipalityByIbgeId,
    municipalityByKey,
    searchTerm,
    cityListFilter,
  ]);

  const hasStateSelected = Boolean(selectedUf);
  const isAtMinZoom =
    mapReady && !webglUnavailable
      ? mapZoom <= minBrazilZoom + 0.05
      : !hasStateSelected && svgZoom <= 1;

  const clearPinnedHighlights = useCallback(() => {
    setPinnedRegion(null);
    setHoveredRegion(null);
    setPinnedRatingTier(null);
    setHoveredRatingTier(null);
    setPinnedDensityTier(null);
    setHoveredDensityTier(null);
  }, []);

  return (
    <section
      aria-label="Mapa Interativo do Brasil por Regiões, Estados e Municípios"
      className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-sm"
    >
      {/* Docked Cartographic Toolbar Header (Search + Layer Switcher) */}
      <MapTopControls
        globalSearchQuery={globalSearchQuery}
        onSearchQueryChange={setGlobalSearchQuery}
        globalSearchOpen={globalSearchOpen}
        onSearchOpenChange={setGlobalSearchOpen}
        globalSearchResults={globalSearchResults}
        onPickGlobalResult={handlePickGlobalResult}
        mapMode={mapMode}
        onChangeMapMode={(mode) => {
          setMapMode(mode);
          clearPinnedHighlights();
        }}
        loadingUfGeometry={loadingUfGeometry}
        selectedUfLabel={selectedStateMeta ? `${selectedStateMeta.name} (${selectedUf})` : null}
        selectedCityLabel={selectedCity?.name || null}
        onResetToBrazil={handleResetToBrazil}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div
          className={`${
            hasStateSelected
              ? "lg:col-span-7 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700"
              : "lg:col-span-12"
          } relative bg-[#EBF2F7] dark:bg-[#0B1324] min-h-[430px] sm:min-h-[540px] lg:min-h-[600px]`}
        >
          <div
            ref={mapContainerRef}
            className={`w-full h-[430px] sm:h-[540px] lg:h-[600px] ${
              mapReady && !webglUnavailable ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
            aria-label="Mapa vetorial interativo do Brasil separado por regiões e municípios"
          />

          {/* Projected UF State Labels */}
          {mapReady && !webglUnavailable && projectedUfLabels.length > 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
              {projectedUfLabels.map((lbl) => {
                const rTier = getRatingTierId(lbl.companiesCount, lbl.avgRating);
                const dTier = getDensityTierId(
                  Math.max(lbl.companiesCount, lbl.establishmentsCount > 0 ? 1 : 0)
                );
                const isDimmed =
                  (mapMode === "regions" &&
                    highlightedRegion &&
                    highlightedRegion !== lbl.region) ||
                  (mapMode === "rating" &&
                    highlightedRatingTier &&
                    highlightedRatingTier !== rTier) ||
                  (mapMode === "density" &&
                    highlightedDensityTier &&
                    highlightedDensityTier !== dTier);

                const darkTileBg =
                  isDark ||
                  (mapMode === "density" && (dTier === "mid" || dTier === "high")) ||
                  (mapMode === "rating" && (rTier === "excellent" || rTier === "critical"));

                return (
                  <span
                    key={lbl.uf}
                    style={{
                      left: `${lbl.x}px`,
                      top: `${lbl.y}px`,
                      opacity: isDimmed ? 0.22 : 1,
                    }}
                    className={`font-display absolute -translate-x-1/2 -translate-y-1/2 text-[11px] sm:text-xs font-extrabold tracking-tight ${
                      darkTileBg
                        ? "text-slate-50 [text-shadow:0_1px_3px_rgba(15,23,42,0.98),0_0_6px_rgba(15,23,42,0.92)]"
                        : "text-slate-900 [text-shadow:0_1px_3px_rgba(255,255,255,0.96),0_0_6px_rgba(255,255,255,0.92)]"
                    }`}
                  >
                    {mapMode === "rating" && lbl.avgRating > 0
                      ? `${lbl.uf} · ${lbl.avgRating.toFixed(1)}`
                      : lbl.uf}
                  </span>
                );
              })}
            </div>
          )}

          {/* Projected City Names + Marker Dots */}
          {mapReady && !webglUnavailable && projectedCityLabels.length > 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
              {projectedCityLabels.map((city) => {
                const hasCompanies = city.companiesCount > 0;
                const dotColor = getMarkerDotColor(city.companiesCount, city.avgRating, theme);
                return (
                  <button
                    key={city.key}
                    type="button"
                    onClick={() => handleSelectCity(city.cityName, city.cityIbgeId, city.uf)}
                    onMouseEnter={(e) => {
                      const rect = mapContainerRef.current?.getBoundingClientRect();
                      setHoveredCityKey(city.key);
                      setHoverTip({
                        title: city.cityName,
                        companiesCount: city.companiesCount,
                        x: rect ? e.clientX - rect.left : city.x,
                        y: rect ? e.clientY - rect.top : city.y,
                        containerWidth: rect?.width || 640,
                        containerHeight: rect?.height || 520,
                      });
                    }}
                    onMouseMove={(e) => {
                      const rect = mapContainerRef.current?.getBoundingClientRect();
                      setHoverTip({
                        title: city.cityName,
                        companiesCount: city.companiesCount,
                        x: rect ? e.clientX - rect.left : city.x,
                        y: rect ? e.clientY - rect.top : city.y,
                        containerWidth: rect?.width || 640,
                        containerHeight: rect?.height || 520,
                      });
                    }}
                    onMouseLeave={() => {
                      setHoveredCityKey(null);
                      setHoverTip(null);
                    }}
                    style={{ left: `${city.x}px`, top: `${city.y}px` }}
                    className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group cursor-pointer focus:outline-none"
                  >
                    <span
                      className={`font-sans text-[10px] sm:text-[11px] leading-none whitespace-nowrap transition-transform group-hover:scale-105 ${
                        hasCompanies
                          ? "font-extrabold text-slate-950 dark:text-white [text-shadow:0_1px_3px_rgba(255,255,255,0.98),0_0_6px_rgba(255,255,255,0.96)] dark:[text-shadow:0_1px_3px_rgba(15,23,42,0.98),0_0_6px_rgba(15,23,42,0.94)]"
                          : city.isCapital
                          ? "font-bold text-slate-900 dark:text-slate-100 [text-shadow:0_1px_3px_rgba(255,255,255,0.96),0_0_5px_rgba(255,255,255,0.9)] dark:[text-shadow:0_1px_3px_rgba(15,23,42,0.96)]"
                          : "font-semibold text-slate-800 dark:text-slate-200 [text-shadow:0_1px_2px_rgba(255,255,255,0.96)] dark:[text-shadow:0_1px_2px_rgba(15,23,42,0.96)]"
                      }`}
                    >
                      {hasCompanies && city.avgRating > 0
                        ? `${city.cityName} (${city.avgRating.toFixed(1)})`
                        : city.cityName}
                    </span>
                    <span
                      style={{ backgroundColor: dotColor }}
                      className={`mt-1 rounded-full border border-white dark:border-slate-900 shadow-xs ${
                        city.companiesCount >= 3
                          ? "w-3 h-3"
                          : hasCompanies
                          ? "w-2.5 h-2.5"
                          : city.isCapital
                          ? "w-2 h-2"
                          : "w-1.5 h-1.5"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}

          {/* Fallback / Instant 27-state IBGE SVG vector map */}
          {(!mapReady || webglUnavailable) && (
            <div className="absolute inset-0 z-10">
              <BrazilVectorSvgMap
                statesGeoJson={enrichedStatesGeoJson}
                municipalGeoJson={enrichedMunicipalGeoJson}
                hubBubbles={hubBubbles}
                selectedUf={selectedUf}
                selectedCityIbgeId={selectedCity?.ibgeId}
                hoveredCityKey={hoveredCityKey}
                mapMode={mapMode}
                highlightedRegion={highlightedRegion}
                highlightedRatingTier={highlightedRatingTier}
                highlightedDensityTier={highlightedDensityTier}
                svgZoom={svgZoom}
                onSelectUf={handleSelectUf}
                onSelectCity={(cName, ibgeId, ufOverride) =>
                  handleSelectCity(cName, ibgeId, ufOverride)
                }
                onHoverCityKey={setHoveredCityKey}
                onBackgroundClick={handleStepBack}
              />
            </div>
          )}

          {/* Compact Top-Right Zoom Controls */}
          <MapZoomControls
            isAtMinZoom={isAtMinZoom}
            hasStateSelected={hasStateSelected}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onResetToBrazil={handleResetToBrazil}
          />

          {hoverTip && mapReady && !webglUnavailable && (
            <div
              data-testid="map-hover-tooltip"
              className="pointer-events-none absolute z-30 px-3 py-2 rounded-xl bg-white/95 dark:bg-slate-800/95 backdrop-blur-md text-slate-900 dark:text-slate-100 text-xs shadow-lg max-w-[240px] border border-slate-200/90 dark:border-slate-700"
              style={{
                left: Math.min(
                  Math.max(12, hoverTip.x + 14),
                  Math.max(12, hoverTip.containerWidth - 220)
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

        {hasStateSelected && selectedUf && selectedStateMeta && (
          <MapStateDrawer
            selectedUf={selectedUf}
            selectedStateMeta={selectedStateMeta}
            selectedCity={selectedCity}
            selectedCompany={selectedCompany}
            activeLevel={activeLevel}
            stateDrawerTab={stateDrawerTab}
            onChangeStateDrawerTab={setStateDrawerTab}
            stateSegmentFilter={stateSegmentFilter}
            onChangeStateSegmentFilter={setStateSegmentFilter}
            segmentsInSelectedUf={segmentsInSelectedUf}
            cityCompanySort={cityCompanySort}
            onChangeCityCompanySort={setCityCompanySort}
            searchTerm={searchTerm}
            onChangeSearchTerm={setSearchTerm}
            cityListFilter={cityListFilter}
            onChangeCityListFilter={setCityListFilter}
            hoveredCityKey={hoveredCityKey}
            onHoverCityKey={setHoveredCityKey}
            ufCityRecords={ufCityRecords}
            ufGeoError={ufGeoError}
            stateMunicipalitiesList={stateMunicipalitiesList}
            companiesInSelectedMunicipality={companiesInSelectedMunicipality}
            companiesInSelectedUf={companiesInSelectedUf}
            municipalitySummary={municipalitySummary}
            directoryDataset={directoryDataset}
            onSelectUf={handleSelectUf}
            onSelectCity={handleSelectCity}
            onSelectCompanyId={setSelectedCompanyId}
            onSelectCompanyFromUf={(comp) => {
              setSelectedCity({ name: comp.cityName, ibgeId: comp.cityIbgeId });
              setSelectedCompanyId(comp.id);
              notifyLocation(selectedUf, {
                name: comp.cityName,
                ibgeId: comp.cityIbgeId,
              });
            }}
            onStepBack={handleStepBack}
            onResetToBrazil={handleResetToBrazil}
            onNavigateToSearch={onNavigateToSearch}
            onOpenNewReview={onOpenNewReview}
            onOpenNewCompanyModal={onOpenNewCompanyModal}
          />
        )}
      </div>

      {/* Docked Interactive Legend & Scale Footer Strip */}
      <MapLegendHud
        mapMode={mapMode}
        theme={theme}
        hasStateSelected={hasStateSelected}
        selectedUf={selectedUf}
        selectedStateName={selectedStateMeta?.name}
        pinnedRegion={pinnedRegion}
        onTogglePinnedRegion={(r) => setPinnedRegion((p) => (p === r ? null : r))}
        onHoverRegion={setHoveredRegion}
        pinnedRatingTier={pinnedRatingTier}
        onTogglePinnedRatingTier={(t) => setPinnedRatingTier((p) => (p === t ? null : t))}
        onHoverRatingTier={setHoveredRatingTier}
        pinnedDensityTier={pinnedDensityTier}
        onTogglePinnedDensityTier={(t) => setPinnedDensityTier((p) => (p === t ? null : t))}
        onHoverDensityTier={setHoveredDensityTier}
        onClearPinned={clearPinnedHighlights}
        onResetToBrazil={handleResetToBrazil}
      />
    </section>
  );
};
