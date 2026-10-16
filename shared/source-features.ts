/** Source evidence is not a model output. Missingness is never encoded as zero. */
export const FEATURE_VERSION = "source-features/v1";
export const SOURCE_POLICIES = {
  talent: { family: "aggregator", days: 3, mode: "automatic" },
  github: { family: "code", days: 7, mode: "automatic" },
  farcaster: { family: "social", days: 3, mode: "automatic" },
  x: { family: "social", days: 7, mode: "manual" },
  base: { family: "onchain", days: 7, mode: "configured" },
  npm: { family: "adoption", days: 30, mode: "automatic" },
  hackernews: { family: "adoption", days: 30, mode: "automatic" },
  tranco: { family: "adoption", days: 30, mode: "automatic" },
  wayback: { family: "adoption", days: 30, mode: "automatic" },
} as const;
export type Source = keyof typeof SOURCE_POLICIES;
export type FetchStatus = "success" | "partial" | "not_found" | "failed" | "unavailable" | "identity_mismatch";
export type Identity = { key: string; basis: string; confidence: "linked" | "verified" | "inferred" | "unknown" };
export type Feature = {
  value: number | boolean | null;
  raw: unknown;
  status: "observed" | "missing" | "invalid" | "quarantined";
  unit: string;
  window: string;
  eventAt: string | null;
  publishedAt: string | null;
};
export type SourceAttempt = {
  source: Source;
  identity: Identity;
  status: FetchStatus;
  fetchedAt: string;
  raw: Record<string, unknown>;
  features: Record<string, Feature>;
  error?: string;
};

export function duplicatedGithub(contributions: unknown, stars: unknown, repos: unknown): boolean {
  return typeof contributions === "number" && contributions > 0 &&
    contributions === stars && contributions === repos;
}

export function credentialNumber(creds: Record<string, unknown> | null, key: string): number | null {
  if (!creds) return null;
  if ((creds._quarantinedFields as string[] | undefined)?.includes(key)) return null;
  if ((key === "githubStars" || key === "githubRepositories") &&
      duplicatedGithub(creds.githubTotalContributions, creds.githubStars, creds.githubRepositories)) return null;
  if (key === "githubTotalContributions" && Number(creds[key]) >= 2147483647 &&
      duplicatedGithub(creds.githubTotalContributions, creds.githubStars, creds.githubRepositories)) return null;
  const value = creds[key];
  if (typeof value === "boolean") return Number(value);
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export function snapshotNumber(snapshot: Record<string, unknown>, key: string): number | null {
  if ((key === "githubStars" || key === "githubRepos") &&
      duplicatedGithub(snapshot.githubContributions, snapshot.githubStars, snapshot.githubRepos)) return null;
  if (key === "githubContributions" && Number(snapshot[key]) >= 2147483647 &&
      duplicatedGithub(snapshot.githubContributions, snapshot.githubStars, snapshot.githubRepos)) return null;
  const v = snapshot[key];
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
}

export function measurement(raw: unknown, unit = "count", window = "lifetime",
  clocks?: { eventAt?: string | null; publishedAt?: string | null }): Feature {
  const value = typeof raw === "boolean" ? raw
    : typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : null;
  const validClock = (s: string | null | undefined) => s && Number.isFinite(Date.parse(s)) ? s : null;
  return {
    value, raw: raw ?? null,
    status: raw == null ? "missing" : value == null ? "invalid" : "observed",
    unit, window, eventAt: validClock(clocks?.eventAt), publishedAt: validClock(clocks?.publishedAt),
  };
}

export function credentialFeatures(creds: Record<string, unknown>, source: Source): Record<string, Feature> {
  const features: Record<string, Feature> = {};
  for (const [key, value] of Object.entries(creds)) {
    if (key.startsWith("_") || (!/^(builderScore|github|farcaster|twitter|onchain|base|direct|talent|ensOwnership|linkedinVerified)/.test(key))) continue;
    if (value !== null && typeof value !== "number" && typeof value !== "boolean") continue;
    if (source === "talent" && /^(direct|twitter)/.test(key)) continue;
    const unit = key === "onchainWalletBalance" ? "provider_unspecified_balance" :
      /Rank$/.test(key) ? "rank" : /Days$/.test(key) ? "days" : /Score$/.test(key) ? "points" :
      /Usd$/.test(key) ? "USD" : /EthBalance$/.test(key) ? "ETH" :
      /Rate|Momentum/.test(key) ? "ratio" : /Velocity/.test(key) ? "likes_per_day" :
      /PerWeek/.test(key) ? "tweets_per_week" : typeof value === "boolean" ? "boolean" : "count";
    const window = /7d/.test(key) ? "7d" : /30d|Monthly/.test(key) ? "30d" :
      /Balance|Active|Ownership|Verified/.test(key) ? "point_in_time" : "lifetime";
    features[key] = measurement(value, unit, window);
  }
  if (duplicatedGithub(creds.githubTotalContributions, creds.githubStars, creds.githubRepositories)) {
    for (const key of ["githubStars", "githubRepositories"]) {
      if (features[key]) features[key] = { ...features[key], value: null, status: "quarantined" };
    }
    if (Number(creds.githubTotalContributions) >= 2147483647 && features.githubTotalContributions) {
      features.githubTotalContributions = { ...features.githubTotalContributions, value: null, status: "quarantined" };
    }
  }
  return features;
}

/** Never copy a stale whole-object spread into another source's owned fields. */
export function ownedCredentialPatch(source: Source, input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([key, value]) => {
    if (value == null || key.startsWith("_")) return false;
    if (source === "talent") return !/^(direct|twitter|farcasterEnrichedAt|farcasterHandle|farcasterFollowerGrowthRate|farcasterEngagementRate|githubDomain|github.*TopicScore)/.test(key);
    if (source === "base") return /^direct/.test(key);
    if (source === "x") return /^twitter/.test(key);
    if (source === "farcaster") return /^farcaster/.test(key);
    if (source === "github") return /^github/.test(key);
    return false;
  }));
}

export type HistoricalEvidence = SourceAttempt & {
  id: number;
  availableAt: string;
  version: string;
};

export function fuseTrainingFeatures(rows: HistoricalEvidence[], asOf: string) {
  const cutoff = Date.parse(asOf);
  if (!Number.isFinite(cutoff)) throw new Error("Invalid asOf timestamp");
  const latest = new Map<Source, HistoricalEvidence>();
  const successes = new Map<Source, Map<string, { feature: Feature; row: HistoricalEvidence }>>();
  // Use availability, not an upstream event time or a mutable profile timestamp.
  for (const row of [...rows].sort((a, b) => Date.parse(a.fetchedAt) - Date.parse(b.fetchedAt) ||
      Date.parse(a.availableAt) - Date.parse(b.availableAt) || a.id - b.id)) {
    if (Date.parse(row.availableAt) > cutoff || Date.parse(row.fetchedAt) > cutoff) continue;
    latest.set(row.source, row);
    if (row.status === "success" || row.status === "partial") {
      const values = successes.get(row.source) ?? new Map<string, { feature: Feature; row: HistoricalEvidence }>();
      for (const [key, feature] of Object.entries(row.features)) {
        if (!values.has(key) || feature.status === "observed" || feature.status === "quarantined") {
          values.set(key, { feature, row });
        }
      }
      successes.set(row.source, values);
    }
  }
  const features: Record<string, unknown> = {};
  const families = new Set<string>();
  const blockers = new Set<string>();
  // Aggregator first; independently fetched measurements have precedence for the same semantic feature.
  const ordered = Array.from(successes.entries()).sort(([a], [b]) => Number(b === "talent") - Number(a === "talent") || a.localeCompare(b));
  for (const [source, values] of ordered) {
    const attempt = latest.get(source)!;
    let usableSource = false;
    for (const [key, { feature, row }] of Array.from(values.entries())) {
      const stale = cutoff - Date.parse(row.fetchedAt) > SOURCE_POLICIES[source].days * 86400000;
      const identityOkay = row.identity.confidence === "linked" || row.identity.confidence === "verified";
      const sameIdentity = row.identity.key === attempt.identity.key;
      const futureEvent = feature.eventAt != null && Date.parse(feature.eventAt) > cutoff;
      const futurePublication = feature.publishedAt != null && Date.parse(feature.publishedAt) > cutoff;
      const eventStale = row.source === "talent" && feature.eventAt != null &&
        cutoff - Date.parse(feature.eventAt) > SOURCE_POLICIES[row.source].days * 86400000;
      const unitsKnown = feature.unit !== "provider_unspecified_balance";
      const eligible = feature.status === "observed" && unitsKnown && !stale && !eventStale && identityOkay && sameIdentity &&
        !futureEvent && !futurePublication && attempt.status !== "identity_mismatch";
      const enriched = {
        ...feature, eligible, source: row.source, sourceObservationId: row.id, identity: row.identity,
        fetchedAt: row.fetchedAt, availableAt: row.availableAt, version: row.version, stale: stale || eventStale,
        latestFetchStatus: attempt.status,
        latestFeatureStatus: attempt.features[key]?.status ?? null,
        availabilityBasis: "first_persisted_observation",
      };
      // Invalid/missing direct evidence must not hide a valid, fresh aggregate.
      const prev = features[key] as { eligible?: boolean } | undefined;
      if (!prev?.eligible || eligible) features[key] = enriched;
      usableSource ||= eligible;
      if (feature.status === "quarantined") blockers.add("Quarantined measurements excluded");
      if (eventStale) blockers.add("Stale provider recalculations excluded");
      if (!feature.publishedAt) blockers.add("Upstream publication clock unavailable; use recorded availability only");
      if (!unitsKnown) blockers.add("Unspecified balance units excluded");
      if (stale) blockers.add("Stale evidence excluded");
      if (!identityOkay || !sameIdentity) blockers.add("Unverified or changed identity excluded");
    }
    if (usableSource && source !== "talent") families.add(SOURCE_POLICIES[source].family);
  }
  for (const [source, row] of Array.from(latest.entries())) {
    if (row.status !== "success") blockers.add(`${source}: latest fetch ${row.status}`);
    if (!successes.has(source)) blockers.add(`${source}: no usable observation`);
  }
  if (!rows.length) blockers.add("No versioned source evidence; legacy timestamps cannot be reconstructed");
  if (families.size < 2) blockers.add("Fewer than two independent measured families");
  blockers.add("Labels, cohort split, and prospective validation must be checked separately");
  return { version: FEATURE_VERSION, asOf, features, independentFamilies: Array.from(families).sort(), blockers: Array.from(blockers) };
}
