import { createHash } from "crypto";
import type { PoolClient } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  builders, builderSnapshots, modelCalibration, scorePublicationRuns, scorePublicationEntries,
  type Builder, type InsertBuilderSnapshot, type ModelCalibration, type ScorePublicationSnapshot,
} from "@shared/schema";
import {
  CURRENT_BQI_MODEL_VERSION,
  CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION,
} from "@shared/model-version";
import { db, pool } from "../db";
import { mirrorBuilderSnapshotsToCorpus, storage, type CorpusTrajectoryForecast } from "../storage";
import { log } from "../logger";
import { buildPopulationArrays } from "./scoring";
import {
  computeBqiBatch,
  computeRadarBatchCalibrated,
  type TalentRadarAssessment,
} from "./calibrated-scoring";
import { resolveActiveCalibrationWeights } from "./model-calibration";
import { TRAJECTORY_FORECAST_HORIZON, type TrajectoryForecast } from "./trajectory-potential";

type PublicationDetails = {
  bqiDimensions: NonNullable<ReturnType<typeof computeBqiBatch> extends Promise<Map<number, infer R>> ? R : never>["dimensions"];
  bqiDimensionCoverage: NonNullable<ReturnType<typeof computeBqiBatch> extends Promise<Map<number, infer R>> ? R : never>["dimensionCoverage"];
  radar: TalentRadarAssessment;
  scoreAsOf: string;
};

// All publication writes use the SAME connection that owns this lock. Losing
// that connection stops the writer, rather than leaving an unfenced old worker.
const PUBLICATION_LOCK = 1_425_711_904;

export function publicationSnapshot(
  builder: Builder,
  calibrationId: number,
  bqi: number,
  archetype: string,
  trajectoryForecast?: TrajectoryForecast,
  details?: PublicationDetails,
): ScorePublicationSnapshot {
  const creds = builder.credentials ?? {};
  const num = (key: string) => {
    const value = creds[key];
    if (value == null || !Number.isFinite(Number(value))) return null;
    return Math.max(-2147483648, Math.min(2147483647, Math.round(Number(value))));
  };
  return {
    builderId: builder.id, talentId: builder.talentId, displayName: builder.displayName,
    score: builder.score, rankPosition: builder.rankPosition, humanCheckmark: builder.humanCheckmark,
    githubContributions: num("githubTotalContributions"), githubStars: num("githubStars"),
    githubRepos: num("githubRepositories"), githubCryptoCommits: num("githubCryptoRepoCommits"),
    onchainContractTx: num("onchainTotalContractTx"), onchainContractsDeployed: num("onchainMainnetContractsDeployed"),
    onchainActiveContracts: num("onchainActiveContracts"), farcasterFollowers: num("farcasterFollowers"),
    farcasterCasts: num("farcasterCasts"), twitterFollowers: num("twitterFollowers"),
    bqiScore: bqi, archetype, modelVersion: CURRENT_BQI_MODEL_VERSION, calibrationRunId: calibrationId,
    tractionLevel: builder.traction?.tractionLevel ?? null,
    credentialsHash: createHash("sha256").update(JSON.stringify({
      score: builder.score, rankPosition: builder.rankPosition, humanCheckmark: builder.humanCheckmark,
      credentials: builder.credentials, traction: builder.traction,
    })).digest("hex").slice(0, 16),
    ...(details ? {
      scoreOutputVersion: CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION,
      scoreAsOf: details.scoreAsOf,
      bqiDimensions: details.bqiDimensions,
      bqiDimensionCoverage: details.bqiDimensionCoverage,
      radar: {
        score: details.radar.radarScore,
        highPotential: details.radar.highPotential,
        modelVersion: CURRENT_BQI_MODEL_VERSION,
        components: details.radar.components,
        topFactors: details.radar.topFactors,
        daysSinceFirstSeen: details.radar.daysSinceFirstSeen,
        snapshotCount: details.radar.snapshotCount,
      },
      trajectoryForecastStatus: details.radar.trajectoryPotentialStatus ?? (
        trajectoryForecast ? "available" : "no_active_model"
      ),
    } : {}),
    trajectoryForecast: trajectoryForecast ? {
      ...trajectoryForecast,
      asOf: details?.scoreAsOf ?? new Date().toISOString(),
    } : null,
  };
}

async function stageRoster(connection: ReturnType<typeof drizzle<Record<string, never>, PoolClient>>, calibration: ModelCalibration, refreshCompleted = false) {
  const stagingStartedAt = Date.now();
  const oldModelEntries = await connection.execute(sql`
    SELECT EXISTS (
      SELECT 1 FROM score_publication_entries
      WHERE calibration_id = ${calibration.id}
        AND (snapshot->>'modelVersion' IS DISTINCT FROM ${CURRENT_BQI_MODEL_VERSION}
          OR snapshot->>'scoreOutputVersion' IS DISTINCT FROM ${String(CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION)})
    ) AS outdated
  `);
  if (oldModelEntries.rows[0]?.outdated === true) {
    refreshCompleted = true;
    log(`Model version changed; restaging complete builder roster for calibration ${calibration.id}`, "score-publication");
  }

  // Requeue a stored score that was cleared or overwritten outside publication.
  // Version markers alone are not proof that the staged output is still present.
  await connection.execute(sql`
    UPDATE score_publication_entries e SET completed_at = NULL
    FROM builders b WHERE e.calibration_id = ${calibration.id} AND e.builder_id = b.id
      AND (b.score_calibration_id IS DISTINCT FROM e.calibration_id
        OR b.bqi_score IS DISTINCT FROM e.bqi_score OR b.computed_radar_score IS DISTINCT FROM e.radar_score)
      AND e.completed_at IS NOT NULL
  `);
  await connection.execute(sql`
    UPDATE score_publication_runs r SET completed_at = NULL
    WHERE r.calibration_id = ${calibration.id} AND EXISTS (
      SELECT 1 FROM score_publication_entries e WHERE e.calibration_id = r.calibration_id AND e.completed_at IS NULL
    )
  `);
  const roster = await storage.getBuilders();
  const existing = await connection.select({ builderId: scorePublicationEntries.builderId })
    .from(scorePublicationEntries).where(eq(scorePublicationEntries.calibrationId, calibration.id));
  const known = new Set(existing.map(row => row.builderId));
  const targets = refreshCompleted ? roster : roster.filter(builder => !known.has(builder.id));
  if (!targets.length) {
    log(`Calibration ${calibration.id}: score roster already staged (${existing.length} entries)`, "score-publication");
    return;
  }
  log(`Calibration ${calibration.id}: staging scores for ${targets.length}/${roster.length} builders`, "score-publication");
  const activeWeights = resolveActiveCalibrationWeights(calibration);
  const computeStartedAt = Date.now();
  const [bqi, snapshots] = await Promise.all([
    computeBqiBatch(targets, buildPopulationArrays(roster), roster, activeWeights.bqiWeights),
    storage.getAllBuilderSnapshots(),
  ]);
  const radar = await computeRadarBatchCalibrated(targets, snapshots, {
    universe: roster, radarWeights: activeWeights.radarWeights,
  });
  log(
    `Calibration ${calibration.id}: computed ${targets.length} BQI/Radar outputs in ${Date.now() - computeStartedAt}ms from ${snapshots.length} snapshots`,
    "score-publication",
  );
  const radarMap = new Map(radar.map(item => [item.builderId, item]));
  const scoreAsOf = new Date().toISOString();
  // Freeze both outputs and source inputs together. A retry never reloads
  // "latest" weights or changes the percentile universe for an existing entry.
  await connection.transaction(async tx => {
    await tx.insert(scorePublicationRuns).values({ calibrationId: calibration.id }).onConflictDoNothing();
    await tx.update(scorePublicationRuns).set({
      completedAt: null, ...(refreshCompleted ? { startedAt: new Date(), lastError: null } : {}),
    }).where(eq(scorePublicationRuns.calibrationId, calibration.id));
    if (refreshCompleted) {
      await tx.delete(scorePublicationEntries).where(eq(scorePublicationEntries.calibrationId, calibration.id));
    }
    for (let i = 0; i < targets.length; i += 100) {
      await tx.insert(scorePublicationEntries).values(targets.slice(i, i + 100).map(builder => {
        const result = bqi.get(builder.id);
        const radarResult = radarMap.get(builder.id);
        const radarScore = radarResult?.radarScore;
        if (!result || radarScore == null || !Number.isFinite(result.bqi) || !Number.isFinite(radarScore)) {
          throw new Error(`Missing/invalid calibrated output for builder ${builder.id}`);
        }
        return {
          calibrationId: calibration.id, builderId: builder.id, bqiScore: result.bqi,
          archetype: result.archetype, radarScore,
          snapshot: publicationSnapshot(
            builder,
            calibration.id,
            result.bqi,
            result.archetype,
            radarResult?.trajectoryPotentialScore != null && radarResult.trajectoryPotentialModelVersion
              ? {
                score: radarResult.trajectoryPotentialScore,
                modelVersion: radarResult.trajectoryPotentialModelVersion,
                horizon: TRAJECTORY_FORECAST_HORIZON,
                sourceFamilyCoverage: radarResult.trajectoryPotentialSourceFamilyCoverage ?? 0,
              }
              : null,
            {
              bqiDimensions: result.dimensions,
              bqiDimensionCoverage: result.dimensionCoverage,
              radar: radarResult!,
              scoreAsOf,
            },
          ),
        };
      })).onConflictDoNothing();
    }
  });
  log(
    `Calibration ${calibration.id}: staged ${targets.length} builder scores in ${Date.now() - stagingStartedAt}ms`,
    "score-publication",
  );
}

/**
 * Database-backed, idempotent publisher. No credentials, enrichment or training.
 * Drain old partial runs first; newer calibrations cannot overtake them.
 */
export async function resumeScorePublication(targetCalibrationId?: number, refreshCompleted = false): Promise<{ total: number; updated: number; busy?: boolean }> {
  const client = await pool.connect();
  // pg emits an error when an idle lock connection is terminated during scoring.
  let connectionError: Error | undefined;
  const onError = (error: Error) => { connectionError = error; };
  client.on("error", onError);
  let locked = false;
  let updated = 0;
  try {
    locked = (await client.query("SELECT pg_try_advisory_lock($1) AS acquired", [PUBLICATION_LOCK])).rows[0]?.acquired === true;
    if (!locked) return { total: 0, updated: 0, busy: true };
    const connection = drizzle(client);
    const calibrations = await connection.select().from(modelCalibration).orderBy(asc(modelCalibration.id));
    const runs = await connection.select().from(scorePublicationRuns);
    const latest = calibrations.at(-1);
    const pending = calibrations.filter(calibration => {
      const run = runs.find(item => item.calibrationId === calibration.id);
      // Historical calibrations without a run are unknown, not backfilled.
      return (run && !run.completedAt) || calibration.id === latest?.id;
    });
    for (const calibration of pending) {
      try {
        const run = runs.find(item => item.calibrationId === calibration.id);
        await stageRoster(connection, calibration, refreshCompleted && calibration.id === targetCalibrationId
          && calibration.id === latest?.id && run?.completedAt != null);
        if (connectionError) throw connectionError;
        const entries = await connection.select().from(scorePublicationEntries)
          .where(and(eq(scorePublicationEntries.calibrationId, calibration.id), isNull(scorePublicationEntries.completedAt)))
          .orderBy(asc(scorePublicationEntries.builderId));
        log(`Calibration ${calibration.id}: publishing ${entries.length} pending builder scores`, "score-publication");
        let failed = 0;
        let calibrationUpdated = 0;
        const publishOne = async (entry: typeof entries[number]) => {
          await connection.transaction(async tx => {
            const [builder] = await tx.update(builders).set({
              bqiScore: entry.bqiScore, archetype: entry.archetype, computedRadarScore: entry.radarScore,
              scoredAt: new Date(), scoreCalibrationId: calibration.id,
            }).where(eq(builders.id, entry.builderId)).returning({ id: builders.id });
            if (!builder) return;
            const [snapshot] = await tx.insert(builderSnapshots).values(entry.snapshot).returning();
            const forecast = entry.snapshot.trajectoryForecast;
            await mirrorBuilderSnapshotsToCorpus(tx, [snapshot.id], forecast
              ? new Map([[snapshot.id, forecast]])
              : new Map());
            await tx.update(scorePublicationEntries).set({
              completedAt: new Date(), lastError: null, attempts: entry.attempts + 1,
            }).where(and(eq(scorePublicationEntries.calibrationId, calibration.id), eq(scorePublicationEntries.builderId, entry.builderId)));
          });
          updated++;
          calibrationUpdated++;
        };
        const batchSize = 100;
        for (let offset = 0; offset < entries.length; offset += batchSize) {
          const batch = entries.slice(offset, offset + batchSize);
          let batchUpdated = 0;
          try {
            await connection.transaction(async tx => {
              const values = batch.map(entry => sql`(
                ${entry.builderId}::integer,
                ${entry.bqiScore}::integer,
                ${entry.radarScore}::integer,
                ${calibration.id}::integer
              )`);
              const updatedBuilders = await tx.execute(sql`
                UPDATE ${builders} AS b
                SET bqi_score = v.bqi_score,
                    archetype = e.archetype,
                    computed_radar_score = v.radar_score,
                    scored_at = NOW(),
                    updated_at = NOW(),
                    score_calibration_id = v.calibration_id
                FROM (VALUES ${sql.join(values, sql`, `)}) AS v(builder_id, bqi_score, radar_score, calibration_id)
                JOIN ${scorePublicationEntries} e
                  ON e.calibration_id = v.calibration_id AND e.builder_id = v.builder_id
                WHERE b.id = v.builder_id
                RETURNING b.id
              `);
              const updatedIds = new Set(updatedBuilders.rows.map(row => Number(row.id)));
              const snapshotsToInsert = batch.filter(entry => updatedIds.has(entry.builderId));
              if (snapshotsToInsert.length === 0) return;
              const snapshots = await tx.insert(builderSnapshots)
                .values(snapshotsToInsert.map(entry => entry.snapshot))
                .returning({ id: builderSnapshots.id, builderId: builderSnapshots.builderId });
              const forecastsByBuilder = new Map(
                snapshotsToInsert.map(entry => [entry.builderId, entry.snapshot.trajectoryForecast]),
              );
              const forecastBySnapshotId = new Map<number, CorpusTrajectoryForecast>();
              snapshots.forEach((snapshot) => {
                const forecast = forecastsByBuilder.get(snapshot.builderId);
                if (forecast) forecastBySnapshotId.set(snapshot.id, forecast);
              });
              await mirrorBuilderSnapshotsToCorpus(tx, snapshots.map(snapshot => snapshot.id), forecastBySnapshotId);
              const completedIds = snapshotsToInsert.map(entry => entry.builderId);
              await tx.update(scorePublicationEntries).set({
                completedAt: new Date(),
                lastError: null,
                attempts: sql`${scorePublicationEntries.attempts} + 1`,
              }).where(and(
                eq(scorePublicationEntries.calibrationId, calibration.id),
                inArray(scorePublicationEntries.builderId, completedIds),
              ));
              batchUpdated = completedIds.length;
            });
            updated += batchUpdated;
            calibrationUpdated += batchUpdated;
            if (batchUpdated > 0 && (calibrationUpdated % 1000 < batchUpdated || offset + batch.length === entries.length)) {
              log(`Calibration ${calibration.id}: published ${calibrationUpdated} builder scores so far`, "score-publication");
            }
          } catch (batchError) {
            // Isolate a bad row and keep the publication recoverable; ordinary batches
            // commit score, snapshot, and corpus evidence together in one transaction.
            for (const entry of batch) {
              try {
                await publishOne(entry);
              } catch (error) {
                failed++;
                await connection.update(scorePublicationEntries).set({
                  lastError: String(error ?? batchError).slice(0, 2000), attempts: entry.attempts + 1,
                }).where(and(
                  eq(scorePublicationEntries.calibrationId, calibration.id),
                  eq(scorePublicationEntries.builderId, entry.builderId),
                ));
              }
            }
          }
        }
        if (failed) throw new Error(`${failed} builder score updates failed; automatic retry pending`);
        // Completion requires current roster coverage, not only staged entry count.
        const check = await connection.execute(sql`
          SELECT count(*)::int AS missing FROM builders b
          WHERE b.score_calibration_id IS DISTINCT FROM ${calibration.id}
            OR NOT EXISTS (SELECT 1 FROM score_publication_entries e
              WHERE e.calibration_id = ${calibration.id} AND e.builder_id = b.id AND e.completed_at IS NOT NULL)
        `);
        if (Number(check.rows[0]?.missing) > 0) throw new Error("Roster changed during publication; automatic reconciliation pending");
        await connection.insert(scorePublicationRuns).values({ calibrationId: calibration.id }).onConflictDoNothing();
        await connection.update(scorePublicationRuns).set({ completedAt: new Date(), lastError: null })
          .where(and(eq(scorePublicationRuns.calibrationId, calibration.id), isNull(scorePublicationRuns.completedAt)));
        log(`Calibration ${calibration.id}: full-roster score publication complete`, "score-publication");
      } catch (error) {
        await connection.insert(scorePublicationRuns).values({
          calibrationId: calibration.id, lastError: String(error).slice(0, 2000),
        }).onConflictDoUpdate({ target: scorePublicationRuns.calibrationId, set: { lastError: String(error).slice(0, 2000), completedAt: null } });
        throw error;
      }
    }
    if (targetCalibrationId != null) {
      const [target] = await connection.select().from(scorePublicationRuns)
        .where(eq(scorePublicationRuns.calibrationId, targetCalibrationId));
      if (!target?.completedAt) throw new Error(`Calibration ${targetCalibrationId} has not completed score publication`);
    }
    return { total: (await storage.getBuildersStats()).total, updated };
  } finally {
    if (locked && !connectionError) await client.query("SELECT pg_advisory_unlock($1)", [PUBLICATION_LOCK]).catch(error => { connectionError = error; });
    client.removeListener("error", onError);
    client.release(connectionError);
  }
}

export async function getScorePublicationStatus() {
  const result = await db.execute(sql`
    SELECT
      (SELECT id FROM model_calibration ORDER BY id DESC LIMIT 1) AS latest_calibration_id,
      (SELECT run_at FROM model_calibration ORDER BY id DESC LIMIT 1) AS latest_calibration_at,
      (SELECT max(calibration_id) FROM score_publication_runs WHERE completed_at IS NOT NULL) AS applied_calibration_id,
      count(*)::int AS roster_total,
      count(*) FILTER (WHERE b.score_calibration_id = (SELECT max(id) FROM model_calibration)
        AND b.bqi_score IS NOT NULL AND b.computed_radar_score IS NOT NULL
        AND EXISTS (SELECT 1 FROM score_publication_entries e WHERE e.builder_id = b.id
          AND e.calibration_id = b.score_calibration_id AND e.completed_at IS NOT NULL
          AND e.snapshot->>'modelVersion' = ${CURRENT_BQI_MODEL_VERSION}
          AND e.snapshot->>'scoreOutputVersion' = ${String(CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION)}
          AND e.bqi_score = b.bqi_score AND e.radar_score = b.computed_radar_score))::int AS covered,
      count(*) FILTER (WHERE b.scored_at IS NULL OR b.scored_at < NOW() - INTERVAL '72 hours')::int AS stale_score_count,
      min(b.scored_at) AS oldest_score_at,
      (SELECT count(*)::int FROM score_publication_entries e WHERE e.calibration_id = (SELECT max(id) FROM model_calibration)
        AND e.completed_at IS NULL AND e.last_error IS NOT NULL) AS failed
    FROM builders b
  `);
  const row = result.rows[0] as Record<string, unknown>;
  const [run] = await db.select().from(scorePublicationRuns).orderBy(sql`calibration_id DESC`).limit(1);
  const failures = await db.select({ builderId: scorePublicationEntries.builderId, error: scorePublicationEntries.lastError, attempts: scorePublicationEntries.attempts })
    .from(scorePublicationEntries).where(sql`completed_at IS NULL AND last_error IS NOT NULL`).limit(20);
  const pendingBuilders = await db.select({ builderId: builders.id }).from(builders)
    .where(sql`NOT EXISTS (SELECT 1 FROM score_publication_entries e
      WHERE e.builder_id = builders.id AND e.calibration_id = (SELECT max(id) FROM model_calibration)
        AND e.calibration_id = builders.score_calibration_id AND e.completed_at IS NOT NULL
        AND e.snapshot->>'modelVersion' = ${CURRENT_BQI_MODEL_VERSION}
        AND e.snapshot->>'scoreOutputVersion' = ${String(CURRENT_SCORE_PUBLICATION_OUTPUT_VERSION)}
        AND e.bqi_score = builders.bqi_score AND e.radar_score = builders.computed_radar_score)`)
    .orderBy(asc(builders.id)).limit(20);
  const [activeRun] = await db.select().from(scorePublicationRuns).where(isNull(scorePublicationRuns.completedAt))
    .orderBy(asc(scorePublicationRuns.calibrationId)).limit(1);
  const total = Number(row.roster_total), covered = Number(row.covered);
  const latestId = row.latest_calibration_id == null ? null : Number(row.latest_calibration_id);
  const appliedId = row.applied_calibration_id == null ? null : Number(row.applied_calibration_id);
  const oldestScoredAt = row.oldest_score_at == null ? null : new Date(String(row.oldest_score_at));
  return {
    latestCalibrationId: latestId, appliedCalibrationId: appliedId,
    calibrationAgeHours: row.latest_calibration_at ? (Date.now() - new Date(String(row.latest_calibration_at)).getTime()) / 3_600_000 : null,
    oldestScoredAt: oldestScoredAt && Number.isFinite(oldestScoredAt.getTime()) ? oldestScoredAt.toISOString() : null,
    scoreAgeHours: oldestScoredAt && Number.isFinite(oldestScoredAt.getTime())
      ? (Date.now() - oldestScoredAt.getTime()) / 3_600_000 : null,
    staleScoreCount: Number(row.stale_score_count) || 0,
    status: latestId == null ? "no_calibration" : latestId === appliedId && total === covered ? "published" : "pending_or_partial",
    total, covered, pending: total - covered, failed: Number(row.failed),
    lastError: activeRun?.lastError ?? run?.lastError ?? null, startedAt: run?.startedAt ?? null, completedAt: run?.completedAt ?? null,
    activeCalibrationId: activeRun?.calibrationId ?? null,
    failures, pendingBuilders, retryPolicy: "Pending publications resume every 60 seconds; completed scores are not rewritten solely due to age.",
    proxyCalibration: "Cross-sectional activity proxy calibration, not future-outcome training.",
    prospectiveValidation: "Not established by calibration or score coverage; see prospective outcome evaluation.",
  };
}

export function startScorePublicationRecovery() {
  if (process.env.NODE_ENV !== "production") return;
  const tick = () => resumeScorePublication().catch(error => console.error("[score-publication] Recovery pending:", error));
  void tick();
  setInterval(tick, 60_000).unref();
}
