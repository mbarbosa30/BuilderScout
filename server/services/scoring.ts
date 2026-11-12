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
  dimensionCoverage: BqiDimensions;
  evidenceCoverage: number;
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

function getCredNumObserved(builder: Builder, key: string): number | null {
  if (key.startsWith("github") && !githubCredentialsAllowed(builder)) return null;
  return credentialNumber(builder.credentials as Record<string, unknown> | null, key);
}

function observedTwitterMetric(builder: Builder, metric: "likes" | "engagement" | "tweetsPerWeek"): number | null {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return null;
  const fieldByMetric = {
    likes: ["twitterLikeVelocity", "twitterAvgLikes"],
    engagement: ["twitterEngagementRate"],
    tweetsPerWeek: ["twitterTweetsPerWeek"],
  } as const;
  for (const key of fieldByMetric[metric]) {
    const value = credentialNumber(creds, key);
    if (value !== null) return value;
  }
  if (metric === "engagement") {
    const likes = credentialNumber(creds, "twitterAvgLikes");
    const retweets = credentialNumber(creds, "twitterAvgRetweets");
    const impressions = credentialNumber(creds, "twitterAvgImpressions");
    if (impressions !== null && impressions > 0 && (likes !== null || retweets !== null)) {
      return ((likes ?? 0) + (retweets ?? 0)) / impressions;
    }
  }
  if (metric === "tweetsPerWeek") {
    const recentCount = credentialNumber(creds, "twitterRecentTweetCount");
    if (recentCount !== null) return recentCount / 4;
  }
  return null;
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
  const observed = (key: string) => allBuilders
    .map(builder => getCredNumObserved(builder, key))
    .filter((value): value is number => value !== null);
  const observedTwitter = (metric: "likes" | "engagement" | "tweetsPerWeek") => allBuilders
    .map(builder => observedTwitterMetric(builder, metric))
    .filter((value): value is number => value !== null);
  return {
    ghContribs: observed("githubTotalContributions"),
    ghStars: observed("githubStars"),
    ghRepos: observed("githubRepositories"),
    ghForks: observed("githubForks"),
    ghCrypto: observed("githubCryptoRepoCommits"),
    gh7dContribs: observed("github7dContributions"),
    ghBaseEco: observed("githubBaseEcoCommits"),
    ghFollowers: observed("githubFollowers"),
    fcFollowers: observed("farcasterFollowers"),
    fcCasts: observed("farcasterCasts"),
    twFollowers: observed("twitterFollowers"),
    twLikeVelocity: observedTwitter("likes"),
    twEngagementRate: observedTwitter("engagement"),
    twTweetsPerWeek: observedTwitter("tweetsPerWeek"),
    gh30dContribs: observed("github30dContributions"),
    contracts: observed("onchainMainnetContractsDeployed"),
    contractTx: observed("onchainTotalContractTx"),
    activeContracts: observed("onchainActiveContracts"),
    monthlyContractTx: observed("onchainMonthlyContractTx"),
    baseContracts: observed("baseMainnetContractsDeployed"),
    baseContractTx: observed("baseTotalContractTx"),
    baseActiveContracts: observed("baseActiveContracts"),
    walletBalance: observed("onchainWalletBalance"),
    builderRewards: observed("talentBuilderRewardsUsd"),
    ghDomainScore: observed("githubDomainScore"),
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
const MIN_ARCHETYPE_DIMENSION_COVERAGE = 0.5;

type WeightedObservation = { value: number | null; weight: number };

function scoreAvailableObservations(observations: WeightedObservation[]) {
  const totalWeight = observations.reduce((sum, item) => sum + item.weight, 0);
  const available = observations.filter((item): item is { value: number; weight: number } => item.value !== null);
  const availableWeight = available.reduce((sum, item) => sum + item.weight, 0);
  return {
    score: availableWeight > 0
      ? available.reduce((sum, item) => sum + item.value * item.weight, 0) / availableWeight
      : 0,
    coverage: totalWeight > 0 ? availableWeight / totalWeight : 0,
  };
}

export function computeBqiDimensionCoverage(builder: Builder): BqiDimensions {
  const creds = builder.credentials as Record<string, unknown> | null;
  const weightedCoverage = (features: Array<{ available: boolean; weight: number }>) => {
    const total = features.reduce((sum, item) => sum + item.weight, 0);
    return total > 0
      ? features.reduce((sum, item) => sum + (item.available ? item.weight : 0), 0) / total
      : 0;
  };
  const has = (key: string) => getCredNumObserved(builder, key) !== null;
  const lastTweetAt = creds?.twitterLastTweetAt;
  const twitterRecencyAvailable = typeof lastTweetAt === "string" &&
    !!builder.twitterHandle && Number.isFinite(new Date(lastTweetAt).getTime());
  const verificationObserved = builder.humanCheckmark || Array.isArray(creds?.humanVerificationMethods);

  return {
    code: weightedCoverage([
      { available: has("githubTotalContributions"), weight: 0.20 },
      { available: has("github30dContributions"), weight: 0.20 },
      { available: has("githubStars"), weight: 0.15 },
      { available: has("githubDomainScore"), weight: 0.05 },
      { available: has("githubCryptoRepoCommits"), weight: 0.15 },
      { available: has("githubBaseEcoCommits"), weight: 0.15 },
      { available: has("githubForks"), weight: 0.05 },
      { available: has("github7dContributions"), weight: 0.05 },
    ]),
    social: weightedCoverage([
      { available: has("farcasterFollowers"), weight: 0.25 },
      { available: has("farcasterCasts"), weight: 0.15 },
      { available: has("githubFollowers"), weight: 0.10 },
      { available: has("twitterFollowers"), weight: 0.10 },
      { available: observedTwitterMetric(builder, "likes") !== null, weight: 0.15 },
      { available: observedTwitterMetric(builder, "engagement") !== null, weight: 0.10 },
      { available: observedTwitterMetric(builder, "tweetsPerWeek") !== null, weight: 0.05 },
      { available: twitterRecencyAvailable, weight: 0.10 },
    ]),
    onchain: weightedCoverage([
      { available: has("onchainMainnetContractsDeployed"), weight: 0.25 },
      { available: has("onchainTotalContractTx"), weight: 0.15 },
      { available: has("onchainActiveContracts"), weight: 0.10 },
      { available: has("onchainMonthlyContractTx"), weight: 0.10 },
      { available: has("baseMainnetContractsDeployed"), weight: 0.15 },
      { available: has("baseTotalContractTx"), weight: 0.15 },
      { available: has("baseActiveContracts"), weight: 0.10 },
    ]),
    verification: verificationObserved ? 1 : 0,
    ecosystem: weightedCoverage([
      { available: has("ensOwnership"), weight: 0.25 },
      { available: has("linkedinVerified"), weight: 0.15 },
      { available: has("talentBuilderRewardsUsd"), weight: 0.35 },
    ]),
  };
}

function observedRank(population: number[], builder: Builder, key: string): number | null {
  const value = getCredNumObserved(builder, key);
  return value === null ? null : percentileRank(population, value);
}

export function computeBqi(
  builder: Builder,
  pop: PopulationArrays,
  weights?: BqiWeights,
  cohortInfo?: { cohortPercentile: number; cohortSize: number }
): BqiResult {
  const w = weights ?? DEFAULT_BQI_WEIGHTS;

  const creds = builder.credentials as Record<string, unknown> | null;
  const methods = (creds && Array.isArray(creds.humanVerificationMethods)) ? creds.humanVerificationMethods as string[] : [];
  const rank = (population: number[], key: string) => observedRank(population, builder, key);
  const code = scoreAvailableObservations([
    { value: rank(pop.ghContribs, "githubTotalContributions"), weight: 0.20 },
    { value: rank(pop.gh30dContribs, "github30dContributions"), weight: 0.20 },
    { value: rank(pop.ghStars, "githubStars"), weight: 0.15 },
    { value: rank(pop.ghDomainScore, "githubDomainScore"), weight: 0.05 },
    { value: rank(pop.ghCrypto, "githubCryptoRepoCommits"), weight: 0.15 },
    { value: rank(pop.ghBaseEco, "githubBaseEcoCommits"), weight: 0.15 },
    { value: rank(pop.ghForks, "githubForks"), weight: 0.05 },
    { value: rank(pop.gh7dContribs, "github7dContributions"), weight: 0.05 },
  ]);
  const codeScore = code.coverage > 0 ? 0.5 + (code.score - 0.5) * code.coverage : 0;

  const twitterRecency = (() => {
    const lastTweetAt = creds?.twitterLastTweetAt;
    if (typeof lastTweetAt !== "string" || !builder.twitterHandle) return null;
    const timestamp = new Date(lastTweetAt).getTime();
    if (!Number.isFinite(timestamp)) return null;
    const daysSince = (Date.now() - timestamp) / (1000 * 60 * 60 * 24);
    if (daysSince < 7) return 1.0;
    if (daysSince < 30) return 0.7;
    if (daysSince < 90) return 0.4;
    if (daysSince < 180) return 0.2;
    return 0;
  })();
  const social = scoreAvailableObservations([
    { value: rank(pop.fcFollowers, "farcasterFollowers"), weight: 0.25 },
    { value: rank(pop.fcCasts, "farcasterCasts"), weight: 0.15 },
    { value: rank(pop.ghFollowers, "githubFollowers"), weight: 0.10 },
    { value: rank(pop.twFollowers, "twitterFollowers"), weight: 0.10 },
    { value: observedTwitterMetric(builder, "likes") === null ? null : percentileRank(pop.twLikeVelocity, observedTwitterMetric(builder, "likes")!), weight: 0.15 },
    { value: observedTwitterMetric(builder, "engagement") === null ? null : percentileRank(pop.twEngagementRate, observedTwitterMetric(builder, "engagement")!), weight: 0.10 },
    { value: observedTwitterMetric(builder, "tweetsPerWeek") === null ? null : percentileRank(pop.twTweetsPerWeek, observedTwitterMetric(builder, "tweetsPerWeek")!), weight: 0.05 },
    { value: twitterRecency, weight: 0.10 },
  ]);
  const socialScore = social.coverage > 0 ? 0.5 + (social.score - 0.5) * social.coverage : 0;

  const onchain = scoreAvailableObservations([
    { value: rank(pop.contracts, "onchainMainnetContractsDeployed"), weight: 0.25 },
    { value: rank(pop.contractTx, "onchainTotalContractTx"), weight: 0.15 },
    { value: rank(pop.activeContracts, "onchainActiveContracts"), weight: 0.10 },
    { value: rank(pop.monthlyContractTx, "onchainMonthlyContractTx"), weight: 0.10 },
    { value: rank(pop.baseContracts, "baseMainnetContractsDeployed"), weight: 0.15 },
    { value: rank(pop.baseContractTx, "baseTotalContractTx"), weight: 0.15 },
    { value: rank(pop.baseActiveContracts, "baseActiveContracts"), weight: 0.10 },
  ]);
  const onchainScore = onchain.coverage > 0 ? 0.5 + (onchain.score - 0.5) * onchain.coverage : 0;

  const verificationObserved = builder.humanCheckmark || Array.isArray(creds?.humanVerificationMethods);
  const verifyScore = verificationObserved
    ? (builder.humanCheckmark ? 0.4 : 0) +
      (methods.includes("coinbase_verified_account") ? 0.3 : 0) +
      (methods.includes("world_id_human") ? 0.3 : 0)
    : null;
  const verification = scoreAvailableObservations([
    { value: verifyScore, weight: 1 },
  ]);
  const verificationScore = verification.coverage > 0
    ? 0.5 + (verification.score - 0.5) * verification.coverage
    : 0;

  const ensValue = getCredNumObserved(builder, "ensOwnership");
  const linkedinValue = getCredNumObserved(builder, "linkedinVerified");
  const rewardsValue = getCredNumObserved(builder, "talentBuilderRewardsUsd");
  const ecosystem = scoreAvailableObservations([
    { value: ensValue === null ? null : Number(ensValue > 0), weight: 0.25 },
    { value: linkedinValue === null ? null : Number(linkedinValue > 0), weight: 0.15 },
    { value: rewardsValue === null ? null : percentileRank(pop.builderRewards, rewardsValue), weight: 0.35 },
  ]);
  const ecosystemScore = ecosystem.coverage > 0 ? 0.5 + (ecosystem.score - 0.5) * ecosystem.coverage : 0;

  const dimScores: Record<keyof BqiDimensions, number> = {
    code: codeScore,
    social: socialScore,
    onchain: onchainScore,
    verification: verificationScore,
    ecosystem: ecosystemScore,
  };
  const dimensionCoverage: BqiDimensions = {
    code: code.coverage,
    social: social.coverage,
    onchain: onchain.coverage,
    verification: verification.coverage,
    ecosystem: ecosystem.coverage,
  };

  // Classify only from dimensions with observations. Missing source families do
  // not count as weak dimensions or silently force a generalist label.
  const observedArchetypeScores = ARCHETYPE_PRIORITY
    .filter(entry => dimensionCoverage[entry.key] >= MIN_ARCHETYPE_DIMENSION_COVERAGE)
    .map(entry => ({ ...entry, score: dimScores[entry.key] }));
  const maxDim = Math.max(0, ...observedArchetypeScores.map(entry => entry.score));
  const aboveThreshold = observedArchetypeScores.filter(entry => entry.score >= 0.4).length;
  const aboveMinimal = observedArchetypeScores.filter(entry => entry.score > 0.15).length;

  let archetype = "Emerging";
  if (aboveThreshold >= 3) {
    archetype = "Full Stack";
  } else if (maxDim >= 0.25 || aboveMinimal >= 2) {
    archetype = observedArchetypeScores.find(entry => entry.score === maxDim)?.label ?? "Emerging";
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
  let boostedCodeScore = code.coverage > 0 ? codeScore : 0;
  if (archetype === "Open Source Maintainer") boostedCodeScore = Math.min(1, codeScore + 0.03);
  else if (archetype === "Consistent Shipper") boostedCodeScore = Math.min(1, codeScore + 0.02);

  const allDimensions: Array<{ key: keyof BqiDimensions; score: number }> = [
    { key: "code", score: boostedCodeScore },
    { key: "social", score: socialScore },
    { key: "onchain", score: onchainScore },
    { key: "verification", score: verificationScore },
    { key: "ecosystem", score: ecosystemScore },
  ];
  const activeDimensions = allDimensions.filter(dimension => dimensionCoverage[dimension.key] > 0);
  const activeWeight = activeDimensions.reduce((sum, dimension) => sum + w[dimension.key], 0);
  const rawBqi = activeWeight > 0
    ? Math.max(0, Math.min(
      Math.round(activeDimensions.reduce((sum, dimension) => sum + dimension.score * w[dimension.key], 0) / activeWeight * 100),
      100,
    ))
    : 0;
  const totalConfiguredWeight = Object.values(w).reduce((sum, value) => sum + value, 0);
  const evidenceCoverage = totalConfiguredWeight > 0
    ? Object.entries(dimensionCoverage).reduce((sum, [key, coverage]) => sum + coverage * w[key as keyof BqiDimensions], 0) / totalConfiguredWeight
    : 0;

  // Blend global percentile (70%) with cohort percentile (30%) when the cohort is
  // meaningful. cohortPercentile is a 0-1 fraction; -1 is the sentinel for "no usable
  // cohort" (missing discoveredAt or fewer than 2 peers) — fall back to global only.
  const hasValidCohort = cohortInfo && cohortInfo.cohortPercentile >= 0 && evidenceCoverage > 0;
  const bqi = hasValidCohort
    ? Math.min(100, Math.round(rawBqi * 0.70 + cohortInfo!.cohortPercentile * 100 * 0.30))
    : rawBqi;

  const dimensions: BqiDimensions = {
    code: boostedCodeScore,
    social: socialScore,
    onchain: onchainScore,
    verification: verificationScore,
    ecosystem: ecosystemScore,
  };

  // Domain tag: read from credentials (Serial Launcher override written during traction refresh)
  const domain = githubCredentialsAllowed(builder) ? (creds?.githubDomainTag as string | null) ?? null : null;

  return {
    bqi,
    archetype,
    domain,
    dimensions,
    dimensionCoverage,
    evidenceCoverage,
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
