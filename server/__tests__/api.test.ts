// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type http from "node:http";
import type { AddressInfo } from "node:net";
import { app } from "../../server";
import { extractModerationInputs } from "../moderationService";
import { injectRouteSeoHtml } from "../seoRoutes";

describe("Express API endpoints & security gates", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it("GET /api/health returns ok and strict security headers", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.appName).toBe("Empregômetro");
    expect(body.compliance).toBe("LGPD");
    expect(["memory", "redis"]).toContain(body.rateLimitStore);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("content-security-policy")).toContain("object-src 'none'");
  });

  it("GET /api/public-config returns boolean configuration flags without leaking secrets", async () => {
    const res = await fetch(`${baseUrl}/api/public-config`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.appCheckEnabled).toBe("boolean");
    expect(body).not.toHaveProperty("secret");
    expect(body).not.toHaveProperty("geminiApiKey");
  });

  it("validates UF codes and CNPJ inputs with HTTP 400", async () => {
    const badUf = await fetch(`${baseUrl}/api/locations/ZZ`);
    expect(badUf.status).toBe(400);

    const badGeo = await fetch(`${baseUrl}/api/locations/uf/XX/geometry`);
    expect(badGeo.status).toBe(400);

    const badCnpj = await fetch(`${baseUrl}/api/cnpj/12345`);
    expect(badCnpj.status).toBe(400);
  });

  it("rejects unauthenticated requests across protected user and admin routes with HTTP 401", async () => {
    const sessionRes = await fetch(`${baseUrl}/api/auth/session-status`);
    expect(sessionRes.status).toBe(401);

    const postProtected = [
      ["/api/content-check", { title: "Teste", pros: "Bom", cons: "Ruim" }],
      ["/api/company-digest", { companyId: "comp-1" }],
      ["/api/companies/comp-1/recalculate", {}],
      ["/api/account/delete", { confirm: true }],
      ["/api/admin/roles", { email: "test@example.com" }],
      ["/api/admin/seed", {}],
      ["/api/admin/users/usr-1/suspend", { isSuspended: true }],
    ] as const;

    for (const [route, payload] of postProtected) {
      const res = await fetch(`${baseUrl}${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      expect(res.status, `POST ${route} should require auth`).toBe(401);
    }

    const adminRolesGet = await fetch(`${baseUrl}/api/admin/roles`);
    expect(adminRolesGet.status).toBe(401);

    const adminRolesDelete = await fetch(`${baseUrl}/api/admin/roles/usr-1`, {
      method: "DELETE",
    });
    expect(adminRolesDelete.status).toBe(401);
  });

  it("removed DPO and legal takedown endpoints are no longer exposed", async () => {
    const dpoRes = await fetch(`${baseUrl}/api/lgpd/dpo-contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(dpoRes.status).toBe(404);

    const legalRes = await fetch(`${baseUrl}/api/legal/takedown`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(legalRes.status).toBe(404);
  });

  it("GET /api/explore/summary responds cleanly with JSON structure", async () => {
    const res = await fetch(`${baseUrl}/api/explore/summary`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(typeof body.available).toBe("boolean");
  });

  it("GET /assets/maplibre-gl-worker.mjs serves raw ES module worker without DOM client injection", async () => {
    const res = await fetch(`${baseUrl}/assets/maplibre-gl-worker.mjs`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("javascript");
    const body = await res.text();
    expect(body).toContain("MapLibre GL JS");
    expect(body).not.toContain("/@vite/client");
  });

  it("extractModerationInputs includes freeComment and reply content", () => {
    const revInputs = extractModerationInputs({
      type: "review",
      title: "Relato de turno",
      pros: "Prefiro não opinar",
      cons: "Prefiro não opinar",
      freeComment: "Comentário livre importante sobre a rotina.",
    });
    expect(revInputs.pros).toContain("Comentário livre importante sobre a rotina.");

    const replyInputs = extractModerationInputs({
      type: "reply",
      role: "Operador",
      content: "Resposta detalhada da comunidade sobre o setor.",
    });
    expect(replyInputs.title).toContain("Operador");
    expect(replyInputs.pros).toContain("Resposta detalhada da comunidade sobre o setor.");
  });

  it("GET /robots.txt serves crawler directives pointing to sitemap.xml and blocking private paths", async () => {
    const res = await fetch(`${baseUrl}/robots.txt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const text = await res.text();
    expect(text).toContain("User-agent: *");
    expect(text).toContain("Allow: /");
    expect(text).toContain("Disallow: /admin");
    expect(text).toContain("Disallow: /api/");
    expect(text).toContain(`${baseUrl}/sitemap.xml`);
  });

  it("GET /sitemap.xml serves valid XML urlset with national company, group, brand, and establishment routes", async () => {
    const res = await fetch(`${baseUrl}/sitemap.xml`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("xml");
    const xml = await res.text();
    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    expect(xml).toContain(`<loc>${baseUrl}/</loc>`);
    expect(xml).toContain(`<loc>${baseUrl}/empresas</loc>`);
    expect(xml).toContain(`<loc>${baseUrl}/explorar</loc>`);
    expect(xml).toContain(`${baseUrl}/empresa/`);
    expect(xml).toContain(`${baseUrl}/grupo/`);
    expect(xml).toContain(`${baseUrl}/marca/`);
    expect(xml).toContain(`${baseUrl}/unidade/`);
  });

  it("injectRouteSeoHtml tailors title, canonical, og:image, and noindex tags per route", () => {
    const baseTemplate = `<!doctype html><html><head><title>Base</title><meta name="description" content="Base" /><meta property="og:type" content="website" /><meta property="og:title" content="Base" /><meta property="og:description" content="Base" /></head><body></body></html>`;

    const companyHtml = injectRouteSeoHtml(
      baseTemplate,
      "/empresa/whirlpool-s-a",
      "https://empregometro.com.br"
    );
    expect(companyHtml).toContain("Whirlpool S.A.");
    expect(companyHtml).toContain('rel="canonical" href="https://empregometro.com.br/empresa/whirlpool-s-a"');
    expect(companyHtml).toContain('property="og:image" content="https://empregometro.com.br/og-default.svg"');
    expect(companyHtml).toContain('name="robots" content="index, follow"');

    const groupHtml = injectRouteSeoHtml(
      baseTemplate,
      "/grupo/grupo-dass",
      "https://empregometro.com.br"
    );
    expect(groupHtml).toContain("Grupo Dass");

    const adminHtml = injectRouteSeoHtml(
      baseTemplate,
      "/admin",
      "https://empregometro.com.br"
    );
    expect(adminHtml).toContain('name="robots" content="noindex, nofollow"');

    const privacyHtml = injectRouteSeoHtml(
      baseTemplate,
      "/privacidade",
      "https://empregometro.com.br"
    );
    expect(privacyHtml).toContain("Política de Privacidade LGPD");
    expect(privacyHtml).toContain('rel="canonical" href="https://empregometro.com.br/privacidade"');
  });

  it("includes /privacidade, /termos, and /sobre in sitemap.xml and AdSense origins in CSP", async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const csp = healthRes.headers.get("content-security-policy") || "";
    expect(csp).toContain("https://pagead2.googlesyndication.com");
    expect(csp).toContain("https://googleads.g.doubleclick.net");

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    const xml = await sitemapRes.text();
    expect(xml).toContain(`<loc>${baseUrl}/privacidade</loc>`);
    expect(xml).toContain(`<loc>${baseUrl}/termos</loc>`);
    expect(xml).toContain(`<loc>${baseUrl}/sobre</loc>`);
  });

  it("GET /ads.txt returns 404 when unconfigured and valid IAB line when ADSENSE_PUBLISHER_ID is set", async () => {
    const prev = process.env.ADSENSE_PUBLISHER_ID;
    try {
      delete process.env.ADSENSE_PUBLISHER_ID;
      const unconfigured = await fetch(`${baseUrl}/ads.txt`);
      expect(unconfigured.status).toBe(404);

      process.env.ADSENSE_PUBLISHER_ID = "ca-pub-1234567890123456";
      const configured = await fetch(`${baseUrl}/ads.txt`);
      expect(configured.status).toBe(200);
      expect(configured.headers.get("content-type")).toContain("text/plain");
      const txt = await configured.text();
      expect(txt.trim()).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0");
    } finally {
      if (prev === undefined) {
        delete process.env.ADSENSE_PUBLISHER_ID;
      } else {
        process.env.ADSENSE_PUBLISHER_ID = prev;
      }
    }
  });

  it("prevents client bundle leakage of admin emails or service account secrets and enforces no-store on sensitive APIs", async () => {
    const firebaseClientSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/lib/firebase.ts"),
      "utf-8"
    );
    expect(firebaseClientSrc).not.toContain("jonjoaoneves@gmail.com");
    expect(firebaseClientSrc).not.toContain("PRIVATE KEY");

    const fbConfig = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "firebase-applet-config.json"), "utf-8")
    );
    expect(fbConfig.projectId).toBe("empregometro-aebed");
    expect(fbConfig).not.toHaveProperty("private_key");

    const pkg = fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf-8");
    expect(pkg).not.toContain("--sourcemap");

    const sessionRes = await fetch(`${baseUrl}/api/auth/session-status`);
    expect(sessionRes.status).toBe(401);
    expect(sessionRes.headers.get("cache-control")).toContain("no-store");

    const adminRes = await fetch(`${baseUrl}/api/admin/roles`);
    expect(adminRes.status).toBe(401);
    expect(adminRes.headers.get("cache-control")).toContain("no-store");

    const blockedPaths = [
      "/server.cjs",
      "/server.cjs.map",
      "/assets/index.js.map",
      "/assets/aistudio/Paste_December_02__2026_-_5_11PM_8f701734",
    ];
    for (const p of blockedPaths) {
      const r = await fetch(`${baseUrl}${p}`);
      expect(r.status, `${p} must return 404`).toBe(404);
    }
  });

  it("requires auth on GET /api/admin/audit-logs and enforces 403/verified guards in auth middleware", async () => {
    const res = await fetch(`${baseUrl}/api/admin/audit-logs`);
    expect(res.status).toBe(401);

    const { requireAdmin, requireVerifiedActiveUser } = await import(
      "../middleware/auth"
    );

    // Non-admin collaborator blocked with 403
    let statusCode = 0;
    let payload: any = null;
    const mockRes = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: any) {
        payload = body;
        return this;
      },
    } as any;
    let nextCalled = false;

    requireAdmin(
      { user: { uid: "u-1", email: "worker@example.com", email_verified: true } } as any,
      mockRes,
      () => {
        nextCalled = true;
      }
    );
    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(403);
    expect(payload?.code).toBe("FORBIDDEN_ADMIN_ONLY");

    // Unverified user blocked with 403 before accessing verified write operations
    statusCode = 0;
    payload = null;
    nextCalled = false;
    await requireVerifiedActiveUser(
      { user: { uid: "u-2", email: "worker@example.com", email_verified: false } } as any,
      mockRes,
      () => {
        nextCalled = true;
      }
    );
    expect(nextCalled).toBe(false);
    expect(statusCode).toBe(403);
    expect(payload?.code).toBe("EMAIL_NOT_VERIFIED");
  });

  it("mapFirestoreReviewDoc preserves isSimulated, excludedFromMetrics, establishmentId, unratedPillars, and extendedRatings", async () => {
    const { mapFirestoreReviewDoc, inFlightRecalculations } = await import(
      "../reviewUtils"
    );

    const mapped = mapFirestoreReviewDoc("rev-x", {
      companyId: "comp-1",
      companyName: "Empresa X",
      establishmentId: "est-99",
      establishmentName: "Filial Norte",
      authorUid: "u-1",
      generalRating: 5,
      isSimulated: true,
      excludedFromMetrics: true,
      unratedPillars: ["lideranca"],
      extendedRatings: { estabilidade: 4 },
      status: "approved",
      createdAt: "2026-01-10T00:00:00.000Z",
    });

    expect(mapped.isSimulated).toBe(true);
    expect(mapped.excludedFromMetrics).toBe(true);
    expect(mapped.establishmentId).toBe("est-99");
    expect(mapped.establishmentName).toBe("Filial Norte");
    expect(mapped.unratedPillars).toEqual(["lideranca"]);
    expect(mapped.extendedRatings).toEqual({ estabilidade: 4 });

    inFlightRecalculations.add("comp-lock-test");
    expect(inFlightRecalculations.has("comp-lock-test")).toBe(true);
    inFlightRecalculations.delete("comp-lock-test");
  });
});

