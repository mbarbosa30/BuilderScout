import type { Builder } from "@shared/schema";
import { githubCredentialsAllowed, githubSignalsAllowed } from "@shared/account-policy";
import { credentialNumber } from "@shared/source-features";

export interface BqiDimensions {
  code: number;
  social: number;
  onchain: number;
  verification: number;
  ecosystem: number;
}

export interface BqiResult {
  bqi: number;
  archetype: string;
  domain: string | null;
  dimensions: BqiDimensions;
  cohortSize?: number;
  cohortPercentile?: number;
}

export interface PopulationArrays {
  ghContribs: number[];
  ghStars: number[];
  ghRepos: number[];
  ghForks: number[];
  ghCrypto: number[];
  gh7dContribs: number[];
  ghBaseEco: number[];
  ghFollowers: number[];
  fcFollowers: number[];
  fcCasts: number[];
  twFollowers: number[];
  twLikeVelocity: number[];
  twEngagementRate: number[];
  twTweetsPerWeek: number[];
  gh30dContribs: number[];
  contracts: number[];
  contractTx: number[];
  activeContracts: number[];
  monthlyContractTx: number[];
  baseContracts: number[];
  baseContractTx: number[];
  baseActiveContracts: number[];
  walletBalance: number[];
  builderRewards: number[];
  ghDomainScore: number[];
}

export function getCredNumZero(builder: Builder, key: string): number {
  if (key.startsWith("github") && !githubCredentialsAllowed(builder)) return 0;
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return 0;
  return credentialNumber(creds, key) ?? 0;
}

/**
 * Twitter derived metrics — scoring.ts expects twitterLikeVelocity / twitterEngagementRate /
 * twitterTweetsPerWeek, but legacy builders (credentials written by the old traction path) only
 * have twitterAvgLikes / twitterAvgImpressions / twitterRecentTweetCount.
 *
 * These helpers check the canonical field first; if absent they compute an equivalent proxy
 * from the raw fields — zero API cost, purely derived at read-time.
 */
export function deriveTwitterLikeVelocity(builder: Builder): number {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return 0;
  if (typeof creds.twitterLikeVelocity === "number" && isFinite(creds.twitterLikeVelocity) && creds.twitterLikeVelocity > 0)
    return creds.twitterLikeVelocity;
  // Legacy: twitterAvgLikes = average likes per tweet over sampled window — same unit as likeVelocity proxy
  if (typeof creds.twitterAvgLikes === "number" && isFinite(creds.twitterAvgLikes) && creds.twitterAvgLikes > 0)
    return creds.twitterAvgLikes;
  return 0;
}

export function deriveTwitterEngagementRate(builder: Builder): number {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return 0;
  if (typeof creds.twitterEngagementRate === "number" && isFinite(creds.twitterEngagementRate) && creds.twitterEngagementRate > 0)
    return creds.twitterEngagementRate;
  // Legacy: compute (avgLikes + avgRetweets) / avgImpressions
  const avgLikes = typeof creds.twitterAvgLikes === "number" ? creds.twitterAvgLikes : 0;
  const avgRetweets = typeof creds.twitterAvgRetweets === "number" ? creds.twitterAvgRetweets : 0;
  const avgImpressions = typeof creds.twitterAvgImpressions === "number" ? creds.twitterAvgImpressions : 0;
  if (avgImpressions > 0) return (avgLikes + avgRetweets) / avgImpressions;
  return 0;
}

export function deriveTwitterTweetsPerWeek(builder: Builder): number {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return 0;
  if (typeof creds.twitterTweetsPerWeek === "number" && isFinite(creds.twitterTweetsPerWeek) && creds.twitterTweetsPerWeek > 0)
    return creds.twitterTweetsPerWeek;
  // Legacy: twitterRecentTweetCount covers ~28-day window → divide by 4 for weekly rate
  if (typeof creds.twitterRecentTweetCount === "number" && isFinite(creds.twitterRecentTweetCount) && creds.twitterRecentTweetCount > 0)
    return creds.twitterRecentTweetCount / 4;
  return 0;
}

export function percentileRank(values: number[], val: number): number {
  if (values.length === 0 || val <= 0) return 0;
  const below = values.filter(v => v < val).length;
  const equal = values.filter(v => v === val).length;
  return (below + 0.5 * equal) / values.length;
}

/**
 * Computes a builder's BQI percentile within their cohort (builders discovered
 * within ±90 days). Requires a pre-built map of raw (pre-cohort-blend) BQI
 * scores for all builders so the result is O(N) per call and the caller
 * controls the two-pass sequencing.
 */
export function computeCohortPercentile(
  builder: Builder,
  allBuilders: Builder[],
  rawBqiMap: Map<number, number>
): { cohortPercentile: number; cohortSize: number } {
  const COHORT_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
  // Builders use discoveredAt (not createdAt) as the entry timestamp.
  const myDiscoveredAt = builder.discoveredAt ? new Date(builder.discoveredAt).getTime() : null;
  if (!myDiscoveredAt) {
    // No discovery timestamp — cannot form a meaningful cohort; signal caller to skip blend.
    return { cohortPercentile: -1, cohortSize: 0 };
  }
  const cohort = allBuilders.filter(b => {
    const bAt = b.discoveredAt ? new Date(b.discoveredAt).getTime() : null;
    return bAt !== null && Math.abs(bAt - myDiscoveredAt) <= COHORT_WINDOW_MS;
  });
  // Need at least 2 peers for a meaningful percentile (self-only cohort is noise).
  if (cohort.length < 2) {
    return { cohortPercentile: -1, cohortSize: cohort.length };
  }
  const cohortBqis = cohort.map(b => rawBqiMap.get(b.id) ?? 0);
  const myRawBqi = rawBqiMap.get(builder.id) ?? 0;
  return {
    cohortPercentile: percentileRank(cohortBqis, myRawBqi),
    cohortSize: cohort.length,
  };
}

export function buildPopulationArrays(allBuilders: Builder[]): PopulationArrays {
  return {
    ghContribs: allBuilders.map(b => getCredNumZero(b, "githubTotalContributions")),
    ghStars: allBuilders.map(b => getCredNumZero(b, "githubStars")),
    ghRepos: allBuilders.map(b => getCredNumZero(b, "githubRepositories")),
    ghForks: allBuilders.map(b => getCredNumZero(b, "githubForks")),
    ghCrypto: allBuilders.map(b => getCredNumZero(b, "githubCryptoRepoCommits")),
    gh7dContribs: allBuilders.map(b => getCredNumZero(b, "github7dContributions")),
    ghBaseEco: allBuilders.map(b => getCredNumZero(b, "githubBaseEcoCommits")),
    ghFollowers: allBuilders.map(b => getCredNumZero(b, "githubFollowers")),
    fcFollowers: allBuilders.map(b => getCredNumZero(b, "farcasterFollowers")),
    fcCasts: allBuilders.map(b => getCredNumZero(b, "farcasterCasts")),
    twFollowers: allBuilders.map(b => getCredNumZero(b, "twitterFollowers")),
    twLikeVelocity: allBuilders.map(b => deriveTwitterLikeVelocity(b)),
    twEngagementRate: allBuilders.map(b => deriveTwitterEngagementRate(b)),
    twTweetsPerWeek: allBuilders.map(b => deriveTwitterTweetsPerWeek(b)),
    gh30dContribs: allBuilders.map(b => getCredNumZero(b, "github30dContributions")),
    contracts: allBuilders.map(b => getCredNumZero(b, "onchainMainnetContractsDeployed")),
    contractTx: allBuilders.map(b => getCredNumZero(b, "onchainTotalContractTx")),
    activeContracts: allBuilders.map(b => getCredNumZero(b, "onchainActiveContracts")),
    monthlyContractTx: allBuilders.map(b => getCredNumZero(b, "onchainMonthlyContractTx")),
    baseContracts: allBuilders.map(b => getCredNumZero(b, "baseMainnetContractsDeployed")),
    baseContractTx: allBuilders.map(b => getCredNumZero(b, "baseTotalContractTx")),
    baseActiveContracts: allBuilders.map(b => getCredNumZero(b, "baseActiveContracts")),
    walletBalance: allBuilders.map(b => getCredNumZero(b, "onchainWalletBalance")),
    builderRewards: allBuilders.map(b => getCredNumZero(b, "talentBuilderRewardsUsd")),
    ghDomainScore: allBuilders.map(b => getCredNumZero(b, "githubDomainScore")),
  };
}

const ARCHETYPE_PRIORITY: Array<{ key: "code" | "social" | "onchain"; label: string }> = [
  { key: "code", label: "Code-First" },
  { key: "onchain", label: "Onchain Native" },
  { key: "social", label: "Social Builder" },
];

export interface BqiWeights {
  code: number;
  social: number;
  onchain: number;
  verification: number;
  ecosystem: number;
}

export const DEFAULT_BQI_WEIGHTS: BqiWeights = {
  code: 30,
  social: 25,
  onchain: 30,
  verification: 5,
  ecosystem: 10,
};

export function computeBqi(
  builder: Builder,
  pop: PopulationArrays,
  weights?: BqiWeights,
  cohortInfo?: { cohortPercentile: number; cohortSize: number }
): BqiResult {
  const w = weights ?? DEFAULT_BQI_WEIGHTS;

  const codeScore = (
    percentileRank(pop.ghContribs, getCredNumZero(builder, "githubTotalContributions")) * 0.20 +
    percentileRank(pop.gh30dContribs, getCredNumZero(builder, "github30dContributions")) * 0.20 +
    percentileRank(pop.ghStars, getCredNumZero(builder, "githubStars")) * 0.15 +
    percentileRank(pop.ghDomainScore, getCredNumZero(builder, "githubDomainScore")) * 0.05 +
    percentileRank(pop.ghCrypto, getCredNumZero(builder, "githubCryptoRepoCommits")) * 0.15 +
    percentileRank(pop.ghBaseEco, getCredNumZero(builder, "githubBaseEcoCommits")) * 0.15 +
    percentileRank(pop.ghForks, getCredNumZero(builder, "githubForks")) * 0.05 +
    percentileRank(pop.gh7dContribs, getCredNumZero(builder, "github7dContributions")) * 0.05
  );

  // Twitter recency: reward builders who tweet actively, penalise dormant accounts
  const twitterRecency = (() => {
    const creds = builder.credentials as Record<string, unknown> | null;
    const lastTweetAt = creds?.twitterLastTweetAt as string | undefined;
    if (!lastTweetAt || !builder.twitterHandle) return 0;
    const daysSince = (Date.now() - new Date(lastTweetAt).getTime()) / (1000 * 60 * 60 * 24);
    if (daysSince < 7) return 1.0;
    if (daysSince < 30) return 0.7;
    if (daysSince < 90) return 0.4;
    if (daysSince < 180) return 0.2;
    return 0;
  })();

  const socialScore = (
    percentileRank(pop.fcFollowers, getCredNumZero(builder, "farcasterFollowers")) * 0.25 +
    percentileRank(pop.fcCasts, getCredNumZero(builder, "farcasterCasts")) * 0.15 +
    percentileRank(pop.ghFollowers, getCredNumZero(builder, "githubFollowers")) * 0.10 +
    percentileRank(pop.twFollowers, getCredNumZero(builder, "twitterFollowers")) * 0.10 +
    percentileRank(pop.twLikeVelocity, deriveTwitterLikeVelocity(builder)) * 0.15 +
    percentileRank(pop.twEngagementRate, deriveTwitterEngagementRate(builder)) * 0.10 +
    percentileRank(pop.twTweetsPerWeek, deriveTwitterTweetsPerWeek(builder)) * 0.05 +
    twitterRecency * 0.10
  );

  const onchainScore = (
    percentileRank(pop.contracts, getCredNumZero(builder, "onchainMainnetContractsDeployed")) * 0.25 +
    percentileRank(pop.contractTx, getCredNumZero(builder, "onchainTotalContractTx")) * 0.15 +
    percentileRank(pop.activeContracts, getCredNumZero(builder, "onchainActiveContracts")) * 0.10 +
    percentileRank(pop.monthlyContractTx, getCredNumZero(builder, "onchainMonthlyContractTx")) * 0.10 +
    percentileRank(pop.baseContracts, getCredNumZero(builder, "baseMainnetContractsDeployed")) * 0.15 +
    percentileRank(pop.baseContractTx, getCredNumZero(builder, "baseTotalContractTx")) * 0.15 +
    percentileRank(pop.baseActiveContracts, getCredNumZero(builder, "baseActiveContracts")) * 0.10
  );

  const creds = builder.credentials as Record<string, unknown> | null;
  const methods = (creds && Array.isArray(creds.humanVerificationMethods)) ? creds.humanVerificationMethods as string[] : [];
  const verifyScore = (
    (builder.humanCheckmark ? 0.4 : 0) +
    (methods.includes("coinbase_verified_account") ? 0.3 : 0) +
    (methods.includes("world_id_human") ? 0.3 : 0)
  );

  const ensOwned = getCredNumZero(builder, "ensOwnership") > 0 ? 1 : 0;
  const linkedinOk = getCredNumZero(builder, "linkedinVerified") > 0 ? 1 : 0;
  const rewardsRank = percentileRank(pop.builderRewards, getCredNumZero(builder, "talentBuilderRewardsUsd"));
  const SIGNAL_COVERAGE_FIELDS = [
    "githubTotalContributions", "githubStars", "githubRepositories",
    "githubCryptoRepoCommits", "githubBaseEcoCommits",
    "github30dContributions", "github7dContributions",
    "farcasterFollowers", "farcasterCasts",
    "twitterFollowers", "twitterLikeVelocity",
    "onchainMainnetContractsDeployed", "onchainTotalContractTx",
    "baseMainnetContractsDeployed", "talentBuilderRewardsUsd",
  ];
  const nonZeroCount = SIGNAL_COVERAGE_FIELDS.filter(f => getCredNumZero(builder, f) > 0).length;
  const signalCoverageScore = nonZeroCount / SIGNAL_COVERAGE_FIELDS.length;
  const ecosystemScore = (
    ensOwned * 0.25 +
    linkedinOk * 0.15 +
    rewardsRank * 0.35 +
    signalCoverageScore * 0.25
  );

  // Shape archetype classification from dimension scores (before BQI boost)
  const dimScores: Record<string, number> = { code: codeScore, social: socialScore, onchain: onchainScore };
  const maxDim = Math.max(codeScore, socialScore, onchainScore);
  const aboveThreshold = [codeScore, socialScore, onchainScore].filter(d => d >= 0.4).length;
  const aboveMinimal = [codeScore, socialScore, onchainScore].filter(d => d > 0.15).length;

  let archetype = "Emerging";
  if (aboveThreshold >= 3) {
    archetype = "Full Stack";
  } else if (maxDim >= 0.25 || aboveMinimal >= 2) {
    for (const entry of ARCHETYPE_PRIORITY) {
      if (dimScores[entry.key] === maxDim) {
        archetype = entry.label;
        break;
      }
    }
  }

  // Shape archetype overrides: check specific behavioral signals
  const tractionData = builder.traction as Record<string, unknown> | null;
  const totalForks = typeof tractionData?.totalForks === "number" ? tractionData.totalForks : 0;
  const totalContribs = getCredNumZero(builder, "githubTotalContributions");

  if (totalForks >= 50 && totalContribs > 0 && totalForks / totalContribs > 0.05) {
    archetype = "Open Source Maintainer";
  }
  // Consistent Shipper: requires last-4-snapshot github30dContributions variance —
  // unavailable in the per-builder scoring context; detection deferred to snapshot refresh.

  // Shape boosts: +3/+2 points added to code percentile (capped at 1.0); rawBqi recomputed.
  let boostedCodeScore = codeScore;
  if (archetype === "Open Source Maintainer") boostedCodeScore = Math.min(1, codeScore + 0.03);
  else if (archetype === "Consistent Shipper") boostedCodeScore = Math.min(1, codeScore + 0.02);

  const rawBqi = Math.min(Math.round(
    boostedCodeScore * w.code + socialScore * w.social + onchainScore * w.onchain + verifyScore * w.verification + ecosystemScore * w.ecosystem
  ), 100);

  // Blend global percentile (70%) with cohort percentile (30%) when the cohort is
  // meaningful. cohortPercentile is a 0-1 fraction; -1 is the sentinel for "no usable
  // cohort" (missing discoveredAt or fewer than 2 peers) — fall back to global only.
  const hasValidCohort = cohortInfo && cohortInfo.cohortPercentile >= 0;
  const bqi = hasValidCohort
    ? Math.min(100, Math.round(rawBqi * 0.70 + cohortInfo!.cohortPercentile * 100 * 0.30))
    : rawBqi;

  const dimensions: BqiDimensions = {
    code: boostedCodeScore,
    social: socialScore,
    onchain: onchainScore,
    verification: verifyScore,
    ecosystem: ecosystemScore,
  };

  // Domain tag: read from credentials (Serial Launcher override written during traction refresh)
  const domain = githubCredentialsAllowed(builder) ? (creds?.githubDomainTag as string | null) ?? null : null;

  return {
    bqi,
    archetype,
    domain,
    dimensions,
    // Expose cohort fields only when the blend was actually applied; mask the sentinel.
    cohortSize: hasValidCohort ? cohortInfo!.cohortSize : undefined,
    cohortPercentile: hasValidCohort ? cohortInfo!.cohortPercentile : undefined,
  };
}

export const PREDICTIVE_CRED_FIELDS = [
  { credField: "githubTotalContributions", credKey: "github" },
  { credField: "githubStars", credKey: "github_stars" },
  { credField: "githubRepositories", credKey: "github_repos" },
  { credField: "farcasterFollowers", credKey: "farcaster" },
  { credField: "onchainMainnetContractsDeployed", credKey: "mainnet_contracts" },
  { credField: "onchainTotalContractTx", credKey: "onchain_transactions" },
  { credField: "githubCryptoRepoCommits", credKey: "github_crypto_commits" },
  { credField: "github30dContributions", credKey: "github_30d_contributions" },
  { credField: "twitterLikeVelocity", credKey: "twitter_like_velocity" },
  { credField: "twitterEngagementRate", credKey: "twitter_engagement_rate" },
] as const;

export interface PredictivePopulation {
  fields: Array<{ credField: string; credKey: string; allVals: number[] }>;
}

export function buildPredictivePopulation(pop: PopulationArrays): PredictivePopulation {
  return {
    fields: [
      { credField: "githubTotalContributions", credKey: "github", allVals: pop.ghContribs },
      { credField: "githubStars", credKey: "github_stars", allVals: pop.ghStars },
      { credField: "githubRepositories", credKey: "github_repos", allVals: pop.ghRepos },
      { credField: "farcasterFollowers", credKey: "farcaster", allVals: pop.fcFollowers },
      { credField: "onchainMainnetContractsDeployed", credKey: "mainnet_contracts", allVals: pop.contracts },
      { credField: "onchainTotalContractTx", credKey: "onchain_transactions", allVals: pop.contractTx },
      { credField: "githubCryptoRepoCommits", credKey: "github_crypto_commits", allVals: pop.ghCrypto },
      { credField: "githubDomainScore", credKey: "github_domain_score", allVals: pop.ghDomainScore },
      { credField: "github30dContributions", credKey: "github_30d_contributions", allVals: pop.gh30dContribs },
      { credField: "twitterLikeVelocity", credKey: "twitter_like_velocity", allVals: pop.twLikeVelocity },
      { credField: "twitterEngagementRate", credKey: "twitter_engagement_rate", allVals: pop.twEngagementRate },
    ],
  };
}

export function computePredictiveScore(
  builder: Builder,
  predPop: PredictivePopulation,
  liftMap: Map<string, number>,
): number {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const pcf of predPop.fields) {
    const lift = liftMap.get(pcf.credKey) ?? 1;
    const val = getCredNumZero(builder, pcf.credField);
    const pctile = percentileRank(pcf.allVals, val);
    weightedSum += pctile * lift;
    totalWeight += lift;
  }
  const hasHuman = builder.humanCheckmark ? 1 : 0;
  const humanLift = liftMap.get("human_verified") ?? 1;
  weightedSum += hasHuman * humanLift;
  totalWeight += humanLift;

  if (totalWeight === 0) return 0;
  return Math.min(Math.round((weightedSum / totalWeight) * 100), 100);
}

export function normalizeHandle(h: string | null | undefined): string {
  return (h || "").replace(/^@/, "").toLowerCase().trim();
}

export const ARCHETYPE_COLORS: Record<string, string> = {
  "Code-First": "#3b82f6",
  "Social Builder": "#f59e0b",
  "Onchain Native": "#8b5cf6",
  "Full Stack": "#10b981",
  "Emerging": "#94a3b8",
  "Open Source Maintainer": "#14b8a6",
  "Consistent Shipper": "#84cc16",
  "AI Builder": "#8b5cf6",
  "DeFi Protocol": "#10b981",
  "NFT/GameFi": "#ec4899",
  "Infrastructure": "#0ea5e9",
  "Data/Analytics": "#f59e0b",
  "Security": "#ef4444",
  "Serial Launcher": "#f97316",
};

export const DOMAIN_COLORS: Record<string, string> = {
  "AI Builder": "#8b5cf6",
  "DeFi Protocol": "#10b981",
  "NFT/GameFi": "#ec4899",
  "Infrastructure": "#0ea5e9",
  "Data/Analytics": "#f59e0b",
  "Security": "#ef4444",
  "Serial Launcher": "#f97316",
};

export const CREDENTIAL_KEYS_FULL = [
  "twitter", "github", "human_verified", "talent_score",
  "coinbase_verified_account", "self_verification", "world_id_human",
  "farcaster", "ens", "linkedin", "onchain_balance", "onchain_transactions",
  "github_crypto_commits", "github_base_eco_commits",
  "base_contract_tx", "base_contracts_deployed", "base_active_contracts",
  "github_stars", "github_followers", "github_repos",
  "mainnet_contracts", "builder_rewards",
  "github_30d_contributions", "twitter_like_velocity", "twitter_engagement_rate",
];

export function hasCredential(builder: Builder, credKey: string): boolean {
  if (credKey === "twitter") return !!builder.twitterHandle;
  if (credKey === "github") return githubSignalsAllowed(builder);
  if (credKey === "human_verified") return builder.humanCheckmark;

  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return false;

  const hasValue = (key: string) => creds[key] != null;

  switch (credKey) {
    case "talent_score": return hasValue("builderScore");
    case "farcaster": return hasValue("farcasterFollowers") || hasValue("farcasterCasts");
    case "ens": return hasValue("ensOwnership");
    case "linkedin": return hasValue("linkedinVerified");
    case "onchain_balance": return hasValue("onchainWalletBalance");
    case "onchain_transactions": return hasValue("onchainTotalContractTx");
    case "github_crypto_commits": return hasValue("githubCryptoRepoCommits");
    case "github_base_eco_commits": return hasValue("githubBaseEcoCommits");
    case "base_contract_tx": return hasValue("baseTotalContractTx");
    case "base_contracts_deployed": return hasValue("baseMainnetContractsDeployed");
    case "base_active_contracts": return hasValue("baseActiveContracts");
    case "github_stars": return hasValue("githubStars");
    case "github_followers": return hasValue("githubFollowers");
    case "github_repos": return hasValue("githubRepositories");
    case "mainnet_contracts": return hasValue("onchainMainnetContractsDeployed");
    case "builder_rewards": return hasValue("talentBuilderRewardsUsd");
    case "github_30d_contributions": return hasValue("github30dContributions");
    case "twitter_like_velocity": return hasValue("twitterLikeVelocity") || hasValue("twitterAvgLikes");
    case "twitter_engagement_rate": return hasValue("twitterEngagementRate") || hasValue("twitterAvgImpressions");
    default: {
      const methods = creds.humanVerificationMethods;
      return Array.isArray(methods) && methods.includes(credKey);
    }
  }
}

export function computeLiftMap(
  allBuilders: Builder[],
  successHandles: Set<string>,
  credentialKeys: readonly string[] = CREDENTIAL_KEYS_FULL,
): Map<string, number> {
  const liftMap = new Map<string, number>();
  const baseRate = allBuilders.length > 0 ? successHandles.size / allBuilders.length : 0;

  for (const ck of credentialKeys) {
    let withCred = 0;
    let successWithCred = 0;
    for (const b of allBuilders) {
      if (hasCredential(b, ck)) {
        withCred++;
        if (successHandles.has(normalizeHandle(b.twitterHandle))) {
          successWithCred++;
        }
      }
    }
    const credRate = withCred > 0 ? successWithCred / withCred : 0;
    liftMap.set(ck, baseRate > 0 ? credRate / baseRate : 1);
  }

  return liftMap;
}
