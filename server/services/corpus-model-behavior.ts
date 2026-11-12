import { createHmac, createHash, timingSafeEqual } from "crypto";
import { sql } from "drizzle-orm";
import { db, withDatabaseRetry } from "../db";
import { storage } from "../storage";
import {
  CORPUS_API_VERSION,
  CORPUS_FORECAST_CHANNEL,
  CORPUS_FORECAST_TARGET_CHANNEL,
  CORPUS_PREDICTION_HORIZON,
  CorpusApiError,
  isIsoTimestamp,
  ledgerToCorpusObservation,
} from "./corpus-api";
import { evaluateTemporalCandidates, type EvaluationSample } from "./corpus-model-evaluation";
import { getScorePublicationStatus } from "./score-publication";
import { CURRENT_BQI_MODEL_VERSION } from "@shared/model-version";
import { getTrajectoryModelState, TRAJECTORY_MODEL_ID } from "./trajectory-potential";

const FORECAST_MODEL_ID = "builderscout.bqi";
const RADAR_MODEL_ID = "builderscout.talent_radar";
const MODEL_LINEAGE_VERSION = CURRENT_BQI_MODEL_VERSION;
const DEFAULT_SINCE = "1970-01-01T00:00:00.000Z";
const MAX_CURSOR_LENGTH = 512;

type RecordKind = "forecasts" | "outcomes";
type ModelCursor = {
  version: 1;
  kind: RecordKind;
  limit: number;
  entity: string | null;
  since: string;
  afterAt: string;
  afterId: number;
};

type PageFilters = {
  entityId: number | null;
  entity: string | null;
  since: string;
  cursor: ModelCursor | null;
};

type DbRow = {
  id: number | string;
  builder_id: number | string;
  observed_at: Date | string;
  available_at: Date | string;
  values: unknown;
  revision: number | string;
  model_version?: string | null;
  calibration_run_id?: number | string | null;
  bqi_score?: number | string | null;
  potential_progress_score?: number | string | null;
  potential_model_version?: string | null;
  target_at?: Date | string | null;
  outcome_id?: number | string | null;
  outcome_at?: Date | string | null;
  outcome_available_at?: Date | string | null;
  outcome_revision?: number | string | null;
  outcome_score?: number | string | null;
  prior_revision_id?: number | string | null;
  issued_at?: Date | string;
  outcome?: number | string | null;
  entity_count?: number | string;
  observation_count?: number | string;
  forecast_count?: number | string;
  lineage_recorded_count?: number | string;
  first_available_at?: Date | string | null;
  last_available_at?: Date | string | null;
};

function getRows(result: unknown): DbRow[] {
  if (Array.isArray(result)) return result as DbRow[];
  return ((result as { rows?: DbRow[] } | null)?.rows ?? []);
}

function canonicalEntity(value: unknown): { entity: string | null; entityId: number | null } {
  if (value == null || value === "") return { entity: null, entityId: null };
  if (typeof value !== "string" || !/^builder:\d+$/.test(value)) {
    throw new CorpusApiError("Entity must be a builder:<id> value");
  }
  const entityId = Number(value.slice("builder:".length));
  if (!Number.isSafeInteger(entityId) || entityId <= 0) {
    throw new CorpusApiError("Entity must be a builder:<id> value");
  }
  return { entity: `builder:${entityId}`, entityId };
}

function readCursorSecret(): string {
  const secret = process.env.CORPUS_CURSOR_SECRET || process.env.SESSION_SECRET;
  if (!secret) throw new CorpusApiError("Corpus cursor signing is not configured", 500);
  return secret;
}

function encodeCursor(cursor: ModelCursor): string {
  const payload = Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
  const signature = createHmac("sha256", readCursorSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function decodeCursor(value: unknown, kind: RecordKind, entity: string | null, since: string, limit: number): ModelCursor | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_CURSOR_LENGTH) throw new CorpusApiError("Invalid cursor");
  const parts = value.split(".");
  if (parts.length !== 2) throw new CorpusApiError("Invalid cursor");
  const expected = createHmac("sha256", readCursorSecret()).update(parts[0]).digest();
  let supplied: Buffer;
  let parsed: unknown;
  try {
    supplied = Buffer.from(parts[1], "base64url");
    parsed = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  } catch {
    throw new CorpusApiError("Invalid cursor");
  }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw new CorpusApiError("Invalid cursor");
  }
  if (!parsed || typeof parsed !== "object") throw new CorpusApiError("Invalid cursor");
  const cursor = parsed as Partial<ModelCursor>;
  if (
    cursor.version !== 1
    || cursor.kind !== kind
    || cursor.limit !== limit
    || cursor.entity !== entity
    || cursor.since !== since
    || typeof cursor.afterAt !== "string"
    || !isIsoTimestamp(cursor.afterAt)
    || !Number.isSafeInteger(cursor.afterId)
    || (cursor.afterId as number) < 1
  ) {
    throw new CorpusApiError("Cursor does not match this query");
  }
  return cursor as ModelCursor;
}

function parseFilters(kind: RecordKind, entityRaw: unknown, sinceRaw: unknown, cursorRaw: unknown, limit: number): PageFilters {
  const { entity, entityId } = canonicalEntity(entityRaw);
  let since = DEFAULT_SINCE;
  if (sinceRaw != null && sinceRaw !== "") {
    if (typeof sinceRaw !== "string" || !isIsoTimestamp(sinceRaw)) {
      throw new CorpusApiError("since must be a full ISO-8601 timestamp with timezone");
    }
    since = sinceRaw;
  }
  return { entity, entityId, since, cursor: decodeCursor(cursorRaw, kind, entity, since, limit) };
}

function recordConditions(filters: PageFilters) {
  let conditions = sql`observed_at >= ${filters.since}::timestamptz`;
  if (filters.entityId != null) conditions = sql`${conditions} AND builder_id = ${filters.entityId}`;
  if (filters.cursor) {
    conditions = sql`${conditions} AND (observed_at, id) > (${filters.cursor.afterAt}::timestamptz, ${filters.cursor.afterId}::bigint)`;
  }
  return conditions;
}

function stableId(prefix: string, ledgerId: number | string): string {
  const digest = createHash("sha256").update(`${prefix}:${ledgerId}`).digest("hex").slice(0, 24);
  return `builderscout:${prefix}:${digest}`;
}

function timestamp(value: Date | string): string {
  if (typeof value === "string") return value;
  return value.toISOString();
}

function finite(value: unknown): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function issueAvailability(row: DbRow) {
  return {
    issued_at: timestamp(row.available_at),
    available_at: timestamp(row.available_at),
    basis: "snapshot_capture_time",
    basis_quality: row.model_version ? "recorded_pipeline_time" : "legacy_snapshot_proxy",
    provider_publication_time: "not_recorded",
  };
}

export async function getCorpusModelRegistry() {
  const latest = await storage.getLatestCalibration();
  const publication = await getScorePublicationStatus();
  const trajectoryState = await getTrajectoryModelState();
  const calibration = latest
    ? {
      status: "available",
      run_id: latest.id,
      run_at: new Date(latest.runAt).toISOString(),
      population_size: latest.populationSize,
      bqi_weights: latest.bqiWeights,
      radar_weights: latest.radarWeights,
      method: "Cross-sectional proxy-correlation weight calibration; not trained on the P30D target.",
      historical_snapshot_attribution: "Only snapshots with calibration_run_id can be attributed to a run.",
    }
    : {
      status: "defaults_in_use",
      run_id: null,
      run_at: null,
      population_size: 0,
      method: "Default scoring weights; no calibration record exists.",
      historical_snapshot_attribution: "Unknown for legacy snapshots.",
    };

  return {
    registry_version: "builderscout-model-registry-v1",
    generated_at: new Date().toISOString(),
    score_publication: {
      status: publication.status,
      latest_calibration_id: publication.latestCalibrationId,
      applied_calibration_id: publication.appliedCalibrationId,
      roster_total: publication.total,
      latest_version_coverage: publication.covered,
      pending: publication.pending,
      proxy_calibration: publication.proxyCalibration,
      prospective_validation: publication.prospectiveValidation,
    },
    models: [
      {
        id: FORECAST_MODEL_ID,
        name: "Builder Quality Index",
        version: MODEL_LINEAGE_VERSION,
        task: "point_forecast",
        output: { channel: CORPUS_FORECAST_CHANNEL, unit: "points_0_100", distribution: "not_emitted" },
        target: { channel: CORPUS_FORECAST_TARGET_CHANNEL, horizon: CORPUS_PREDICTION_HORIZON },
        method: "Weighted multi-signal builder quality score with cohort-relative archetype scoring.",
        training_status: "scoring_system_with_proxy_calibrated_weights",
        calibration,
        lineage: {
          captured_on_new_snapshots: true,
          legacy_snapshots: "version and calibration may be null; unknown is not backfilled as a guess",
        },
        limitations: [
          "The active scoring weights are calibrated against cross-sectional proxy correlations, not prospective P30D outcomes.",
          "No probability distribution or confidence interval is emitted.",
          "The observed target is BuilderScout's own composite builder score, not an independent ground-truth measure of builder quality.",
        ],
      },
      {
        id: RADAR_MODEL_ID,
        name: "Talent Radar",
        version: "radar-calibrated-v1",
        task: "ranked_trajectory_assessment",
        output: { channel: null, probability: "not_emitted" },
        method: "Current strength, trajectory momentum, early-signal score, and consistency; calibrated weights are reported above.",
        evaluation_status: "not_evaluated_as_a_prospective_probability_model",
        limitations: [
          "Radar is a ranking assessment, not a calibrated probability.",
          "No probability or confidence interval is emitted.",
        ],
      },
      {
        id: TRAJECTORY_MODEL_ID,
        name: "Trajectory Potential",
        version: trajectoryState.activeModel?.modelVersion ?? "not-promoted",
        task: "30-day cross-source activity growth forecast",
        output: {
          channel: "forecast.potential_progress_score",
          unit: "index_0_100",
          interpretation: "50 means flat observed activity; higher values indicate predicted growth",
          not_probability: true,
        },
        target: "Future change in available public GitHub, Farcaster, and onchain activity signals",
        training_status: trajectoryState.activeModel ? "outcome_trained_candidate" : "awaiting_validation_gate",
        trained_at: trajectoryState.activeModel?.trainedAt ?? null,
        training_pairs: trajectoryState.activeModel?.trainingPairs ?? 0,
        latest_evaluation: trajectoryState.latestEvaluation,
        score_integration: "When a model passes the time-held-out promotion gate, its forecast contributes 20% to Talent Radar and is logged prospectively.",
        limitations: [
          "This forecasts observed activity growth, not builder quality or probability of success.",
          "Historical clocks are BuilderScout capture times; prospective validation remains necessary.",
          "Missing sources are treated as missing evidence, not zero activity.",
        ],
      },
    ],
    candidate_research: [
      {
        id: "temporal_ridge_research_v1",
        status: "research_only",
        description: "Regularized time-held-out feature model using contemporaneous score, BQI, GitHub activity, and Farcaster reach.",
        promotion_policy: "Requires prospective output logging, verified availability clocks, minimum sample gates, and positive paired cluster-bootstrap improvement over baselines.",
      },
      {
        id: "survival_and_competing_outcomes",
        status: "not_implemented",
        description: "Future candidate: time-to-milestone model with competing outcomes; requires explicit, consistently recorded milestone events.",
      },
    ],
    trajectory_learning: {
      update_cadence: "daily after the builder snapshot cycle",
      latest_evaluation: trajectoryState.latestEvaluation,
      pending_score_publication_calibration_id: trajectoryState.pendingCalibrationId,
    },
  };
}

export async function getCorpusForecastsPage(
  entityRaw: unknown,
  sinceRaw: unknown,
  cursorRaw: unknown,
  limit: number,
) {
  const filters = parseFilters("forecasts", entityRaw, sinceRaw, cursorRaw, limit);
  const conditions = recordConditions(filters);
  const result = await withDatabaseRetry(
    () => db.execute(sql`
      WITH page AS (
        SELECT
          id,
          builder_id,
          observed_at,
          available_at,
          values,
          revision,
          model_version,
          calibration_run_id,
          (
            SELECT prior.id
            FROM corpus_builder_observations prior
            WHERE prior.builder_id = corpus_builder_observations.builder_id
              AND prior.observed_at = corpus_builder_observations.observed_at
              AND prior.revision < corpus_builder_observations.revision
            ORDER BY prior.revision DESC
            LIMIT 1
          ) AS prior_revision_id,
          CASE
            WHEN jsonb_typeof(COALESCE(values->'forecast.bqi_score', values->'model.bqi_score')) = 'number'
            THEN COALESCE(values->>'forecast.bqi_score', values->>'model.bqi_score')::double precision
            ELSE NULL
          END AS bqi_score
        FROM corpus_builder_observations
        WHERE ${conditions}
          AND jsonb_typeof(COALESCE(values->'forecast.bqi_score', values->'model.bqi_score')) = 'number'
        ORDER BY observed_at ASC, id ASC
        LIMIT ${limit + 1}
      )
      SELECT
        page.*,
          page.values->>'forecast.potential_progress_score' AS potential_progress_score,
          page.values->>'forecast.potential_model_version' AS potential_model_version,
        to_char((page.available_at + INTERVAL '30 days') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS target_at,
        outcome.id AS outcome_id,
        outcome.observed_at AS outcome_at,
        outcome.available_at AS outcome_available_at,
        outcome.revision AS outcome_revision,
        outcome.score AS outcome_score
      FROM page
      LEFT JOIN LATERAL (
        SELECT
          later.id,
          later.observed_at,
          later.available_at,
          later.revision,
          CASE WHEN jsonb_typeof(later.values->'obs.builder_score') = 'number'
            THEN (later.values->>'obs.builder_score')::double precision ELSE NULL END AS score
        FROM corpus_builder_observations later
        WHERE later.builder_id = page.builder_id
          AND later.observed_at >= page.available_at + INTERVAL '30 days'
          AND later.available_at <= now()
          AND jsonb_typeof(later.values->'obs.builder_score') = 'number'
        ORDER BY later.observed_at ASC, later.id ASC
        LIMIT 1
      ) outcome ON TRUE
      ORDER BY page.observed_at ASC, page.id ASC
    `),
    { label: "corpus forecast records" },
  );
  const rows = getRows(result);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const forecasts = page.map((row) => {
    const observation = ledgerToCorpusObservation({
      id: Number(row.id),
      observed_at: row.observed_at,
      available_at: row.available_at,
      values: row.values,
      revision: row.revision,
    });
    const targetAt = row.target_at ? timestamp(row.target_at) : new Date(new Date(row.available_at).getTime() + 30 * 86400_000).toISOString();
    const outcomeRef = row.outcome_id == null ? null : stableId("outcome", row.outcome_id);
    return {
      provider_id: "builderscout",
      record_id: stableId("forecast", row.id),
      record_type: "forecast",
      entity: `builder:${Number(row.builder_id)}`,
      model_id: FORECAST_MODEL_ID,
      model_version: row.model_version ?? null,
      calibration_run_id: row.calibration_run_id == null ? null : Number(row.calibration_run_id),
      lineage_status: row.model_version ? "recorded" : "unknown_legacy",
      run_id: stableId("snapshot", row.id),
      recorded_at: timestamp(row.available_at),
      availability: issueAvailability(row),
      origin: "builderscout_snapshot_pipeline",
      source_refs: [{ record_id: stableId("snapshot", row.id), role: "source_snapshot" }],
      supersedes_record_id: row.prior_revision_id == null ? null : stableId("forecast", row.prior_revision_id),
      task: {
        id: "builder_quality",
        target_channel: CORPUS_FORECAST_TARGET_CHANNEL,
        horizon: CORPUS_PREDICTION_HORIZON,
      },
      prediction: {
        channel: CORPUS_FORECAST_CHANNEL,
        value: observation.values[CORPUS_FORECAST_CHANNEL],
        unit: "points_0_100",
      },
      trajectory_potential_prediction: finite(row.potential_progress_score) == null ? null : {
        channel: "forecast.potential_progress_score",
        value: finite(row.potential_progress_score),
        unit: "index_0_100",
        model_version: row.potential_model_version ?? null,
        target_at: targetAt,
        interpretation: "50 means flat observed cross-source activity; not a success probability",
      },
      issued_at: observation.available_at,
      target_at: targetAt,
      evaluation_status: outcomeRef ? "outcome_observed" : new Date(targetAt) > new Date() ? "target_not_due" : "outcome_not_observed",
      outcome_ref: outcomeRef,
      source_ref: stableId("snapshot", row.id),
      revision: Number(row.revision),
    };
  });
  const last = page[page.length - 1];
  return {
    forecasts,
    next_cursor: hasMore && last ? encodeCursor({
      version: 1,
      kind: "forecasts",
      limit,
      entity: filters.entity,
      since: filters.since,
      afterAt: timestamp(last.observed_at),
      afterId: Number(last.id),
    }) : null,
    terminal: !hasMore,
    semantics: {
      target_rule: "first published obs.builder_score with observed_at >= issued_at + P30D",
      missing_outcome: "not observed in the published ledger; this is not evidence that an event failed to occur",
      publication_clock: "available_at is snapshot capture time, not a verified provider publication time",
    },
  };
}

export async function getCorpusOutcomesPage(
  entityRaw: unknown,
  sinceRaw: unknown,
  cursorRaw: unknown,
  limit: number,
) {
  const filters = parseFilters("outcomes", entityRaw, sinceRaw, cursorRaw, limit);
  const conditions = recordConditions(filters);
  const result = await withDatabaseRetry(
    () => db.execute(sql`
      SELECT
        id,
        builder_id,
        observed_at,
        available_at,
        values,
        revision,
        model_version,
        calibration_run_id,
        (
          SELECT prior.id
          FROM corpus_builder_observations prior
          WHERE prior.builder_id = current.builder_id
            AND prior.observed_at = current.observed_at
            AND prior.revision < current.revision
          ORDER BY prior.revision DESC
          LIMIT 1
        ) AS prior_revision_id
      FROM corpus_builder_observations
      AS current
      WHERE ${conditions}
        AND jsonb_typeof(values->'obs.builder_score') = 'number'
      ORDER BY observed_at ASC, id ASC
      LIMIT ${limit + 1}
    `),
    { label: "corpus outcome records" },
  );
  const rows = getRows(result);
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const outcomes = page.map((row) => {
    const observation = ledgerToCorpusObservation({
      id: Number(row.id),
      observed_at: row.observed_at,
      available_at: row.available_at,
      values: row.values,
      revision: row.revision,
    });
    return {
      provider_id: "builderscout",
      record_id: stableId("outcome", row.id),
      record_type: "outcome",
      entity: `builder:${Number(row.builder_id)}`,
      task_id: "builder_quality",
      target_channel: CORPUS_FORECAST_TARGET_CHANNEL,
      value: observation.values[CORPUS_FORECAST_TARGET_CHANNEL],
      unit: "points_0_100",
      observed_at: observation.timestamp,
      available_at: observation.available_at,
      availability_basis: "snapshot_capture_time",
      availability: {
        observed_at: observation.timestamp,
        available_at: observation.available_at,
        basis: "snapshot_capture_time",
        provider_publication_time: "not_recorded",
      },
      recorded_at: observation.available_at,
      origin: "builderscout_snapshot_pipeline",
      source_refs: [{ record_id: stableId("snapshot", row.id), role: "source_snapshot" }],
      supersedes_record_id: row.prior_revision_id == null ? null : stableId("outcome", row.prior_revision_id),
      revision: observation.revision,
      source_ref: stableId("snapshot", row.id),
      lineage_status: row.model_version ? "recorded" : "unknown_legacy",
    };
  });
  const last = page[page.length - 1];
  return {
    outcomes,
    next_cursor: hasMore && last ? encodeCursor({
      version: 1,
      kind: "outcomes",
      limit,
      entity: filters.entity,
      since: filters.since,
      afterAt: timestamp(last.observed_at),
      afterId: Number(last.id),
    }) : null,
    terminal: !hasMore,
    semantics: {
      target_channel: CORPUS_FORECAST_TARGET_CHANNEL,
      available_at: "snapshot capture time; provider publication time is not independently recorded",
    },
  };
}

async function computeCorpusEvaluationReport() {
  const result = await withDatabaseRetry(
    () => db.execute(sql`
      SELECT
        forecast.builder_id,
        forecast.available_at AS issued_at,
        outcome.available_at AS outcome_available_at,
        forecast.values,
        CASE WHEN jsonb_typeof(outcome.values->'obs.builder_score') = 'number'
          THEN (outcome.values->>'obs.builder_score')::double precision ELSE NULL END AS outcome
      FROM corpus_builder_observations forecast
      JOIN LATERAL (
        SELECT later.available_at, later.values
        FROM corpus_builder_observations later
        WHERE later.builder_id = forecast.builder_id
          AND later.observed_at >= forecast.available_at + INTERVAL '30 days'
          AND later.available_at <= now()
          AND jsonb_typeof(later.values->'obs.builder_score') = 'number'
        ORDER BY later.observed_at ASC, later.id ASC
        LIMIT 1
      ) outcome ON TRUE
      WHERE jsonb_typeof(COALESCE(forecast.values->'forecast.bqi_score', forecast.values->'model.bqi_score')) = 'number'
      ORDER BY forecast.available_at ASC
    `),
    { label: "corpus temporal evaluation data" },
  );
  const samples: EvaluationSample[] = getRows(result).flatMap((row) => {
    const values = row.values && typeof row.values === "object" && !Array.isArray(row.values)
      ? row.values as Record<string, unknown>
      : {};
    const cleaned = ledgerToCorpusObservation({
      id: 1,
      observed_at: row.issued_at as Date | string,
      available_at: row.issued_at as Date | string,
      values,
      revision: 1,
    }).values;
    const bqiScore = finite(cleaned[CORPUS_FORECAST_CHANNEL]);
    const outcome = finite(row.outcome);
    if (bqiScore == null || outcome == null) return [];
    return [{
      entityId: `builder:${Number(row.builder_id)}`,
      issuedAt: timestamp(row.issued_at as Date | string),
      outcomeAvailableAt: timestamp(row.outcome_available_at as Date | string),
      currentBuilderScore: finite(cleaned["obs.builder_score"]),
      bqiScore,
      githubContributions: finite(cleaned["obs.github_contributions"]),
      githubStars: finite(cleaned["obs.github_stars"]),
      githubRepositories: finite(cleaned["obs.github_repositories"]),
      farcasterFollowers: finite(cleaned["obs.farcaster_followers"]),
      outcome,
    }];
  });
  return evaluateTemporalCandidates(samples);
}

let evaluationCache: { cachedAt: number; report: Record<string, unknown> } | null = null;
let evaluationInFlight: Promise<Record<string, unknown>> | null = null;

export async function getCorpusEvaluationReport(): Promise<Record<string, unknown>> {
  if (evaluationCache && Date.now() - evaluationCache.cachedAt < 5 * 60 * 1000) {
    return evaluationCache.report;
  }
  if (!evaluationInFlight) {
    evaluationInFlight = computeCorpusEvaluationReport()
      .then((report) => {
        evaluationCache = { cachedAt: Date.now(), report };
        return report;
      })
      .finally(() => {
        evaluationInFlight = null;
      });
  }
  return evaluationInFlight;
}

export async function getCorpusManifest() {
  const result = await withDatabaseRetry(
    () => db.execute(sql`
      SELECT
        count(*)::bigint AS observation_count,
        count(DISTINCT builder_id)::bigint AS entity_count,
        count(*) FILTER (WHERE jsonb_typeof(COALESCE(values->'forecast.bqi_score', values->'model.bqi_score')) = 'number')::bigint AS forecast_count,
        count(*) FILTER (WHERE calibration_run_id IS NOT NULL AND model_version IS NOT NULL)::bigint AS lineage_recorded_count,
        to_char(min(available_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS first_available_at,
        to_char(max(available_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS last_available_at
      FROM corpus_builder_observations
    `),
    { label: "corpus live manifest" },
  );
  const row = getRows(result)[0] ?? {};
  return {
    manifest_version: "builderscout-live-manifest-v1",
    generated_at: new Date().toISOString(),
    api_version: CORPUS_API_VERSION,
    corpus: {
      entity_type: "builder",
      entity_count: Number(row.entity_count ?? 0),
      observation_count: Number(row.observation_count ?? 0),
      forecast_count: Number(row.forecast_count ?? 0),
      lineage_recorded_count: Number(row.lineage_recorded_count ?? 0),
      first_available_at: row.first_available_at ?? null,
      last_available_at: row.last_available_at ?? null,
    },
    snapshot: {
      frozen: false,
      snapshot_id: null,
      content_digest: null,
      status: "live_query_not_frozen",
      limitation: "A content-addressed, permission-scoped immutable bundle is not yet published; this manifest describes the live read-only corpus only.",
    },
    access: {
      read_only: true,
      permissions: ["public_aggregate_builder_scores", "public_aggregate_github_counts", "public_aggregate_farcaster_counts", "bqi_point_forecast"],
      excluded: ["credentials", "wallet_addresses", "account_ids", "raw_provider_payloads", "private_contact_data"],
    },
    training_eligible: false,
    clock_quality: "snapshot_capture_time_proxy; upstream publication clocks are not independently verified",
  };
}
