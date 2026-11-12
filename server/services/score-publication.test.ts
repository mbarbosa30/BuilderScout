import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { builders, builderSnapshots, corpusBuilderObservations, modelCalibration, scorePublicationRuns, scorePublicationEntries } from "@shared/schema";
import {
  CURRENT_BQI_MODEL_VERSION,
  CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION,
} from "@shared/model-version";

const fixture = vi.hoisted(() => ({
  schema: `publication_test_${process.pid}`, computeCount: 0, radarWeights: [] as unknown[],
  waitForCompute: null as (() => Promise<void>) | null,
}));
vi.mock("../index", () => ({ log: vi.fn() }));
vi.mock("../db", async () => {
  const { default: pg } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    options: `-c search_path=${fixture.schema}`,
  });
  return { pool, db: drizzle(pool) };
});
vi.mock("./calibrated-scoring", () => ({
  computeBqiBatch: vi.fn(async (targets, _pop, universe, weights) => {
    fixture.computeCount++;
    await fixture.waitForCompute?.();
    expect(universe.length).toBeGreaterThanOrEqual(targets.length);
    return new Map(targets.map((builder: { id: number }) => [builder.id, {
      bqi: weights.code,
      archetype: "Emerging",
      dimensions: { code: builder.id / 10, social: 0.2, onchain: 0.3, verification: 0.4, ecosystem: 0.5 },
      dimensionCoverage: builder.id === 1
        ? { code: 1, social: 0.5, onchain: 0, verification: 1, ecosystem: 0 }
        : { code: 0, social: 0, onchain: 0, verification: 1, ecosystem: 0 },
    }]));
  }),
  computeRadarBatchCalibrated: vi.fn(async (targets, _snapshots, config) => {
    fixture.radarWeights.push(config.radarWeights);
    return targets.map((builder: { id: number }) => ({
      builderId: builder.id,
      radarScore: config.radarWeights.currentStrength + builder.id,
      highPotential: builder.id === 1,
      components: {
        currentStrength: builder.id * 10,
        trajectoryMomentum: builder.id * 20,
        earlySignalScore: 30,
        consistencyScore: 40,
        ...(builder.id === 1 ? { trajectoryPotential: 62 } : {}),
      },
      topFactors: [`builder-${builder.id}-factor`],
      daysSinceFirstSeen: builder.id * 5,
      snapshotCount: builder.id,
      trajectoryPotentialScore: builder.id === 1 ? 62 : null,
      trajectoryPotentialModelVersion: builder.id === 1 ? "trajectory-v2" : null,
      trajectoryPotentialStatus: builder.id === 1 ? "available" : "insufficient_signal_coverage",
      trajectoryPotentialSourceFamilyCoverage: builder.id === 1 ? 2 : 1,
    }));
  }),
}));

import { db, pool } from "../db";
import { storage } from "../storage";
import { getScorePublicationStatus, publicationSnapshot, resumeScorePublication } from "./score-publication";

async function calibration(code = 23, radar = 44) {
  return storage.createCalibrationRun({
    populationSize: 2, bqiWeights: { code, social: 25, onchain: 30, verification: 5, ecosystem: 10 },
    radarWeights: { currentStrength: radar, trajectoryMomentum: 30, earlySignalScore: 25, consistencyScore: 15 },
    correlationMatrix: [],
    notes: "BQI correlations — code:0.200 | Radar correlations — currentStrength:0.200",
  });
}

describe("durable score publication (isolated PostgreSQL schema)", () => {
  beforeAll(async () => {
    await pool.query(`CREATE SCHEMA ${fixture.schema}`);
    for (const name of ["builders", "builder_snapshots", "corpus_builder_observations", "model_calibration"]) {
      await pool.query(`CREATE TABLE ${name} (LIKE public.${name} INCLUDING ALL)`);
      await pool.query(`CREATE SEQUENCE ${name}_fixture_id`);
      await pool.query(`ALTER TABLE ${name} ALTER COLUMN id SET DEFAULT nextval('${name}_fixture_id')`);
    }
    const migration = await readFile("migrations/0016_score_publication.sql", "utf8");
    await pool.query(migration);
  });
  beforeEach(async () => {
    await pool.query("DROP TRIGGER IF EXISTS fail_score ON builders");
    await pool.query("TRUNCATE score_publication_entries, score_publication_runs, builders, builder_snapshots, corpus_builder_observations, model_calibration CASCADE");
    fixture.computeCount = 0;
    fixture.waitForCompute = null;
    fixture.radarWeights.length = 0;
    await db.insert(builders).values([
      { id: 1, talentId: "fixture-1", displayName: "One", githubHandle: "one", credentials: { githubTotalContributions: 5 } },
      { id: 2, talentId: "manual_fixture", displayName: "Two" },
    ]);
  });
  afterAll(async () => {
    await pool.query(`DROP SCHEMA ${fixture.schema} CASCADE`);
    await pool.end();
  });

  it("reproduces the old calibration-only gap and repairs it without training", async () => {
    // Legacy route saved a calibration but never refreshed non-null scores.
    await db.update(builders).set({ bqiScore: 99, computedRadarScore: 99 });
    const cal = await calibration();
    expect(await getScorePublicationStatus()).toMatchObject({ status: "pending_or_partial", covered: 0, pending: 2 });
    await resumeScorePublication();
    const rows = await db.select().from(builders);
    expect(rows.every(row => row.scoreCalibrationId === cal.id && row.bqiScore === 23 && row.computedRadarScore === 44 + row.id)).toBe(true);
    expect(await getScorePublicationStatus()).toMatchObject({ status: "published", covered: 2, pending: 0, appliedCalibrationId: cal.id });
    const snapshots = await db.select().from(builderSnapshots);
    const entries = await db.select().from(scorePublicationEntries);
    const ledger = await db.select().from(corpusBuilderObservations);
    expect(snapshots).toHaveLength(2);
    expect(ledger).toHaveLength(2);
    expect(entries.map(entry => entry.snapshot.scoreOutputVersion)).toEqual([
      CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION,
      CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION,
    ]);
    const builderOneOutput = entries.find(entry => entry.builderId === 1)!.snapshot;
    const builderTwoOutput = entries.find(entry => entry.builderId === 2)!.snapshot;
    expect(builderOneOutput).toMatchObject({
      scoreAsOf: expect.any(String),
      bqiDimensions: { code: 0.1, social: 0.2, onchain: 0.3, verification: 0.4, ecosystem: 0.5 },
      bqiDimensionCoverage: { code: 1, social: 0.5, onchain: 0, verification: 1, ecosystem: 0 },
      radar: {
        score: 45,
        highPotential: true,
        modelVersion: CURRENT_BQI_MODEL_VERSION,
        components: { currentStrength: 10, trajectoryMomentum: 20, earlySignalScore: 30, consistencyScore: 40, trajectoryPotential: 62 },
        topFactors: ["builder-1-factor"],
        daysSinceFirstSeen: 5,
        snapshotCount: 1,
      },
      trajectoryForecast: {
        score: 62,
        modelVersion: "trajectory-v2",
        horizon: "P30D",
        sourceFamilyCoverage: 2,
        asOf: expect.any(String),
      },
      trajectoryForecastStatus: "available",
    });
    expect(builderTwoOutput.trajectoryForecast).toBeNull();
    expect(builderTwoOutput.trajectoryForecastStatus).toBe("insufficient_signal_coverage");
    expect(builderOneOutput.bqiDimensions?.code).not.toBe(builderTwoOutput.bqiDimensions?.code);
    expect(builderOneOutput.radar?.components?.currentStrength).not.toBe(builderTwoOutput.radar?.components?.currentStrength);
    expect(snapshots.every(row => row.calibrationRunId === cal.id && row.modelVersion === CURRENT_BQI_MODEL_VERSION && row.bqiScore === 23)).toBe(true);
    expect(ledger.every(row => row.calibrationRunId === cal.id)).toBe(true);
    expect(fixture.radarWeights[0]).toEqual(cal.radarWeights);
    await resumeScorePublication();
    expect(await db.select().from(builderSnapshots)).toHaveLength(2);
    expect(fixture.computeCount).toBe(1);
    await resumeScorePublication(cal.id, true); // daily refresh, same exact weights
    expect(await db.select().from(builderSnapshots)).toHaveLength(4);
    expect(fixture.computeCount).toBe(2);
  });

  it("recomputes a completed roster when its BQI model version is outdated", async () => {
    const cal = await calibration();
    await resumeScorePublication();
    expect(fixture.computeCount).toBe(1);

    const entries = await db.select().from(scorePublicationEntries);
    for (const entry of entries) {
      await db.update(scorePublicationEntries).set({
        snapshot: { ...entry.snapshot, modelVersion: "builderscout-bqi-v1" },
        completedAt: null,
      }).where(eq(scorePublicationEntries.builderId, entry.builderId));
    }
    expect(await getScorePublicationStatus()).toMatchObject({ status: "pending_or_partial", covered: 0 });

    const result = await resumeScorePublication();
    const updatedEntries = await db.select().from(scorePublicationEntries);
    const snapshots = await db.select().from(builderSnapshots);
    expect(result.updated).toBe(2);
    expect(fixture.computeCount).toBe(2);
    expect(updatedEntries.every(entry => entry.snapshot.modelVersion === CURRENT_BQI_MODEL_VERSION)).toBe(true);
    expect(snapshots.filter(snapshot => snapshot.calibrationRunId === cal.id)).toHaveLength(4);
    expect(await getScorePublicationStatus()).toMatchObject({ status: "published", covered: 2 });
  });

  it("restages existing scores when detailed publication outputs are missing", async () => {
    const cal = await calibration();
    await resumeScorePublication();
    expect(fixture.computeCount).toBe(1);

    const entries = await db.select().from(scorePublicationEntries);
    for (const entry of entries) {
      const { scoreOutputVersion: _oldVersion, bqiDimensions: _oldDimensions, ...legacySnapshot } = entry.snapshot;
      await db.update(scorePublicationEntries).set({
        snapshot: legacySnapshot,
      }).where(eq(scorePublicationEntries.builderId, entry.builderId));
    }

    expect(await getScorePublicationStatus()).toMatchObject({ status: "pending_or_partial", covered: 0 });
    const result = await resumeScorePublication(cal.id);
    const refreshed = await db.select().from(scorePublicationEntries);
    expect(result.updated).toBe(2);
    expect(fixture.computeCount).toBe(2);
    expect(refreshed.every(entry => entry.snapshot.scoreOutputVersion === CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION)).toBe(true);
    expect(await db.select().from(builderSnapshots)).toHaveLength(4);
    expect(await getScorePublicationStatus()).toMatchObject({ status: "published", covered: 2 });
  });

  it("keeps partial failures visible, retries frozen outputs, and commits score + snapshot + ledger together", async () => {
    const cal = await calibration();
    await pool.query(`CREATE OR REPLACE FUNCTION reject_score() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.id = 2 THEN RAISE EXCEPTION 'fixture failure'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER fail_score BEFORE UPDATE ON builders FOR EACH ROW EXECUTE FUNCTION reject_score()`);
    await expect(resumeScorePublication()).rejects.toThrow("1 builder score updates failed");
    expect(await getScorePublicationStatus()).toMatchObject({ status: "pending_or_partial", covered: 1, pending: 1, failed: 1, appliedCalibrationId: null });
    expect(await db.select().from(builderSnapshots)).toHaveLength(1);
    const entries = await db.select().from(scorePublicationEntries);
    expect(entries.find(row => row.builderId === 2)?.completedAt).toBeNull();
    await db.update(builders).set({ credentials: { githubTotalContributions: 9999 } }).where(eq(builders.id, 1));
    await pool.query("DROP TRIGGER fail_score ON builders");
    // A new worker invocation recovers entirely from database state.
    await resumeScorePublication(cal.id);
    expect(fixture.computeCount).toBe(1);
    expect(await getScorePublicationStatus()).toMatchObject({ status: "published", covered: 2, failed: 0 });
    expect(await db.select().from(builderSnapshots)).toHaveLength(2);
    expect(await db.select().from(corpusBuilderObservations)).toHaveLength(2);
  });

  it("resumes a staged interrupted run and prevents competing instances from publishing concurrently", async () => {
    const cal = await calibration();
    const [builder] = await db.select().from(builders).where(eq(builders.id, 1));
    await db.insert(scorePublicationEntries).values({
      calibrationId: cal.id, builderId: 1, bqiScore: 17, archetype: "Emerging", radarScore: 18,
      snapshot: publicationSnapshot(builder, cal.id, 17, "Emerging", null, {
        bqiDimensions: { code: 0.1, social: 0.2, onchain: 0.3, verification: 0.4, ecosystem: 0.5 },
        bqiDimensionCoverage: { code: 1, social: 0.5, onchain: 0, verification: 1, ecosystem: 0 },
        radar: {
          builderId: builder.id, builderName: builder.displayName, twitterHandle: null,
          radarScore: 18, highPotential: false, topFactors: [], components: null,
          daysSinceFirstSeen: 1, snapshotCount: 0,
        },
        scoreAsOf: new Date().toISOString(),
      }),
    });
    const lock = await pool.connect();
    await lock.query("SELECT pg_advisory_lock($1)", [1_425_711_904]);
    expect(await resumeScorePublication()).toMatchObject({ busy: true, updated: 0 });
    expect(await db.select().from(builderSnapshots)).toHaveLength(0);
    await lock.query("SELECT pg_advisory_unlock($1)", [1_425_711_904]);
    lock.release();
    const results = await Promise.all([resumeScorePublication(), resumeScorePublication()]);
    expect(results.some(result => result.busy)).toBe(true);
    const [scored] = await db.select().from(builders).where(eq(builders.id, 1));
    expect(scored).toMatchObject({ bqiScore: 17, computedRadarScore: 18, scoreCalibrationId: cal.id });
    expect(await getScorePublicationStatus()).toMatchObject({ status: "published", total: 2, covered: 2 });
  });

  it("serializes versions, includes manual and newly added builders, and never promotes research models", async () => {
    const first = await calibration(20, 30);
    const second = await calibration(40, 50);
    await resumeScorePublication(second.id);
    expect((await db.select().from(scorePublicationRuns)).every(run => run.completedAt != null)).toBe(true);
    expect((await db.select().from(builders)).every(builder => builder.scoreCalibrationId === second.id && builder.bqiScore === 40 && builder.computedRadarScore === 50 + builder.id)).toBe(true);
    expect(await db.select().from(builderSnapshots)).toHaveLength(4);
    await db.insert(builders).values({ id: 3, talentId: "new", displayName: "New" });
    expect(await getScorePublicationStatus()).toMatchObject({ status: "pending_or_partial", pending: 1 });
    await resumeScorePublication(first.id); // cannot roll back to an older version
    expect(await getScorePublicationStatus()).toMatchObject({ status: "published", total: 3, covered: 3, appliedCalibrationId: second.id });
    expect((await db.select().from(builderSnapshots)).map(row => row.modelVersion)).not.toContain("temporal_ridge_research_v1");
  });

  it("fences a terminated lock-owning connection and recovers with a fresh worker", async () => {
    await calibration();
    let unblock!: () => void;
    let started!: () => void;
    const ready = new Promise<void>(resolve => { started = resolve; });
    const gate = new Promise<void>(resolve => { unblock = resolve; });
    fixture.waitForCompute = async () => { started(); await gate; };
    const worker = resumeScorePublication();
    const failedWorker = expect(worker).rejects.toThrow();
    await ready;
    const holder = await pool.query("SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND objid = $1 AND granted", [1_425_711_904]);
    expect(holder.rows).toHaveLength(1);
    await pool.query("SELECT pg_terminate_backend($1)", [holder.rows[0].pid]);
    unblock();
    await failedWorker;
    expect(await db.select().from(builderSnapshots)).toHaveLength(0);
    expect(await getScorePublicationStatus()).toMatchObject({ status: "pending_or_partial", covered: 0 });
    fixture.waitForCompute = null;
    await resumeScorePublication();
    expect(await getScorePublicationStatus()).toMatchObject({ status: "published", covered: 2 });
  });
});
