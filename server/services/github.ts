const GITHUB_API = "https://api.github.com";

interface GithubProfile {
  login: string;
  name: string | null;
  bio: string | null;
  publicRepos: number;
  followers: number;
  following: number;
  createdAt: string;
}

interface GithubRepo {
  name: string;
  description: string | null;
  stars: number;
  forks: number;
  language: string | null;
  pushedAt: string;
  openIssues: number;
  url: string;
  homepage: string | null;
  isFork: boolean;
  topics: string[];
}

export type { GithubRepo, GithubProfile };

interface GithubSummaryResult {
  profile: GithubProfile | null;
  topRepos: GithubRepo[];
  summary: string;
}

let summaryCache: Map<string, { data: GithubSummaryResult; timestamp: number }> = new Map();
const CACHE_TTL = 60 * 60 * 1000;

export async function githubFetch(path: string): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  const headers: Record<string, string> = {
    "Accept": "application/vnd.github.v3+json",
    "User-Agent": "BuilderScout/1.0",
  };
  if (process.env.GITHUB_TOKEN) {
    headers["Authorization"] = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  try {
  const res = await fetch(`${GITHUB_API}${path}`, {
    signal: controller.signal,
    headers,
  });
  if (!res.ok) {
    if (res.status === 403 || res.status === 429) {
      console.log(`[GitHub] Rate limited on ${path}`);
      return null;
    }
    if (res.status === 404) return null;
    return null;
  }
  return res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function getGithubProfile(handle: string): Promise<GithubProfile | null> {
  const data = await githubFetch(`/users/${handle}`);
  if (!data) return null;
  return {
    login: data.login || handle,
    name: data.name || null,
    bio: data.bio || null,
    publicRepos: data.public_repos || 0,
    followers: data.followers || 0,
    following: data.following || 0,
    createdAt: data.created_at || "",
  };
}

export async function getTopRepos(handle: string, limit = 5, strict = false): Promise<GithubRepo[]> {
  const data = await githubFetch(`/users/${handle}/repos?sort=stars&direction=desc&per_page=${limit}&type=owner`);
  if (!data || !Array.isArray(data)) {
    if (strict) throw new Error("GitHub repository fetch failed");
    return [];
  }
  return data.map((r: any) => ({
    name: r.name || "",
    description: r.description || null,
    stars: r.stargazers_count || 0,
    forks: r.forks_count || 0,
    language: r.language || null,
    pushedAt: r.pushed_at || "",
    openIssues: r.open_issues_count || 0,
    url: r.html_url || "",
    homepage: r.homepage || null,
    isFork: r.fork || false,
    topics: Array.isArray(r.topics) ? r.topics : [],
  }));
}

export async function getGithubSummary(handle: string): Promise<GithubSummaryResult> {
  const normalizedHandle = handle.toLowerCase();
  const cached = summaryCache.get(normalizedHandle);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  const [profile, topRepos] = await Promise.all([
    getGithubProfile(handle),
    getTopRepos(handle, 5),
  ]);

  if (!profile) {
    const result: GithubSummaryResult = { profile: null, topRepos: [], summary: "" };
    summaryCache.set(normalizedHandle, { data: result, timestamp: Date.now() });
    return result;
  }

  const totalStars = topRepos.reduce((sum, r) => sum + r.stars, 0);
  const totalForks = topRepos.reduce((sum, r) => sum + r.forks, 0);
  const languages = [...new Set(topRepos.map(r => r.language).filter(Boolean))];

  const recentPush = topRepos.length > 0
    ? topRepos.reduce((latest, r) => r.pushedAt > latest ? r.pushedAt : latest, topRepos[0].pushedAt)
    : null;

  let recency = "";
  if (recentPush) {
    const days = Math.floor((Date.now() - new Date(recentPush).getTime()) / (1000 * 60 * 60 * 24));
    if (days <= 7) recency = "active in last week";
    else if (days <= 30) recency = `last commit ${days} days ago`;
    else if (days <= 365) recency = `last commit ${Math.floor(days / 30)} months ago`;
    else recency = `last commit over a year ago`;
  }

  const accountAge = Math.floor((Date.now() - new Date(profile.createdAt).getTime()) / (1000 * 60 * 60 * 24 * 365));

  const parts: string[] = [];
  parts.push(`${profile.publicRepos} public repos`);
  if (totalStars > 0) parts.push(`${totalStars} total stars`);
  if (totalForks > 0) parts.push(`${totalForks} forks`);
  if (languages.length > 0) parts.push(`languages: ${languages.slice(0, 4).join(", ")}`);
  if (profile.followers > 0) parts.push(`${profile.followers} followers`);
  if (recency) parts.push(recency);
  if (accountAge > 0) parts.push(`account age: ${accountAge}y`);

  const topRepoNames = topRepos.slice(0, 3).map(r => {
    let s = r.name;
    if (r.stars > 0) s += ` (${r.stars}★)`;
    return s;
  });
  if (topRepoNames.length > 0) parts.push(`top repos: ${topRepoNames.join(", ")}`);

  const summary = parts.join("; ");

  const result: GithubSummaryResult = { profile, topRepos, summary };
  summaryCache.set(normalizedHandle, { data: result, timestamp: Date.now() });
  return result;
}

export function isConfigured(): boolean {
  return true;
}
