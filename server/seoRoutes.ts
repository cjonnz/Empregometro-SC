import express from "express";
import type { Request } from "express";
import { INITIAL_COMPANIES } from "../src/data/initialData";
import { buildNationalDirectoryCatalog } from "../src/lib/directoryService";
import { getAdminFirestore } from "./firebaseAdmin";
import { BoundedTtlCache } from "./infra";

const directoryDataset = buildNationalDirectoryCatalog(INITIAL_COMPANIES);
const liveCompanySlugsCache = new BoundedTtlCache<string[]>(2, 10 * 60 * 1000);
const VALID_ADSENSE_PUB_RE = /^(?:ca-)?(pub-\d{10,20})$/;

function normalizeAdSensePublisherId(raw?: string): string | null {
  const match = (raw || "").trim().match(VALID_ADSENSE_PUB_RE);
  return match ? match[1] : null;
}

interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  ogType?: "website" | "article";
  noindex?: boolean;
}

function escapeXml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function escapeHtmlAttr(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function resolveRequestOrigin(req: Request): string {
  const forwardedHost = req.get("x-forwarded-host");
  const host = (forwardedHost || req.get("host") || "empregometro.com.br")
    .split(",")[0]
    .trim();
  const protoHeader = req.get("x-forwarded-proto") || req.protocol || "https";
  const proto = protoHeader.split(",")[0].trim();

  if (host.startsWith("127.0.0.1") || host.startsWith("localhost")) {
    return `${proto}://${host}`;
  }

  const configuredUrl = process.env.APP_URL?.trim();
  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, "");
  }
  return `${proto}://${host}`;
}

export function resolveRouteSeoMeta(reqPath: string): RouteSeoMeta {
  const cleanPath = (reqPath.split("?")[0] || "/").replace(/\/+$/, "") || "/";

  if (cleanPath === "/") {
    return {
      title: "Empregômetro | Transparência Profissional Anônima no Brasil",
      description:
        "A plataforma brasileira de transparência profissional. Consulte avaliações reais de empresas, salários CLT e PJ, entrevistas e o mapa territorial do trabalho nos 26 estados e DF.",
      canonicalPath: "/",
      ogType: "website",
    };
  }

  if (cleanPath === "/empresas") {
    return {
      title: "Empresas Avaliadas no Brasil | Empregômetro",
      description:
        "Pesquise empresas, filiais, grupos econômicos e marcas em todo o Brasil por estado, cidade, setor e nota média de ambiente de trabalho.",
      canonicalPath: "/empresas",
      ogType: "website",
    };
  }

  if (cleanPath === "/salarios") {
    return {
      title: "Pesquisa de Salários CLT e PJ | Empregômetro",
      description:
        "Compare faixas salariais reais, cargos, benefícios e regimes CLT ou PJ compartilhados anonimamente por trabalhadores em todo o Brasil.",
      canonicalPath: "/salarios",
      ogType: "website",
    };
  }

  if (cleanPath === "/entrevistas") {
    return {
      title: "Entrevistas e Processos Seletivos | Empregômetro",
      description:
        "Entenda etapas, prazos, perguntas frequentes e referências públicas de processos seletivos de empresas em todo o país.",
      canonicalPath: "/entrevistas",
      ogType: "website",
    };
  }

  if (cleanPath === "/explorar") {
    return {
      title: "Mapa Territorial do Trabalho no Brasil | Empregômetro",
      description:
        "Explore a distribuição de empresas, avaliações e unidades produtivas nos 26 estados e no Distrito Federal.",
      canonicalPath: "/explorar",
      ogType: "website",
    };
  }

  if (cleanPath === "/comparar") {
    return {
      title: "Comparador de Empresas | Empregômetro",
      description:
        "Compare lado a lado salários, benefícios, ambiente, liderança, crescimento e qualidade de vida entre empresas brasileiras.",
      canonicalPath: "/comparar",
      ogType: "website",
    };
  }

  if (cleanPath === "/faq") {
    return {
      title: "FAQ & Regras de Moderação | Empregômetro",
      description:
        "Saiba como funciona o anonimato garantido, a moderação ética e os critérios de transparência do Empregômetro.",
      canonicalPath: "/faq",
      ogType: "website",
    };
  }

  if (cleanPath === "/contato") {
    return {
      title: "Contato & Independência Editorial | Empregômetro",
      description:
        "Conheça o canal institucional direto, a política de independência editorial e os controles de privacidade LGPD do Empregômetro.",
      canonicalPath: "/contato",
      ogType: "website",
    };
  }

  if (cleanPath === "/privacidade") {
    return {
      title: "Política de Privacidade LGPD & Cookies | Empregômetro",
      description:
        "Entenda como protegemos o anonimato trabalhista, os seus direitos previstos na LGPD e a transparência sobre cookies essenciais e publicidade.",
      canonicalPath: "/privacidade",
      ogType: "website",
    };
  }

  if (cleanPath === "/termos") {
    return {
      title: "Termos de Uso & Código de Conduta | Empregômetro",
      description:
        "Diretrizes editoriais, regras de moderação comunitária, proteção contra difamação e independência corporativa do Empregômetro.",
      canonicalPath: "/termos",
      ogType: "website",
    };
  }

  if (cleanPath === "/sobre") {
    return {
      title: "Sobre o Empregômetro & Metodologia Editorial",
      description:
        "Conheça a missão independente do Empregômetro, a metodologia dos 6 pilares, fontes públicas do IBGE e separação de notas internas e externas.",
      canonicalPath: "/sobre",
      ogType: "website",
    };
  }

  if (cleanPath === "/perfil" || cleanPath === "/admin") {
    return {
      title:
        cleanPath === "/admin"
          ? "Moderação e Governança | Empregômetro"
          : "Meu Perfil & Privacidade LGPD | Empregômetro",
      description: "Área autenticada do Empregômetro.",
      canonicalPath: cleanPath,
      ogType: "website",
      noindex: true,
    };
  }

  if (cleanPath.startsWith("/empresa/")) {
    const slug = decodeURIComponent(cleanPath.slice("/empresa/".length));
    const company = directoryDataset.companies.find((c) => c.slug === slug);
    if (company) {
      const ratingSnippet =
        company.ratingsCount > 0
          ? ` Nota ${company.overallRating.toFixed(1)}/5 baseada em ${company.ratingsCount} avaliação(ões) anônima(s).`
          : "";
      const rawDesc = company.consolidatedSummary || company.description || "";
      const summary = `${rawDesc}${ratingSnippet}`.trim().slice(0, 220);
      return {
        title: `${company.name} (${company.cityName} - ${company.state}) | Empregômetro`,
        description:
          summary ||
          `Consulte avaliações, salários e estrutura corporativa de ${company.name} no Empregômetro.`,
        canonicalPath: `/empresa/${encodeURIComponent(company.slug)}`,
        ogType: "article",
      };
    }
  }

  if (cleanPath.startsWith("/grupo/")) {
    const slug = decodeURIComponent(cleanPath.slice("/grupo/".length));
    const group = directoryDataset.groups.find((g) => g.slug === slug);
    if (group) {
      const label = group.tradeName || group.officialName;
      return {
        title: `${label} — Grupo Empresarial | Empregômetro`,
        description: (
          group.institutionalDescription ||
          `Perfil institucional do grupo ${label}, suas empresas, marcas e unidades mapeadas no Brasil.`
        ).slice(0, 220),
        canonicalPath: `/grupo/${encodeURIComponent(group.slug)}`,
        ogType: "article",
      };
    }
  }

  if (cleanPath.startsWith("/marca/")) {
    const slug = decodeURIComponent(cleanPath.slice("/marca/".length));
    const brand = directoryDataset.brands.find((b) => b.slug === slug);
    if (brand) {
      return {
        title: `${brand.name} — Marca e Operações | Empregômetro`,
        description: (
          brand.description ||
          `Detalhes operacionais, grupo controlador e unidades relacionadas à marca ${brand.name}.`
        ).slice(0, 220),
        canonicalPath: `/marca/${encodeURIComponent(brand.slug)}`,
        ogType: "article",
      };
    }
  }

  if (cleanPath.startsWith("/unidade/")) {
    const id = decodeURIComponent(cleanPath.slice("/unidade/".length));
    const est = directoryDataset.establishments.find((e) => e.id === id);
    if (est) {
      return {
        title: `${est.unitName} (${est.city} - ${est.state}) | Empregômetro`,
        description: `${est.establishmentType || "Unidade operacional"} em ${est.city} (${est.state}). Veja vínculo corporativo, atividades econômicas e contexto territorial no Empregômetro.`.slice(
          0,
          220
        ),
        canonicalPath: `/unidade/${encodeURIComponent(est.id)}`,
        ogType: "article",
      };
    }
  }

  return {
    title: "Empregômetro | Transparência Profissional Anônima no Brasil",
    description:
      "Plataforma brasileira de avaliações de empresas, salários, entrevistas e transparência nas relações de trabalho.",
    canonicalPath: cleanPath,
    ogType: "website",
  };
}

export function injectRouteSeoHtml(
  html: string,
  reqPath: string,
  origin: string
): string {
  const meta = resolveRouteSeoMeta(reqPath);
  const canonicalUrl = `${origin}${meta.canonicalPath}`;
  const ogImageUrl = `${origin}/og-default.svg`;
  const robotsContent = meta.noindex ? "noindex, nofollow" : "index, follow";

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(meta.title)}</title>`)
    .replace(
      /<meta\s+name=["']description["'][\s\S]*?\/?>/i,
      `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`
    )
    .replace(
      /<meta\s+property=["']og:type["'][\s\S]*?\/?>/i,
      `<meta property="og:type" content="${meta.ogType || "website"}" />`
    )
    .replace(
      /<meta\s+property=["']og:title["'][\s\S]*?\/?>/i,
      `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`
    )
    .replace(
      /<meta\s+property=["']og:description["'][\s\S]*?\/?>/i,
      `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`
    );

  const extraHeadTags = [
    `<meta name="robots" content="${robotsContent}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
    `<meta property="og:site_name" content="Empregômetro" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
  ].join("\n    ");

  // Strip duplicate base tags if already present in index.html before injecting route-specific tags
  out = out
    .replace(/<meta\s+property=["']og:image["'][^>]*\/?>\s*/gi, "")
    .replace(/<meta\s+name=["']twitter:card["'][^>]*\/?>\s*/gi, "");

  return out.replace("</head>", `    ${extraHeadTags}\n  </head>`);
}

export function createSeoRouter(): express.Router {
  const router = express.Router();

  router.get("/robots.txt", (req, res) => {
    const origin = resolveRequestOrigin(req);
    res.type("text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(
      [
        "User-agent: *",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /perfil",
        "Disallow: /api/",
        "",
        `Sitemap: ${origin}/sitemap.xml`,
        "",
      ].join("\n")
    );
  });

  router.get("/ads.txt", (_req, res) => {
    const pubId = normalizeAdSensePublisherId(process.env.ADSENSE_PUBLISHER_ID);
    if (!pubId) {
      return res.status(404).type("text/plain; charset=utf-8").send("ads.txt not configured");
    }
    res.type("text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
  });

  router.get("/sitemap.xml", async (req, res) => {
    const origin = resolveRequestOrigin(req);
    const urls: Array<{ loc: string; changefreq: string; priority: string }> = [
      { loc: `${origin}/`, changefreq: "daily", priority: "1.0" },
      { loc: `${origin}/empresas`, changefreq: "daily", priority: "0.9" },
      { loc: `${origin}/explorar`, changefreq: "daily", priority: "0.9" },
      { loc: `${origin}/salarios`, changefreq: "daily", priority: "0.8" },
      { loc: `${origin}/entrevistas`, changefreq: "daily", priority: "0.8" },
      { loc: `${origin}/comparar`, changefreq: "weekly", priority: "0.7" },
      { loc: `${origin}/sobre`, changefreq: "monthly", priority: "0.7" },
      { loc: `${origin}/faq`, changefreq: "monthly", priority: "0.6" },
      { loc: `${origin}/contato`, changefreq: "monthly", priority: "0.5" },
      { loc: `${origin}/privacidade`, changefreq: "monthly", priority: "0.5" },
      { loc: `${origin}/termos`, changefreq: "monthly", priority: "0.5" },
    ];

    const seenLoc = new Set(urls.map((u) => u.loc));
    const pushUnique = (pathPart: string, changefreq: string, priority: string) => {
      const loc = `${origin}${pathPart}`;
      if (seenLoc.has(loc)) return;
      seenLoc.add(loc);
      urls.push({ loc, changefreq, priority });
    };

    for (const company of directoryDataset.companies) {
      if (company.status === "pending" || company.status === "rejected" || !company.slug) continue;
      pushUnique(`/empresa/${encodeURIComponent(company.slug)}`, "weekly", "0.8");
    }

    // Inclui slugs aprovados persistidos dinamicamente no Firestore quando Admin IAM estiver ativo
    const adminDb = getAdminFirestore();
    if (adminDb) {
      let cachedSlugs = liveCompanySlugsCache.get("approved");
      if (!cachedSlugs) {
        try {
          const snap = await adminDb
            .collection("companies")
            .where("status", "==", "approved")
            .select("slug")
            .limit(2000)
            .get();
          cachedSlugs = snap.docs
            .map((d) => String(d.data()?.slug || "").trim())
            .filter(Boolean);
          liveCompanySlugsCache.set("approved", cachedSlugs);
        } catch {
          cachedSlugs = [];
        }
      }
      for (const slug of cachedSlugs) {
        pushUnique(`/empresa/${encodeURIComponent(slug)}`, "weekly", "0.8");
      }
    }

    for (const group of directoryDataset.groups) {
      if (!group.slug) continue;
      pushUnique(`/grupo/${encodeURIComponent(group.slug)}`, "weekly", "0.7");
    }

    for (const brand of directoryDataset.brands) {
      if (!brand.slug) continue;
      pushUnique(`/marca/${encodeURIComponent(brand.slug)}`, "weekly", "0.7");
    }

    for (const est of directoryDataset.establishments) {
      if (!est.id) continue;
      pushUnique(`/unidade/${encodeURIComponent(est.id)}`, "monthly", "0.6");
    }

    const xmlEntries = urls
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlEntries}\n</urlset>\n`;

    res.type("application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    return res.send(xml);
  });

  return router;
}
