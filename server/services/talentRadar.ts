import type { Builder, BuilderSnapshot } from "@shared/schema";
import { percentileRank } from "./scoring";
import { credentialNumber, snapshotNumber } from "@shared/source-features";

export interface TalentRadarAssessment {
  builderId: number;
  builderName: string;
  twitterHandle: string | null;
  radarScore: number;
  trajectoryPotentialScore?: number | null;
  trajectoryPotentialModelVersion?: string | null;
  trajectoryPotentialStatus?: "available" | "no_active_model" | "insufficient_signal_coverage";
  trajectoryPotentialSourceFamilyCoverage?: number;
  highPotential: boolean;
  topFactors: string[];
  components: {
    currentStrength: number;
    trajectoryMomentum: number;
    earlySignalScore: number;
    consistencyScore: number;
    trajectoryPotential?: number;
  } | null;
  daysSinceFirstSeen: number | null;
  snapshotCount: number | null;
}

const METRIC_KEYS = [
  "githubTotalContributions",
  "githubStars",
  "githubRepositories",
  "githubCryptoRepoCommits",
  "farcasterFollowers",
  "twitterFollowers",
  "onchainMainnetContractsDeployed",
  "onchainTotalContractTx",
  "onchainActiveContracts",
  "githubDomainScore",
] as const;

const METRIC_WEIGHTS: Record<string, number> = {
  githubTotalContributions: 0.18,
  githubStars: 0.06,
  githubRepositories: 0.07,
  githubCryptoRepoCommits: 0.13,
  farcasterFollowers: 0.08,
  twitterFollowers: 0.09,
  onchainMainnetContractsDeployed: 0.15,
  onchainTotalContractTx: 0.10,
  onchainActiveContracts: 0.10,
  githubDomainScore: 0.06,
};

const METRIC_LABELS: Record<string, string> = {
  githubTotalContributions: "GitHub contributions",
  githubStars: "GitHub stars",
  githubRepositories: "GitHub repositories",
  githubCryptoRepoCommits: "crypto repo commits",
  farcasterFollowers: "Farcaster followers",
  twitterFollowers: "X followers",
  onchainMainnetContractsDeployed: "mainnet contracts deployed",
  onchainTotalContractTx: "contract transactions",
  onchainActiveContracts: "active contracts",
  githubDomainScore: "domain expertise score",
};

const SUCCESSFUL_BUILDER_BASELINES_DAY7: Record<string, number> = {
  githubTotalContributions: 50,
  githubStars: 5,
  githubRepositories: 3,
  githubCryptoRepoCommits: 10,
  farcasterFollowers: 20,
  twitterFollowers: 50,
  onchainMainnetContractsDeployed: 1,
  onchainTotalContractTx: 5,
  onchainActiveContracts: 1,
  githubDomainScore: 20,
};

const SUCCESSFUL_BUILDER_BASELINES_DAY30: Record<string, number> = {
  githubTotalContributions: 200,
  githubStars: 15,
  githubRepositories: 8,
  githubCryptoRepoCommits: 40,
  farcasterFollowers: 100,
  twitterFollowers: 200,
  onchainMainnetContractsDeployed: 3,
  onchainTotalContractTx: 20,
  onchainActiveContracts: 2,
  githubDomainScore: 40,
};

const HIGH_POTENTIAL_THRESHOLD = 65;

const DECAY_K = Math.LN2 / 30; // half-life = 30 days → 60d=50%, 90d=25%

export interface RadarWeights {
  currentStrength: number;
  trajectoryMomentum: number;
  earlySignalScore: number;
  consistencyScore: number;
}

type MetricDistributions = Record<string, number[]>;

export const DEFAULT_RADAR_WEIGHTS: RadarWeights = {
  currentStrength: 30,
  trajectoryMomentum: 30,
  earlySignalScore: 25,
  consistencyScore: 15,
};

function getCredNum(creds: Record<string, unknown> | null, key: string): number {
  return credentialNumber(creds, key) ?? 0;
}


interface MetricTimeSeries {
  key: string;
  values: { timestamp: number; value: number }[];
}

const SNAPSHOT_COLUMN_MAP: Record<string, keyof BuilderSnapshot> = {
  githubTotalContributions: "githubContributions",
  githubStars: "githubStars",
  githubRepositories: "githubRepos",
  githubCryptoRepoCommits: "githubCryptoCommits",
  farcasterFollowers: "farcasterFollowers",
  twitterFollowers: "twitterFollowers",
  onchainMainnetContractsDeployed: "onchainContractsDeployed",
  onchainTotalContractTx: "onchainContractTx",
  onchainActiveContracts: "onchainActiveContracts",
};

function getSnapshotMetric(snapshot: BuilderSnapshot, metricKey: string): number {
  const col = SNAPSHOT_COLUMN_MAP[metricKey];
  if (!col) return 0;
  return snapshotNumber(snapshot as unknown as Record<string, unknown>, col) ?? 0;
}

function buildTimeSeries(
  snapshots: BuilderSnapshot[],
  currentBuilder: Builder
): MetricTimeSeries[] {
  return METRIC_KEYS.map(key => {
    const values = snapshots.map(s => ({
      timestamp: new Date(s.snapshotAt).getTime(),
      value: getSnapshotMetric(s, key),
    }));
    values.push({
      timestamp: Date.now(),
      value: getCredNum(currentBuilder.credentials as Record<string, unknown> | null, key),
    });
    values.sort((a, b) => a.timestamp - b.timestamp);
    return { key, values };
  });
}

function computeVelocity(series: { timestamp: number; value: number }[]): number {
  if (series.length < 2) return 0;
  const first = series[0];
  const last = series[series.length - 1];
  const timeDiffDays = (last.timestamp - first.timestamp) / (1000 * 60 * 60 * 24);
  if (timeDiffDays < 0.5) return 0;
  return (last.value - first.value) / timeDiffDays;
}

function computeAcceleration(series: { timestamp: number; value: number }[]): number {
  if (series.length < 3) return 0;
  const mid = Math.floor(series.length / 2);
  const firstHalf = series.slice(0, mid + 1);
  const secondHalf = series.slice(mid);
  const v1 = computeVelocity(firstHalf);
  const v2 = computeVelocity(secondHalf);
  return v2 - v1;
}

/**
 * Computes recency-decay-weighted and plain (unweighted) normalized momentum
 * for a metric time series. Each consecutive interval's normalized delta is
 * weighted by exp(-DECAY_K * daysAgo) so recent intervals count far more.
 *
 * Returns values in [-0.5, 1] — same range as normalizedVelocity in the
 * legacy computation, so trajectoryMomentum stays in [0, 1] after clamping.
 */
function computeDecayWeightedDelta(
  series: { timestamp: number; value: number }[],
  dailyBaseline: number
): { weighted: number; unweighted: number } {
  if (series.length < 2) return { weighted: 0, unweighted: 0 };
  const now = Date.now();
  let weightedSum = 0;
  let decayWeightTotal = 0;
  let unweightedSum = 0;
  let intervalCount = 0;

  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1];
    const curr = series[i];
    const dtDays = (curr.timestamp - prev.timestamp) / (1000 * 60 * 60 * 24);
    if (dtDays < 0.5) continue;
    const deltaPerDay = (curr.value - prev.value) / dtDays;
    const normalized = Math.min(1, Math.max(-0.5, deltaPerDay / dailyBaseline));
    // Flat window: intervals ending within 30 days keep full weight.
    // Beyond 30 days decay exponentially: 60d = 50%, 90d = 25% of full weight.
    const daysAgo = Math.max(0, (now - curr.timestamp) / (1000 * 60 * 60 * 24));
    const decayWeight = Math.exp(-DECAY_K * Math.max(0, daysAgo - 30));
    weightedSum += normalized * decayWeight;
    decayWeightTotal += decayWeight;
    unweightedSum += normalized;
    intervalCount++;
  }

  return {
    weighted: decayWeightTotal > 0 ? weightedSum / decayWeightTotal : 0,
    unweighted: intervalCount > 0 ? unweightedSum / intervalCount : 0,
  };
}

export function computeTalentRadar(
  builder: Builder,
  snapshots: BuilderSnapshot[],
  allBuilders: Builder[],
  config?: { highPotentialThreshold?: number; radarWeights?: RadarWeights; metricDistributions?: MetricDistributions }
): TalentRadarAssessment {
  const threshold = config?.highPotentialThreshold ?? HIGH_POTENTIAL_THRESHOLD;
  const rw = config?.radarWeights ?? DEFAULT_RADAR_WEIGHTS;
  const creds = builder.credentials as Record<string, unknown> | null;
  const daysSinceFirstSeen = Math.max(1, Math.floor(
    (Date.now() - new Date(builder.discoveredAt).getTime()) / (1000 * 60 * 60 * 24)
  ));
  const snapshotCount = snapshots.length;

  let currentStrength = 0;
  for (const key of METRIC_KEYS) {
    const val = getCredNum(creds, key);
    const values = config?.metricDistributions?.[key];
    const pctile = values
      ? percentileRankSorted(values, val)
      : percentileRank(allBuilders.map(b => getCredNum(b.credentials as Record<string, unknown> | null, key)), val);
    currentStrength += pctile * (METRIC_WEIGHTS[key] || 0);
  }
  const humanBonus = builder.humanCheckmark ? 0.1 : 0;
  const twitterBonus = builder.twitterHandle ? 0.05 : 0;
  currentStrength = Math.min(1, currentStrength + humanBonus + twitterBonus);

  let trajectoryMomentum = 0;
  let recencyFactor: string | null = null;
  const factorContributions: { factor: string; contribution: number }[] = [];

  if (snapshotCount >= 1) {
    const timeSeries = buildTimeSeries(snapshots, builder);
    let decayWeightedSum = 0;
    let plainSum = 0;
    let totalMetricWeight = 0;

    for (const ts of timeSeries) {
      const metricWeight = METRIC_WEIGHTS[ts.key] || 0;
      if (!metricWeight) continue;
      const baseline = SUCCESSFUL_BUILDER_BASELINES_DAY30[ts.key] || 1;
      const { weighted, unweighted } = computeDecayWeightedDelta(ts.values, baseline / 30);

      decayWeightedSum += weighted * metricWeight;
      plainSum += unweighted * metricWeight;
      totalMetricWeight += metricWeight;

      if (weighted > 0) {
        factorContributions.push({
          factor: `Growing ${METRIC_LABELS[ts.key] || ts.key}`,
          contribution: weighted * metricWeight,
        });
      }
    }

    const normalizedDecay = totalMetricWeight > 0 ? decayWeightedSum / totalMetricWeight : 0;
    const normalizedPlain = totalMetricWeight > 0 ? plainSum / totalMetricWeight : 0;

    trajectoryMomentum = Math.max(0, Math.min(1, normalizedDecay));

    // Surface recency as a named factor when it materially shifts the score (>15 pts on trajectory component)
    const decayPts = Math.round(normalizedDecay * 100);
    const plainPts = Math.round(normalizedPlain * 100);
    const momentumDiff = decayPts - plainPts;
    if (Math.abs(momentumDiff) > 15) {
      if (momentumDiff > 0) {
        recencyFactor = `Recent acceleration (+${momentumDiff} pts vs historical avg)`;
      } else {
        recencyFactor = `Activity declining (${momentumDiff} pts vs historical avg)`;
      }
      factorContributions.push({
        factor: recencyFactor,
        contribution: momentumDiff / 100,
      });
    }
  } else {
    trajectoryMomentum = 0;
  }

  let earlySignalScore = 0;
  const baselines = daysSinceFirstSeen <= 14
    ? SUCCESSFUL_BUILDER_BASELINES_DAY7
    : SUCCESSFUL_BUILDER_BASELINES_DAY30;

  let metSignals = 0;
  let totalSignals = 0;
  for (const key of METRIC_KEYS) {
    const val = getCredNum(creds, key);
    const baseline = baselines[key] || 1;
    totalSignals++;
    if (val >= baseline) {
      metSignals++;
      const ratio = Math.min(2, val / baseline);
      factorContributions.push({
        factor: `${METRIC_LABELS[key] || key}: ${val} (${(ratio * 100).toFixed(0)}% of Day ${daysSinceFirstSeen <= 14 ? 7 : 30} target)`,
        contribution: ratio * (METRIC_WEIGHTS[key] || 0),
      });
    }
  }
  earlySignalScore = totalSignals > 0 ? metSignals / totalSignals : 0;

  let consistencyScore = 0.25;
  if (snapshotCount >= 2) {
    const sortedSnapshots = [...snapshots].sort(
      (a, b) => new Date(a.snapshotAt).getTime() - new Date(b.snapshotAt).getTime()
    );

    let intervalsWithChange = 0;
    let totalIntervals = 0;

    for (let i = 1; i < sortedSnapshots.length; i++) {
      totalIntervals++;
      const prev = sortedSnapshots[i - 1];
      const curr = sortedSnapshots[i];
      const hasChange = METRIC_KEYS.some(key => {
        const prevVal = getSnapshotMetric(prev, key);
        const currVal = getSnapshotMetric(curr, key);
        return currVal !== prevVal;
      });
      if (hasChange) intervalsWithChange++;
    }

    const currentVsPrev = METRIC_KEYS.some(key => {
      const lastSnapVal = getSnapshotMetric(sortedSnapshots[sortedSnapshots.length - 1], key);
      const currentVal = getCredNum(creds, key);
      return currentVal !== lastSnapVal;
    });
    totalIntervals++;
    if (currentVsPrev) intervalsWithChange++;

    consistencyScore = totalIntervals > 0 ? intervalsWithChange / totalIntervals : 0.25;

    const hasGrowth = METRIC_KEYS.some(key => {
      const first = getSnapshotMetric(sortedSnapshots[0], key);
      const last = getCredNum(creds, key);
      return last > first;
    });
    if (hasGrowth) {
      consistencyScore = Math.min(1, consistencyScore + 0.1);
      factorContributions.push({ factor: "Consistent activity growth", contribution: 0.1 });
    }
  }

  const radarScore = Math.min(100, Math.max(0, Math.round(
    (currentStrength * rw.currentStrength + trajectoryMomentum * rw.trajectoryMomentum + earlySignalScore * rw.earlySignalScore + consistencyScore * rw.consistencyScore) * 100 / 100
  )));

  if (builder.humanCheckmark) {
    factorContributions.push({ factor: "Human verified", contribution: 0.1 });
  }
  if (builder.twitterHandle) {
    factorContributions.push({ factor: "Has Twitter presence", contribution: 0.05 });
  }
  if (daysSinceFirstSeen <= 7 && currentStrength > 0.4) {
    factorContributions.push({ factor: "Strong start in first 7 days", contribution: 0.15 });
  }

  factorContributions.sort((a, b) => b.contribution - a.contribution);
  const topFactors = factorContributions.slice(0, 5).map(f => f.factor);
  // Force-include the recency factor regardless of contribution sort order so
  // "Recent acceleration" / "Activity declining" always appears when recency
  // materially shifts the trajectory score.
  if (recencyFactor && !topFactors.includes(recencyFactor)) {
    topFactors.unshift(recencyFactor);
    topFactors.splice(5);
  }

  return {
    builderId: builder.id,
    builderName: builder.displayName,
    twitterHandle: builder.twitterHandle,
    radarScore,
    highPotential: radarScore >= threshold,
    topFactors,
    components: {
      currentStrength: Math.round(currentStrength * 100),
      trajectoryMomentum: Math.round(trajectoryMomentum * 100),
      earlySignalScore: Math.round(earlySignalScore * 100),
      consistencyScore: Math.round(consistencyScore * 100),
    },
    daysSinceFirstSeen,
    snapshotCount,
  };
}

export function computeTalentRadarBatch(
  builders: Builder[],
  allSnapshots: BuilderSnapshot[],
  config?: { highPotentialThreshold?: number; radarWeights?: RadarWeights; universe?: Builder[] }
): TalentRadarAssessment[] {
  const snapshotsByBuilder = new Map<number, BuilderSnapshot[]>();
  for (const snap of allSnapshots) {
    const existing = snapshotsByBuilder.get(snap.builderId) || [];
    existing.push(snap);
    snapshotsByBuilder.set(snap.builderId, existing);
  }

  const universe = config?.universe ?? builders;
  const metricDistributions: MetricDistributions = {};
  for (const key of METRIC_KEYS) {
    metricDistributions[key] = universe
      .map(builder => getCredNum(builder.credentials as Record<string, unknown> | null, key))
      .sort((a, b) => a - b);
  }
  return builders.map(builder => {
    const builderSnapshots = snapshotsByBuilder.get(builder.id) || [];
    return computeTalentRadar(builder, builderSnapshots, universe, { ...config, metricDistributions });
  });
}

function percentileRankSorted(sortedValues: number[], value: number): number {
  if (sortedValues.length === 0 || value <= 0) return 0;
  let low = 0;
  let high = sortedValues.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (sortedValues[mid] < value) low = mid + 1;
    else high = mid;
  }
  const below = low;
  high = sortedValues.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (sortedValues[mid] <= value) low = mid + 1;
    else high = mid;
  }
  return (below + 0.5 * (low - below)) / sortedValues.length;
}
