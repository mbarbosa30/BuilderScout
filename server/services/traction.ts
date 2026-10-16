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
  waybackAvailable: boolean;
}

export interface ActivityMetrics {
  monthlyCommits: number;
  yearlyCommits: number;
  totalContributors: number;
  avgHealthPercentage: number;
  lastPushDaysAgo: number;
  activityStatus: "Active" | "Recent" | "Stale" | "Inactive";
  repoCount: number;
}

export interface SocialBuzz {
  tweetCount: number;
  totalLikes: number;
  totalRetweets: number;
  totalReplies: number;
  engagementScore: number;
  ownTweets: number;
  mentionTweets: number;
  projectTweets: number;
  projectUrlsSearched: number;
}

export interface HackerNewsMentions {
  totalStories: number;
  topStoryPoints: number;
  totalComments: number;
  topStoryTitle: string | null;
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
    projects: { domain: string; trancoRank: number | null; waybackAvailable: boolean }[];
  };
  activity: ActivityMetrics;
  socialBuzz: SocialBuzz | null;
  hackerNews: HackerNewsMentions | null;
  ecosystemRepos: number;
  projects: ProjectTraction[];
  tractionLevel: "High" | "Medium" | "Low" | "None";
  domainCredentials?: Record<string, number | string | null>;
}

interface DomainDef {
  tag: string;
  credKey: string;
  topics: string[];
  keywords: string[];
  languages: string[];
}

const DOMAIN_DEFS: DomainDef[] = [
  {
    tag: "AI Builder",
    credKey: "githubAiTopicScore",
    topics: ["machine-learning","deep-learning","llm","large-language-model","ai","artificial-intelligence","neural-network","generative-ai","rag","langchain","pytorch","tensorflow","transformers","stable-diffusion","ai-agent","openai","anthropic","computer-vision","nlp","huggingface"],
    keywords: ["llm","gpt","claude","gemini","neural","diffusion","embedding","inference","fine-tun","rag","agent","copilot"],
    languages: ["Python","Jupyter Notebook"],
  },
  {
    tag: "DeFi Protocol",
    credKey: "githubDefiTopicScore",
    topics: ["defi","amm","dex","yield","liquidity","vault","lending","protocol","uniswap","aave","compound","flash-loan","perpetual","staking","governance"],
    keywords: ["swap","vault","pool","liquidity","amm","dex","yield","defi","protocol","staking","lend","borrow"],
    languages: ["Solidity","Vyper"],
  },
  {
    tag: "NFT/GameFi",
    credKey: "githubNftTopicScore",
    topics: ["nft","erc721","erc1155","gaming","metaverse","gamefi","web3-gaming","play-to-earn","generative-art","digital-art"],
    keywords: ["nft","mint","token-uri","erc721","erc1155","game","metaverse","collectible","pfp"],
    languages: ["Solidity"],
  },
  {
    tag: "Infrastructure",
    credKey: "githubInfraTopicScore",
    topics: ["sdk","cli","library","framework","tooling","rpc","indexer","subgraph","node","devtools","developer-tools","scaffolding","boilerplate"],
    keywords: ["sdk","cli","toolkit","framework","library","devtool","scaffold","boilerplate","plugin","middleware","connector","adapter"],
    languages: ["TypeScript","Go","Rust"],
  },
  {
    tag: "Data/Analytics",
    credKey: "githubDataTopicScore",
    topics: ["analytics","subgraph","dashboard","data-visualization","dune","data-pipeline","etl","metrics","monitoring"],
    keywords: ["analytics","dashboard","subgraph","pipeline","dune","metrics","visualization","monitoring","indexer","data"],
    languages: ["Python","TypeScript","SQL"],
  },
  {
    tag: "Security",
    credKey: "githubSecurityTopicScore",
    topics: ["security","audit","ctf","vulnerability","fuzzing","smart-contract-security","bug-bounty","penetration-testing","solidity-security"],
    keywords: ["audit","fuzz","ctf","exploit","vulnerability","reentrancy","security","bugbounty","pentest"],
    languages: ["Solidity","Python","Rust"],
  },
];

function scoreDomainForRepo(repo: GithubRepo, def: DomainDef): number {
  let points = 0;
  const repoTopics = (repo.topics || []).map(t => t.toLowerCase());
  if (def.topics.some(t => repoTopics.includes(t))) points++;
  const lang = (repo.language || "").toLowerCase();
  if (def.languages.length > 0 && def.languages.some(l => l.toLowerCase() === lang)) points++;
  const text = [(repo.name || ""), (repo.description || "")].join(" ").toLowerCase();
  if (def.keywords.some(kw => text.includes(kw))) points++;
  return points;
}

export function computeDomainCredentials(repos: GithubRepo[]): Record<string, number | string | null> {
  const ownedRepos = repos.filter(r => !r.isFork);

  const rawTotals: Record<string, number> = {};
  for (const def of DOMAIN_DEFS) rawTotals[def.credKey] = 0;

  for (const repo of ownedRepos) {
    for (const def of DOMAIN_DEFS) {
      rawTotals[def.credKey] += scoreDomainForRepo(repo, def);
    }
  }

  const topicScores: Record<string, number> = {};
  for (const def of DOMAIN_DEFS) {
    topicScores[def.credKey] = Math.min(100, rawTotals[def.credKey] * 7);
  }

  const maxScore = DOMAIN_DEFS.reduce((max, def) => Math.max(max, topicScores[def.credKey]), 0);

  const winner = DOMAIN_DEFS.reduce<{ tag: string; score: number } | null>((best, def) => {
    const s = topicScores[def.credKey];
    if (s < 40) return best;
    if (!best || s > best.score) return { tag: def.tag, score: s };
    return best;
  }, null);

  return {
    githubAiTopicScore: topicScores["githubAiTopicScore"],
    githubDefiTopicScore: topicScores["githubDefiTopicScore"],
    githubNftTopicScore: topicScores["githubNftTopicScore"],
    githubInfraTopicScore: topicScores["githubInfraTopicScore"],
    githubDataTopicScore: topicScores["githubDataTopicScore"],
    githubSecurityTopicScore: topicScores["githubSecurityTopicScore"],
    githubDomainScore: maxScore,
    githubDomainTag: winner?.tag ?? null,
  };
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

async function searchEcosystemRepos(projectName: string): Promise<number> {
  try {
    const data = await githubFetch(`/search/repositories?q=${encodeURIComponent(projectName)}+in:name&per_page=1`);
    if (!data) return 0;
    return data.total_count ?? 0;
  } catch {
    return 0;
  }
}

async function getRepoCommitActivity(owner: string, repo: string): Promise<{ monthly: number; yearly: number } | null> {
  try {
    let data = await githubFetch(`/repos/${owner}/${repo}/stats/commit_activity`);
    if (data === null) return null;

    if (!Array.isArray(data)) {
      await new Promise((r) => setTimeout(r, 2000));
      data = await githubFetch(`/repos/${owner}/${repo}/stats/commit_activity`);
      if (!data || !Array.isArray(data)) return null;
    }

    const yearly = data.reduce((sum: number, w: any) => sum + (w.total || 0), 0);
    const last4 = data.slice(-4).reduce((sum: number, w: any) => sum + (w.total || 0), 0);
    return { monthly: last4, yearly };
  } catch {
    return null;
  }
}

async function getRepoContributorCount(owner: string, repo: string): Promise<number> {
  try {
    const headers: Record<string, string> = {
      "Accept": "application/vnd.github.v3+json",
      "User-Agent": "BuilderScout/1.0",
    };
    if (process.env.GITHUB_TOKEN) headers["Authorization"] = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contributors?per_page=1&anon=1`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return 0;
    const link = res.headers.get("Link");
    if (link) {
      const match = link.match(/page=(\d+)>; rel="last"/);
      if (match) return parseInt(match[1], 10);
    }
    const body = await res.json();
    return Array.isArray(body) ? body.length : 0;
  } catch {
    return 0;
  }
}

async function getRepoCommunityHealth(owner: string, repo: string): Promise<number | null> {
  try {
    const data = await githubFetch(`/repos/${owner}/${repo}/community/profile`);
    if (!data) return null;
    return data.health_percentage ?? null;
  } catch {
    return null;
  }
}

function computeActivityStatus(lastPushDaysAgo: number): "Active" | "Recent" | "Stale" | "Inactive" {
  if (lastPushDaysAgo < 30) return "Active";
  if (lastPushDaysAgo < 90) return "Recent";
  if (lastPushDaysAgo < 365) return "Stale";
  return "Inactive";
}

async function analyzeGitHubActivity(owner: string, repos: GithubRepo[]): Promise<ActivityMetrics> {
  let totalMonthly = 0;
  let totalYearly = 0;
  let totalContributors = 0;
  let healthSum = 0;
  let healthCount = 0;

  const topRepos = repos.slice(0, 5);

  const activityPromises = topRepos.map(async (repo) => {
    const [commits, contributors, health] = await Promise.all([
      getRepoCommitActivity(owner, repo.name),
      getRepoContributorCount(owner, repo.name),
      getRepoCommunityHealth(owner, repo.name),
    ]);
    return { repo, commits, contributors, health };
  });

  const results = await Promise.all(activityPromises);

  for (const { commits, contributors, health } of results) {
    if (commits) {
      totalMonthly += commits.monthly;
      totalYearly += commits.yearly;
    }
    totalContributors += contributors;
    if (health !== null) {
      healthSum += health;
      healthCount++;
    }
  }

  let lastPushDaysAgo = Infinity;
  for (const repo of repos) {
    if (repo.pushedAt) {
      const days = Math.floor((Date.now() - new Date(repo.pushedAt).getTime()) / (1000 * 60 * 60 * 24));
      if (days < lastPushDaysAgo) lastPushDaysAgo = days;
    }
  }
  if (lastPushDaysAgo === Infinity) lastPushDaysAgo = 9999;

  return {
    monthlyCommits: totalMonthly,
    yearlyCommits: totalYearly,
    totalContributors,
    avgHealthPercentage: healthCount > 0 ? Math.round(healthSum / healthCount) : 0,
    lastPushDaysAgo,
    activityStatus: computeActivityStatus(lastPushDaysAgo),
    repoCount: repos.length,
  };
}

async function fetchTweetSearch(
  bearerToken: string,
  query: string,
  seenIds: Set<string>,
  maxResults: number = 100,
  startTime?: Date,
): Promise<{ count: number; newCount: number; likes: number; retweets: number; replies: number; rateLimited: boolean }> {
  try {
    const params = new URLSearchParams({
      query: `${query} -is:retweet`,
      max_results: String(Math.min(maxResults, 100)),
      "tweet.fields": "public_metrics",
    });
    // X recent search only covers last 7 days; only add start_time if within that window.
    if (startTime) {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      if (startTime > sevenDaysAgo) {
        params.set("start_time", startTime.toISOString());
      }
    }
    const res = await fetch(`https://api.x.com/2/tweets/search/recent?${params}`, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(10000),
    });
    if (res.status === 429) {
      console.log("[Traction] X API rate limited");
      return { count: 0, newCount: 0, likes: 0, retweets: 0, replies: 0, rateLimited: true };
    }
    if (!res.ok) return { count: 0, newCount: 0, likes: 0, retweets: 0, replies: 0, rateLimited: false };
    const data = await res.json();
    let likes = 0, retweets = 0, replies = 0, newCount = 0;
    if (data.data && Array.isArray(data.data)) {
      for (const tweet of data.data) {
        const tweetId = tweet.id || String(Math.random());
        if (seenIds.has(tweetId)) continue;
        seenIds.add(tweetId);
        newCount++;
        likes += tweet.public_metrics?.like_count || 0;
        retweets += tweet.public_metrics?.retweet_count || 0;
        replies += tweet.public_metrics?.reply_count || 0;
      }
    }
    return { count: data.meta?.result_count || 0, newCount, likes, retweets, replies, rateLimited: false };
  } catch {
    return { count: 0, newCount: 0, likes: 0, retweets: 0, replies: 0, rateLimited: false };
  }
}

// Fetch X user profile metrics — 1 API call per builder, no tweet reads.
// Returns tweet_count (lifetime) and followers_count as engagement proxy.
async function fetchXUserMetrics(bearerToken: string, handle: string): Promise<{
  tweetCount: number; followersCount: number; listedCount: number; rateLimited: boolean;
} | null> {
  try {
    const res = await fetch(
      `https://api.x.com/2/users/by/username/${encodeURIComponent(handle)}?user.fields=public_metrics`,
      { headers: { Authorization: `Bearer ${bearerToken}` }, signal: AbortSignal.timeout(10000) }
    );
    if (res.status === 429) return { tweetCount: 0, followersCount: 0, listedCount: 0, rateLimited: true };
    if (res.status === 404) return null; // account not found
    if (!res.ok) return null;
    const data = await res.json();
    const m = data?.data?.public_metrics;
    if (!m) return null;
    return {
      tweetCount: m.tweet_count ?? 0,
      followersCount: m.followers_count ?? 0,
      listedCount: m.listed_count ?? 0,
      rateLimited: false,
    };
  } catch {
    return null;
  }
}

async function analyzeSocialBuzz(repos: GithubRepo[], githubHandle: string, twitterHandle?: string | null, sinceDate?: Date): Promise<SocialBuzz | null> {
  const bearerToken = process.env.X_BEARER_TOKEN;
  if (!bearerToken) {
    console.log("[Traction] No X_BEARER_TOKEN, skipping social buzz analysis");
    return null;
  }

  if (!twitterHandle) return null;

  const cleanHandle = twitterHandle.replace(/^@/, "");

  // Call 1: user profile — tweet_count (lifetime) + followers. Zero tweet reads.
  const profile = await fetchXUserMetrics(bearerToken, cleanHandle);
  if (!profile) return null;
  if (profile.rateLimited) {
    console.log(`[Traction] X API rate limited for @${cleanHandle}`);
    return null;
  }

  // Call 2: up to 10 tweets since last fetch (or all-time last 10 if never fetched).
  // start_time scopes to only new tweets since last analysis — could be 0 reads if quiet period.
  const seenIds = new Set<string>();
  const recentResult = await fetchTweetSearch(bearerToken, `from:${cleanHandle}`, seenIds, 10, sinceDate);

  const totalLikes = recentResult.likes;
  const totalRetweets = recentResult.retweets;
  const totalReplies = recentResult.replies;
  const engagementScore = totalLikes + (totalRetweets * 3) + (totalReplies * 2);

  // tweetCount from lifetime profile (presence signal), capped so mega-tweeters don't dominate.
  const tweetCount = Math.min(profile.tweetCount, 200);

  console.log(`[Traction] X @${cleanHandle}: ${profile.tweetCount} lifetime tweets, ${profile.followersCount} followers | recent 10: ${totalLikes} likes ${totalRetweets} RTs`);

  return {
    tweetCount,
    totalLikes,
    totalRetweets,
    totalReplies,
    engagementScore,
    ownTweets: recentResult.newCount,
    mentionTweets: 0,
    projectTweets: 0,
    projectUrlsSearched: 2,
  };
}

async function analyzeHackerNews(repos: GithubRepo[], githubHandle: string): Promise<HackerNewsMentions | null> {
  const searchTerms: string[] = [];

  const notableRepos = repos.filter((r) => r.stars >= 2).slice(0, 3);
  for (const repo of notableRepos) {
    searchTerms.push(repo.name);
  }

  searchTerms.push(githubHandle);

  let totalStories = 0;
  let topStoryPoints = 0;
  let totalComments = 0;
  let topStoryTitle: string | null = null;

  const seen = new Set<number>();

  for (const term of searchTerms) {
    try {
      const res = await fetch(
        `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(term)}&tags=story&hitsPerPage=5`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) continue;
      const data = await res.json();
      if (data.hits && Array.isArray(data.hits)) {
        for (const hit of data.hits) {
          if (seen.has(hit.objectID)) continue;
          seen.add(hit.objectID);
          const points = hit.points || 0;
          const comments = hit.num_comments || 0;

          const title = (hit.title || "").toLowerCase();
          const termLower = term.toLowerCase();
          if (!title.includes(termLower) && !(hit.url || "").toLowerCase().includes(termLower)) continue;

          totalStories++;
          totalComments += comments;
          if (points > topStoryPoints) {
            topStoryPoints = points;
            topStoryTitle = hit.title || null;
          }
        }
      }
    } catch {
      continue;
    }
  }

  if (totalStories === 0) return null;

  return {
    totalStories,
    topStoryPoints,
    totalComments,
    topStoryTitle,
  };
}

function computeTractionLevel(params: {
  bestTrancoRank: number | null;
  totalNpmDownloads: number;
  totalStars: number;
  ecosystemRepos: number;
  activity: ActivityMetrics;
  socialBuzz: SocialBuzz | null;
  hackerNews: HackerNewsMentions | null;
}): "High" | "Medium" | "Low" | "None" {
  const { bestTrancoRank, totalNpmDownloads, totalStars, ecosystemRepos, activity, socialBuzz, hackerNews } = params;

  if (
    (bestTrancoRank !== null && bestTrancoRank < 100000) ||
    totalNpmDownloads > 100000 ||
    totalStars > 1000 ||
    (socialBuzz && (socialBuzz.tweetCount > 50 || socialBuzz.engagementScore > 500)) ||
    (hackerNews && hackerNews.topStoryPoints > 100)
  ) {
    return "High";
  }

  if (
    (bestTrancoRank !== null && bestTrancoRank < 1000000) ||
    totalNpmDownloads > 10000 ||
    totalStars > 100 ||
    ecosystemRepos > 50 ||
    (activity.activityStatus === "Active" && activity.monthlyCommits > 50 && activity.totalContributors > 3) ||
    (socialBuzz && (socialBuzz.tweetCount > 10 || socialBuzz.engagementScore > 50)) ||
    (hackerNews && hackerNews.topStoryPoints > 10)
  ) {
    return "Medium";
  }

  if (
    bestTrancoRank !== null ||
    totalNpmDownloads > 0 ||
    totalStars > 10 ||
    ecosystemRepos > 5 ||
    (activity.activityStatus === "Active" && activity.monthlyCommits > 10) ||
    (socialBuzz && (socialBuzz.tweetCount > 0 || socialBuzz.engagementScore > 0)) ||
    (hackerNews && hackerNews.totalStories > 0)
  ) {
    return "Low";
  }

  if (
    activity.activityStatus === "Active" ||
    activity.activityStatus === "Recent" ||
    activity.monthlyCommits > 0
  ) {
    return "Low";
  }

  return "None";
}

export async function analyzeBuilderTraction(githubHandle: string, twitterHandle?: string | null, opts?: { skipSocialBuzz?: boolean; sinceDate?: Date }): Promise<TractionResult> {
  const normalizedHandle = githubHandle.toLowerCase();
  const normalizedTwitter = twitterHandle ? twitterHandle.replace(/^@/, "").toLowerCase() : "";
  const cacheKey = normalizedTwitter ? `${normalizedHandle}:${normalizedTwitter}` : normalizedHandle;
  const cached = tractionCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log(`[Traction] Returning cached results for ${githubHandle}`);
    return cached.data;
  }

  console.log(`[Traction] Analyzing traction for @${githubHandle}...`);

  const allRepos = await getTopRepos(githubHandle, 20, true);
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

  const npmPromises = originalRepos.slice(0, 5).map(async (repo) => {
    const pkgName = await getPackageNameFromRepo(githubHandle, repo.name);
    if (!pkgName) return null;
    const downloads = await getNpmDownloads(pkgName);
    if (downloads === null) return null;
    return { name: pkgName, downloads, repoName: repo.name };
  });

  const domainEntries = Array.from(domains.entries());
  const trafficPromises = domainEntries.map(async ([domain]) => {
    const [trancoRank, waybackAvailable] = await Promise.all([
      getTrancoRank(domain),
      checkWayback(domain),
    ]);
    return { domain, trancoRank, waybackAvailable };
  });

  const bestRepo = originalRepos.length > 0
    ? originalRepos.reduce((best, r) => (r.stars > best.stars ? r : best), originalRepos[0])
    : null;
  const ecosystemPromise = bestRepo && bestRepo.stars > 5
    ? searchEcosystemRepos(bestRepo.name)
    : Promise.resolve(0);

  const [npmResults, trafficResults, ecosystemRepos, activity, socialBuzz, hackerNews] = await Promise.all([
    Promise.all(npmPromises),
    Promise.all(trafficPromises),
    ecosystemPromise,
    analyzeGitHubActivity(githubHandle, originalRepos),
    opts?.skipSocialBuzz ? Promise.resolve(null) : analyzeSocialBuzz(originalRepos, githubHandle, twitterHandle, opts?.sinceDate),
    analyzeHackerNews(originalRepos, githubHandle),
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
      waybackAvailable: traffic?.waybackAvailable ?? false,
    };
  });

  const tractionLevel = computeTractionLevel({
    bestTrancoRank,
    totalNpmDownloads,
    totalStars,
    ecosystemRepos,
    activity,
    socialBuzz,
    hackerNews,
  });

  const domainCredentials = {
    ...computeDomainCredentials(originalRepos),
    githubForks: totalForks,
  };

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
      projects: trafficResults,
    },
    activity,
    socialBuzz,
    hackerNews,
    ecosystemRepos,
    projects,
    tractionLevel,
    domainCredentials,
  };

  console.log(`[Traction] Analysis complete for @${githubHandle}: level=${tractionLevel}, stars=${totalStars}, npm=${totalNpmDownloads}, commits/mo=${activity.monthlyCommits}, tweets=${socialBuzz?.tweetCount ?? 0}, hn=${hackerNews?.totalStories ?? 0}`);

  tractionCache.set(cacheKey, { data: result, timestamp: Date.now() });
  return result;
}
