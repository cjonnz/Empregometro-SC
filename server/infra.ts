import type { Request, Response, NextFunction } from "express";

/**
 * Cache em memória com limite máximo de entradas (evita crescimento ilimitado de RAM) e TTL.
 */
export class BoundedTtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();

  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number
  ) {}

  get(key: string): T | undefined {
    const item = this.store.get(key);
    if (!item) return undefined;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    // Atualiza ordem LRU
    this.store.delete(key);
    this.store.set(key, item);
    return item.value;
  }

  set(key: string, value: T): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    });
  }

  size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export interface RateLimitStore {
  readonly kind: "memory" | "redis-rest";
  consume(key: string, windowMs: number, maxRequests: number): Promise<RateLimitDecision>;
}

export class MemoryRateLimitStore implements RateLimitStore {
  public readonly kind = "memory" as const;
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly maxKeys: number = 10000) {}

  async consume(
    key: string,
    windowMs: number,
    maxRequests: number
  ): Promise<RateLimitDecision> {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || now > existing.resetAt) {
      if (this.buckets.size >= this.maxKeys) {
        this.pruneExpired(now);
        if (this.buckets.size >= this.maxKeys) {
          const oldest = this.buckets.keys().next().value;
          if (oldest !== undefined) this.buckets.delete(oldest);
        }
      }
      const next = { count: 1, resetAt: now + windowMs };
      this.buckets.set(key, next);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - 1),
        resetAt: next.resetAt,
      };
    }

    existing.count += 1;
    return {
      allowed: existing.count <= maxRequests,
      remaining: Math.max(0, maxRequests - existing.count),
      resetAt: existing.resetAt,
    };
  }

  private pruneExpired(now: number): void {
    for (const [k, v] of this.buckets.entries()) {
      if (now > v.resetAt) this.buckets.delete(k);
    }
  }
}

/**
 * Adaptador Redis REST compatível com Upstash/Redis HTTP para rate limit distribuído.
 */
export class RedisRestRateLimitStore implements RateLimitStore {
  public readonly kind = "redis-rest" as const;
  private readonly fallback = new MemoryRateLimitStore();

  constructor(
    private readonly restUrl: string,
    private readonly restToken: string
  ) {}

  async consume(
    key: string,
    windowMs: number,
    maxRequests: number
  ): Promise<RateLimitDecision> {
    try {
      const ttlSeconds = Math.max(1, Math.ceil(windowMs / 1000));
      const base = this.restUrl.replace(/\/$/, "");
      const pipelineRes = await fetch(`${base}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, ttlSeconds, "NX"],
        ]),
      });

      if (!pipelineRes.ok) {
        return this.fallback.consume(key, windowMs, maxRequests);
      }

      const results = (await pipelineRes.json()) as Array<{ result?: number }>;
      const count = Number(results?.[0]?.result ?? 1);
      return {
        allowed: count <= maxRequests,
        remaining: Math.max(0, maxRequests - count),
        resetAt: Date.now() + windowMs,
      };
    } catch {
      return this.fallback.consume(key, windowMs, maxRequests);
    }
  }
}

export function createRateLimitStore(): RateLimitStore {
  const restUrl = process.env.REDIS_REST_URL?.trim();
  const restToken = process.env.REDIS_REST_TOKEN?.trim();
  if (restUrl && restToken) {
    return new RedisRestRateLimitStore(restUrl, restToken);
  }
  return new MemoryRateLimitStore();
}

export function createRateLimitMiddleware(options: {
  store: RateLimitStore;
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${options.keyPrefix}:${ip}`;
    const decision = await options.store.consume(
      key,
      options.windowMs,
      options.maxRequests
    );

    res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(decision.remaining));
    res.setHeader(
      "X-RateLimit-Reset",
      String(Math.ceil(decision.resetAt / 1000))
    );

    if (!decision.allowed) {
      return res.status(429).json({
        error:
          "Muitas solicitações em sequência. Aguarde alguns instantes e tente novamente.",
      });
    }
    return next();
  };
}

export function buildCspHeader(isDev: boolean): string {
  const scriptSrc = [
    "'self'",
    ...(isDev ? ["'unsafe-inline'", "'unsafe-eval'"] : ["'unsafe-inline'"]),
    "https://apis.google.com",
    "https://accounts.google.com",
    "https://www.gstatic.com",
    "https://www.google.com",
    "https://challenges.cloudflare.com",
    "https://www.googletagmanager.com",
    "https://pagead2.googlesyndication.com",
    "https://www.googletagservices.com",
    "https://ep2.adtrafficquality.google",
  ];

  const connectSrc = [
    "'self'",
    ...(isDev ? ["ws:", "wss:", "http://localhost:*"] : []),
    "https://firestore.googleapis.com",
    "https://identitytoolkit.googleapis.com",
    "https://securetoken.googleapis.com",
    "https://firebase.googleapis.com",
    "https://firebaseinstallations.googleapis.com",
    "https://firebaseappcheck.googleapis.com",
    "https://www.googleapis.com",
    "https://www.google-analytics.com",
    "https://analytics.google.com",
    "https://servicodados.ibge.gov.br",
    "https://brasilapi.com.br",
    "https://tiles.openfreemap.org",
    "https://challenges.cloudflare.com",
    "https://pagead2.googlesyndication.com",
    "https://googleads.g.doubleclick.net",
    "https://ep1.adtrafficquality.google",
    "https://ep2.adtrafficquality.google",
  ];

  const frameSrc = [
    "'self'",
    "https://accounts.google.com",
    "https://*.firebaseapp.com",
    "https://challenges.cloudflare.com",
    "https://www.google.com",
    "https://googleads.g.doubleclick.net",
    "https://tpc.googlesyndication.com",
    "https://ep2.adtrafficquality.google",
  ];

  return [
    "default-src 'self'",
    `script-src ${scriptSrc.join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https: blob:",
    "media-src 'self' blob:",
    `connect-src ${connectSrc.join(" ")}`,
    `frame-src ${frameSrc.join(" ")}`,
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export function applySecurityHeaders(isDev: boolean) {
  return (req: Request, res: Response, next: NextFunction) => {
    const host = String(req.headers.host || "").toLowerCase();
    const isAiStudioPreviewHost =
      isDev ||
      host.includes("ais-dev-") ||
      host.includes("ais-pre-") ||
      host.endsWith(".run.app");
    const isApiRoute = req.path.startsWith("/api/");

    res.setHeader("X-Content-Type-Options", "nosniff");
    if (isApiRoute || !isAiStudioPreviewHost) {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
    }
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(self), geolocation=(self)"
    );
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");

    const baseCsp = buildCspHeader(isDev);
    const cspWithAncestors = isAiStudioPreviewHost
      ? `${baseCsp}; frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.usercontent.goog`
      : `${baseCsp}; frame-ancestors 'self'`;
    res.setHeader("Content-Security-Policy", cspWithAncestors);
    next();
  };
}

export function createCorsMiddleware() {
  const allowedRaw = process.env.ALLOWED_ORIGINS || "";
  const explicitOrigins = new Set(
    allowedRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (process.env.APP_URL) {
    explicitOrigins.add(process.env.APP_URL.trim());
  }

  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin) {
      const host = req.headers.host;
      const isSameHost =
        host &&
        (origin === `https://${host}` || origin === `http://${host}`);

      if (isSameHost || explicitOrigins.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader(
          "Access-Control-Allow-Methods",
          "GET,POST,PUT,DELETE,OPTIONS"
        );
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Content-Type, Authorization, X-Request-Id, X-Idempotency-Key"
        );
      }
    }

    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return next();
  };
}
