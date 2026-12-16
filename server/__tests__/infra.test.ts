import { describe, it, expect, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import {
  BoundedTtlCache,
  MemoryRateLimitStore,
  createRateLimitMiddleware,
  buildCspHeader,
  createCorsMiddleware,
} from "../infra";
import { extractBearerToken, verifyRequestIdToken } from "../firebaseAdmin";

describe("server/infra security & rate-limit primitives", () => {
  it("enforces LRU eviction and TTL expiration in BoundedTtlCache", () => {
    vi.useFakeTimers();
    try {
      const cache = new BoundedTtlCache<string>(2, 1000);
      cache.set("a", "1");
      cache.set("b", "2");
      // Touch 'a' so 'b' becomes LRU
      expect(cache.get("a")).toBe("1");
      cache.set("c", "3");
      expect(cache.size()).toBe(2);
      expect(cache.get("b")).toBeUndefined();
      expect(cache.get("a")).toBe("1");

      vi.advanceTimersByTime(1500);
      expect(cache.get("a")).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("blocks requests exceeding MemoryRateLimitStore threshold and resets after window", async () => {
    vi.useFakeTimers();
    try {
      const store = new MemoryRateLimitStore(100);
      const first = await store.consume("ip:1", 5000, 2);
      const second = await store.consume("ip:1", 5000, 2);
      const third = await store.consume("ip:1", 5000, 2);

      expect(first.allowed).toBe(true);
      expect(second.allowed).toBe(true);
      expect(third.allowed).toBe(false);
      expect(third.remaining).toBe(0);

      vi.advanceTimersByTime(6000);
      const afterWindow = await store.consume("ip:1", 5000, 2);
      expect(afterWindow.allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns HTTP 429 from createRateLimitMiddleware when quota is exceeded", async () => {
    const store = new MemoryRateLimitStore();
    const mw = createRateLimitMiddleware({
      store,
      windowMs: 60_000,
      maxRequests: 1,
      keyPrefix: "test",
    });

    const req = { ip: "127.0.0.1", socket: { remoteAddress: "127.0.0.1" } } as unknown as Request;
    const makeRes = () => {
      const headers: Record<string, string> = {};
      let statusCode = 200;
      let body: unknown = null;
      const res = {
        setHeader: (k: string, v: string) => {
          headers[k] = v;
        },
        status: (code: number) => {
          statusCode = code;
          return res;
        },
        json: (payload: unknown) => {
          body = payload;
          return res;
        },
        getResult: () => ({ headers, statusCode, body }),
      };
      return res as unknown as Response & { getResult: () => { headers: Record<string, string>; statusCode: number; body: unknown } };
    };

    const next1 = vi.fn() as unknown as NextFunction;
    await mw(req, makeRes(), next1);
    expect(next1).toHaveBeenCalledTimes(1);

    const res2 = makeRes();
    const next2 = vi.fn() as unknown as NextFunction;
    await mw(req, res2, next2);
    expect(next2).not.toHaveBeenCalled();
    expect(res2.getResult().statusCode).toBe(429);
  });

  it("builds strict CSP headers blocking object-src and framing abuse", () => {
    const prodCsp = buildCspHeader(false);
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain("worker-src 'self' blob:");
    expect(prodCsp).toContain("https://challenges.cloudflare.com");
    expect(prodCsp).not.toContain("'unsafe-eval'");

    const devCsp = buildCspHeader(true);
    expect(devCsp).toContain("'unsafe-eval'");
  });

  it("allows same-host CORS and rejects unknown origins without ACAO header", () => {
    const mw = createCorsMiddleware();
    const resHeaders: Record<string, string> = {};
    const res = {
      setHeader: (k: string, v: string) => {
        resHeaders[k] = v;
      },
      status: () => ({ end: vi.fn() }),
    } as unknown as Response;

    const next = vi.fn() as unknown as NextFunction;
    const evilReq = {
      method: "GET",
      headers: { origin: "https://evil.example", host: "empregometro.com.br" },
    } as unknown as Request;
    mw(evilReq, res, next);
    expect(resHeaders["Access-Control-Allow-Origin"]).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);

    const sameHostReq = {
      method: "GET",
      headers: { origin: "https://empregometro.com.br", host: "empregometro.com.br" },
    } as unknown as Request;
    mw(sameHostReq, res, next);
    expect(resHeaders["Access-Control-Allow-Origin"]).toBe("https://empregometro.com.br");
  });

  it("extracts Bearer tokens and rejects missing tokens safely", async () => {
    expect(extractBearerToken({ headers: {} } as Request)).toBeNull();
    expect(
      extractBearerToken({ headers: { authorization: "Basic abc" } } as Request)
    ).toBeNull();
    expect(
      extractBearerToken({ headers: { authorization: "Bearer tok_123" } } as Request)
    ).toBe("tok_123");

    const decoded = await verifyRequestIdToken({ headers: {} } as Request);
    expect(decoded).toBeNull();
  });
});
