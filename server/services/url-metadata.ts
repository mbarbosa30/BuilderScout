import dns from "dns/promises";
import net from "net";

const GITHUB_API = "https://api.github.com";

const BLOCKED_HOSTNAMES = new Set([
  "localhost", "127.0.0.1", "0.0.0.0", "[::1]", "metadata.google.internal",
  "169.254.169.254",
]);

function isPrivateIP(ip: string): boolean {
  if (ip.startsWith("10.") || ip.startsWith("127.") || ip === "0.0.0.0") return true;
  if (ip.startsWith("172.")) {
    const second = parseInt(ip.split(".")[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  if (ip.startsWith("192.168.")) return true;
  if (ip.startsWith("169.254.")) return true;
  if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80") || ip === "::1" || ip === "::") return true;
  return false;
}

function isLiteralIP(hostname: string): boolean {
  return net.isIPv4(hostname) || net.isIPv6(hostname.replace(/^\[|\]$/g, ""));
}

async function validateUrl(url: string): Promise<boolean> {
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
    if (BLOCKED_HOSTNAMES.has(hostname)) return false;

    if (isLiteralIP(hostname)) {
      return !isPrivateIP(hostname);
    }

    const addrs = await dns.resolve4(parsed.hostname).catch(() => []);
    const addrs6 = await dns.resolve6(parsed.hostname).catch(() => []);
    const allAddrs = [...addrs, ...addrs6];
    if (allAddrs.length === 0) return false;
    if (allAddrs.some(isPrivateIP)) return false;
    return true;
  } catch {
    return false;
  }
}

export interface UrlMetadata {
  fetchedTitle: string | null;
  fetchedDescription: string | null;
  fetchedTechStack: string[] | null;
  fetchedStars: number | null;
  ogImage: string | null;
}

function parseGithubUrl(url: string): { owner: string; repo: string } | null {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host !== "github.com" && host !== "www.github.com") return null;
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    return { owner: parts[0], repo: parts[1].replace(/\.git$/, "") };
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, opts: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function safeFetch(url: string, opts: RequestInit = {}, timeoutMs = 8000, maxRedirects = 3): Promise<Response> {
  let currentUrl = url;
  for (let i = 0; i <= maxRedirects; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(currentUrl, { ...opts, signal: controller.signal, redirect: "manual" });
      clearTimeout(timer);
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get("location");
        if (!location) return res;
        const resolved = new URL(location, currentUrl).toString();
        const safe = await validateUrl(resolved);
        if (!safe) {
          console.warn("[url-metadata] Blocked redirect to non-public URL:", resolved);
          return new Response("", { status: 403 });
        }
        currentUrl = resolved;
        continue;
      }
      return res;
    } catch (e) {
      clearTimeout(timer);
      throw e;
    }
  }
  return new Response("", { status: 508 });
}

async function fetchGithubMetadata(owner: string, repo: string): Promise<UrlMetadata> {
  const result: UrlMetadata = { fetchedTitle: null, fetchedDescription: null, fetchedTechStack: null, fetchedStars: null, ogImage: null };

  try {
    const headers: Record<string, string> = {
      "Accept": "application/vnd.github.v3+json",
      "User-Agent": "BuilderScout/1.0",
    };
    if (process.env.GITHUB_TOKEN) {
      headers["Authorization"] = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    const repoRes = await fetchWithTimeout(`${GITHUB_API}/repos/${owner}/${repo}`, { headers });
    if (!repoRes.ok) return result;
    const repoData = await repoRes.json();

    result.fetchedTitle = repoData.full_name || `${owner}/${repo}`;
    result.fetchedDescription = repoData.description || null;
    result.fetchedStars = repoData.stargazers_count ?? null;
    result.ogImage = repoData.owner?.avatar_url || null;

    const langRes = await fetchWithTimeout(`${GITHUB_API}/repos/${owner}/${repo}/languages`, { headers });
    if (langRes.ok) {
      const langs = await langRes.json();
      result.fetchedTechStack = Object.keys(langs).slice(0, 8);
    }

    try {
      const readmeRes = await fetchWithTimeout(`${GITHUB_API}/repos/${owner}/${repo}/readme`, { headers });
      if (readmeRes.ok) {
        const readmeData = await readmeRes.json();
        if (readmeData.content) {
          const decoded = Buffer.from(readmeData.content, "base64").toString("utf-8");
          const firstParagraph = decoded
            .split("\n")
            .filter(line => line.trim() && !line.startsWith("#") && !line.startsWith("!") && !line.startsWith("[") && !line.startsWith("---") && !line.startsWith("```"))
            .slice(0, 3)
            .join(" ")
            .trim()
            .slice(0, 500);
          if (firstParagraph && !result.fetchedDescription) {
            result.fetchedDescription = firstParagraph;
          }
        }
      }
    } catch {}
  } catch (err) {
    console.error("[url-metadata] GitHub fetch error:", err);
  }

  return result;
}

async function fetchWebsiteMetadata(url: string): Promise<UrlMetadata> {
  const result: UrlMetadata = { fetchedTitle: null, fetchedDescription: null, fetchedTechStack: null, fetchedStars: null, ogImage: null };

  const safe = await validateUrl(url);
  if (!safe) {
    console.warn("[url-metadata] Blocked fetch to non-public URL:", url);
    return result;
  }

  try {
    const res = await safeFetch(url, {
      headers: {
        "User-Agent": "BuilderScout/1.0 (metadata fetch)",
        "Accept": "text/html",
      },
    });
    if (!res.ok) return result;

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) return result;

    const html = await res.text();
    const head = html.slice(0, 20000);

    const titleMatch = head.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (titleMatch) result.fetchedTitle = titleMatch[1].trim().slice(0, 200);

    const ogTitle = head.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)
      || head.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["']/i);
    if (ogTitle) result.fetchedTitle = ogTitle[1].trim().slice(0, 200);

    const metaDesc = head.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i)
      || head.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']description["']/i);
    if (metaDesc) result.fetchedDescription = metaDesc[1].trim().slice(0, 500);

    const ogDesc = head.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i)
      || head.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:description["']/i);
    if (ogDesc) result.fetchedDescription = ogDesc[1].trim().slice(0, 500);

    const ogImg = head.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)
      || head.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
    if (ogImg) {
      let imgUrl = ogImg[1].trim();
      if (imgUrl.startsWith("/")) {
        try {
          const base = new URL(url);
          imgUrl = `${base.origin}${imgUrl}`;
        } catch {}
      }
      result.ogImage = imgUrl.slice(0, 500);
    }
  } catch (err) {
    console.error("[url-metadata] Website fetch error:", err);
  }

  return result;
}

export async function fetchProjectMetadata(websiteUrl: string | null, githubUrl: string | null): Promise<UrlMetadata> {
  const result: UrlMetadata = { fetchedTitle: null, fetchedDescription: null, fetchedTechStack: null, fetchedStars: null, ogImage: null };

  if (githubUrl) {
    const gh = parseGithubUrl(githubUrl);
    if (gh) {
      const ghMeta = await fetchGithubMetadata(gh.owner, gh.repo);
      Object.assign(result, ghMeta);
    }
  }

  if (websiteUrl) {
    const webMeta = await fetchWebsiteMetadata(websiteUrl);
    if (!result.fetchedTitle && webMeta.fetchedTitle) result.fetchedTitle = webMeta.fetchedTitle;
    if (!result.fetchedDescription && webMeta.fetchedDescription) result.fetchedDescription = webMeta.fetchedDescription;
    if (!result.ogImage && webMeta.ogImage) result.ogImage = webMeta.ogImage;
  }

  return result;
}
