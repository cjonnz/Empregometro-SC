import express from "express";
import fs from "node:fs";
import path from "path";
import crypto from "node:crypto";
import multer from "multer";
import { createServer as createViteServer, type ViteDevServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { FieldValue } from "firebase-admin/firestore";
import dotenv from "dotenv";
import {
  createSeoRouter,
  injectRouteSeoHtml,
  resolveRequestOrigin,
} from "./server/seoRoutes";
import {
  BoundedTtlCache,
  createRateLimitStore,
  createRateLimitMiddleware,
  applySecurityHeaders,
  createCorsMiddleware,
} from "./server/infra";
import { z } from "zod";
import {
  verifyRequestIdToken,
  checkIsAdminToken,
  checkUserSuspensionStatus,
  getAdminFirestore,
  getAdminAuth,
  isAdminSdkIamError,
} from "./server/firebaseAdmin";
import {
  authenticateRequest,
  requireVerifiedActiveUser,
  requireAdmin,
  type AuthenticatedRequest,
} from "./server/middleware/auth";
import {
  mapFirestoreReviewDoc,
  inFlightRecalculations,
  recordAdminAuditLogServer,
} from "./server/reviewUtils";
import {
  extractModerationInputs,
  runFailClosedContentCheck,
  generateSafeCompanyDigest,
  type DigestReviewInput,
} from "./server/moderationService";
import { runDeterministicContentModeration } from "./src/lib/moderation";
import {
  getInterviewCapabilities,
  getInterviewServerConfig,
} from "./server/interviewConfig";
import {
  consumeUserInterviewQuota,
  interviewTelemetry,
} from "./server/interviewTelemetry";
import { TranscriptionService } from "./server/transcriptionService";
import { GeminiInterviewService } from "./server/geminiInterviewService";
import { InterpretRequestSchema } from "./src/lib/interviewValidation";
import { computeCompanyMetrics } from "./src/lib/companyMetrics";
import type { Review } from "./src/types";

const ContentCheckBodySchema = z
  .object({
    type: z.enum(["review", "reply", "salary", "interview", "company"]).optional(),
    contentType: z.enum(["review", "reply", "salary", "interview", "company"]).optional(),
    title: z.string().max(300).optional(),
    role: z.string().max(160).optional(),
    department: z.string().max(160).optional(),
    pros: z.string().max(4000).optional(),
    cons: z.string().max(4000).optional(),
    freeComment: z.string().max(4000).optional(),
    content: z.string().max(3000).optional(),
    advice: z.string().max(3000).optional(),
    companyName: z.string().max(200).optional(),
    stages: z.array(z.string().max(120)).max(25).optional(),
    questionsAsked: z.array(z.string().max(300)).max(25).optional(),
  })
  .passthrough();

const SuspendUserBodySchema = z.object({
  isSuspended: z.boolean(),
  reason: z.string().max(300).optional(),
});

dotenv.config();

export const app = express();
app.disable("x-powered-by");
const PORT = Number(process.env.PORT) || 3000;
const isDev = process.env.NODE_ENV !== "production";

// Necessário para identificar IP real atrás de reverse proxy (Cloud Run / Nginx)
app.set("trust proxy", 1);

app.use(express.json({ limit: "1mb" }));
app.use(createCorsMiddleware());
app.use(applySecurityHeaders(isDev));

// Bloquear exposição de código-fonte, configurações internas, mapas e arquivos sensíveis
app.use((req, res, next) => {
  const normalizedPath = req.path.toLowerCase();
  const isSensitiveExt = /\.(rules|env|log|lock|bak|sql|yml|yaml|toml)$/i.test(
    normalizedPath
  );
  const isFrontendSourceInProd =
    !isDev &&
    (/\.(ts|tsx)$/i.test(normalizedPath) || normalizedPath.startsWith("/src/"));
  const isServerOrConfigTs =
    normalizedPath === "/server.ts" ||
    normalizedPath === "/vite.config.ts" ||
    normalizedPath === "/vitest.config.ts" ||
    normalizedPath === "/vitest.rules.config.ts" ||
    normalizedPath === "/firestore.rules.test.ts" ||
    normalizedPath.startsWith("/server/");

  const blockedExactPaths = new Set([
    "/server.cjs",
    "/package.json",
    "/package-lock.json",
    "/bun.lock",
    "/tsconfig.json",
    "/eslint.config.mjs",
    "/firebase.json",
    "/firestore.rules",
    "/firestore.indexes.json",
    "/firebase-blueprint.json",
    "/firebase-applet-config.json",
    "/security_spec.md",
    "/metadata.json",
    "/technical_completion_tracker.md",
    "/readme.md",
    "/.firebaserc",
    "/.env",
    "/.env.example",
  ]);
  if (
    blockedExactPaths.has(normalizedPath) ||
    isSensitiveExt ||
    isFrontendSourceInProd ||
    isServerOrConfigTs ||
    normalizedPath.endsWith(".map") ||
    normalizedPath.startsWith("/assets/aistudio") ||
    normalizedPath.startsWith("/docs/")
  ) {
    return res.status(404).end();
  }
  return next();
});

app.use(["/api/auth", "/api/admin", "/api/account"], (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  next();
});

// Rate limiters distribuídos (Redis REST quando configurado, ou memória com teto)
const rateLimitStore = createRateLimitStore();

const generalApiLimiter = createRateLimitMiddleware({
  store: rateLimitStore,
  windowMs: 60 * 1000,
  maxRequests: 120,
  keyPrefix: "api:general",
});

const sensitiveActionLimiter = createRateLimitMiddleware({
  store: rateLimitStore,
  windowMs: 10 * 60 * 1000,
  maxRequests: 25,
  keyPrefix: "api:sensitive",
});

const adminActionLimiter = createRateLimitMiddleware({
  store: rateLimitStore,
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  keyPrefix: "api:admin",
});

app.use("/api", generalApiLimiter);

// Internal automated text processing client (silent backend utility)
let backendTextClient: GoogleGenAI | null = null;
function getBackendTextClient() {
  if (!backendTextClient && process.env.GEMINI_API_KEY) {
    backendTextClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return backendTextClient;
}

interface CachedIbgeLocations {
  cities: string[];
  cityRecords: Array<{ id: string; nome: string }>;
}

// Caches LRU com TTL e limite máximo de entradas
const digestCache = new BoundedTtlCache<string>(500, 30 * 60 * 1000);
const ibgeCitiesCache = new BoundedTtlCache<CachedIbgeLocations>(
  30,
  24 * 60 * 60 * 1000
);
const ibgeGeometryCache = new BoundedTtlCache<Record<string, unknown>>(
  30,
  24 * 60 * 60 * 1000
);
const cnpjCache = new BoundedTtlCache<Record<string, unknown>>(
  1000,
  60 * 60 * 1000
);
const exploreSummaryCache = new BoundedTtlCache<Record<string, unknown>>(
  5,
  5 * 60 * 1000
);

const UF_IBGE_CODES: Record<string, string> = {
  RO: "11",
  AC: "12",
  AM: "13",
  RR: "14",
  PA: "15",
  AP: "16",
  TO: "17",
  MA: "21",
  PI: "22",
  CE: "23",
  RN: "24",
  PB: "25",
  PE: "26",
  AL: "27",
  SE: "28",
  BA: "29",
  MG: "31",
  ES: "32",
  RJ: "33",
  SP: "35",
  PR: "41",
  SC: "42",
  RS: "43",
  MS: "50",
  MT: "51",
  GO: "52",
  DF: "53",
};

const VALID_UFS = new Set(Object.keys(UF_IBGE_CODES));

function isValidCnpjDigits(cnpj: string): boolean {
  const clean = cnpj.replace(/\D/g, "");
  if (clean.length !== 14 || /^(\d)\1+$/.test(clean)) return false;

  const calcDigit = (base: string, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += parseInt(base.charAt(i), 10) * weights[i];
    }
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const d1 = calcDigit(clean.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const d2 = calcDigit(clean.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);

  return (
    d1 === parseInt(clean.charAt(12), 10) &&
    d2 === parseInt(clean.charAt(13), 10)
  );
}

// Technical SEO routes (/robots.txt and /sitemap.xml)
app.use(createSeoRouter());

// Serve self-contained MapLibre GL module worker without Vite HTML/DOM client transforms
app.get("/assets/maplibre-gl-worker.mjs", (_req, res) => {
  res.type("application/javascript");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.sendFile(
    path.resolve(
      process.cwd(),
      "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"
    )
  );
});

// Health check
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    appName: "Empregômetro",
    compliance: "LGPD",
    rateLimitStore: rateLimitStore.kind,
    timestamp: new Date().toISOString(),
  });
});

// Public client configuration (never leaks secrets)
app.get("/api/public-config", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.json({
    appCheckEnabled: Boolean(process.env.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim()),
  });
});

// Auth token & suspension verification helper
app.get("/api/auth/session-status", async (req, res) => {
  const decoded = await verifyRequestIdToken(req);
  if (!decoded) {
    return res.status(401).json({ error: "Token de sessão ausente ou inválido." });
  }
  const [isAdmin, suspension] = await Promise.all([
    checkIsAdminToken(decoded),
    checkUserSuspensionStatus(decoded.uid),
  ]);
  return res.json({
    uid: decoded.uid,
    emailVerified: Boolean(decoded.email_verified),
    isAdmin,
    isSuspended: suspension.isSuspended,
    suspensionChecked: suspension.checked,
  });
});

// IBGE Municipalities Proxy (All 5.570 cities across 27 UFs with official IDs)
app.get("/api/locations/:uf", async (req, res) => {
  try {
    const uf = String(req.params.uf || "").toUpperCase().trim();
    if (!VALID_UFS.has(uf)) {
      return res.status(400).json({ error: "Unidade Federativa (UF) inválida." });
    }

    const cached = ibgeCitiesCache.get(uf);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=300");
      return res.json({ uf, cities: cached.cities, cityRecords: cached.cityRecords });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(
      `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);

    if (!response.ok) {
      return res.status(502).json({
        error: "Não foi possível consultar a base municipal do IBGE no momento.",
      });
    }

    const payload = (await response.json()) as Array<{
      id: number | string;
      nome: string;
    }>;
    const cityRecords = payload
      .filter((item) => item && item.nome)
      .map((item) => ({
        id: String(item.id),
        nome: String(item.nome).trim(),
      }));
    const cities = cityRecords.map((item) => item.nome);

    ibgeCitiesCache.set(uf, { cities, cityRecords });

    res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=300");
    return res.json({ uf, cities, cityRecords });
  } catch {
    return res.status(503).json({
      error: "Serviço de localidades temporariamente indisponível.",
    });
  }
});

// IBGE Municipal Malha GeoJSON Proxy for state drill-down map
app.get("/api/locations/uf/:uf/geometry", async (req, res) => {
  try {
    const uf = String(req.params.uf || "").toUpperCase().trim();
    const ibgeCode = UF_IBGE_CODES[uf];
    if (!ibgeCode) {
      return res.status(400).json({ error: "Unidade Federativa (UF) inválida." });
    }

    const cached = ibgeGeometryCache.get(uf);
    if (cached) {
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=300");
      return res.json(cached);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(
      `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${ibgeCode}?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);

    if (!response.ok) {
      return res.status(502).json({
        error: "Malha municipal do IBGE indisponível no momento.",
      });
    }

    const geoJson = (await response.json()) as Record<string, unknown>;
    if (!geoJson || typeof geoJson !== "object" || !Array.isArray((geoJson as any).features)) {
      return res.status(502).json({
        error: "Formato inesperado na malha municipal do IBGE.",
      });
    }

    ibgeGeometryCache.set(uf, geoJson);
    res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=300");
    return res.json(geoJson);
  } catch {
    return res.status(503).json({
      error: "Serviço de malhas territoriais do IBGE temporariamente indisponível.",
    });
  }
});

// Territorial Explore Summary (approved-only real aggregation when Admin IAM is active)
app.get("/api/explore/summary", async (_req, res) => {
  const db = getAdminFirestore();
  if (!db) {
    return res.json({ available: false, requiresExternalIam: true });
  }

  const cached = exploreSummaryCache.get("national");
  if (cached) {
    res.setHeader("Cache-Control", "public, max-age=180, stale-while-revalidate=60");
    return res.json(cached);
  }

  try {
    const [compSnap, revSnap] = await Promise.all([
      db
        .collection("companies")
        .where("status", "==", "approved")
        .select("state", "cityName", "cityIbgeId", "ratingsCount", "overallRating")
        .get(),
      db
        .collection("reviews")
        .where("status", "==", "approved")
        .select("companyId", "isSimulated", "excludedFromMetrics")
        .get(),
    ]);

    const approvedReviewsByCompany = new Map<string, number>();
    for (const d of revSnap.docs) {
      const rData = d.data();
      if (rData?.isSimulated === true || rData?.excludedFromMetrics === true) {
        continue;
      }
      const cid = String(rData?.companyId || "");
      if (!cid) continue;
      approvedReviewsByCompany.set(cid, (approvedReviewsByCompany.get(cid) || 0) + 1);
    }

    const byState: Record<
      string,
      {
        uf: string;
        companiesCount: number;
        approvedReviewsCount: number;
        municipalitiesCount: number;
        avgRating: number;
        _ratingWeightedSum: number;
        _ratingWeight: number;
        _cities: Set<string>;
      }
    > = {};

    const byMunicipality: Record<
      string,
      {
        uf: string;
        cityName: string;
        cityIbgeId?: string;
        companiesCount: number;
        approvedReviewsCount: number;
        avgRating: number;
        _ratingWeightedSum: number;
        _ratingWeight: number;
      }
    > = {};

    for (const d of compSnap.docs) {
      const data = d.data();
      const uf = String(data.state || "").toUpperCase();
      const cityName = String(data.cityName || "").trim();
      if (!VALID_UFS.has(uf) || !cityName) continue;

      const revsCount = Math.max(
        Number(data.ratingsCount || 0),
        approvedReviewsByCompany.get(d.id) || 0
      );
      const companyRating = Number(data.overallRating || 0);
      const ratingWeight = revsCount > 0 ? revsCount : companyRating > 0 ? 1 : 0;

      if (!byState[uf]) {
        byState[uf] = {
          uf,
          companiesCount: 0,
          approvedReviewsCount: 0,
          municipalitiesCount: 0,
          avgRating: 0,
          _ratingWeightedSum: 0,
          _ratingWeight: 0,
          _cities: new Set<string>(),
        };
      }
      byState[uf].companiesCount += 1;
      byState[uf].approvedReviewsCount += revsCount;
      if (companyRating > 0 && ratingWeight > 0) {
        byState[uf]._ratingWeightedSum += companyRating * ratingWeight;
        byState[uf]._ratingWeight += ratingWeight;
      }
      byState[uf]._cities.add(cityName.toLowerCase());

      const mKey = `${uf}::${cityName.toLowerCase()}`;
      if (!byMunicipality[mKey]) {
        byMunicipality[mKey] = {
          uf,
          cityName,
          cityIbgeId: data.cityIbgeId ? String(data.cityIbgeId) : undefined,
          companiesCount: 0,
          approvedReviewsCount: 0,
          avgRating: 0,
          _ratingWeightedSum: 0,
          _ratingWeight: 0,
        };
      }
      byMunicipality[mKey].companiesCount += 1;
      byMunicipality[mKey].approvedReviewsCount += revsCount;
      if (companyRating > 0 && ratingWeight > 0) {
        byMunicipality[mKey]._ratingWeightedSum += companyRating * ratingWeight;
        byMunicipality[mKey]._ratingWeight += ratingWeight;
      }
    }

    const statesSummary = Object.values(byState).map(
      ({ _cities, _ratingWeightedSum, _ratingWeight, ...rest }) => ({
        ...rest,
        municipalitiesCount: _cities.size,
        avgRating:
          _ratingWeight > 0
            ? Number((_ratingWeightedSum / _ratingWeight).toFixed(2))
            : 0,
      })
    );

    const municipalitiesSummary = Object.values(byMunicipality).map(
      ({ _ratingWeightedSum, _ratingWeight, ...rest }) => ({
        ...rest,
        avgRating:
          _ratingWeight > 0
            ? Number((_ratingWeightedSum / _ratingWeight).toFixed(2))
            : 0,
      })
    );

    const payload = {
      available: true,
      states: statesSummary,
      municipalities: municipalitiesSummary,
    };
    exploreSummaryCache.set("national", payload);
    res.setHeader("Cache-Control", "public, max-age=180, stale-while-revalidate=60");
    return res.json(payload);
  } catch (err) {
    return res.json({
      available: false,
      requiresExternalIam: isAdminSdkIamError(err),
    });
  }
});

// CNPJ Validation & BrasilAPI Lookup (for company deduplication only)
app.get("/api/cnpj/:cnpj", async (req, res) => {
  try {
    const raw = String(req.params.cnpj || "");
    const clean = raw.replace(/\D/g, "");

    if (!isValidCnpjDigits(clean)) {
      return res.status(400).json({
        error:
          "CNPJ inválido pelos dígitos verificadores da Receita Federal.",
      });
    }

    const cached = cnpjCache.get(clean);
    if (cached) {
      return res.json(cached);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${clean}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return res.status(404).json({
        error:
          "CNPJ válido, porém não localizado na consulta pública neste instante. Você pode preencher os dados manualmente.",
      });
    }

    const info = (await response.json()) as Record<string, any>;
    const formatted = `${clean.slice(0, 2)}.${clean.slice(2, 5)}.${clean.slice(
      5,
      8
    )}/${clean.slice(8, 12)}-${clean.slice(12)}`;

    const normalized = {
      valid: true,
      cnpj: formatted,
      razaoSocial: info.razao_social || "",
      nomeFantasia: info.nome_fantasia || info.razao_social || "",
      uf: VALID_UFS.has(String(info.uf || "").toUpperCase())
        ? String(info.uf).toUpperCase()
        : "SP",
      municipio: info.municipio || "",
      cnaeDescricao: info.cnae_fiscal_descricao || "",
      situacao: info.descricao_situacao_cadastral || "",
    };

    cnpjCache.set(clean, normalized);
    return res.json(normalized);
  } catch {
    return res
      .status(503)
      .json({ error: "Consulta cadastral indisponível no momento." });
  }
});

// Consolidated Community Digest Route (authenticated, server-read from Firestore, prompt-hardened, zero fabricated text)
app.post("/api/company-digest", sensitiveActionLimiter, async (req, res) => {
  try {
    const decoded = await verifyRequestIdToken(req);
    if (!decoded) {
      return res.status(401).json({
        available: false,
        reason: "Entre com sua conta verificada para consultar a síntese editorial.",
      });
    }
    if (!decoded.email_verified) {
      return res.status(403).json({
        available: false,
        reason: "Verificação de e-mail obrigatória.",
      });
    }
    const suspension = await checkUserSuspensionStatus(decoded.uid);
    if (suspension.isSuspended) {
      return res.status(403).json({
        available: false,
        reason: "Conta suspensa pela moderação.",
      });
    }

    const companyId = String(req.body?.companyId || "").trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(companyId)) {
      return res.status(400).json({
        available: false,
        reason: "Identificador de empresa inválido.",
      });
    }

    const db = getAdminFirestore();
    if (!db) {
      return res.status(503).json({
        available: false,
        requiresExternalIam: true,
        reason:
          "Síntese editorial consolidada indisponível sem credencial administrativa de leitura no servidor.",
      });
    }

    const compSnap = await db.collection("companies").doc(companyId).get();
    if (!compSnap.exists || compSnap.data()?.status !== "approved") {
      return res.status(404).json({
        available: false,
        reason: "Empresa não localizada ou ainda em moderação.",
      });
    }

    const companyName = String(compSnap.data()?.name || "Empresa");
    const revSnap = await db
      .collection("reviews")
      .where("companyId", "==", companyId)
      .where("status", "==", "approved")
      .limit(20)
      .get();

    const approvedReviews: DigestReviewInput[] = revSnap.docs
      .filter((d) => {
        const data = d.data();
        return data?.isSimulated !== true && data?.excludedFromMetrics !== true;
      })
      .slice(0, 15)
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          generalRating: Number(data.generalRating ?? 0),
          userRole: String(data.userRole || "Colaborador"),
          pros: String(data.pros || ""),
          cons: String(data.cons || ""),
          updatedAt:
            typeof data.updatedAt?.toDate === "function"
              ? data.updatedAt.toDate().toISOString()
              : "",
          createdAt:
            typeof data.createdAt?.toDate === "function"
              ? data.createdAt.toDate().toISOString()
              : "",
        };
      });

    const textClient = getBackendTextClient();
    if (!textClient && approvedReviews.length > 0) {
      const avg =
        approvedReviews.reduce((acc, r) => acc + (Number(r.generalRating) || 0), 0) /
        approvedReviews.length;
      const roles = Array.from(
        new Set(approvedReviews.map((r) => r.userRole.trim()).filter(Boolean))
      ).slice(0, 4);
      const rolesText = roles.length > 0 ? ` por profissionais como ${roles.join(", ")}` : "";
      const summary = `Consolidação direta baseada em ${approvedReviews.length} ${
        approvedReviews.length === 1 ? "relato aprovado" : "relatos aprovados"
      } sobre ${companyName}${rolesText}, com média de ${avg.toFixed(
        1
      )}/5 estrelas. Consulte os cartões individuais abaixo para comparar pontos positivos e de atenção por turno e setor.`;

      return res.status(200).json({
        available: true,
        summary,
        cached: false,
        deterministic: true,
      });
    }

    const outcome = await generateSafeCompanyDigest({
      companyId,
      companyName,
      approvedReviews,
      client: textClient,
      cache: digestCache,
    });

    return res.status(outcome.httpStatus).json({
      available: outcome.available,
      summary: outcome.summary,
      reason: outcome.reason,
      cached: outcome.cached,
      contentHash: outcome.contentHash,
    });
  } catch (err) {
    return res.status(503).json({
      available: false,
      requiresExternalIam: isAdminSdkIamError(err),
      reason: "Serviço de síntese editorial temporariamente indisponível.",
    });
  }
});

// Automated Editorial & Legal Compliance Check (deterministic always; optional AI check when configured)
app.post("/api/content-check", sensitiveActionLimiter, async (req, res) => {
  try {
    const decoded = await verifyRequestIdToken(req);
    if (!decoded) {
      return res.status(401).json({
        approved: false,
        reason: "Autenticação obrigatória para verificação de conteúdo.",
      });
    }
    if (!decoded.email_verified) {
      return res.status(403).json({
        approved: false,
        reason: "É necessário ter e-mail verificado para publicar relatos.",
      });
    }
    const suspension = await checkUserSuspensionStatus(decoded.uid);
    if (suspension.isSuspended || suspension.isDisabled) {
      return res.status(403).json({
        approved: false,
        reason:
          "Sua conta está temporariamente suspensa pela moderação e não pode enviar novos conteúdos.",
      });
    }

    const bodyParse = ContentCheckBodySchema.safeParse(req.body || {});
    if (!bodyParse.success) {
      return res.status(400).json({
        approved: false,
        reason: "Formato inválido para verificação de conteúdo.",
      });
    }

    const textClient = getBackendTextClient();
    if (!textClient) {
      const { title, pros, cons, combined } = extractModerationInputs(bodyParse.data);
      if (!combined) {
        return res.status(400).json({
          approved: false,
          reason: "Nenhum texto válido foi enviado para verificação.",
        });
      }
      const deterministic = runDeterministicContentModeration({
        title,
        pros,
        cons,
      });
      if (!deterministic.approved) {
        return res.status(200).json({
          approved: false,
          pendingManualReview: false,
          reason: deterministic.reason,
          flags: deterministic.flags || [],
        });
      }
      return res.status(200).json({
        approved: true,
        pendingManualReview: true,
        moderationMode: "deterministic",
        reason: "",
        flags: [],
      });
    }

    const outcome = await runFailClosedContentCheck({
      payload: req.body || {},
      client: textClient,
    });

    return res.status(outcome.httpStatus).json({
      approved: outcome.approved,
      pendingManualReview: Boolean(outcome.pendingManualReview),
      reason: outcome.reason,
      flags: outcome.flags || [],
    });
  } catch {
    return res.status(503).json({
      approved: false,
      pendingManualReview: true,
      reason:
        "Serviço de verificação automática temporariamente indisponível. Publicação automática bloqueada.",
    });
  }
});

// =========================================================================
// MÓDULO DE ENTREVISTA INTELIGENTE (TRANSCRIÇÃO + GEMINI + CAPACIDADES)
// =========================================================================
const interviewTranscriptionService = new TranscriptionService();

function runInterviewAudioUpload(
  req: express.Request,
  res: express.Response
): Promise<void> {
  const cfg = getInterviewServerConfig();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: cfg.maxAudioSizeBytes,
      files: 1,
    },
  }).single("file");

  return new Promise((resolve, reject) => {
    upload(req, res, (err: unknown) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

// Capacidades públicas para usuário autenticado (nunca expõe segredos)
app.get("/api/interview/capabilities", async (req, res) => {
  const decoded = await verifyRequestIdToken(req);
  if (!decoded) {
    return res.status(401).json({ error: "Autenticação obrigatória." });
  }
  return res.json(getInterviewCapabilities());
});

// Transcrição real via OpenAI Audio Transcriptions (gpt-transcribe)
app.post("/api/interview/transcribe", sensitiveActionLimiter, async (req, res) => {
  const cfg = getInterviewServerConfig();
  const decoded = await verifyRequestIdToken(req);
  if (!decoded) {
    return res.status(401).json({
      ok: false,
      code: "UNAUTHENTICATED",
      error: "Autenticação obrigatória para transcrever áudio.",
    });
  }
  if (!decoded.email_verified) {
    return res.status(403).json({
      ok: false,
      code: "EMAIL_NOT_VERIFIED",
      error: "É necessário ter e-mail verificado para usar gravação por voz.",
    });
  }

  const suspension = await checkUserSuspensionStatus(decoded.uid);
  if (suspension.isSuspended) {
    return res.status(403).json({
      ok: false,
      code: "ACCOUNT_SUSPENDED",
      error: "Sua conta está suspensa pela moderação.",
    });
  }

  const quota = await consumeUserInterviewQuota({
    store: rateLimitStore,
    uid: decoded.uid,
    action: "transcribe",
    windowMs: cfg.rateLimitWindowMs,
    maxRequests: cfg.transcribeRateLimitMax,
  });
  if (!quota.allowed) {
    return res.status(429).json({
      ok: false,
      code: "RATE_LIMIT_EXCEEDED",
      retryAfterSeconds: Math.max(1, Math.ceil((quota.resetAt - Date.now()) / 1000)),
      error: "Muitas gravações enviadas em sequência. Aguarde alguns instantes ou continue digitando.",
    });
  }

  try {
    await runInterviewAudioUpload(req, res);
  } catch (uploadErr: any) {
    if (uploadErr?.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        ok: false,
        code: "AUDIO_TOO_LARGE",
        error: `O arquivo de áudio excede o limite de ${cfg.maxAudioSizeMb} MB.`,
      });
    }
    return res.status(400).json({
      ok: false,
      code: "INVALID_UPLOAD",
      error: "Falha ao processar o envio do arquivo de áudio.",
    });
  }

  const file = (req as express.Request & { file?: Express.Multer.File }).file;
  const requestId =
    String(req.header("X-Request-Id") || req.body?.requestId || "").trim() ||
    `tr-${crypto.randomUUID().slice(0, 12)}`;
  const interviewId = String(req.body?.interviewId || "").trim();
  const questionKey = String(req.body?.questionKey || "free_narrative").trim().slice(0, 80);
  const companyNameHint = String(req.body?.companyNameHint || "").trim().slice(0, 140);
  const rawDuration = req.body?.durationSeconds !== undefined ? Number(req.body.durationSeconds) : undefined;
  const durationSeconds =
    rawDuration !== undefined && Number.isFinite(rawDuration) && rawDuration >= 0
      ? rawDuration
      : undefined;

  const idempotencyKey = interviewTelemetry.buildIdempotencyKey(
    decoded.uid,
    "transcribe",
    String(req.header("X-Idempotency-Key") || req.body?.requestId || "").trim() || undefined
  );

  if (idempotencyKey) {
    const cached = interviewTelemetry.getCachedResponse<{ httpStatus: number; body: Record<string, unknown> }>(
      idempotencyKey
    );
    if (cached) {
      if (file?.buffer) file.buffer.fill(0);
      return res.status(cached.httpStatus).json({ ...cached.body, deduplicated: true });
    }
    if (!interviewTelemetry.tryAcquireInFlight(idempotencyKey)) {
      if (file?.buffer) file.buffer.fill(0);
      return res.status(409).json({
        ok: false,
        code: "REQUEST_IN_FLIGHT",
        error: "Este trecho de áudio já está sendo processado.",
      });
    }
  }

  try {
    // Valida vínculo se o Firestore Admin estiver disponível com IAM ativo
    const db = getAdminFirestore();
    if (db && /^[a-zA-Z0-9_-]{4,128}$/.test(interviewId)) {
      try {
        const snap = await db
          .collection("users")
          .doc(decoded.uid)
          .collection("interview_sessions")
          .doc(interviewId)
          .get();
        if (snap.exists && snap.data()?.userId && snap.data()?.userId !== decoded.uid) {
          return res.status(403).json({
            ok: false,
            code: "FORBIDDEN_SESSION",
            error: "Sessão de entrevista não pertence à sua conta.",
          });
        }
      } catch (err) {
        if (!isAdminSdkIamError(err)) {
          // Segue sem bloquear fluxo caso rascunho ainda esteja pendente de flush
        }
      }
    }

    const outcome = await interviewTranscriptionService.handleUploadAndTranscribe({
      uid: decoded.uid,
      interviewId,
      questionKey,
      requestId,
      companyNameHint,
      upload: {
        buffer: file?.buffer || Buffer.alloc(0),
        mimetype: file?.mimetype || String(req.body?.mimeType || ""),
        originalname: file?.originalname,
        size: file?.size ?? 0,
        durationSeconds,
      },
    });

    const responsePayload = outcome.ok
      ? { ...outcome, text: outcome.transcript }
      : outcome;

    if (idempotencyKey && outcome.ok) {
      interviewTelemetry.setCachedResponse(idempotencyKey, {
        httpStatus: outcome.httpStatus,
        body: responsePayload,
      });
    }

    return res.status(outcome.httpStatus).json(responsePayload);
  } finally {
    // Descarte imediato do buffer de áudio em memória (retenção zero em disco / <= 24h política)
    if (file?.buffer) {
      file.buffer.fill(0);
    }
    if (idempotencyKey) {
      interviewTelemetry.releaseInFlight(idempotencyKey);
    }
  }
});

// Interpretação e geração de follow-ups via Gemini (Structured Output + Prompt Hardening)
app.post("/api/interview/interpret", sensitiveActionLimiter, async (req, res) => {
  const cfg = getInterviewServerConfig();
  const decoded = await verifyRequestIdToken(req);
  if (!decoded) {
    return res.status(401).json({
      ok: false,
      code: "UNAUTHENTICATED",
      error: "Autenticação obrigatória para organizar o relato.",
    });
  }
  if (!decoded.email_verified) {
    return res.status(403).json({
      ok: false,
      code: "EMAIL_NOT_VERIFIED",
      error: "Verificação de e-mail obrigatória.",
    });
  }

  const suspension = await checkUserSuspensionStatus(decoded.uid);
  if (suspension.isSuspended) {
    return res.status(403).json({
      ok: false,
      code: "ACCOUNT_SUSPENDED",
      error: "Sua conta está suspensa pela moderação.",
    });
  }

  const quota = await consumeUserInterviewQuota({
    store: rateLimitStore,
    uid: decoded.uid,
    action: "interpret",
    windowMs: cfg.rateLimitWindowMs,
    maxRequests: cfg.interpretRateLimitMax,
  });
  if (!quota.allowed) {
    return res.status(429).json({
      ok: false,
      code: "RATE_LIMIT_EXCEEDED",
      retryAfterSeconds: Math.max(1, Math.ceil((quota.resetAt - Date.now()) / 1000)),
      error: "Limite de solicitações de análise atingido temporariamente. Continue preenchendo manualmente.",
    });
  }

  const parsedBody = InterpretRequestSchema.safeParse(req.body || {});
  if (!parsedBody.success) {
    return res.status(400).json({
      ok: false,
      code: "INVALID_PAYLOAD",
      error: "Dados enviados para análise estruturada são inválidos.",
    });
  }

  const payload = parsedBody.data;
  const requestId =
    payload.requestId ||
    String(req.header("X-Request-Id") || "").trim() ||
    `in-${crypto.randomUUID().slice(0, 12)}`;

  const idempotencyKey = interviewTelemetry.buildIdempotencyKey(
    decoded.uid,
    "interpret",
    String(req.header("X-Idempotency-Key") || payload.requestId || "").trim() || undefined
  );

  if (idempotencyKey) {
    const cached = interviewTelemetry.getCachedResponse<{ httpStatus: number; body: Record<string, unknown> }>(
      idempotencyKey
    );
    if (cached) {
      return res.status(cached.httpStatus).json({ ...cached.body, deduplicated: true });
    }
    if (!interviewTelemetry.tryAcquireInFlight(idempotencyKey)) {
      return res.status(409).json({
        ok: false,
        code: "REQUEST_IN_FLIGHT",
        error: "Análise deste trecho já está em andamento.",
      });
    }
  }

  try {
    const geminiService = new GeminiInterviewService(getBackendTextClient());
    const outcome = await geminiService.interpret({
      interviewId: payload.interviewId,
      contributionType: payload.contributionType,
      mode: payload.mode,
      questionKey: payload.questionKey,
      companyName: payload.companyName,
      text: payload.text,
      answeredCategories: payload.answeredCategories,
      skippedCategories: payload.skippedCategories,
      followUpCountsByCategory: payload.followUpCountsByCategory,
      totalFollowUpsAsked: payload.totalFollowUpsAsked,
      askedFollowUpQuestions: payload.askedFollowUpQuestions,
      compactContextSummary: payload.compactContextSummary,
      requestId,
    });

    if (idempotencyKey && outcome.ok) {
      interviewTelemetry.setCachedResponse(idempotencyKey, {
        httpStatus: outcome.httpStatus,
        body: outcome,
      });
    }

    return res.status(outcome.httpStatus).json(outcome);
  } finally {
    if (idempotencyKey) {
      interviewTelemetry.releaseInFlight(idempotencyKey);
    }
  }
});

// Idempotent LGPD Art. 18 Account & Personal Data Deletion Endpoint
app.post("/api/account/delete", sensitiveActionLimiter, async (req, res) => {
  const decoded = await verifyRequestIdToken(req);
  if (!decoded) {
    return res.status(401).json({ error: "Autenticação obrigatória." });
  }

  if (req.body?.confirm !== true) {
    return res.status(400).json({
      error: "Confirmação explícita obrigatória para exclusão de conta.",
    });
  }

  const uid = decoded.uid;
  const db = getAdminFirestore();
  if (!db) {
    return res.json({
      deleted: false,
      requiresExternalIam: true,
      requiresClientFallback: true,
    });
  }

  try {
    const affectedCompanies = new Set<string>();
    const refsToDelete: FirebaseFirestore.DocumentReference[] = [];

    const [
      logsSnap,
      interviewSessionsSnap,
      reviewsSnap,
      repliesSnap,
      locksSnap,
      salariesSnap,
      interviewsSnap,
      reportsSnap,
      createdCompaniesSnap,
      userVotesSnap,
    ] = await Promise.all([
      db.collection("users").doc(uid).collection("audit_logs").get(),
      db.collection("users").doc(uid).collection("interview_sessions").get(),
      db.collection("reviews").where("authorUid", "==", uid).get(),
      db.collection("review_replies").where("authorUid", "==", uid).get(),
      db.collection("review_locks").where("authorUid", "==", uid).get(),
      db.collection("salaries").where("authorUid", "==", uid).get(),
      db.collection("interviews").where("authorUid", "==", uid).get(),
      db.collection("reports").where("reporterUserId", "==", uid).get(),
      db.collection("companies").where("createdBy", "==", uid).get(),
      db.collectionGroup("votes").where("userId", "==", uid).get(),
    ]);

    logsSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    for (const sessDoc of interviewSessionsSnap.docs) {
      const [ansSub, extSub] = await Promise.all([
        sessDoc.ref.collection("answers").get(),
        sessDoc.ref.collection("extractions").get(),
      ]);
      ansSub.docs.forEach((a) => refsToDelete.push(a.ref));
      extSub.docs.forEach((e) => refsToDelete.push(e.ref));
      refsToDelete.push(sessDoc.ref);
    }
    repliesSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    locksSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    reportsSnap.docs.forEach((d) => refsToDelete.push(d.ref));

    const ownedReviewIds = new Set<string>();
    for (const d of reviewsSnap.docs) {
      ownedReviewIds.add(d.id);
      const cid = d.data()?.companyId;
      if (cid) affectedCompanies.add(String(cid));
      refsToDelete.push(d.ref);
      const votesSub = await d.ref.collection("votes").get();
      votesSub.docs.forEach((v) => refsToDelete.push(v.ref));
    }

    const ownedSalaryIds = new Set<string>();
    for (const d of salariesSnap.docs) {
      ownedSalaryIds.add(d.id);
      refsToDelete.push(d.ref);
      const votesSub = await d.ref.collection("votes").get();
      votesSub.docs.forEach((v) => refsToDelete.push(v.ref));
    }

    const ownedInterviewIds = new Set<string>();
    for (const d of interviewsSnap.docs) {
      ownedInterviewIds.add(d.id);
      refsToDelete.push(d.ref);
      const votesSub = await d.ref.collection("votes").get();
      votesSub.docs.forEach((v) => refsToDelete.push(v.ref));
    }

    // Remove votes cast by user on other users' contributions & adjust counters
    const parentVoteDecrements: Array<{
      parentRef: FirebaseFirestore.DocumentReference;
      field: "helpfulCount" | "unhelpfulCount";
    }> = [];

    for (const v of userVotesSnap.docs) {
      const parentDocRef = v.ref.parent.parent;
      const parentColId = parentDocRef?.parent.id;
      if (!parentDocRef || !parentColId) continue;

      if (
        (parentColId === "reviews" && ownedReviewIds.has(parentDocRef.id)) ||
        (parentColId === "salaries" && ownedSalaryIds.has(parentDocRef.id)) ||
        (parentColId === "interviews" && ownedInterviewIds.has(parentDocRef.id))
      ) {
        continue;
      }

      refsToDelete.push(v.ref);
      const voteChoice = v.data()?.vote;
      if (parentColId === "reviews" && voteChoice === "unhelpful") {
        parentVoteDecrements.push({ parentRef: parentDocRef, field: "unhelpfulCount" });
      } else {
        parentVoteDecrements.push({ parentRef: parentDocRef, field: "helpfulCount" });
      }
    }

    // Handle companies suggested by this user:
    // - Delete unapproved drafts created by user (and matching cnpj_index)
    // - Anonymize shared approved employer records so public catalog stays intact without PII link
    const companyUpdates: Array<{
      ref: FirebaseFirestore.DocumentReference;
      data: Record<string, unknown>;
    }> = [];

    for (const c of createdCompaniesSnap.docs) {
      const data = c.data();
      if (data.status !== "approved") {
        refsToDelete.push(c.ref);
        const cleanCnpj = String(data.cnpj || "").replace(/\D/g, "");
        if (cleanCnpj.length === 14) {
          const cnpjSnap = await db.collection("cnpj_index").doc(cleanCnpj).get();
          if (cnpjSnap.exists && cnpjSnap.data()?.createdBy === uid) {
            refsToDelete.push(cnpjSnap.ref);
          }
        }
      } else {
        companyUpdates.push({
          ref: c.ref,
          data: {
            createdBy: "deleted-user",
            updatedAt: FieldValue.serverTimestamp(),
          },
        });
      }
    }

    refsToDelete.push(db.collection("users").doc(uid).collection("private").doc("info"));
    refsToDelete.push(db.collection("users").doc(uid).collection("public").doc("profile"));

    // Commit deletions and updates in safe batches
    const CHUNK = 400;
    for (let i = 0; i < refsToDelete.length; i += CHUNK) {
      const batch = db.batch();
      refsToDelete.slice(i, i + CHUNK).forEach((r) => batch.delete(r));
      await batch.commit();
    }

    for (const dec of parentVoteDecrements) {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(dec.parentRef);
        if (!snap.exists) return;
        const currentVal = Number(snap.data()?.[dec.field] ?? 0);
        tx.update(dec.parentRef, {
          [dec.field]: Math.max(0, currentVal - 1),
        });
      });
    }

    for (const item of companyUpdates) {
      await item.ref.update(item.data);
    }

    // Recalculate metrics for any affected approved companies
    for (const cid of affectedCompanies) {
      const compRef = db.collection("companies").doc(cid);
      const compSnap = await compRef.get();
      if (!compSnap.exists) continue;
      const approvedSnap = await db
        .collection("reviews")
        .where("companyId", "==", cid)
        .where("status", "==", "approved")
        .get();
      const approvedReviews: Review[] = approvedSnap.docs.map((d) =>
        mapFirestoreReviewDoc(d.id, d.data())
      );
      const metrics = computeCompanyMetrics(approvedReviews);
      await compRef.update({
        overallRating: metrics.overallRating,
        ratingsCount: metrics.ratingsCount,
        recommendationPercentage: metrics.recommendationPercentage,
        categoryRatings: metrics.categoryRatings,
        ratingHistory: metrics.ratingHistory,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    let authDeleted = false;
    const adminAuth = getAdminAuth();
    if (adminAuth) {
      try {
        await adminAuth.deleteUser(uid);
        authDeleted = true;
      } catch (authErr: any) {
        if (authErr?.code === "auth/user-not-found") {
          authDeleted = true;
        }
      }
    }

    return res.json({
      deleted: true,
      authDeleted,
      requiresClientAuthDelete: !authDeleted,
      deletedCount: refsToDelete.length,
    });
  } catch (err) {
    return res.json({
      deleted: false,
      requiresExternalIam: isAdminSdkIamError(err),
      requiresClientFallback: true,
    });
  }
});

// Recalculate and persist aggregated company metrics via Admin SDK (admin-only, concurrency-locked, audited)
app.post(
  "/api/companies/:companyId/recalculate",
  sensitiveActionLimiter,
  authenticateRequest,
  requireVerifiedActiveUser,
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    const decoded = req.user!;
    const companyId = String(req.params.companyId || "").trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(companyId)) {
      return res.status(400).json({ error: "Identificador de empresa inválido." });
    }

    const db = getAdminFirestore();
    if (!db) {
      return res.json({ updated: false, requiresExternalIam: true });
    }

    if (inFlightRecalculations.has(companyId)) {
      return res.status(409).json({
        updated: false,
        error: "Recálculo de métricas já está em andamento para esta empresa.",
      });
    }

    inFlightRecalculations.add(companyId);
    try {
      const compRef = db.collection("companies").doc(companyId);
      const compSnap = await compRef.get();
      if (!compSnap.exists) {
        return res.status(404).json({ error: "Empresa não encontrada." });
      }

      const revSnap = await db
        .collection("reviews")
        .where("companyId", "==", companyId)
        .where("status", "==", "approved")
        .get();

      const approvedReviews: Review[] = revSnap.docs.map((d) =>
        mapFirestoreReviewDoc(d.id, d.data())
      );

      const metrics = computeCompanyMetrics(approvedReviews);
      await compRef.update({
        overallRating: metrics.overallRating,
        ratingsCount: metrics.ratingsCount,
        recommendationPercentage: metrics.recommendationPercentage,
        categoryRatings: metrics.categoryRatings,
        ratingHistory: metrics.ratingHistory,
        updatedAt: FieldValue.serverTimestamp(),
      });
      exploreSummaryCache.clear();

      await recordAdminAuditLogServer(db, {
        actorUid: decoded.uid,
        action: "COMPANY_METRICS_RECALCULATED",
        entityType: "company",
        entityId: companyId,
        result: "success",
        metadata: {
          ratingsCount: metrics.ratingsCount,
          overallRating: metrics.overallRating,
        },
      });

      return res.json({ updated: true, metrics });
    } catch (err) {
      return res.json({
        updated: false,
        requiresExternalIam: isAdminSdkIamError(err),
      });
    } finally {
      inFlightRecalculations.delete(companyId);
    }
  }
);

// Single-Admin Policy Endpoints (delegation locked exclusively to primary admin)
app.get(
  "/api/admin/roles",
  adminActionLimiter,
  authenticateRequest,
  requireAdmin,
  async (_req, res) => {
    return res.json({
      roles: [],
      bootstrapEmails: [],
      singleAdminOnly: true,
    });
  }
);

app.post(
  "/api/admin/roles",
  adminActionLimiter,
  authenticateRequest,
  async (_req, res) => {
    return res.status(403).json({
      granted: false,
      error: "Política de administrador único ativa: concessão de novos administradores desabilitada.",
    });
  }
);

app.delete(
  "/api/admin/roles/:uid",
  adminActionLimiter,
  authenticateRequest,
  async (_req, res) => {
    return res.status(403).json({
      revoked: false,
      error: "Política de administrador único ativa: alterações de papéis desabilitadas.",
    });
  }
);

// Admin Audit Logs endpoint (server-side read when IAM is active)
app.get(
  "/api/admin/audit-logs",
  adminActionLimiter,
  authenticateRequest,
  requireVerifiedActiveUser,
  requireAdmin,
  async (_req, res) => {
    const db = getAdminFirestore();
    if (!db) {
      return res.json({ logs: [], requiresExternalIam: true });
    }
    try {
      const snap = await db
        .collection("admin_audit_logs")
        .orderBy("timestamp", "desc")
        .limit(100)
        .get();
      const logs = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actorUid: String(data.actorUid || ""),
          action: String(data.action || ""),
          entityType: String(data.entityType || ""),
          entityId: String(data.entityId || ""),
          result: data.result || "success",
          metadata: data.metadata || {},
          timestamp:
            typeof data.timestamp?.toDate === "function"
              ? data.timestamp.toDate().toISOString()
              : new Date().toISOString(),
        };
      });
      return res.json({ logs, requiresExternalIam: false });
    } catch (err) {
      return res.json({
        logs: [],
        requiresExternalIam: isAdminSdkIamError(err),
      });
    }
  }
);

// Admin-protected catalog seeding endpoint (explicit action only)
app.post(
  "/api/admin/seed",
  adminActionLimiter,
  authenticateRequest,
  requireVerifiedActiveUser,
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    const decoded = req.user!;
    const { seedCatalogViaAdminDb } = await import("./server/seed");
    const result = await seedCatalogViaAdminDb(decoded.uid);
    if (result.seeded) {
      await recordAdminAuditLogServer(getAdminFirestore(), {
        actorUid: decoded.uid,
        action: "CATALOG_SEEDED",
        entityType: "catalog",
        entityId: "initial-seed",
        result: "success",
        metadata: {
          addedCount: result.addedCount,
          skippedCount: result.skippedCount,
        },
      });
    }
    return res.json(result);
  }
);

// Admin-protected user suspension endpoint
app.post(
  "/api/admin/users/:uid/suspend",
  adminActionLimiter,
  authenticateRequest,
  requireVerifiedActiveUser,
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    const decoded = req.user!;
    const targetUid = String(req.params.uid || "").trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      return res.status(400).json({ error: "UID de usuário inválido." });
    }
    if (targetUid === decoded.uid) {
      return res
        .status(400)
        .json({ error: "Não é permitido suspender sua própria conta." });
    }

    const parsedBody = SuspendUserBodySchema.safeParse(req.body || {});
    if (!parsedBody.success) {
      return res.status(400).json({ error: "Dados de suspensão inválidos." });
    }

    const { isSuspended, reason } = parsedBody.data;
    const db = getAdminFirestore();
    if (!db) {
      return res.json({ updated: false, requiresExternalIam: true });
    }

    try {
      const privateRef = db
        .collection("users")
        .doc(targetUid)
        .collection("private")
        .doc("info");
      await privateRef.update({
        isSuspended: Boolean(isSuspended),
        status: isSuspended ? "suspended" : "active",
        suspensionReason: isSuspended
          ? String(reason || "Violação dos Termos de Uso").slice(0, 300)
          : "",
        suspendedAt: isSuspended ? new Date().toISOString() : "",
        suspendedBy: isSuspended ? decoded.uid : "",
        updatedAt: FieldValue.serverTimestamp(),
      });

      await recordAdminAuditLogServer(db, {
        actorUid: decoded.uid,
        action: isSuspended ? "USER_SUSPENDED" : "USER_RESTORED",
        entityType: "user",
        entityId: targetUid,
        result: "success",
        metadata: { isSuspended: Boolean(isSuspended) },
      });

      return res.json({ updated: true, isSuspended: Boolean(isSuspended) });
    } catch (err) {
      return res.json({
        updated: false,
        requiresExternalIam: isAdminSdkIamError(err),
      });
    }
  }
);

async function startServer() {
  if (isDev) {
    let viteServer: ViteDevServer | null = null;
    const viteInitPromise = createViteServer({
      server: { middlewareMode: true },
      appType: "custom",
    })
      .then((vite) => {
        viteServer = vite;
      })
      .catch((err) => {
        console.error("[EMPREGÔMETRO] Falha ao inicializar Vite middleware:", err);
        throw err;
      });

    app.use(async (req, res, next) => {
      try {
        if (!viteServer) {
          await viteInitPromise;
        }
        if (!viteServer) {
          return next();
        }
        return viteServer.middlewares(req, res, async (err?: unknown) => {
          if (err) return next(err);
          if (
            req.method !== "GET" ||
            req.path.startsWith("/api/") ||
            Boolean(path.extname(req.path))
          ) {
            return next();
          }
          try {
            const indexPath = path.resolve(process.cwd(), "index.html");
            const rawHtml = fs.readFileSync(indexPath, "utf-8");
            const transformed = await viteServer!.transformIndexHtml(
              req.originalUrl,
              rawHtml
            );
            const seoHtml = injectRouteSeoHtml(
              transformed,
              req.path,
              resolveRequestOrigin(req)
            );
            return res.status(200).set({ "Content-Type": "text/html" }).end(seoHtml);
          } catch (htmlErr) {
            return next(htmlErr);
          }
        });
      } catch (initErr) {
        return next(initErr);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const prodIndexPath = path.join(distPath, "index.html");
    const cachedProdHtml = fs.existsSync(prodIndexPath)
      ? fs.readFileSync(prodIndexPath, "utf-8")
      : null;

    app.use(express.static(distPath, { index: false }));
    app.get("*", (req, res) => {
      if (cachedProdHtml) {
        const seoHtml = injectRouteSeoHtml(
          cachedProdHtml,
          req.path,
          resolveRequestOrigin(req)
        );
        return res.status(200).set({ "Content-Type": "text/html" }).send(seoHtml);
      }
      return res.sendFile(prodIndexPath);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[EMPREGÔMETRO] Servidor ativo em http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VITEST) {
  startServer();
}
