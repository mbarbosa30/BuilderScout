import { getTopRepos, githubFetch } from "./github";
import type { GithubRepo } from "./github";

export interface ProjectTraction {
  name: string;
  url: string;
  stars: number;
  forks: number;
  homepage: string | null;
  domain: string | null;
  trancoRank: number | null;
  npmPackage: string | null;
  npmDownloads: number | null;
  similarwebVisits: number | null;
  waybackAvailable: boolean;
}

export interface TractionResult {
  githubHandle: string;
  analyzedAt: string;
  totalOriginalRepos: number;
  totalStars: number;
  totalForks: number;
  npmDownloads: { total: number; packages: { name: string; downloads: number }[] };
  webTraffic: {
    topDomain: string | null;
    bestTrancoRank: number | null;
    bestSimilarwebVisits: number | null;
    projects: { domain: string; trancoRank: number | null; similarwebVisits: number | null; waybackAvailable: boolean }[];
  };
  ecosystemRepos: number;
  projects: ProjectTraction[];
  tractionLevel: "High" | "Medium" | "Low" | "None";
}

const tractionCache = new Map<string, { data: TractionResult; timestamp: number }>();
const CACHE_TTL = 60 * 60 * 1000;

function extractDomain(url: string): string | null {
  try {
    const parsed = new URL(url.startsWith("http") ? url : `https://${url}`);
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

async function getTrancoRank(domain: string): Promise<number | null> {
  try {
    const res = await fetch(`https://tranco-list.eu/api/ranks/domain/${domain}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.ranks && data.ranks.length > 0) {
      return data.ranks[0].rank;
    }
    return null;
  } catch {
    return null;
  }
}

async function getNpmDownloads(packageName: string): Promise<number | null> {
  try {
    const res = await fetch(`https://api.npmjs.org/downloads/point/last-month/${encodeURIComponent(packageName)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.downloads ?? null;
  } catch {
    return null;
  }
}

async function getPackageNameFromRepo(owner: string, repoName: string): Promise<string | null> {
  try {
    const data = await githubFetch(`/repos/${owner}/${repoName}/contents/package.json`);
    if (!data || !data.content) return null;
    const decoded = Buffer.from(data.content, "base64").toString("utf8");
    const pkg = JSON.parse(decoded);
    if (pkg.private) return null;
    return pkg.name || null;
  } catch {
    return null;
  }
}

async function checkWayback(domain: string): Promise<boolean> {
  try {
    const res = await fetch(`https://archive.org/wayback/available?url=${domain}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return data.archived_snapshots?.closest?.available === true;
  } catch {
    return false;
  }
}

async function getSimilarwebVisits(domain: string): Promise<number | null> {
  const apiKey = process.env.SIMILARWEB_API_KEY;
  if (!apiKey) return null;

  try {
    const now = new Date();
    const endMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const startDate = new Date(now);
    startDate.setMonth(startDate.getMonth() - 1);
    const startMonth = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, "0")}`;

    const url = `https://api.similarweb.com/v1/website/${domain}/total-traffic-and-engagement/visits?api_key=${apiKey}&start_date=${startMonth}&end_date=${endMonth}&country=world&granularity=monthly`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.visits && Array.isArray(data.visits) && data.visits.length > 0) {
      return data.visits[data.visits.length - 1].visits ?? null;
    }
    return null;
  } catch {
    return null;
  }
}

async function searchEcosystemRepos(projectName: string): Promise<number> {
  try {
    const data = await githubFetch(`/search/repositories?q=${encodeURIComponent(projectName)}+in:name&per_page=1`);
    if (!data) return 0;
    return data.total_count ?? 0;
  } catch {
    return 0;
  }
}

function computeTractionLevel(result: {
  bestTrancoRank: number | null;
  bestSimilarwebVisits: number | null;
  totalNpmDownloads: number;
  totalStars: number;
  ecosystemRepos: number;
}): "High" | "Medium" | "Low" | "None" {
  const { bestTrancoRank, bestSimilarwebVisits, totalNpmDownloads, totalStars, ecosystemRepos } = result;

  if (
    (bestTrancoRank !== null && bestTrancoRank < 100000) ||
    (bestSimilarwebVisits !== null && bestSimilarwebVisits > 50000) ||
    totalNpmDownloads > 100000 ||
    totalStars > 1000
  ) {
    return "High";
  }

  if (
    (bestTrancoRank !== null && bestTrancoRank < 1000000) ||
    (bestSimilarwebVisits !== null && bestSimilarwebVisits > 5000) ||
    totalNpmDownloads > 10000 ||
    totalStars > 100 ||
    ecosystemRepos > 50
  ) {
    return "Medium";
  }

  if (
    bestTrancoRank !== null ||
    bestSimilarwebVisits !== null ||
    totalNpmDownloads > 0 ||
    totalStars > 10 ||
    ecosystemRepos > 5
  ) {
    return "Low";
  }

  return "None";
}

export async function analyzeBuilderTraction(githubHandle: string): Promise<TractionResult> {
  const normalizedHandle = githubHandle.toLowerCase();
  const cached = tractionCache.get(normalizedHandle);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log(`[Traction] Returning cached results for ${githubHandle}`);
    return cached.data;
  }

  console.log(`[Traction] Analyzing traction for @${githubHandle}...`);

  const allRepos = await getTopRepos(githubHandle, 20);
  const originalRepos = allRepos.filter((r) => !r.isFork);

  console.log(`[Traction] Found ${allRepos.length} repos, ${originalRepos.length} original (non-fork)`);

  const domains = new Map<string, GithubRepo>();
  for (const repo of originalRepos) {
    if (repo.homepage) {
      const domain = extractDomain(repo.homepage);
      if (domain && !domain.includes("github.io") && domain !== "localhost") {
        domains.set(domain, repo);
      }
    }
  }

  const npmPromises = originalRepos.slice(0, 10).map(async (repo) => {
    const pkgName = await getPackageNameFromRepo(githubHandle, repo.name);
    if (!pkgName) return null;
    const downloads = await getNpmDownloads(pkgName);
    if (downloads === null) return null;
    return { name: pkgName, downloads, repoName: repo.name };
  });

  const domainEntries = Array.from(domains.entries());
  const trafficPromises = domainEntries.map(async ([domain]) => {
    const [trancoRank, similarwebVisits, waybackAvailable] = await Promise.all([
      getTrancoRank(domain),
      getSimilarwebVisits(domain),
      checkWayback(domain),
    ]);
    return { domain, trancoRank, similarwebVisits, waybackAvailable };
  });

  const bestRepo = originalRepos.length > 0
    ? originalRepos.reduce((best, r) => (r.stars > best.stars ? r : best), originalRepos[0])
    : null;
  const ecosystemPromise = bestRepo && bestRepo.stars > 5
    ? searchEcosystemRepos(bestRepo.name)
    : Promise.resolve(0);

  const [npmResults, trafficResults, ecosystemRepos] = await Promise.all([
    Promise.all(npmPromises),
    Promise.all(trafficPromises),
    ecosystemPromise,
  ]);

  const validNpm = npmResults.filter((r): r is NonNullable<typeof r> => r !== null);
  const totalNpmDownloads = validNpm.reduce((sum, r) => sum + r.downloads, 0);

  const totalStars = originalRepos.reduce((sum, r) => sum + r.stars, 0);
  const totalForks = originalRepos.reduce((sum, r) => sum + r.forks, 0);

  const bestTrancoRank = trafficResults.reduce<number | null>((best, t) => {
    if (t.trancoRank === null) return best;
    if (best === null) return t.trancoRank;
    return t.trancoRank < best ? t.trancoRank : best;
  }, null);

  const bestSimilarwebVisits = trafficResults.reduce<number | null>((best, t) => {
    if (t.similarwebVisits === null) return best;
    if (best === null) return t.similarwebVisits;
    return t.similarwebVisits > best ? t.similarwebVisits : best;
  }, null);

  const topDomain = bestTrancoRank !== null
    ? trafficResults.find((t) => t.trancoRank === bestTrancoRank)?.domain ?? null
    : trafficResults.find((t) => t.waybackAvailable)?.domain ?? null;

  const npmLookup = new Map(validNpm.map((n) => [n.repoName, n]));

  const projects: ProjectTraction[] = originalRepos.slice(0, 10).map((repo) => {
    const domain = repo.homepage ? extractDomain(repo.homepage) : null;
    const traffic = domain ? trafficResults.find((t) => t.domain === domain) : null;
    const npm = npmLookup.get(repo.name);
    return {
      name: repo.name,
      url: repo.url,
      stars: repo.stars,
      forks: repo.forks,
      homepage: repo.homepage,
      domain,
      trancoRank: traffic?.trancoRank ?? null,
      npmPackage: npm?.name ?? null,
      npmDownloads: npm?.downloads ?? null,
      similarwebVisits: traffic?.similarwebVisits ?? null,
      waybackAvailable: traffic?.waybackAvailable ?? false,
    };
  });

  const tractionLevel = computeTractionLevel({
    bestTrancoRank,
    bestSimilarwebVisits,
    totalNpmDownloads,
    totalStars,
    ecosystemRepos,
  });

  const result: TractionResult = {
    githubHandle,
    analyzedAt: new Date().toISOString(),
    totalOriginalRepos: originalRepos.length,
    totalStars,
    totalForks,
    npmDownloads: {
      total: totalNpmDownloads,
      packages: validNpm.map((n) => ({ name: n.name, downloads: n.downloads })),
    },
    webTraffic: {
      topDomain,
      bestTrancoRank,
      bestSimilarwebVisits,
      projects: trafficResults,
    },
    ecosystemRepos,
    projects,
    tractionLevel,
  };

  console.log(`[Traction] Analysis complete for @${githubHandle}: level=${tractionLevel}, stars=${totalStars}, npm=${totalNpmDownloads}, tranco=${bestTrancoRank ?? "none"}`);

  tractionCache.set(normalizedHandle, { data: result, timestamp: Date.now() });
  return result;
}

export function isSimilarwebConfigured(): boolean {
  return !!process.env.SIMILARWEB_API_KEY;
}
