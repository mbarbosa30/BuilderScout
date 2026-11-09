import type { Builder, BuilderSnapshot, ModelCalibration } from "@shared/schema";
import { builderMarketStats } from "@shared/schema";
import { db } from "../db";
import { storage } from "../storage";
import { log } from "../logger";
import {
  buildPopulationArrays,
  computeBqi,
  percentileRank,
  getCredNumZero,
  deriveTwitterLikeVelocity,
  deriveTwitterEngagementRate,
  deriveTwitterTweetsPerWeek,
  type PopulationArrays,
} from "./scoring";

const CALIBRATION_STALE_DAYS = 3;

export interface BqiCalibrationWeights {
  code: number;
  social: number;
  onchain: number;
  verification: number;
  ecosystem: number;
}

export interface RadarCalibrationWeights {
  currentStrength: number;
  trajectoryMomentum: number;
  earlySignalScore: number;
  consistencyScore: number;
}

export interface CalibrationRecord {
  calibrationId: number | null;
  bqiWeights: BqiCalibrationWeights;
  radarWeights: RadarCalibrationWeights;
  correlationMatrix: Array<{ row: string; col: string; value: number }>;
  populationSize: number;
  runAt: Date;
}

export const DEFAULT_BQI_WEIGHTS: BqiCalibrationWeights = {
  code: 30,
  social: 25,
  onchain: 30,
  verification: 5,
  ecosystem: 10,
};

export const DEFAULT_RADAR_WEIGHTS: RadarCalibrationWeights = {
  currentStrength: 30,
  trajectoryMomentum: 30,
  earlySignalScore: 25,
  consistencyScore: 15,
};

const CORR_CRED_DEFS: Array<{ label: string; credField: string }> = [
  { label: "GH Contribs", credField: "githubTotalContributions" },
  { label: "GH Stars", credField: "githubStars" },
  { label: "FC Followers", credField: "farcasterFollowers" },
  { label: "Contracts", credField: "onchainMainnetContractsDeployed" },
  { label: "Contract TX", credField: "onchainTotalContractTx" },
  { label: "GH Repos", credField: "githubRepositories" },
  { label: "Crypto Commits", credField: "githubCryptoRepoCommits" },
  { label: "Base Contracts", credField: "baseMainnetContractsDeployed" },
];

function pearson(x: number[], y: number[]): number {
  const n = x.length;
  if (n < 3) return 0;
  let sx = 0, sy = 0, sxy = 0, sx2 = 0, sy2 = 0;
  for (let i = 0; i < n; i++) {
    sx += x[i]; sy += y[i];
    sxy += x[i] * y[i];
    sx2 += x[i] * x[i];
    sy2 += y[i] * y[i];
  }
  const denom = Math.sqrt((n * sx2 - sx * sx) * (n * sy2 - sy * sy));
  if (denom === 0) return 0;
  return (n * sxy - sx * sy) / denom;
}

/**
 * Weighted Pearson correlation. Builders with more SCOUT locked count more.
 * Falls back to unweighted if all weights are equal (no SCOUT locked anywhere).
 */
function weightedPearson(x: number[], y: number[], w: number[]): number {
  const n = x.length;
  if (n < 3) return 0;
  const sw = w.reduce((s, v) => s + v, 0);
  if (sw === 0) return pearson(x, y);
  const mx = w.reduce((s, v, i) => s + v * x[i], 0) / sw;
  const my = w.reduce((s, v, i) => s + v * y[i], 0) / sw;
  let cov = 0, vx = 0, vy = 0;
  for (let i = 0; i < n; i++) {
    cov += w[i] * (x[i] - mx) * (y[i] - my);
    vx  += w[i] * (x[i] - mx) ** 2;
    vy  += w[i] * (y[i] - my) ** 2;
  }
  const denom = Math.sqrt(vx * vy);
  if (denom === 0) return 0;
  return cov / denom;
}

function normalizeWeightsTo100(raw: Record<string, number>): Record<string, number> {
  const floored = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, Math.max(0.01, v)])
  );
  const total = Object.values(floored).reduce((s, v) => s + v, 0);
  const normalized = Object.fromEntries(
    Object.entries(floored).map(([k, v]) => [k, (v / total) * 100])
  );
  return normalized;
}

/**
 * Richer outcome proxy — works well even with 0-1 snapshots.
 *
 * Old proxy was 80% snapshot-trajectory + 20% domain.  With only ~1.5 snapshots/builder
 * the trajectory component is 0 for most builders, making the whole vector flat and
 * correlations ~0 everywhere.
 *
 * New proxy blends FIVE components so the vector has real variance from day one:
 *   35% multi-platform presence  — which credential platforms are non-zero
 *   20% cross-platform depth     — meaningful values on 2+ platform types
 *   20% recent activity          — is the builder currently active?
 *   15% snapshot trajectory      — bonus when snapshot history exists
 *   10% domain expertise         — existing githubDomainScore
 */
function computeSustainedActivityProxy(
  builder: Builder,
  builderSnapshots: BuilderSnapshot[],
  pop: PopulationArrays
): number {
  const g = (f: string) => getCredNumZero(builder, f);
  const creds = builder.credentials as Record<string, unknown> | null;

  // ── Component 1: Multi-platform signal presence (0-1) ──────────────────────
  // Each boolean answers "is this platform genuinely connected?"
  const platformSignals = [
    g("githubTotalContributions") > 0,
    g("github30dContributions") > 0 || g("github7dContributions") > 0,
    g("githubCryptoRepoCommits") > 0 || g("githubBaseEcoCommits") > 0,
    g("farcasterFollowers") > 10 || g("farcasterCasts") > 0,
    g("twitterFollowers") > 50,
    g("onchainMainnetContractsDeployed") > 0 || g("baseMainnetContractsDeployed") > 0,
    g("onchainTotalContractTx") > 0 || g("baseTotalContractTx") > 0,
    g("talentBuilderRewardsUsd") > 0,
  ];
  const presenceScore = platformSignals.filter(Boolean).length / platformSignals.length;

  // ── Component 2: Cross-platform depth (0-1) ────────────────────────────────
  // Not just present — has meaningful volume on multiple platform types.
  const hasCodeDepth   = g("githubTotalContributions") >= 10 || g("githubCryptoRepoCommits") >= 5;
  const hasSocialDepth = g("farcasterFollowers") >= 50 || g("twitterFollowers") >= 200;
  const hasOnchainDepth = g("onchainMainnetContractsDeployed") >= 1 || g("baseTotalContractTx") >= 5;
  const hasEcoDepth    = g("talentBuilderRewardsUsd") > 0 || g("githubBaseEcoCommits") >= 3 ||
                         (creds?.talentBonusCredentials as number ?? 0) >= 2;
  const depthCount = [hasCodeDepth, hasSocialDepth, hasOnchainDepth, hasEcoDepth].filter(Boolean).length;
  const depthScore = Math.min(1, depthCount / 2);

  // ── Component 3: Recent activity (0-1) ─────────────────────────────────────
  // Builder is currently active, not just historically present.
  const recentSignals: boolean[] = [
    g("github30dContributions") > 0,
    g("github7dContributions") > 0,
    builder.walletVerified === true,  // claimed portal = self-selected as active
  ];
  const lastTweetAt = creds?.twitterLastTweetAt as string | undefined;
  if (lastTweetAt) {
    const daysSince = (Date.now() - new Date(lastTweetAt).getTime()) / 86400000;
    recentSignals.push(daysSince < 30);
    recentSignals.push(daysSince < 7);
  }
  // Talent Protocol project signals (populated by talent.ts piggybacked fetch)
  const talentProjectCount = (creds?.talentProjectCount as number | null) ?? 0;
  const talentRecentProjectDays = (creds?.talentRecentProjectDays as number | null) ?? null;
  if (talentProjectCount > 0) recentSignals.push(true);
  if (talentRecentProjectDays !== null && talentRecentProjectDays < 90) recentSignals.push(true);
  const recentScore = recentSignals.filter(Boolean).length / Math.max(recentSignals.length, 1);

  // ── Component 4: Snapshot trajectory (bonus when available) ───────────────
  // The original proxy — kept as a 15% component, no longer dominant.
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const recentSnaps = builderSnapshots.filter(s => new Date(s.snapshotAt).getTime() >= cutoff);
  let snapshotBonus = 0;
  if (recentSnaps.length >= 2) {
    const sorted = [...recentSnaps].sort((a, b) => new Date(a.snapshotAt).getTime() - new Date(b.snapshotAt).getTime());
    const first = sorted[0];
    const last  = sorted[sorted.length - 1];
    const snapCols: Array<keyof BuilderSnapshot> = [
      "githubContributions", "githubStars", "githubRepos", "githubCryptoCommits",
      "farcasterFollowers", "onchainContractsDeployed", "onchainContractTx",
    ];
    let growthCount = snapCols.filter(col => ((last[col] as number | null) ?? 0) > ((first[col] as number | null) ?? 0)).length;
    if (g("github30dContributions") > 0) growthCount++;
    const growthRatio = growthCount / (snapCols.length + 1);
    const snapWeight = Math.min(1, recentSnaps.length / 8);
    snapshotBonus = snapWeight * growthRatio;
  }

  // ── Component 5: Domain expertise ─────────────────────────────────────────
  const domainSignal = Math.min(1, g("githubDomainScore") / 100);

  return (
    0.35 * presenceScore +
    0.20 * depthScore +
    0.20 * recentScore +
    0.15 * snapshotBonus +
    0.10 * domainSignal
  );
}

function computeBqiDimensionScores(builder: Builder, pop: PopulationArrays): Record<string, number> {
  const g = (f: string) => getCredNumZero(builder, f);
  const p = (arr: number[], val: number) => percentileRank(arr, val);

  const codeScore = (
    p(pop.ghContribs, g("githubTotalContributions")) * 0.20 +
    p(pop.gh30dContribs, g("github30dContributions")) * 0.20 +
    p(pop.ghStars, g("githubStars")) * 0.15 +
    p(pop.ghDomainScore, g("githubDomainScore")) * 0.05 +
    p(pop.ghCrypto, g("githubCryptoRepoCommits")) * 0.15 +
    p(pop.ghBaseEco, g("githubBaseEcoCommits")) * 0.15 +
    p(pop.ghForks, g("githubForks")) * 0.05 +
    p(pop.gh7dContribs, g("github7dContributions")) * 0.05
  );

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
    p(pop.fcFollowers, g("farcasterFollowers")) * 0.25 +
    p(pop.fcCasts, g("farcasterCasts")) * 0.15 +
    p(pop.ghFollowers, g("githubFollowers")) * 0.10 +
    p(pop.twFollowers, g("twitterFollowers")) * 0.10 +
    p(pop.twLikeVelocity, deriveTwitterLikeVelocity(builder)) * 0.15 +
    p(pop.twEngagementRate, deriveTwitterEngagementRate(builder)) * 0.10 +
    p(pop.twTweetsPerWeek, deriveTwitterTweetsPerWeek(builder)) * 0.05 +
    twitterRecency * 0.10
  );

  const onchainScore = (
    p(pop.contracts, g("onchainMainnetContractsDeployed")) * 0.25 +
    p(pop.contractTx, g("onchainTotalContractTx")) * 0.15 +
    p(pop.activeContracts, g("onchainActiveContracts")) * 0.10 +
    p(pop.monthlyContractTx, g("onchainMonthlyContractTx")) * 0.10 +
    p(pop.baseContracts, g("baseMainnetContractsDeployed")) * 0.15 +
    p(pop.baseContractTx, g("baseTotalContractTx")) * 0.15 +
    p(pop.baseActiveContracts, g("baseActiveContracts")) * 0.10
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
  const nonZeroCount = SIGNAL_COVERAGE_FIELDS.filter(f => g(f) > 0).length;
  const signalCoverageScore = nonZeroCount / SIGNAL_COVERAGE_FIELDS.length;

  // Talent project richness — piggybacked from existing data_points fetch in talent.ts.
  // talentProjectCount = count of non-standard credential slugs (projects, hackathons, work exp).
  // talentRecentProjectDays = days since most recent bonus credential was recalculated.
  const talentProjectCount = (creds?.talentProjectCount as number | null) ?? 0;
  const talentRecentProjectDays = (creds?.talentRecentProjectDays as number | null) ?? null;
  const projectRichnessScore = Math.min(1, talentProjectCount / 5);
  const recentProjectBonus = (talentRecentProjectDays !== null && talentRecentProjectDays < 90) ? 0.15 : 0;

  const ecosystemScore = Math.min(1, (
    ensOwned * 0.18 +
    linkedinOk * 0.09 +
    rewardsRank * 0.24 +
    signalCoverageScore * 0.20 +
    projectRichnessScore * 0.10 +
    recentProjectBonus * 0.10 +
    (builder.walletVerified ? 0.09 : 0)
  ));

  return { code: codeScore, social: socialScore, onchain: onchainScore, verification: verifyScore, ecosystem: ecosystemScore };
}

export async function runModelCalibration(force = false): Promise<CalibrationRecord> {
  const calibration = await calibrateWeights(force);
  invalidateCalibrationCache();
  const { resumeScorePublication } = await import("./score-publication");
  // Preserve daily score recomputation even when the calibration itself is fresh.
  // Recovery ticks resume the frozen in-progress outputs instead of restaging.
  const publication = await resumeScorePublication(calibration.calibrationId ?? undefined, true);
  if (publication.busy) throw new Error(`Calibration ${calibration.calibrationId} saved; score publication is running on another instance`);
  return calibration;
}

async function calibrateWeights(force = false): Promise<CalibrationRecord> {
  log(`Model calibration: starting${force ? " (forced)" : ""}...`, "model-calibration");

  const latest = await storage.getLatestCalibration();
  if (latest && !force) {
    const ageMs = Date.now() - new Date(latest.runAt).getTime();
    if (ageMs < CALIBRATION_STALE_DAYS * 24 * 60 * 60 * 1000) {
      log(`Model calibration: skipped — last run was ${Math.round(ageMs / (1000 * 60 * 60 * 24))}d ago (threshold: ${CALIBRATION_STALE_DAYS}d)`, "model-calibration");
      return {
        calibrationId: latest.id,
        bqiWeights: latest.bqiWeights as BqiCalibrationWeights,
        radarWeights: latest.radarWeights as RadarCalibrationWeights,
        correlationMatrix: latest.correlationMatrix as Array<{ row: string; col: string; value: number }>,
        populationSize: latest.populationSize,
        runAt: new Date(latest.runAt),
      };
    }
  }

  const PAGE_SIZE = 500;
  const rawBuilders: Builder[] = [];
  let offset = 0;
  while (true) {
    const batch = await storage.getBuilders({ limit: PAGE_SIZE, offset });
    rawBuilders.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  // Only train on builders with meaningful data:
  // must have a GitHub handle (basis of most signals) and a non-zero score.
  // Builders with no credentials are pure noise and skew the correlations.
  const allBuilders = rawBuilders.filter(b => {
    if (!b.githubHandle) return false;
    if ((b.score ?? 0) <= 0) return false;
    const creds = b.credentials as Record<string, unknown> | null;
    if (!creds || Object.keys(creds).length === 0) return false;
    return true;
  });

  log(`Model calibration: training population = ${allBuilders.length} / ${rawBuilders.length} builders (filtered to GitHub + scored + credentials)`, "model-calibration");

  if (allBuilders.length < 10) {
    throw new Error(`Model calibration: insufficient training population (${allBuilders.length} builders with good data)`);
  }

  const allSnapshots = await storage.getAllBuilderSnapshots(
    new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
  );

  const snapshotsByBuilder = new Map<number, BuilderSnapshot[]>();
  for (const snap of allSnapshots) {
    const existing = snapshotsByBuilder.get(snap.builderId) || [];
    existing.push(snap);
    snapshotsByBuilder.set(snap.builderId, existing);
  }

  const pop = buildPopulationArrays(allBuilders);

  // Fetch SCOUT locked per builder — more locked = higher training weight.
  // Weight = 1 + log(1 + scoutLocked/1000) so unparticipated builders still count
  // at weight 1, and committed builders scale up smoothly without one whale dominating.
  const allMarketStats = await db.select({ builderId: builderMarketStats.builderId, totalScoutLocked: builderMarketStats.totalScoutLocked }).from(builderMarketStats);
  const scoutLockedMap = new Map(allMarketStats.map(s => [s.builderId, s.totalScoutLocked ?? 0]));
  const trainingWeights = allBuilders.map(b => {
    const locked = scoutLockedMap.get(b.id) ?? 0;
    return 1 + Math.log1p(locked / 1000);
  });

  const activityProxies = allBuilders.map(b =>
    computeSustainedActivityProxy(b, snapshotsByBuilder.get(b.id) || [], pop)
  );

  const bqiDimVectors: Record<string, number[]> = {
    code: [], social: [], onchain: [], verification: [], ecosystem: [],
  };
  for (const b of allBuilders) {
    const dims = computeBqiDimensionScores(b, pop);
    bqiDimVectors.code.push(dims.code);
    bqiDimVectors.social.push(dims.social);
    bqiDimVectors.onchain.push(dims.onchain);
    bqiDimVectors.verification.push(dims.verification);
    bqiDimVectors.ecosystem.push(dims.ecosystem);
  }

  const bqiCorrs: Record<string, number> = {};
  for (const [dim, vec] of Object.entries(bqiDimVectors)) {
    bqiCorrs[dim] = weightedPearson(vec, activityProxies, trainingWeights);
  }

  const rawBqiWeights = normalizeWeightsTo100(
    Object.fromEntries(Object.entries(bqiCorrs).map(([k, v]) => [k, Math.max(0.01, v)]))
  );

  const MIN_BQI_FLOOR = 3;
  const clampedBqiWeights = normalizeWeightsTo100(
    Object.fromEntries(Object.entries(rawBqiWeights).map(([k, v]) => [k, Math.max(MIN_BQI_FLOOR, v)]))
  );

  const bqiWeights: BqiCalibrationWeights = {
    code: Math.round(clampedBqiWeights.code * 10) / 10,
    social: Math.round(clampedBqiWeights.social * 10) / 10,
    onchain: Math.round(clampedBqiWeights.onchain * 10) / 10,
    verification: Math.round(clampedBqiWeights.verification * 10) / 10,
    ecosystem: Math.round(clampedBqiWeights.ecosystem * 10) / 10,
  };

  const radarVectors = {
    currentStrength: [] as number[],
    trajectoryMomentum: [] as number[],
    earlySignalScore: [] as number[],
    consistencyScore: [] as number[],
  };

  const METRIC_KEYS_SNAPSHOT = [
    { credField: "githubTotalContributions", snapCol: "githubContributions" as keyof BuilderSnapshot },
    { credField: "githubStars", snapCol: "githubStars" as keyof BuilderSnapshot },
    { credField: "farcasterFollowers", snapCol: "farcasterFollowers" as keyof BuilderSnapshot },
    { credField: "onchainTotalContractTx", snapCol: "onchainContractTx" as keyof BuilderSnapshot },
  ];

  const RADAR_METRIC_WEIGHTS: Record<string, number> = {
    githubTotalContributions: 0.14,
    githubStars: 0.04,
    githubRepositories: 0.04,
    githubCryptoRepoCommits: 0.10,
    farcasterFollowers: 0.06,
    twitterFollowers: 0.05,
    twitterLikeVelocity: 0.10,
    twitterEngagementRate: 0.08,
    twitterTweetsPerWeek: 0.04,
    onchainMainnetContractsDeployed: 0.12,
    onchainTotalContractTx: 0.08,
    onchainActiveContracts: 0.08,
    githubDomainScore: 0.05,
  };

  const allRadarValues: Record<string, number[]> = {};
  for (const key of Object.keys(RADAR_METRIC_WEIGHTS)) {
    // Use derived helpers for twitter fields so legacy builders (which stored twitterAvgLikes
    // instead of twitterLikeVelocity) still contribute non-zero values to the population arrays.
    if (key === "twitterLikeVelocity") {
      allRadarValues[key] = allBuilders.map(b => deriveTwitterLikeVelocity(b));
    } else if (key === "twitterEngagementRate") {
      allRadarValues[key] = allBuilders.map(b => deriveTwitterEngagementRate(b));
    } else if (key === "twitterTweetsPerWeek") {
      allRadarValues[key] = allBuilders.map(b => deriveTwitterTweetsPerWeek(b));
    } else {
      allRadarValues[key] = allBuilders.map(b => getCredNumZero(b, key));
    }
  }

  for (const b of allBuilders) {
    const getNum = (k: string): number => {
      if (k === "twitterLikeVelocity") return deriveTwitterLikeVelocity(b);
      if (k === "twitterEngagementRate") return deriveTwitterEngagementRate(b);
      if (k === "twitterTweetsPerWeek") return deriveTwitterTweetsPerWeek(b);
      return getCredNumZero(b, k);
    };

    let currentStrength = 0;
    for (const [key, weight] of Object.entries(RADAR_METRIC_WEIGHTS)) {
      currentStrength += percentileRank(allRadarValues[key], getNum(key)) * weight;
    }
    const humanBonus = b.humanCheckmark ? 0.1 : 0;
    const twitterBonus = b.twitterHandle ? 0.05 : 0;
    currentStrength = Math.min(1, currentStrength + humanBonus + twitterBonus);
    radarVectors.currentStrength.push(currentStrength);

    const snaps = snapshotsByBuilder.get(b.id) || [];
    let trajectoryMomentum = 0;
    if (snaps.length >= 2) {
      const sorted = [...snaps].sort((a, x) => new Date(a.snapshotAt).getTime() - new Date(x.snapshotAt).getTime());
      let velSum = 0;
      for (const { credField, snapCol } of METRIC_KEYS_SNAPSHOT) {
        const timeSeries = sorted.map(s => ({
          timestamp: new Date(s.snapshotAt).getTime(),
          value: (s[snapCol] as number | null) ?? 0,
        }));
        timeSeries.push({ timestamp: Date.now(), value: getNum(credField) });
        const first = timeSeries[0];
        const last = timeSeries[timeSeries.length - 1];
        const days = (last.timestamp - first.timestamp) / (1000 * 60 * 60 * 24);
        if (days > 0.5) {
          velSum += Math.min(1, Math.max(0, (last.value - first.value) / days / 10));
        }
      }
      trajectoryMomentum = Math.min(1, velSum / METRIC_KEYS_SNAPSHOT.length);
    }
    radarVectors.trajectoryMomentum.push(trajectoryMomentum);

    const earlySignalScore = Object.keys(RADAR_METRIC_WEIGHTS).filter(k => getNum(k) > 0).length / Object.keys(RADAR_METRIC_WEIGHTS).length;
    radarVectors.earlySignalScore.push(earlySignalScore);

    let consistencyScore = 0.25;
    if (snaps.length >= 2) {
      const sorted = [...snaps].sort((a, x) => new Date(a.snapshotAt).getTime() - new Date(x.snapshotAt).getTime());
      let intervals = 0, changed = 0;
      for (let i = 1; i < sorted.length; i++) {
        intervals++;
        const prev = sorted[i - 1];
        const curr = sorted[i];
        if (METRIC_KEYS_SNAPSHOT.some(({ snapCol }) => (prev[snapCol] ?? 0) !== (curr[snapCol] ?? 0))) changed++;
      }
      consistencyScore = intervals > 0 ? changed / intervals : 0.25;
    }
    radarVectors.consistencyScore.push(consistencyScore);
  }

  const radarCorrs: Record<string, number> = {};
  for (const [comp, vec] of Object.entries(radarVectors)) {
    radarCorrs[comp] = weightedPearson(vec, activityProxies, trainingWeights);
  }

  const rawRadarWeights = normalizeWeightsTo100(
    Object.fromEntries(Object.entries(radarCorrs).map(([k, v]) => [k, Math.max(0.01, v)]))
  );

  const MIN_RADAR_FLOOR = 5;
  const clampedRadarWeights = normalizeWeightsTo100(
    Object.fromEntries(Object.entries(rawRadarWeights).map(([k, v]) => [k, Math.max(MIN_RADAR_FLOOR, v)]))
  );

  const radarWeights: RadarCalibrationWeights = {
    currentStrength: Math.round(clampedRadarWeights.currentStrength * 10) / 10,
    trajectoryMomentum: Math.round(clampedRadarWeights.trajectoryMomentum * 10) / 10,
    earlySignalScore: Math.round(clampedRadarWeights.earlySignalScore * 10) / 10,
    consistencyScore: Math.round(clampedRadarWeights.consistencyScore * 10) / 10,
  };

  const corrVectors = CORR_CRED_DEFS.map(def =>
    allBuilders.map(b => getCredNumZero(b, def.credField))
  );
  const correlationMatrix: Array<{ row: string; col: string; value: number }> = [];
  for (let i = 0; i < CORR_CRED_DEFS.length; i++) {
    for (let j = 0; j < CORR_CRED_DEFS.length; j++) {
      correlationMatrix.push({
        row: CORR_CRED_DEFS[i].label,
        col: CORR_CRED_DEFS[j].label,
        value: i === j ? 1 : Math.round(pearson(corrVectors[i], corrVectors[j]) * 100) / 100,
      });
    }
  }

  const prevBqiWeights = latest ? (latest.bqiWeights as BqiCalibrationWeights) : DEFAULT_BQI_WEIGHTS;
  const largestBqiChange = Object.entries(bqiWeights).reduce((max, [k, v]) => {
    const prev = (prevBqiWeights as any)[k] ?? DEFAULT_BQI_WEIGHTS[k as keyof BqiCalibrationWeights];
    const diff = Math.abs(v - prev);
    return diff > max.diff ? { dim: k, diff } : max;
  }, { dim: "none", diff: 0 });

  const notes = [
    `Population: ${allBuilders.length} builders, ${allSnapshots.length} snapshots`,
    `BQI correlations — code:${bqiCorrs.code?.toFixed(3)}, social:${bqiCorrs.social?.toFixed(3)}, onchain:${bqiCorrs.onchain?.toFixed(3)}, verification:${bqiCorrs.verification?.toFixed(3)}, ecosystem:${bqiCorrs.ecosystem?.toFixed(3)}`,
    `Largest BQI weight change: ${largestBqiChange.dim} shifted by ${largestBqiChange.diff.toFixed(1)}pp`,
  ].join(" | ");

  const savedCalibration = await storage.createCalibrationRun({
    populationSize: allBuilders.length,
    bqiWeights,
    radarWeights,
    correlationMatrix,
    notes,
  });

  log(`Model calibration complete: population=${allBuilders.length}, bqiWeights=${JSON.stringify(bqiWeights)}, radarWeights=${JSON.stringify(radarWeights)}`, "model-calibration");

  return {
    calibrationId: savedCalibration.id,
    bqiWeights,
    radarWeights,
    correlationMatrix,
    populationSize: allBuilders.length,
    runAt: new Date(),
  };
}

let _calibrationCache: { record: CalibrationRecord; fetchedAt: number } | null = null;
const CALIBRATION_CACHE_TTL = 60 * 60 * 1000;

export async function getCalibration(): Promise<CalibrationRecord> {
  if (_calibrationCache && Date.now() - _calibrationCache.fetchedAt < CALIBRATION_CACHE_TTL) {
    return _calibrationCache.record;
  }
  const latest = await storage.getLatestCalibration();
  if (latest) {
    const record: CalibrationRecord = {
      calibrationId: latest.id,
      bqiWeights: latest.bqiWeights as BqiCalibrationWeights,
      radarWeights: latest.radarWeights as RadarCalibrationWeights,
      correlationMatrix: latest.correlationMatrix as Array<{ row: string; col: string; value: number }>,
      populationSize: latest.populationSize,
      runAt: new Date(latest.runAt),
    };
    _calibrationCache = { record, fetchedAt: Date.now() };
    return record;
  }
  return {
    calibrationId: null,
    bqiWeights: DEFAULT_BQI_WEIGHTS,
    radarWeights: DEFAULT_RADAR_WEIGHTS,
    correlationMatrix: [],
    populationSize: 0,
    runAt: new Date(0),
  };
}

export function invalidateCalibrationCache(): void {
  _calibrationCache = null;
}
