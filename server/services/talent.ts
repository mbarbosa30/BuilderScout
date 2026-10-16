import { storage } from "../storage";
import type { InsertBuilder } from "@shared/schema";
import { builders } from "@shared/schema";
import { db } from "../db";
import { eq, and, isNull, notLike, or } from "drizzle-orm";
import { getUserByUsername } from "./twitter";
import { isLocalProfileId } from "@shared/account-policy";

const TALENT_API_BASE = "https://api.talentprotocol.com";
const TALENT_FETCH_TIMEOUT = 10000;

function talentFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TALENT_FETCH_TIMEOUT);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

function getApiKey(): string {
  const key = process.env.TALENT_API_KEY;
  if (!key) {
    throw new Error("TALENT_API_KEY is not configured");
  }
  return key;
}

export interface HumanVerification {
  verified: boolean;
  methods: string[];
}

export interface TalentProfile {
  id: string;
  displayName: string;
  name: string;
  bio: string;
  location: string;
  imageUrl: string;
  mainWallet: string;
  ens: string;
  rankPosition: number | null;
  tags: string[];
  mainRole: string;
  twitterHandle?: string;
  githubHandle?: string;
  score?: number;
}

export interface TalentScore {
  slug: string;
  points: number;
  rankPosition: number | null;
  lastCalculatedAt: string | null;
}

export interface TalentSocial {
  source: string;
  name: string;
  profileUrl: string;
}

export interface DiscoverOptions {
  count?: number;
  minScore?: number;
  maxScore?: number;
  tags?: string[];
}

export interface CredentialMeta {
  slug: string;
  name: string;
  category: string;
  dataIssuer: string;
}

export interface DataPoint {
  credentialSlug: string;
  readableValue: string;
  recalculatedAt: string | null;
  accountSource: string | null;
}

export interface BuilderCredentials {
  fetchedAt: string;
  githubTotalContributions: number | null;
  github30dContributions: number | null;
  github7dContributions: number | null;
  githubStars: number | null;
  githubFollowers: number | null;
  githubRepositories: number | null;
  githubCryptoRepoCommits: number | null;
  githubBaseEcoCommits: number | null;
  onchainTotalContractTx: number | null;
  onchainMainnetContractsDeployed: number | null;
  onchainActiveContracts: number | null;
  onchainMonthlyContractTx: number | null;
  baseTotalContractTx: number | null;
  baseMainnetContractsDeployed: number | null;
  baseActiveContracts: number | null;
  talentBuilderRewardsUsd: number | null;
  farcasterFollowers: number | null;
  farcasterCasts: number | null;
  twitterFollowers: number | null;
  ensOwnership: number | null;
  linkedinVerified: number | null;
  onchainWalletBalance: number | null;
  onchainTotalTransactions: number | null;
  builderScore: number | null;
  builderScoreRank: number | null;
  // Bonus / project signals extracted from the same data_points response
  talentBonusCredentials?: number | null;
  talentProjectCount?: number | null;
  talentRecentProjectDays?: number | null;
}

const CREDENTIAL_SLUGS_TO_FETCH = [
  "github_total_contributions",
  "github_30d_contributions",
  "github_7d_contributions",
  "github_stars",
  "github_followers",
  "github_repositories",
  "github_crypto_repositories_commits",
  "github_base_eco_repositories_commits",
  "onchain_total_contract_transactions",
  "onchain_mainnet_contracts_deployed",
  "onchain_mainnet_active_contracts",
  "onchain_monthly_contract_transactions",
  "base_total_contract_transactions",
  "base_mainnet_contracts_deployed",
  "base_mainnet_active_contracts",
  "talent_builder_rewards_total_usd",
  "farcaster_followers",
  "farcaster_casts",
  "ens_ownership",
  "linkedin_verification",
  "onchain_wallet_balance",
  "onchain_total_transactions",
];

const HUMAN_VERIFICATION_SLUGS = [
  "coinbase_verified_account",
  "self_verification",
  "world_id_human",
];

export async function checkHumanVerification(id: string): Promise<HumanVerification> {
  const methods: string[] = [];
  const results = await Promise.all(
    HUMAN_VERIFICATION_SLUGS.map(async (slug) => {
      const dps = await getDataPoints(id, slug);
      return { slug, hasData: dps.length > 0 };
    })
  );
  for (const { slug, hasData } of results) {
    if (hasData) methods.push(slug);
  }
  return { verified: methods.length > 0, methods };
}

export interface TalentEvent {
  id: string;
  type: string;
  date: string;
  account?: {
    type?: string;
    source?: string;
    identifier?: string;
  };
  data?: Record<string, any>;
}

export interface EventSearchQuery {
  type?: string;
  dateRange?: { gte: string; lte: string };
  date?: string;
  account?: { type?: string; source?: string; identifier?: string };
  profileUUID?: string;
}

export interface EventSearchResult {
  events: TalentEvent[];
  pagination: {
    current_page: number;
    last_page: number;
    total: number;
    total_for_page: number;
  };
}

const eventCache = new Map<string, { data: EventSearchResult; timestamp: number }>();
const EVENT_CACHE_TTL = 30 * 60 * 1000;

let discoverCache: { data: TalentProfile[]; timestamp: number; key: string } | null = null;
const DISCOVER_CACHE_TTL = 30 * 60 * 1000;

export async function getProfile(id: string, accountSource?: string): Promise<TalentProfile | null> {
  if (isLocalProfileId(id)) return null;
  try {
    const apiKey = getApiKey();
    const params = new URLSearchParams({ id });
    if (accountSource && ["wallet", "github", "farcaster"].includes(accountSource)) {
      params.set("account_source", accountSource);
    }
    const res = await talentFetch(`${TALENT_API_BASE}/profile?${params}`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) {
      if (res.status === 404 && !accountSource) {
        const searchResult = await searchByIdentity(id, 1);
        if (searchResult.profiles.length > 0) return searchResult.profiles[0];
      }
      return null;
    }
    const data = await res.json();
    if (!data.profile) return null;
    return mapProfile(data.profile);
  } catch {
    return null;
  }
}

export async function getScore(id: string, accountSource?: string, scorerSlug?: string): Promise<TalentScore | null> {
  if (isLocalProfileId(id)) return null;
  try {
    const apiKey = getApiKey();
    const params = new URLSearchParams({ id });
    if (accountSource && ["wallet", "github", "farcaster"].includes(accountSource)) {
      params.set("account_source", accountSource);
    }
    if (scorerSlug) params.set("scorer_slug", scorerSlug);
    const res = await talentFetch(`${TALENT_API_BASE}/score?${params}`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) {
      if (res.status === 404 && !accountSource) {
        const searchResult = await searchByIdentity(id, 1);
        if (searchResult.profiles.length > 0 && searchResult.profiles[0].mainWallet) {
          const retryParams = new URLSearchParams({ id: searchResult.profiles[0].mainWallet });
          if (scorerSlug) retryParams.set("scorer_slug", scorerSlug);
          const retryRes = await talentFetch(`${TALENT_API_BASE}/score?${retryParams}`, {
            headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
          });
          if (retryRes.ok) {
            const retryData = await retryRes.json();
            if (retryData.score) {
              return {
                slug: retryData.score.slug || "builder_score",
                points: retryData.score.points || 0,
                rankPosition: retryData.score.rank_position ?? null,
                lastCalculatedAt: retryData.score.last_calculated_at ?? null,
              };
            }
          }
        }
      }
      return null;
    }
    const data = await res.json();
    if (!data.score) return null;
    return {
      slug: data.score.slug || "builder_score",
      points: data.score.points || 0,
      rankPosition: data.score.rank_position ?? null,
      lastCalculatedAt: data.score.last_calculated_at ?? null,
    };
  } catch {
    return null;
  }
}

export async function searchProfiles(
  query: Record<string, any>,
  page = 1,
  perPage = 25,
  sort?: Record<string, any>
): Promise<{ profiles: TalentProfile[]; total: number }> {
  try {
    const apiKey = getApiKey();
    const params = new URLSearchParams({
      query: JSON.stringify(query),
      page: String(page),
      per_page: String(perPage),
    });
    if (sort) {
      params.set("sort", JSON.stringify(sort));
    }
    const res = await talentFetch(`${TALENT_API_BASE}/search/advanced/profiles?${params}`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) {
      console.error(`[Talent] searchProfiles failed: HTTP ${res.status} ${res.statusText}`);
      return { profiles: [], total: 0 };
    }
    const data = await res.json();
    return {
      profiles: (data.profiles || []).map(mapProfile),
      total: data.pagination?.total || 0,
    };
  } catch {
    return { profiles: [], total: 0 };
  }
}

export async function searchByIdentity(identity: string, page = 1): Promise<{ profiles: TalentProfile[]; total: number }> {
  return searchProfiles({ identity }, page);
}

async function getScoreDirect(id: string, scorerSlug?: string): Promise<TalentScore | null> {
  try {
    const apiKey = getApiKey();
    const params = new URLSearchParams({ id });
    if (scorerSlug) params.set("scorer_slug", scorerSlug);
    const res = await talentFetch(`${TALENT_API_BASE}/score?${params}`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.score) return null;
    return {
      slug: data.score.slug || "builder_score",
      points: data.score.points || 0,
      rankPosition: data.score.rank_position ?? null,
      lastCalculatedAt: data.score.last_calculated_at ?? null,
    };
  } catch {
    return null;
  }
}

export async function getScoreByTwitterHandle(handle: string): Promise<{ profile: TalentProfile | null; score: TalentScore | null }> {
  const cleanHandle = handle.replace(/^@/, "");
  console.log(`[Talent] Looking up X handle: @${cleanHandle}`);

  let result = await searchProfiles({ identity: `twitter:${cleanHandle}`, exactMatch: true }, 1, 1);
  if (result.profiles.length === 0) {
    result = await searchProfiles({ identity: `twitter:${cleanHandle}` }, 1, 1);
  }
  if (result.profiles.length === 0) {
    result = await searchProfiles({ identity: `x:${cleanHandle}` }, 1, 1);
  }
  if (result.profiles.length === 0) {
    console.log(`[Talent] No profile found for @${cleanHandle}`);
    return { profile: null, score: null };
  }

  const profile = result.profiles[0];
  console.log(`[Talent] Found profile for @${cleanHandle}: "${profile.displayName}" (id: ${profile.id}, wallet: ${profile.mainWallet || "none"})`);

  let score: TalentScore | null = null;
  if (profile.id) {
    score = await getScoreDirect(profile.id);
  }
  if (!score && profile.mainWallet) {
    score = await getScoreDirect(profile.mainWallet);
  }

  if (score) {
    console.log(`[Talent] Score for @${cleanHandle}: ${score.points} points (rank: ${score.rankPosition ?? "unranked"})`);
  } else {
    console.log(`[Talent] No score found for @${cleanHandle}`);
  }

  return { profile, score };
}

export async function getTopBuilders(page = 1, perPage = 25): Promise<{ profiles: TalentProfile[]; total: number }> {
  return searchProfiles({ tags: ["developer"] }, page, perPage, { score: { order: "desc" } });
}

export async function getSocials(id: string): Promise<TalentSocial[]> {
  if (isLocalProfileId(id)) return [];
  try {
    const apiKey = getApiKey();
    const params = new URLSearchParams({ id });
    const res = await talentFetch(`${TALENT_API_BASE}/socials?${params}`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.socials || []).map((s: any) => ({
      source: s.source || s.social_slug || "",
      name: s.handle || s.name || s.account?.username || s.username || s.display_name || "",
      profileUrl: s.profile_url || "",
    }));
  } catch {
    return [];
  }
}

export async function getDataPoints(id: string, credentialSlug: string): Promise<DataPoint[]> {
  if (isLocalProfileId(id)) return [];
  try {
    const apiKey = getApiKey();
    const params = new URLSearchParams({ id, credential_slug: credentialSlug });
    const res = await talentFetch(`${TALENT_API_BASE}/data_points?${params}`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const allPoints: DataPoint[] = [];
    for (const dp of data.data_points || []) {
      if (!dp.credential_slug || dp.credential_slug !== credentialSlug) continue;
      if (dp.readable_value == null || typeof dp.readable_value !== "string") continue;
      allPoints.push({
        credentialSlug: dp.credential_slug,
        readableValue: dp.readable_value,
        recalculatedAt: dp.recalculated_at || null,
        accountSource: dp.account_source || null,
      });
    }
    return allPoints;
  } catch {
    return [];
  }
}

export async function getAllDataPoints(id: string, strict = false): Promise<DataPoint[]> {
  if (isLocalProfileId(id)) {
    if (strict) throw new Error("No linked Talent identity");
    return [];
  }
  try {
    const apiKey = getApiKey();
    const params = new URLSearchParams({ id });
    const res = await talentFetch(`${TALENT_API_BASE}/data_points?${params}`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) {
      if (strict) throw new Error(`Talent data points HTTP ${res.status}`);
      return [];
    }
    const data = await res.json();
    if (strict && !Array.isArray(data.data_points)) throw new Error("Invalid Talent data points response");
    const points: DataPoint[] = [];
    for (const dp of data.data_points || []) {
      if (!dp.credential_slug || typeof dp.credential_slug !== "string") {
        console.warn(`[Talent] Skipping data point with missing slug for ${id}`);
        continue;
      }
      if (dp.readable_value == null || typeof dp.readable_value !== "string") {
        continue;
      }
      points.push({
        credentialSlug: dp.credential_slug,
        readableValue: dp.readable_value,
        recalculatedAt: dp.recalculated_at || null,
        accountSource: dp.account_source || null,
      });
    }
    if (process.env.TALENT_DEBUG_SYNC === "true") {
      const slugCounts = new Map<string, number>();
      const slugSamples = new Map<string, string>();
      for (const p of points) {
        slugCounts.set(p.credentialSlug, (slugCounts.get(p.credentialSlug) || 0) + 1);
        if (!slugSamples.has(p.credentialSlug)) {
          slugSamples.set(p.credentialSlug, p.readableValue.substring(0, 60));
        }
      }
      console.log(`[Talent] Debug: ${points.length} data points for ${id}:`, Object.fromEntries(slugCounts));
      console.log(`[Talent] Debug samples:`, Object.fromEntries(slugSamples));
    }
    return points;
  } catch (error) {
    if (strict) throw error;
    return [];
  }
}

export async function getBuilderCredentials(talentId: string): Promise<BuilderCredentials> {
  if (isLocalProfileId(talentId)) throw new Error("No linked Talent identity");
  console.log(`[Talent] Fetching credentials for ${talentId}...`);

  const [scoreResult, allDataPoints] = await Promise.all([
    getScoreDirect(talentId, "builder_score"),
    getAllDataPoints(talentId, true),
  ]);

  const credMap = new Map<string, string[]>();
  for (const dp of allDataPoints) {
    const slug = dp.credentialSlug;
    if (!credMap.has(slug)) {
      credMap.set(slug, []);
    }
    credMap.get(slug)!.push(dp.readableValue);
  }

  function parseNum(slug: string): number | null {
    const values = credMap.get(slug);
    if (!values || values.length === 0) return null;
    const val = values[0];
    if (val.startsWith("0x") || val.match(/^[a-fA-F0-9]{40}/)) return null;
    // Never turn "1.2k" into 1.2 or an address/date into a plausible count.
    const cleaned = val.trim().replace(/[$,\s]/g, "");
    if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
    if (!cleaned) return null;
    const num = parseFloat(cleaned);
    return isNaN(num) ? null : num;
  }

  function countItems(slug: string): number | null {
    const values = credMap.get(slug);
    if (!values || values.length === 0) return null;
    let total = 0;
    for (const val of values) {
      if (val.includes(",")) {
        total += val.split(",").filter((s) => s.trim().length > 0).length;
      } else if (val.startsWith("0x") || val.match(/^[a-fA-F0-9]{40}/)) {
        total += 1;
      } else {
        const cleaned = val.replace(/[^0-9.\-]/g, "");
        const num = parseFloat(cleaned);
        if (!isNaN(num) && num < 1e9) {
          total += num;
        } else {
          total += 1;
        }
      }
    }
    return total;
  }

  function sumAcrossAccounts(slug: string): number | null {
    const values = credMap.get(slug);
    if (!values || values.length === 0) return null;
    let total = 0;
    let hasAny = false;
    for (const val of values) {
      if (val.startsWith("0x") || val.match(/^[a-fA-F0-9]{40}/)) continue;
      const cleaned = val.replace(/[^0-9.\-]/g, "");
      const num = parseFloat(cleaned);
      if (!isNaN(num) && num < 1e12) {
        total += num;
        hasAny = true;
      }
    }
    return hasAny ? total : null;
  }

  function hasBooleanCred(slug: string): number | null {
    const values = credMap.get(slug);
    if (!values || values.length === 0) return null;
    return values.every(v => /^(false|0|no|\[\]|null)?$/i.test(v.trim())) ? 0 : 1;
  }

  // ── Project / bonus credential extraction ──────────────────────────────────
  // Piggybacked on the existing getAllDataPoints call — zero extra API requests.
  // Any slug NOT in our standard numeric fetch list is likely a project, hackathon,
  // work-experience, or other qualitative credential on the builder's Talent passport.
  const knownSlugs = new Set([...CREDENTIAL_SLUGS_TO_FETCH, ...HUMAN_VERIFICATION_SLUGS]);
  const bonusSlugs = [...credMap.keys()].filter(s => !knownSlugs.has(s));
  const talentBonusCredentials = bonusSlugs.length;

  // Most recent recalculated_at across all bonus credential data points.
  // A recently recalculated project credential ≈ builder actively maintaining their profile.
  let latestBonusDate: string | null = null;
  for (const slug of bonusSlugs) {
    for (const dp of allDataPoints) {
      if (dp.credentialSlug === slug && dp.recalculatedAt) {
        if (!latestBonusDate || dp.recalculatedAt > latestBonusDate) {
          latestBonusDate = dp.recalculatedAt;
        }
      }
    }
  }
  const talentProjectCount = talentBonusCredentials;  // alias — bonus slugs ≈ projects/extras
  const talentRecentProjectDays = latestBonusDate
    ? Math.floor((Date.now() - new Date(latestBonusDate).getTime()) / 86400000)
    : null;

  const result: BuilderCredentials = {
    fetchedAt: new Date().toISOString(),
    githubTotalContributions: parseNum("github_total_contributions"),
    github30dContributions: parseNum("github_30d_contributions"),
    github7dContributions: parseNum("github_7d_contributions"),
    githubStars: parseNum("github_stars"),
    githubFollowers: parseNum("github_followers"),
    githubRepositories: parseNum("github_repositories"),
    githubCryptoRepoCommits: parseNum("github_crypto_repositories_commits"),
    githubBaseEcoCommits: parseNum("github_base_eco_repositories_commits"),
    onchainTotalContractTx: sumAcrossAccounts("onchain_total_contract_transactions"),
    onchainMainnetContractsDeployed: countItems("onchain_mainnet_contracts_deployed"),
    onchainActiveContracts: countItems("onchain_mainnet_active_contracts"),
    onchainMonthlyContractTx: sumAcrossAccounts("onchain_monthly_contract_transactions"),
    baseTotalContractTx: sumAcrossAccounts("base_total_contract_transactions"),
    baseMainnetContractsDeployed: countItems("base_mainnet_contracts_deployed"),
    baseActiveContracts: countItems("base_mainnet_active_contracts"),
    talentBuilderRewardsUsd: parseNum("talent_builder_rewards_total_usd"),
    farcasterFollowers: parseNum("farcaster_followers"),
    farcasterCasts: parseNum("farcaster_casts"),
    twitterFollowers: null,
    ensOwnership: hasBooleanCred("ens_ownership"),
    linkedinVerified: hasBooleanCred("linkedin_verification"),
    onchainWalletBalance: sumAcrossAccounts("onchain_wallet_balance"),
    onchainTotalTransactions: sumAcrossAccounts("onchain_total_transactions"),
    builderScore: scoreResult?.points ?? null,
    builderScoreRank: scoreResult?.rankPosition ?? null,
    // Bonus / project signals — piggybacked from the same data_points response
    talentBonusCredentials,
    talentProjectCount,
    talentRecentProjectDays,
  };

  console.log(`[Talent] Credentials for ${talentId}: ghContribs=${result.githubTotalContributions}, ghStars=${result.githubStars}, fcFollowers=${result.farcasterFollowers}, onchainTx=${result.onchainTotalContractTx}, contracts=${result.onchainMainnetContractsDeployed}, rewards=$${result.talentBuilderRewardsUsd}, score=${result.builderScore}`);
  Object.assign(result, {
    _source: "talent", _sourceDataPoints: allDataPoints,
    _sourceClocks: Object.fromEntries(Object.keys(result).map(key => {
      const slug = key.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);
      const dates = allDataPoints.filter(dp => dp.credentialSlug === slug)
        .map(dp => dp.recalculatedAt).filter((s): s is string => !!s && Number.isFinite(Date.parse(s)));
      return [key, dates.length ? dates.sort((a, b) => Date.parse(a) - Date.parse(b))[0] : null];
    })),
  });
  return result;
}

export async function getBuilderCredentialsWithTwitter(talentId: string, twitterHandle: string | null, previousTwitterFollowers?: number | null): Promise<BuilderCredentials> {
  const creds = await getBuilderCredentials(talentId);
  if (twitterHandle) {
    try {
      const twUser = await getUserByUsername(twitterHandle);
      if (twUser) {
        creds.twitterFollowers = twUser.followersCount;
        Object.assign(creds, { _twitterFetchedAt: new Date().toISOString() });
      } else if (previousTwitterFollowers != null) {
        creds.twitterFollowers = previousTwitterFollowers;
      }
    } catch (twErr) {
      console.log(`[Talent] Twitter follower fetch failed for ${twitterHandle}: ${twErr instanceof Error ? twErr.message : String(twErr)}`);
      if (previousTwitterFollowers != null) {
        creds.twitterFollowers = previousTwitterFollowers;
      }
    }
  }
  return creds;
}

export async function getScorersMetadata(): Promise<{ slug: string; name: string; description: string; finalized: boolean }[]> {
  try {
    const apiKey = getApiKey();
    const res = await talentFetch(`${TALENT_API_BASE}/scorers_meta`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.scorers || []).map((s: any) => ({
      slug: s.slug || "",
      name: s.name || "",
      description: s.description || "",
      finalized: !!s.finalized_at,
    }));
  } catch {
    return [];
  }
}

function extractTwitterHandle(socials: TalentSocial[]): string | undefined {
  const twitter = socials.find(
    (s) => s.source === "twitter" || s.source === "x" || s.source === "twitter_account"
  );
  if (!twitter) return undefined;
  if (twitter.name) return twitter.name.replace(/^@/, "");
  if (twitter.profileUrl) {
    const match = twitter.profileUrl.match(/(?:twitter\.com|x\.com)\/([^/?]+)/);
    if (match) return match[1];
  }
  return undefined;
}

function extractGithubHandle(socials: TalentSocial[]): string | undefined {
  const github = socials.find(
    (s) => s.source === "github" || s.source === "github_account"
  );
  if (!github) return undefined;
  if (github.name) return github.name.replace(/^@/, "");
  if (github.profileUrl) {
    const match = github.profileUrl.match(/github\.com\/([^/?]+)/);
    if (match) return match[1];
  }
  return undefined;
}

async function batchWithConcurrency<T, R>(
  items: T[],
  fn: (item: T, index: number) => Promise<R>,
  concurrency: number
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map((item, batchIdx) => fn(item, i + batchIdx)));
    results.push(...batchResults);
  }
  return results;
}

export async function discoverTopBuilders(
  options: DiscoverOptions = {},
  onProgress?: (current: number, total: number) => void
): Promise<TalentProfile[]> {
  const { count = 50, minScore, maxScore, tags } = options;

  const cacheKey = JSON.stringify(options);
  if (discoverCache && discoverCache.key === cacheKey && Date.now() - discoverCache.timestamp < DISCOVER_CACHE_TTL) {
    console.log(`[Talent] Returning cached discover results (${discoverCache.data.length} profiles)`);
    return discoverCache.data;
  }

  console.log(`[Talent] Discovering top ${count} builders...`);

  const discoverTags = (tags && tags.length > 0) ? tags : BUILDER_TAGS;

  const perPage = 25;
  const seenIds = new Set<string>();
  const allProfiles: TalentProfile[] = [];
  let discoverSkipped = 0;

  for (const tag of discoverTags) {
    if (allProfiles.length >= count) break;

    const maxPagesPerTag = Math.ceil(count / 25) + 2;
    for (let page = 1; page <= maxPagesPerTag; page++) {
      const query: Record<string, any> = { tags: [tag] };
      const result = await searchProfiles(query, page, perPage, { score: { order: "desc" } });
      if (result.profiles.length === 0) break;

      for (const profile of result.profiles) {
        if (seenIds.has(profile.id)) continue;
        seenIds.add(profile.id);

        const hasName = !!(profile.displayName || profile.name);
        if (hasName) {
          allProfiles.push(profile);
        } else {
          discoverSkipped++;
        }
      }

      console.log(`[Talent] Discover [${tag}]: page ${page}, kept ${allProfiles.length} (skipped ${discoverSkipped} unnamed)`);
      if (allProfiles.length >= count) break;
      if (result.profiles.length < perPage) break;
    }
  }

  allProfiles.sort((a, b) => (a.rankPosition ?? Infinity) - (b.rankPosition ?? Infinity));
  const profiles = allProfiles.slice(0, count);
  console.log(`[Talent] Fetching socials for ${profiles.length} profiles...`);

  const enriched = await batchWithConcurrency(
    profiles,
    async (profile, index) => {
      const lookupId = profile.id || profile.mainWallet;
      if (!lookupId) return { ...profile, twitterHandle: undefined, githubHandle: undefined };
      const socials = await getSocials(lookupId);
      const twitterHandle = extractTwitterHandle(socials);
      const githubHandle = extractGithubHandle(socials);
      if (onProgress) onProgress(index + 1, profiles.length);
      return { ...profile, twitterHandle, githubHandle };
    },
    5
  );

  const result = enriched;

  try {
    const existingBuilders = new Map<string, boolean>();
    for (const p of result) {
      const existing = await storage.getBuilderByTalentId(p.id);
      if (existing) existingBuilders.set(p.id, existing.humanCheckmark);
    }

    const builderData: InsertBuilder[] = result.map(p => ({
      talentId: p.id,
      displayName: p.displayName || p.name || "Unknown",
      name: p.name || null,
      bio: p.bio || null,
      imageUrl: p.imageUrl || null,
      mainWallet: p.mainWallet || null,
      humanCheckmark: existingBuilders.get(p.id) ?? false,
      tags: p.tags || [],
      mainRole: p.mainRole || null,
      rankPosition: p.rankPosition ?? null,
      score: p.score ?? null,
      twitterHandle: p.twitterHandle || null,
      githubHandle: p.githubHandle || null,
    }));
    const stats = await storage.upsertBuilders(builderData);
    console.log(`[Talent] Persisted builders to DB: ${stats.created} created, ${stats.updated} updated`);

    console.log(`[Talent] Fetching credentials + human verification for ${result.length} profiles...`);
    await batchWithConcurrency(
      result,
      async (profile) => {
        const builder = await storage.getBuilderByTalentId(profile.id);
        if (!builder) return;

        try {
          const prevTwFollowers = (builder.credentials as Record<string, unknown> | null)?.twitterFollowers as number | null | undefined;
          const twHandle = builder.builderCode ? builder.twitterHandle : null;
          const creds = await getBuilderCredentialsWithTwitter(profile.id, twHandle, prevTwFollowers ?? null);
          await storage.updateBuilderCredentials(builder.id, creds);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          console.log(`[Talent] Credential fetch failed for ${profile.displayName}: ${msg}`);
        }

        try {
          const hv = await checkHumanVerification(profile.id);
          await storage.patchBuilderCredentials(builder.id, { humanVerificationMethods: hv.methods });
          await db.update(builders).set({
            humanCheckmark: hv.verified,
            updatedAt: new Date(),
          }).where(eq(builders.id, builder.id));
          if (hv.verified) {
            console.log(`[Talent] Human verification for ${profile.displayName}: ${hv.verified} (${hv.methods.join(", ")})`);
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          console.log(`[Talent] Human verification check failed for ${profile.displayName}: ${msg}`);
        }
      },
      3
    );
    console.log(`[Talent] Credentials + verification fetch complete`);

    // Wallet enrichment: fetch individual profiles for builders that came back without a wallet
    const discoverNoWallet = result.filter(p => !p.mainWallet);
    if (discoverNoWallet.length > 0) {
      console.log(`[Talent] Wallet enrichment: fetching wallets for ${discoverNoWallet.length} builders...`);
      let walletFound = 0;
      await batchWithConcurrency(
        discoverNoWallet,
        async (profile) => {
          try {
            const fresh = await getProfile(profile.id);
            if (fresh?.mainWallet) {
              const builder = await storage.getBuilderByTalentId(profile.id);
              if (builder) {
                await db.update(builders)
                  .set({ mainWallet: fresh.mainWallet, updatedAt: new Date() })
                  .where(eq(builders.id, builder.id));
                walletFound++;
              }
            }
          } catch { /* skip individual lookup failures */ }
        },
        5
      );
      console.log(`[Talent] Wallet enrichment complete: ${walletFound} wallets found`);
    }
  } catch (err: any) {
    console.error(`[Talent] Failed to persist builders: ${err.message}`);
  }

  discoverCache = { data: result, timestamp: Date.now(), key: cacheKey };
  console.log(`[Talent] Discovery complete: ${result.length} profiles, ${result.filter(p => p.twitterHandle).length} with X handles, ${result.filter(p => p.githubHandle).length} with GitHub`);

  return result;
}

const BUILDER_TAGS = ["developer", "founder", "ai", "blockchain", "defi", "data", "security", "startups", "creator"];

export async function syncBuilders(batchSize = 100): Promise<{ fetched: number; created: number; updated: number; total: number }> {
  const currentStats = await storage.getBuildersStats();
  const currentCount = currentStats.total;

  console.log(`[Talent] Syncing builders: ${currentCount} in DB, target batch: ${batchSize} new builders...`);

  const existingBuilders = await storage.getAllBuilderTalentIds();
  const existingIds = new Set(existingBuilders);
  console.log(`[Talent] ${existingIds.size} existing talent IDs in DB`);

  const seenIds = new Set<string>();
  const allProfiles: TalentProfile[] = [];
  let newProfiles = 0;
  let skipped = 0;

  for (const tag of BUILDER_TAGS) {
    if (newProfiles >= batchSize) break;

    const maxPagesPerTag = 20;
    for (let page = 1; page <= maxPagesPerTag; page++) {
      const result = await searchProfiles({ tags: [tag] }, page, 25, { score: { order: "desc" } });
      if (result.profiles.length === 0) break;

      for (const profile of result.profiles) {
        if (seenIds.has(profile.id)) continue;
        seenIds.add(profile.id);

        const hasName = !!(profile.displayName || profile.name);
        if (!hasName) {
          skipped++;
          continue;
        }

        allProfiles.push(profile);
        if (!existingIds.has(profile.id)) {
          newProfiles++;
        }
      }

      console.log(`[Talent] Sync [${tag}]: page ${page}, total ${allProfiles.length} (${newProfiles} new, skipped ${skipped} unnamed)`);

      if (newProfiles >= batchSize) break;
      if (result.profiles.length < 25) break;
    }
  }

  allProfiles.sort((a, b) => (a.rankPosition ?? Infinity) - (b.rankPosition ?? Infinity));

  if (allProfiles.length === 0) {
    console.log(`[Talent] Sync: no profiles with data found (skipped ${skipped} empty profiles)`);
    return { fetched: 0, created: 0, updated: 0, total: currentCount };
  }

  console.log(`[Talent] Sync: enriching ${allProfiles.length} profiles with socials...`);

  const enriched = await batchWithConcurrency(
    allProfiles,
    async (profile) => {
      const lookupId = profile.id || profile.mainWallet;
      if (!lookupId) return { ...profile, twitterHandle: undefined, githubHandle: undefined };
      const socials = await getSocials(lookupId);
      return {
        ...profile,
        twitterHandle: extractTwitterHandle(socials),
        githubHandle: extractGithubHandle(socials),
      };
    },
    5
  );

  const existingHumanStatus = new Map<string, boolean>();
  for (const p of enriched) {
    const existing = await storage.getBuilderByTalentId(p.id);
    if (existing) existingHumanStatus.set(p.id, existing.humanCheckmark);
  }

  const builderData: InsertBuilder[] = enriched.map(p => ({
    talentId: p.id,
    displayName: p.displayName || p.name || "Unknown",
    name: p.name || null,
    bio: p.bio || null,
    imageUrl: p.imageUrl || null,
    mainWallet: p.mainWallet || null,
    humanCheckmark: existingHumanStatus.get(p.id) ?? false,
    tags: p.tags || [],
    mainRole: p.mainRole || null,
    rankPosition: p.rankPosition ?? null,
    score: p.score ?? null,
    twitterHandle: p.twitterHandle || null,
    githubHandle: p.githubHandle || null,
  }));

  const stats = await storage.upsertBuilders(builderData);
  const newStats = await storage.getBuildersStats();

  console.log(`[Talent] Sync: fetching credentials + human verification for ${enriched.length} profiles...`);
  await batchWithConcurrency(
    enriched,
    async (profile) => {
      const builder = await storage.getBuilderByTalentId(profile.id);
      if (!builder) return;

      try {
        const prevTwFollowers = (builder.credentials as Record<string, unknown> | null)?.twitterFollowers as number | null | undefined;
        const twHandle = builder.builderCode ? builder.twitterHandle : null;
        const creds = await getBuilderCredentialsWithTwitter(profile.id, twHandle, prevTwFollowers ?? null);
        await storage.updateBuilderCredentials(builder.id, creds);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.log(`[Talent] Credential fetch failed for ${profile.displayName}: ${msg}`);
      }

      try {
        const hv = await checkHumanVerification(profile.id);
        await storage.patchBuilderCredentials(builder.id, { humanVerificationMethods: hv.methods });
        await db.update(builders).set({
          humanCheckmark: hv.verified,
          updatedAt: new Date(),
        }).where(eq(builders.id, builder.id));
        if (hv.verified) {
          console.log(`[Talent] Sync human verification for ${profile.displayName}: ${hv.verified} (${hv.methods.join(", ")})`);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.log(`[Talent] Sync human verification check failed for ${profile.displayName}: ${msg}`);
      }
    },
    3
  );

  // Wallet enrichment: fetch individual profiles for synced builders that came back without a wallet
  const syncNoWallet = enriched.filter(p => !p.mainWallet);
  if (syncNoWallet.length > 0) {
    console.log(`[Talent] Sync wallet enrichment: fetching wallets for ${syncNoWallet.length} builders...`);
    let syncWalletFound = 0;
    await batchWithConcurrency(
      syncNoWallet,
      async (profile) => {
        try {
          const fresh = await getProfile(profile.id);
          if (fresh?.mainWallet) {
            const builder = await storage.getBuilderByTalentId(profile.id);
            if (builder) {
              await db.update(builders)
                .set({ mainWallet: fresh.mainWallet, updatedAt: new Date() })
                .where(eq(builders.id, builder.id));
              syncWalletFound++;
            }
          }
        } catch { /* skip individual lookup failures */ }
      },
      5
    );
    console.log(`[Talent] Sync wallet enrichment complete: ${syncWalletFound} wallets found`);
  }

  console.log(`[Talent] Sync complete: fetched ${enriched.length}, created ${stats.created}, updated ${stats.updated}, total now ${newStats.total}`);

  return {
    fetched: enriched.length,
    created: stats.created,
    updated: stats.updated,
    total: newStats.total,
  };
}

export async function backfillBuilderWallets(
  onProgress?: (done: number, total: number) => void
): Promise<{ total: number; processed: number; found: number; notFound: number; updated: number; errors: number }> {
  if (!isConfigured()) throw new Error("TALENT_API_KEY not configured");

  // Include both null and empty-string wallets — bulk TP search sometimes stores ''
  const noWalletFilter = or(isNull(builders.mainWallet), eq(builders.mainWallet, ""));

  const rows = await db
    .select({ id: builders.id, talentId: builders.talentId })
    .from(builders)
    .where(
      and(
        noWalletFilter,
        notLike(builders.talentId, "wallet_%"),
        notLike(builders.talentId, "manual_%"),
        notLike(builders.talentId, "local_%"),
      )
    );

  const total = rows.length;
  let processed = 0;
  let found = 0;
  let notFound = 0;
  let updated = 0;
  let errors = 0;

  console.log(`[Talent] Wallet backfill: ${total} builders need wallet lookup`);

  await batchWithConcurrency(
    rows,
    async (row, index) => {
      try {
        const profile = await getProfile(row.talentId);
        if (profile?.mainWallet) {
          await db.update(builders)
            .set({ mainWallet: profile.mainWallet, walletVerified: false, updatedAt: new Date() })
            .where(eq(builders.id, row.id));
          found++;
          updated++;
        } else {
          notFound++;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        console.log(`[Talent] Wallet backfill: lookup failed for ${row.talentId}: ${msg}`);
        errors++;
      }
      processed++;
      if (onProgress) onProgress(processed, total);
    },
    5
  );

  console.log(`[Talent] Wallet backfill complete: ${total} checked, ${found} found, ${notFound} not found, ${errors} errors, ${updated} updated`);
  return { total, processed, found, notFound, updated, errors };
}

export async function getCredentialsMeta(): Promise<CredentialMeta[]> {
  try {
    const apiKey = getApiKey();
    const res = await talentFetch(`${TALENT_API_BASE}/data_issuers_meta`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const result: CredentialMeta[] = [];
    for (const issuer of data.data_issuers || []) {
      const issuerName = issuer.name || issuer.slug || "";
      for (const cred of issuer.credentials || []) {
        result.push({
          slug: cred.slug || "",
          name: cred.name || cred.slug || "",
          category: cred.category || "",
          dataIssuer: issuerName,
        });
      }
    }
    return result;
  } catch {
    return [];
  }
}

function mapProfile(p: any): TalentProfile {
  let score: number | undefined = undefined;
  let rankPosition: number | null = null;

  if (p.builder_score && typeof p.builder_score === "object") {
    score = p.builder_score.points ?? undefined;
    rankPosition = p.builder_score.rank_position ?? null;
  } else if (Array.isArray(p.scores)) {
    const bs = p.scores.find((s: any) => s.slug === "builder_score" || s.slug === "builder_score_2025");
    if (bs) {
      score = bs.points ?? undefined;
      rankPosition = bs.rank_position ?? null;
    }
  }

  if (score === undefined && p.score !== undefined) {
    score = p.score;
  }

  return {
    id: p.id || "",
    displayName: p.display_name || "",
    name: p.name || "",
    bio: p.bio || "",
    location: p.location || "",
    imageUrl: p.image_url || "",
    mainWallet: p.main_wallet_address || "",
    ens: p.ens || "",
    rankPosition: rankPosition ?? p.rank_position ?? null,
    tags: p.tags || [],
    mainRole: p.main_role || "",
    score,
  };
}

export async function lookupAndSaveBuilder(twitterHandle: string): Promise<any> {
  const cleanHandle = twitterHandle.replace(/^@/, "");
  console.log(`[Talent] Looking up builder by X handle: @${cleanHandle}`);

  const result = await searchProfiles({ identity: `twitter:${cleanHandle}` }, 1, 1);
  let profile: TalentProfile | null = result.profiles.length > 0 ? result.profiles[0] : null;

  if (!profile) {
    const altResult = await searchProfiles({ identity: `x:${cleanHandle}` }, 1, 1);
    profile = altResult.profiles.length > 0 ? altResult.profiles[0] : null;
  }

  let twitterHandleResolved: string | null = cleanHandle;
  let githubHandle: string | null = null;
  let score: number | null = null;

  if (profile) {
    const lookupId = profile.id || profile.mainWallet;
    if (lookupId) {
      const socials = await getSocials(lookupId);
      twitterHandleResolved = extractTwitterHandle(socials) || cleanHandle;
      githubHandle = extractGithubHandle(socials) || null;
    }

    const scoreData = await getScore(profile.id || profile.mainWallet);
    score = scoreData?.points ?? profile.score ?? null;
  }

  let humanVerified = false;
  let verificationMethods: string[] = [];
  if (profile?.id && !profile.id.startsWith("manual_")) {
    try {
      const hv = await checkHumanVerification(profile.id);
      humanVerified = hv.verified;
      verificationMethods = hv.methods;
      if (hv.verified) {
        console.log(`[Talent] Human verified for @${cleanHandle}: ${hv.methods.join(", ")}`);
      }
    } catch {}
  }

  const builderData: InsertBuilder = {
    talentId: profile?.id || `manual_${cleanHandle}`,
    displayName: profile?.displayName || cleanHandle,
    name: profile?.name || null,
    bio: profile?.bio || null,
    imageUrl: profile?.imageUrl || null,
    mainWallet: profile?.mainWallet || null,
    humanCheckmark: humanVerified,
    tags: profile?.tags || [],
    mainRole: profile?.mainRole || null,
    rankPosition: profile?.rankPosition ?? null,
    score: score,
    twitterHandle: twitterHandleResolved,
    githubHandle: githubHandle,
  };

  const saved = await storage.upsertBuilder(builderData);
  console.log(`[Talent] Builder saved: @${cleanHandle} (talentId: ${builderData.talentId}, github: ${githubHandle || "none"})`);

  if (profile?.id && !profile.id.startsWith("manual_")) {
    try {
      const twHandle = saved.builderCode ? twitterHandleResolved : null;
      const creds = await getBuilderCredentialsWithTwitter(profile.id, twHandle);
      await storage.updateBuilderCredentials(saved.id, creds);
      console.log(`[Talent] Credentials saved for @${cleanHandle}`);
    } catch (err: any) {
      console.log(`[Talent] Credential fetch failed for @${cleanHandle}: ${err.message}`);
    }

    await storage.patchBuilderCredentials(saved.id, { humanVerificationMethods: verificationMethods });
  }

  return saved;
}

export async function searchEvents(
  query: EventSearchQuery,
  sort?: Record<string, { order: string }>,
  page: number = 1,
  perPage: number = 25,
): Promise<EventSearchResult> {
  const emptyResult: EventSearchResult = { events: [], pagination: { current_page: page, last_page: 1, total: 0, total_for_page: 0 } };
  try {
    const apiKey = getApiKey();
    const cacheKey = JSON.stringify({ query, sort, page, perPage });
    const cached = eventCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < EVENT_CACHE_TTL) {
      return cached.data;
    }

    const params = new URLSearchParams();
    params.set("query", JSON.stringify(query));
    if (sort) params.set("sort", JSON.stringify(sort));
    params.set("page", String(page));
    params.set("per_page", String(perPage));

    const res = await talentFetch(`${TALENT_API_BASE}/search/advanced/events?${params}`, {
      headers: { "X-API-KEY": apiKey, "Accept": "application/json" },
    });

    if (!res.ok) {
      return emptyResult;
    }

    const data = await res.json();
    const result: EventSearchResult = {
      events: (data.events || []).map((e: any) => ({
        id: e.id,
        type: e.type,
        date: e.date,
        account: e.account || undefined,
        data: e.data || undefined,
      })),
      pagination: {
        current_page: data.pagination?.current_page || page,
        last_page: data.pagination?.last_page || 1,
        total: data.pagination?.total || 0,
        total_for_page: data.pagination?.total_for_page || 0,
      },
    };

    eventCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch {
    return emptyResult;
  }
}

export async function getBuilderEvents(
  profileUUID: string,
  options?: { type?: string; from?: string; to?: string; page?: number; perPage?: number },
): Promise<EventSearchResult> {
  const query: EventSearchQuery = { profileUUID };
  if (options?.type) query.type = options.type;
  if (options?.from && options?.to) {
    query.dateRange = { gte: options.from, lte: options.to };
  }
  return searchEvents(
    query,
    { id: { order: "desc" } },
    options?.page || 1,
    options?.perPage || 25,
  );
}

export async function getRecentEventsByType(
  type: string,
  dateRange?: { gte: string; lte: string },
  page: number = 1,
  perPage: number = 25,
): Promise<EventSearchResult> {
  const query: EventSearchQuery = { type };
  if (dateRange) query.dateRange = dateRange;
  return searchEvents(query, { id: { order: "desc" } }, page, perPage);
}

export function isConfigured(): boolean {
  return !!process.env.TALENT_API_KEY;
}
