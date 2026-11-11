import type { Express, Request, Response, NextFunction } from "express";
import fs from "fs";
import path from "path";
import { storage } from "./storage";
import type { Builder } from "@shared/schema";

const CRAWLER_UA_RE =
  /(twitterbot|facebookexternalhit|facebot|discordbot|telegrambot|slackbot|linkedinbot|whatsapp|skypeuripreview|googlebot|bingbot|duckduckbot|baiduspider|yandexbot|applebot|farcaster|warpcast|embedly|pinterestbot|redditbot|quora link preview|vkshare|w3c_validator|outbrain)/i;

export function isSeoCrawler(req: Request): boolean {
  const ua = String(req.headers["user-agent"] || "");
  if (CRAWLER_UA_RE.test(ua)) return true;
  if (typeof req.query._escaped_fragment_ !== "undefined") return true;
  if (req.query.__og === "1") return true;
  return false;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const SITE_ORIGIN = (process.env.PUBLIC_SITE_ORIGIN || "https://builderscout.ai").replace(/\/+$/, "");

type PublicPageMetadata = {
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
};

const PUBLIC_PAGE_METADATA: Record<string, PublicPageMetadata> = {
  "/": {
    title: "BuilderScout — Intelligence for discovering builder potential",
    description:
      "Discover builders through public work, dated signals, and evidence-weighted scores. BQI and Talent Radar show trajectories, not calibrated success predictions.",
  },
  "/intelligence": {
    title: "Builder Intelligence — BuilderScout",
    description:
      "Explore builder score distributions, archetypes, rankings, signal coverage, and historical market comparisons. Scores are not success probabilities.",
  },
  "/developers": {
    title: "Developer API & Models | BuilderScout",
    description:
      "Inspect BuilderScout's public data API, read-only MCP, source lineage, active BQI and Talent Radar methods, research forecasts, and evaluation limits.",
  },
  "/market": {
    title: "Conviction Market — BuilderScout | Lock $SCOUT on Builders",
    description:
      "Browse builder scores, lock SCOUT on builders you believe in, track positions, and inspect the live Base conviction market, leaderboard, and analytics.",
    ogTitle: "BuilderScout Conviction Market — Lock $SCOUT on Builders",
    ogDescription:
      "Browse builders, lock $SCOUT, and profit from the zero-sum global pool. Score-based pricing, live leaderboard, and real-time market analytics on Base.",
  },
  "/scout": {
    title: "SCOUT Analytics — BuilderScout Base Market",
    description:
      "Analytics for BuilderScout's current Base market contract. SCOUT is also listed on Solana and Celo, but app market and swap actions remain Base-specific.",
    ogTitle: "SCOUT Analytics — Base Market",
    ogDescription:
      "Explore the current BuilderScout Base market and its token analytics. Solana and Celo deployments are listed separately from app market actions.",
  },
  "/whitepaper": {
    title: "BuilderScout Whitepaper — Builder Intelligence and SCOUT",
    description:
      "BuilderScout is a chain-agnostic intelligence product for discovering builders through public evidence. Its active SCOUT conviction market is a separate Base-specific feature.",
    ogTitle: "BuilderScout Whitepaper — Builder Intelligence and SCOUT",
    ogDescription:
      "BuilderScout's chain-agnostic intelligence product, with a separate active Base-specific SCOUT market.",
  },
  "/how-it-works": {
    title: "How BuilderScout Works — Builder Intelligence and SCOUT",
    description:
      "Learn how BuilderScout organizes public builder evidence, BQI, and Talent Radar. Its active conviction market is a separate Base-specific feature.",
    ogTitle: "How BuilderScout Works",
    ogDescription:
      "Builder discovery through public evidence, with a separate Base-specific SCOUT market.",
  },
  "/faq": {
    title: "FAQ — BuilderScout Intelligence and SCOUT",
    description:
      "Answers about BuilderScout's chain-agnostic builder intelligence, evidence and model limitations, optional data sources, and its separate Base market.",
    ogTitle: "FAQ — BuilderScout Intelligence and SCOUT",
    ogDescription: "Builder discovery, model limits, optional sources, and the separate Base market.",
  },
  "/migration": {
    title: "SCOUT Networks — Solana, Base, and Celo | BuilderScout",
    description:
      "Find the project-provided SCOUT token addresses on Solana, Base, and Celo. BuilderScout's current conviction market remains Base-specific.",
    ogTitle: "SCOUT Networks — BuilderScout",
    ogDescription:
      "SCOUT contract references across Solana, Base, and Celo, with a clear distinction between token deployments and current BuilderScout features.",
  },
};

let cachedTemplate: { path: string; html: string; mtimeMs: number } | null = null;
function readIndexHtml(): string {
  // In dev (NODE_ENV !== 'production'), always prefer the live client/index.html so
  // crawler previews reflect the current source. In prod, prefer the built artifact
  // and fall back to the source only as a last resort.
  const isProd = process.env.NODE_ENV === "production";
  const builtPath = path.resolve(process.cwd(), "dist", "public", "index.html");
  const sourcePath = path.resolve(process.cwd(), "client", "index.html");
  const candidates = isProd ? [builtPath, sourcePath] : [sourcePath, builtPath];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const stat = fs.statSync(p);
      if (cachedTemplate && cachedTemplate.path === p && cachedTemplate.mtimeMs === stat.mtimeMs) {
        return cachedTemplate.html;
      }
      const html = fs.readFileSync(p, "utf-8");
      cachedTemplate = { path: p, html, mtimeMs: stat.mtimeMs };
      return html;
    }
  }
  throw new Error("index.html template not found in dist/public or client");
}

function injectBuilderMeta(template: string, builder: Builder): string {
  const id = builder.id;
  const name = builder.displayName || `Builder #${id}`;
  const role = builder.mainRole || "builder";
  const scoreText = builder.score != null ? ` · Score ${builder.score}` : "";
  const title = `${name} — ${role}${scoreText} on BuilderScout`;
  const bio = (builder.bio || "").trim();
  const desc = bio
    ? bio.length > 280
      ? bio.slice(0, 277).trimEnd() + "…"
      : bio
    : `Explore ${name}'s public profile, recorded work, and available trajectory evidence on BuilderScout. Scores are signals to inspect, not outcome probabilities.`;
  const image = builder.imageUrl || `${SITE_ORIGIN}/opengraph.png`;
  // Canonical share URL for builder profiles is the plural form, matching
  // the sitemap. /builder/:id is kept as the SPA-routed alias.
  const url = `${SITE_ORIGIN}/builders/${id}`;

  const eTitle = escapeHtml(title);
  const eDesc = escapeHtml(desc);
  const eImage = escapeHtml(image);
  const eUrl = escapeHtml(url);
  const eHandle = builder.twitterHandle ? escapeHtml(builder.twitterHandle.replace(/^@+/, "")) : null;

  let out = template;
  out = out.replace(/<title>[^<]*<\/title>/i, `<title>${eTitle}</title>`);
  out = out.replace(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${eDesc}" />`);
  out = out.replace(/<link\s+rel="canonical"[^>]*>/i, `<link rel="canonical" href="${eUrl}" />`);

  out = out.replace(/<meta\s+property="og:type"[^>]*>/i, `<meta property="og:type" content="profile" />`);
  out = out.replace(/<meta\s+property="og:title"[^>]*>/i, `<meta property="og:title" content="${eTitle}" />`);
  out = out.replace(/<meta\s+property="og:description"[^>]*>/i, `<meta property="og:description" content="${eDesc}" />`);
  out = out.replace(/<meta\s+property="og:url"[^>]*>/i, `<meta property="og:url" content="${eUrl}" />`);
  out = out.replace(/<meta\s+property="og:image"[^>]*>/i, `<meta property="og:image" content="${eImage}" />`);
  out = replaceHeadMeta(out, "property", "og:image:alt", `Builder profile for ${name} on BuilderScout`);
  out = replaceHeadMeta(out, "name", "twitter:image:alt", `Builder profile for ${name} on BuilderScout`);
  if (builder.imageUrl) {
    out = out.replace(/<meta\s+property="og:image:(?:width|height)"[^>]*>/gi, "");
  }

  out = out.replace(/<meta\s+name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${eTitle}" />`);
  out = out.replace(/<meta\s+name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${eDesc}" />`);
  out = out.replace(/<meta\s+name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${eImage}" />`);
  if (eHandle) {
    out = out.replace(/<meta\s+name="twitter:creator"[^>]*>/i, `<meta name="twitter:creator" content="@${eHandle}" />`);
  }

  return out;
}

function replaceHeadMeta(
  html: string,
  attribute: "name" | "property",
  key: string,
  content: string,
): string {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`<meta\\s+${attribute}=["']${escapedKey}["'][^>]*>`, "i");
  return html.replace(
    pattern,
    `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`,
  );
}

function injectPublicPageMeta(
  template: string,
  routePath: string,
  metadata: PublicPageMetadata,
): string {
  const canonicalUrl = `${SITE_ORIGIN}${routePath === "/" ? "" : routePath}`;
  const imageUrl = `${SITE_ORIGIN}/opengraph.png`;
  const imageAlt = "BuilderScout evidence, scores, and builder trajectories";
  const ogTitle = metadata.ogTitle ?? metadata.title;
  const ogDescription = metadata.ogDescription ?? metadata.description;
  let out = template.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(metadata.title)}</title>`);
  out = replaceHeadMeta(out, "name", "description", metadata.description);
  out = out.replace(
    /<link\s+rel="canonical"[^>]*>/i,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
  );
  out = replaceHeadMeta(out, "property", "og:title", ogTitle);
  out = replaceHeadMeta(out, "property", "og:description", ogDescription);
  out = replaceHeadMeta(out, "property", "og:type", "website");
  out = replaceHeadMeta(out, "property", "og:url", canonicalUrl);
  out = replaceHeadMeta(out, "property", "og:image", imageUrl);
  out = replaceHeadMeta(out, "property", "og:image:alt", imageAlt);
  out = replaceHeadMeta(out, "name", "twitter:title", ogTitle);
  out = replaceHeadMeta(out, "name", "twitter:description", ogDescription);
  out = replaceHeadMeta(out, "name", "twitter:image", imageUrl);
  out = replaceHeadMeta(out, "name", "twitter:image:alt", imageAlt);
  return out;
}

/** Truncate a Date to whole-second precision, matching HTTP-date (Last-Modified / If-Modified-Since). */
function truncToSeconds(d: Date): Date {
  return new Date(Math.floor(d.getTime() / 1000) * 1000);
}

function builderUpdatedIso(b: Builder): string {
  const v: unknown = (b as { updatedAt?: unknown }).updatedAt;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string" || typeof v === "number") {
    const d = new Date(v);
    if (!isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

export function registerSeoRoutes(app: Express): void {
  app.get("/sitemap.xml", async (req, res) => {
    try {
      const all = await storage.getBuilders({});
      // Eligibility: a builder is included if they've claimed their profile
      // (walletVerified) OR cleared the BQI/score threshold. We always require
      // a non-empty displayName so the listing isn't garbage.
      const eligible = all.filter(b => {
        if ((b.displayName?.trim().length ?? 0) === 0) return false;
        if (b.walletVerified) return true;
        return (b.score ?? 0) >= 30;
      });

      // Determine the most-recently-modified builder for the sitemap's own Last-Modified.
      // Truncate to second precision so the value round-trips correctly through HTTP-date headers.
      let sitemapModified: Date;
      try {
        sitemapModified = truncToSeconds(await storage.getMostRecentBuilderModified());
      } catch (err) {
        // A temporary metadata-query failure must not turn a public sitemap
        // request into a 500. Builder URLs can still use their own timestamps.
        console.warn("Sitemap modified timestamp unavailable:", err);
        sitemapModified = truncToSeconds(new Date());
      }

      const ifModifiedSince = req.headers["if-modified-since"];
      if (ifModifiedSince) {
        const since = new Date(ifModifiedSince);
        if (!isNaN(since.getTime()) && sitemapModified <= since) {
          res.status(304).end();
          return;
        }
      }

      const staticUrls = [
        { loc: `${SITE_ORIGIN}/`, changefreq: "daily", priority: "1.0" },
        { loc: `${SITE_ORIGIN}/intelligence`, changefreq: "daily", priority: "0.9" },
        { loc: `${SITE_ORIGIN}/developers`, changefreq: "weekly", priority: "0.9" },
        { loc: `${SITE_ORIGIN}/migration`, changefreq: "weekly", priority: "0.8" },
        { loc: `${SITE_ORIGIN}/market`, changefreq: "hourly", priority: "0.9" },
        { loc: `${SITE_ORIGIN}/whitepaper`, changefreq: "monthly", priority: "0.8" },
        { loc: `${SITE_ORIGIN}/how-it-works`, changefreq: "monthly", priority: "0.7" },
        { loc: `${SITE_ORIGIN}/faq`, changefreq: "monthly", priority: "0.7" },
        { loc: `${SITE_ORIGIN}/scout`, changefreq: "hourly", priority: "0.7" },
      ];

      // Fetch effective freshness timestamps for all eligible builders in one batch query.
      const builderIds = eligible.map(b => b.id);
      let lastModifiedMap = new Map<number, Date>();
      try {
        lastModifiedMap = await storage.getBuilderLastModifiedBatch(builderIds);
      } catch (err) {
        console.warn("Sitemap builder timestamps unavailable:", err);
      }

      const lines: string[] = [];
      for (const u of staticUrls) {
        lines.push(
          `  <url><loc>${u.loc}</loc><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
        );
      }
      for (const b of eligible) {
        const effectiveDate = lastModifiedMap.get(b.id);
        const lastmod = effectiveDate ? effectiveDate.toISOString() : builderUpdatedIso(b);
        lines.push(
          `  <url><loc>${SITE_ORIGIN}/builders/${b.id}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.6</priority></url>`,
        );
      }

      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join("\n")}\n</urlset>\n`;

      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
      res.setHeader("Last-Modified", sitemapModified.toUTCString());
      res.status(200).send(xml);
    } catch (err) {
      console.error("Sitemap generation error:", err);
      res.status(500).type("application/xml").send(`<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"/>`);
    }
  });

  for (const [routePath, metadata] of Object.entries(PUBLIC_PAGE_METADATA)) {
    app.get(routePath, (req, res, next) => {
      if (process.env.NODE_ENV !== "production" && !isSeoCrawler(req)) return next();
      if (!isSeoCrawler(req) && process.env.NODE_ENV === "production") {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Surrogate-Control", "no-store");
        res.setHeader("Pragma", "no-cache");
      } else {
        res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
      }
      res.setHeader("Vary", "User-Agent");
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      try {
        const template = readIndexHtml();
        const html = isSeoCrawler(req)
          ? injectPublicPageMeta(template, routePath, metadata)
          : template;
        res.status(200).send(html);
      } catch (err) {
        console.error("Public page SEO response error:", err);
        next(err);
      }
    });
  }

  const builderCrawlerHandler = async (req: Request, res: Response, next: NextFunction) => {
    res.vary("User-Agent");
    if (!isSeoCrawler(req)) return next();
    const idRaw = (req.params as { id?: string }).id;
    const id = idRaw ? parseInt(idRaw, 10) : NaN;
    if (!Number.isFinite(id) || id <= 0) return next();
    try {
      const builder = await storage.getBuilderById(id);
      if (!builder) return next();

      // Truncate to second precision so the value round-trips correctly through HTTP-date headers.
      const lastModified = truncToSeconds(await storage.getBuilderLastModified(id));

      const ifModifiedSince = req.headers["if-modified-since"];
      if (ifModifiedSince) {
        const since = new Date(ifModifiedSince);
        if (!isNaN(since.getTime()) && lastModified <= since) {
          res.status(304).end();
          return;
        }
      }

      const template = readIndexHtml();
      const html = injectBuilderMeta(template, builder);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
      res.setHeader("Last-Modified", lastModified.toUTCString());
      res.setHeader("X-Builderscout-OG", `builder-${id}`);
      res.status(200).send(html);
    } catch (err) {
      console.error("Builder OG injection error:", err);
      return next();
    }
  };

  app.get("/builder/:id", builderCrawlerHandler);

  // /builders/:id is the canonical share URL listed in the sitemap. Crawlers
  // get the same OG-injected response as /builder/:id; human browsers are
  // 301-redirected to the SPA route /builder/:id so the existing client-side
  // router handles them.
  app.get("/builders/:id", async (req, res, next) => {
    res.vary("User-Agent");
    if (isSeoCrawler(req)) return builderCrawlerHandler(req, res, next);
    const idRaw = (req.params as { id?: string }).id;
    if (!idRaw || !/^\d+$/.test(idRaw)) return next();
    res.redirect(301, `/builder/${idRaw}`);
  });
}
