import { describe, it, expect } from "vitest";
import {
  FEATURE_VERSION, measurement, credentialFeatures, credentialNumber, snapshotNumber,
  fuseTrainingFeatures, type HistoricalEvidence, type Source,
} from "@shared/source-features";
import { getCredNumZero } from "./scoring";
import type { Builder } from "@shared/schema";

const now = "2026-10-15T12:00:00Z";
function row(source: Source, features: Record<string, ReturnType<typeof measurement>>, overrides: Partial<HistoricalEvidence> = {}): HistoricalEvidence {
  return {
    id: 1, source, features, status: "success", identity: { key: "builder", basis: "stored_mapping", confidence: "linked" },
    fetchedAt: "2026-10-15T10:00:00Z", availableAt: "2026-10-15T10:01:00Z",
    raw: {}, version: FEATURE_VERSION, ...overrides,
  };
}

describe("source feature quality and temporal fusion", () => {
  it("distinguishes actual zero, absence, invalid data, and boolean false", () => {
    expect(measurement(0)).toMatchObject({ value: 0, status: "observed" });
    expect(measurement(false, "boolean")).toMatchObject({ value: false, status: "observed" });
    expect(measurement(null)).toMatchObject({ value: null, status: "missing" });
    for (const invalid of [NaN, Infinity, -1, "12k", "0x123"]) expect(measurement(invalid).status).toBe("invalid");
  });
  it("quarantines duplicated GitHub fields in normalization and both internal accessors", () => {
    const credentials = { githubTotalContributions: 8, githubStars: 8, githubRepositories: 8 };
    const features = credentialFeatures(credentials, "talent");
    expect(features.githubStars).toMatchObject({ value: null, raw: 8, status: "quarantined" });
    expect(features.githubTotalContributions.value).toBe(8);
    expect(credentialNumber(credentials, "githubStars")).toBeNull();
    expect(getCredNumZero({ credentials } as unknown as Builder, "githubStars")).toBe(0);
    expect(snapshotNumber({ githubContributions: 8, githubStars: 8, githubRepos: 8 }, "githubRepos")).toBeNull();
    expect(credentialNumber({ githubTotalContributions: 0, githubStars: 0, githubRepositories: 0 }, "githubStars")).toBe(0);
  });
  it("never uses an observation before local availability, even if upstream event time is old", () => {
    const future = row("github", { stars: measurement(99) }, { availableAt: "2026-10-15T13:00:00Z" });
    expect(fuseTrainingFeatures([future], now).features).toEqual({});
  });
  it("prefers independent evidence over an aggregator without counting the aggregator as corroboration", () => {
    const data = [row("talent", { githubRepositories: measurement(80) }),
      row("github", { githubRepositories: measurement(12) }, { id: 2 }),
      row("npm", { npmMonthlyDownloads: measurement(0, "downloads", "last_month") }, { id: 3 })];
    const fused = fuseTrainingFeatures(data, now);
    expect(fused.features.githubRepositories).toMatchObject({ value: 12, source: "github", eligible: true });
    expect(fused.independentFamilies).toEqual(["adoption", "code"]);
    expect(fuseTrainingFeatures([data[0]], now).independentFamilies).toEqual([]);
    expect(fuseTrainingFeatures([row("farcaster", { f: measurement(1) }), row("x", { x: measurement(2) })], now).independentFamilies).toEqual(["social"]);
  });
  it("keeps last good values after a failed attempt but exposes failure separately", () => {
    const good = row("github", { stars: measurement(0) });
    const failed = row("github", {}, { id: 2, status: "failed", fetchedAt: "2026-10-15T11:00:00Z", availableAt: "2026-10-15T11:01:00Z" });
    expect(fuseTrainingFeatures([good, failed], now).features.stars).toMatchObject({ value: 0, latestFetchStatus: "failed", eligible: true });
  });
  it("preserves each metric's original clock when a partial refresh omits it", () => {
    const good = row("farcaster", { followers: measurement(5), casts: measurement(4) });
    const partial = row("farcaster", { followers: measurement(6), casts: measurement(null) }, {
      id: 2, status: "partial", fetchedAt: "2026-10-15T11:00:00Z", availableAt: "2026-10-15T11:01:00Z",
    });
    const result = fuseTrainingFeatures([good, partial], now);
    expect(result.features.followers).toMatchObject({ value: 6, sourceObservationId: 2 });
    expect(result.features.casts).toMatchObject({ value: 4, sourceObservationId: 1, latestFeatureStatus: "missing" });
  });
  it("does not accept stale, inferred-identity, changed-identity, or future-publication evidence", () => {
    const cases = [
      row("github", { v: measurement(1) }, { fetchedAt: "2026-09-01T00:00:00Z" }),
      row("github", { v: measurement(1) }, { identity: { key: "builder", basis: "username_guess", confidence: "inferred" } }),
      row("github", { v: measurement(1, "count", "lifetime", { publishedAt: "2026-10-16T00:00:00Z" }) }),
    ];
    for (const test of cases) expect(fuseTrainingFeatures([test], now).features.v).toMatchObject({ eligible: false });
    const changed = row("github", {}, { id: 2, status: "identity_mismatch",
      identity: { key: "different", basis: "identity_changed", confidence: "unknown" },
      fetchedAt: "2026-10-15T11:00:00Z", availableAt: "2026-10-15T11:01:00Z" });
    expect(fuseTrainingFeatures([row("github", { v: measurement(2) }), changed], now).features.v).toMatchObject({ eligible: false });
  });
  it("reconstructs the same frozen sample regardless of input order or later records", () => {
    const original = row("github", { v: measurement(3) });
    const future = row("github", { v: measurement(90) }, { id: 2, fetchedAt: "2026-10-16T00:00:00Z", availableAt: "2026-10-16T00:01:00Z" });
    expect(fuseTrainingFeatures([future, original], now)).toEqual(fuseTrainingFeatures([original], now));
  });
});
