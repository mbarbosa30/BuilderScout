import { describe, expect, it } from "vitest";
import {
  CORPUS_API_VERSION,
  CORPUS_CHANNELS,
  decodeCorpusCursor,
  encodeCorpusCursor,
  getCorpusCapabilities,
  getCorpusMeta,
  isIsoTimestamp,
  ledgerToCorpusObservation,
  parsePageSize,
} from "./corpus-api";

process.env.SESSION_SECRET ??= "corpus-api-test-secret";

describe("Corpus API v1 contract", () => {
  it("publishes exact version and explicit provenance for every channel", () => {
    const meta = getCorpusMeta();
    expect(meta.version).toBe(CORPUS_API_VERSION);
    expect(meta.entity_kind).toBe("builder");
    expect(meta.channels.length).toBeGreaterThan(0);
    for (const channel of meta.channels) {
      expect(channel.name).toMatch(/^(obs|forecast)\./);
      expect(channel.license).toBeTruthy();
      expect(["publication_time", "ingest_time", "event_time"]).toContain(channel.availability_mode);
    }
    expect(CORPUS_CHANNELS.find(channel => channel.class === "forecast")?.name).toBe("forecast.bqi_score");
    expect(CORPUS_CHANNELS.find(channel => channel.class === "forecast")).toMatchObject({
      class: "forecast",
      type: "forecast",
      kind: "forecast",
      prediction_horizon: "P30D",
      forecast_horizon: "P30D",
      horizon: "P30D",
      horizon_days: 30,
      target_channel: "obs.builder_score",
      target: "obs.builder_score",
      evaluation_status: "prospective_outcomes_accumulating",
    });
  });

  it("publishes machine-readable public capabilities without overstating readiness", () => {
    expect(getCorpusCapabilities()).toMatchObject({
      access: "public",
      authentication: "none",
      pagination: {
        type: "opaque_cursor",
        terminal_page: { next_cursor: null, terminal: true },
      },
      observations: {
        since: { required: true, semantics: "inclusive lower bound; never clamped" },
        availability_timestamp: "available_at",
      },
      forecast: {
        channel: "forecast.bqi_score",
        type: "forecast",
        kind: "forecast",
        target_channel: "obs.builder_score",
        target: "obs.builder_score",
        prediction_horizon: "P30D",
        horizon_days: 30,
        evaluation_status: "prospective_outcomes_accumulating",
      },
      cadence: { target: "P7D", scope: "full_roster" },
      readiness: "not_ready",
    });
  });

  it("signs cursors and rejects tampering", () => {
    const cursor = encodeCorpusCursor({
      v: 1,
      kind: "observations",
      limit: 50,
      entity: "builder:7",
      since: "2026-01-01T00:00:00.000Z",
      afterAt: "2026-01-02T00:00:00.000Z",
      afterId: 12,
    });
    expect(decodeCorpusCursor(cursor, "observations")).toMatchObject({
      kind: "observations",
      entity: "builder:7",
      afterId: 12,
    });
    expect(() => decodeCorpusCursor(`${cursor.slice(0, -1)}x`, "observations")).toThrow("Invalid cursor");
  });

  it("fails closed when cursor signing is not configured", () => {
    const sessionSecret = process.env.SESSION_SECRET;
    const corpusSecret = process.env.CORPUS_CURSOR_SECRET;
    delete process.env.SESSION_SECRET;
    delete process.env.CORPUS_CURSOR_SECRET;
    try {
      expect(() => encodeCorpusCursor({
        v: 1,
        kind: "entities",
        limit: 10,
        afterId: 1,
      })).toThrow("not configured");
    } finally {
      if (sessionSecret !== undefined) process.env.SESSION_SECRET = sessionSecret;
      if (corpusSecret !== undefined) process.env.CORPUS_CURSOR_SECRET = corpusSecret;
    }
  });

  it("requires timezone-bearing ISO timestamps and bounded page sizes", () => {
    expect(isIsoTimestamp("2026-01-01T00:00:00Z")).toBe(true);
    expect(isIsoTimestamp("2026-01-01T00:00:00+00:00")).toBe(true);
    expect(isIsoTimestamp("2026-01-01")).toBe(false);
    expect(parsePageSize("100")).toBe(100);
    expect(() => parsePageSize("0")).toThrow();
    expect(() => parsePageSize("1001")).toThrow();
  });

  it("emits numeric values or null and available_at for model rows", () => {
    const row = ledgerToCorpusObservation({
      id: 3,
      observed_at: "2026-02-03T04:05:06.000000Z",
      available_at: "2026-02-03T04:05:07.000000Z",
      values: {
        "obs.builder_score": "72",
        "obs.github_contributions": "not-a-number",
        "obs.github_stars": null,
        "obs.github_repositories": 4,
        "obs.farcaster_followers": 120,
        "model.bqi_score": 68,
        wallet: "must-not-pass-the-allowlist",
      },
      revision: 2,
    });
    expect(row).toMatchObject({
      timestamp: "2026-02-03T04:05:06.000000Z",
      available_at: "2026-02-03T04:05:07.000000Z",
      revision: 2,
    });
    expect(row.values).toEqual({
      "obs.builder_score": 72,
      "obs.github_contributions": null,
      "obs.github_stars": null,
      "obs.github_repositories": 4,
      "obs.farcaster_followers": 120,
      "forecast.bqi_score": 68,
    });
    expect(row).not.toHaveProperty("credentials");
    expect(row).not.toHaveProperty("wallet");
  });

  it("quarantines duplicated GitHub channels without rewriting the source ledger", () => {
    const sourceValues = {
      "obs.builder_score": 72,
      "obs.github_contributions": 4832,
      "obs.github_stars": 4832,
      "obs.github_repositories": 4832,
      "obs.farcaster_followers": null,
      "model.bqi_score": 68,
    };
    const row = ledgerToCorpusObservation({
      id: 4,
      observed_at: "2026-02-03T04:05:06.000000Z",
      available_at: "2026-02-03T04:05:07.000000Z",
      values: sourceValues,
      revision: 1,
    });

    expect(row.values).toMatchObject({
      "obs.github_contributions": 4832,
      "obs.github_stars": null,
      "obs.github_repositories": null,
    });
    expect(sourceValues).toMatchObject({
      "obs.github_contributions": 4832,
      "obs.github_stars": 4832,
      "obs.github_repositories": 4832,
    });
  });
});