import { createHmac, timingSafeEqual } from "crypto";
import { asc, eq, gt, sql } from "drizzle-orm";
import { builderSnapshots, corpusBuilderObservations } from "@shared/schema";
import { db, withDatabaseRetry } from "../db";
import { duplicatedGithub } from "@shared/source-features";

export const CORPUS_API_VERSION = "corpus-api/v1";
export const CORPUS_PAGE_SIZE = 100;
export const CORPUS_MAX_PAGE_SIZE = 1000;
export const CORPUS_PREDICTION_HORIZON = "P30D";
export const CORPUS_PREDICTION_HORIZON_DAYS = 30;
export const CORPUS_TARGET_CADENCE = "P7D";
export const CORPUS_FORECAST_CHANNEL = "forecast.bqi_score";
export const CORPUS_FORECAST_TARGET_CHANNEL = "obs.builder_score";

const CURSOR_VERSION = 1;
const TRAINING_LICENSE = process.env.CORPUS_TRAINING_LICENSE?.trim() || "CC-BY-4.0";

export const CORPUS_CHANNELS = [
  {
    name: "obs.builder_score",
    class: "observed",
    unit: "points_0_100",
    availability_mode: "publication_time",
    license: TRAINING_LICENSE,
    log_scale: false,
    processing_level: "public_aggregate",
  },
  {
    name: "obs.github_contributions",
    class: "observed",
    unit: "count",
    availability_mode: "publication_time",
    license: TRAINING_LICENSE,
    log_scale: true,
    processing_level: "public_aggregate",
  },
  {
    name: "obs.github_stars",
    class: "observed",
    unit: "count",
    availability_mode: "publication_time",
    license: TRAINING_LICENSE,
    log_scale: true,
    processing_level: "public_aggregate",
  },
  {
    name: "obs.github_repositories",
    class: "observed",
    unit: "count",
    availability_mode: "publication_time",
    license: TRAINING_LICENSE,
    log_scale: true,
    processing_level: "public_aggregate",
  },
  {
    name: "obs.farcaster_followers",
    class: "observed",
    unit: "count",
    availability_mode: "publication_time",
    license: TRAINING_LICENSE,
    log_scale: true,
    processing_level: "public_aggregate",
  },
  {
    name: CORPUS_FORECAST_CHANNEL,
    class: "forecast",
    type: "forecast",
    kind: "forecast",
    unit: "points_0_100",
    availability_mode: "publication_time",
    license: TRAINING_LICENSE,
    log_scale: false,
    processing_level: "BuilderScout_model_output",
    model: "Builder Quality Index",
    prediction_horizon: CORPUS_PREDICTION_HORIZON,
    forecast_horizon: CORPUS_PREDICTION_HORIZON,
    horizon: CORPUS_PREDICTION_HORIZON,
    horizon_days: CORPUS_PREDICTION_HORIZON_DAYS,
    target_channel: CORPUS_FORECAST_TARGET_CHANNEL,
    target: CORPUS_FORECAST_TARGET_CHANNEL,
    target_definition: "BQI published at T is evaluated against the observed builder score at or after T+30d.",
    evaluation_status: "prospective_outcomes_accumulating",
  },
] as const;

type CursorKind = "entities" | "observations";

type EntityCursor = {
  v: typeof CURSOR_VERSION;
  kind: "entities";
  limit: number;
  afterId: number;
};

type ObservationCursor = {
  v: typeof CURSOR_VERSION;
  kind: "observations";
  limit: number;
  entity: string;
  since: string;
  afterAt: string;
  afterId: number;
};

type Cursor = EntityCursor | ObservationCursor;

export class CorpusApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 400,
  ) {
    super(message);
    this.name = "CorpusApiError";
  }
}

function cursorSecret(): string {
  const secret = process.env.CORPUS_CURSOR_SECRET || process.env.SESSION_SECRET;
  if (!secret) {
    throw new CorpusApiError("Corpus cursor signing is not configured", 500);
  }
  return secret;
}

function encodePart(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodePart(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

export function encodeCorpusCursor(cursor: Cursor): string {
  const payload = encodePart(JSON.stringify(cursor));
  const signature = createHmac("sha256", cursorSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function decodeCorpusCursor(
  value: string,
  expectedKind: CursorKind,
): Cursor {
  if (!value || value.length > 512) {
    throw new CorpusApiError("Invalid cursor");
  }

  const parts = value.split(".");
  if (parts.length !== 2) throw new CorpusApiError("Invalid cursor");
  const [payload, signature] = parts;
  const expectedSignature = createHmac("sha256", cursorSecret()).update(payload).digest("base64url");
  const provided = Buffer.from(signature, "base64url");
  const expected = Buffer.from(expectedSignature, "base64url");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    throw new CorpusApiError("Invalid cursor");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodePart(payload));
  } catch {
    throw new CorpusApiError("Invalid cursor");
  }
  if (!parsed || typeof parsed !== "object") throw new CorpusApiError("Invalid cursor");

  const cursor = parsed as Partial<Cursor>;
  if (cursor.v !== CURSOR_VERSION || cursor.kind !== expectedKind) {
    throw new CorpusApiError("Invalid cursor");
  }
  const limit = cursor.limit;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > CORPUS_MAX_PAGE_SIZE) {
    throw new CorpusApiError("Invalid cursor");
  }

  if (expectedKind === "entities") {
    if (!Number.isInteger((cursor as Partial<EntityCursor>).afterId) || (cursor as Partial<EntityCursor>).afterId! < 0) {
      throw new CorpusApiError("Invalid cursor");
    }
  } else {
    const observationCursor = cursor as Partial<ObservationCursor>;
    if (
      typeof observationCursor.entity !== "string" ||
      typeof observationCursor.since !== "string" ||
      typeof observationCursor.afterAt !== "string" ||
      !Number.isInteger(observationCursor.afterId) ||
      observationCursor.afterId! < 0 ||
      !isIsoTimestamp(observationCursor.since) ||
      !isIsoTimestamp(observationCursor.afterAt)
    ) {
      throw new CorpusApiError("Invalid cursor");
    }
  }
  return cursor as Cursor;
}

export function parsePageSize(raw: unknown): number {
  if (raw == null || raw === "") return CORPUS_PAGE_SIZE;
  if (Array.isArray(raw) || typeof raw !== "string" || !/^\d+$/.test(raw)) {
    throw new CorpusApiError("Invalid page size");
  }
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > CORPUS_MAX_PAGE_SIZE) {
    throw new CorpusApiError(`Page size must be between 1 and ${CORPUS_MAX_PAGE_SIZE}`);
  }
  return limit;
}

function parseCursorValue(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== "string") throw new CorpusApiError("Invalid cursor");
  return value;
}

export function isIsoTimestamp(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    && !Number.isNaN(new Date(value).getTime());
}

function parseEntityId(value: unknown): { canonical: string; builderId: number } {
  if (typeof value !== "string" || !/^builder:\d+$/.test(value)) {
    throw new CorpusApiError("Entity must be a builder:<id> value");
  }
  const builderId = Number(value.slice("builder:".length));
  if (!Number.isSafeInteger(builderId) || builderId <= 0) {
    throw new CorpusApiError("Entity must be a builder:<id> value");
  }
  return { canonical: `builder:${builderId}`, builderId };
}

function parseSince(value: unknown): { canonical: string } {
  if (typeof value !== "string" || !isIsoTimestamp(value)) {
    throw new CorpusApiError("since must be a full ISO-8601 timestamp with timezone");
  }
  // Preserve fractional seconds exactly. JavaScript Date truncates PostgreSQL
  // microseconds and would make a precision-sensitive lower bound inaccurate.
  return { canonical: value };
}

function finiteNumber(value: unknown): number | null {
  if (value == null) return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function sanitizedGithubValues(sourceValues: Record<string, unknown>) {
  let contributions = finiteNumber(sourceValues["obs.github_contributions"]);
  let stars = finiteNumber(sourceValues["obs.github_stars"]);
  let repositories = finiteNumber(sourceValues["obs.github_repositories"]);

  // A historical provider-mapping defect copied the contribution count into
  // all three GitHub channels. Keep the plausible contribution value, but do
  // not expose duplicated stars/repository values as independent signals.
  if (
    duplicatedGithub(contributions, stars, repositories)
  ) {
    if (contributions !== null && contributions >= 2_147_483_647) contributions = null;
    stars = null;
    repositories = null;
  }

  return { contributions, stars, repositories };
}

function corpusTimestamp(value: Date | string): string {
  if (typeof value === "string" && isIsoTimestamp(value)) return value;
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) {
    throw new CorpusApiError("Corpus contains an invalid observation timestamp", 500);
  }
  return timestamp.toISOString();
}

type CorpusLedgerRow = {
  id: number;
  observed_at: Date | string;
  available_at: Date | string;
  values: unknown;
  revision: unknown;
};

export function ledgerToCorpusObservation(row: CorpusLedgerRow) {
  const timestampIso = corpusTimestamp(row.observed_at);
  const availableAtIso = corpusTimestamp(row.available_at);
  const sourceValues = row.values && typeof row.values === "object" && !Array.isArray(row.values)
    ? row.values as Record<string, unknown>
    : {};
  const github = sanitizedGithubValues(sourceValues);
  const revision = finiteNumber(row.revision);
  if (revision == null || !Number.isInteger(revision) || revision < 1) {
    throw new CorpusApiError("Corpus contains an invalid revision", 500);
  }
  return {
    timestamp: timestampIso,
    values: {
      "obs.builder_score": finiteNumber(sourceValues["obs.builder_score"]),
      "obs.github_contributions": github.contributions,
      "obs.github_stars": github.stars,
      "obs.github_repositories": github.repositories,
      "obs.farcaster_followers": finiteNumber(sourceValues["obs.farcaster_followers"]),
      [CORPUS_FORECAST_CHANNEL]: finiteNumber(
        sourceValues[CORPUS_FORECAST_CHANNEL] ?? sourceValues["model.bqi_score"],
      ),
    },
    available_at: availableAtIso,
    ingested_at: availableAtIso,
    revision,
  };
}

export function getCorpusMeta() {
  return {
    version: CORPUS_API_VERSION,
    entity_kind: "builder",
    channels: CORPUS_CHANNELS,
    source: {
      name: "BuilderScout public builder snapshots",
      homepage: "https://builderscout.ai",
      readiness: "not_ready",
      readiness_reason: "Longitudinal history is accumulating; snapshot capture time is only a proxy for provider publication time and model promotion remains gated.",
      freshness: `Target full-roster heartbeat cadence is ${CORPUS_TARGET_CADENCE}; event-driven snapshots may occur between heartbeats.`,
    },
    links: {
      models: "/api/corpus/v1/models",
      forecasts: "/api/corpus/v1/forecasts",
      outcomes: "/api/corpus/v1/outcomes",
      evaluation: "/api/corpus/v1/evaluation",
      manifest: "/api/corpus/v1/manifest",
      mcp: "/mcp",
      developer_guide: "/developers",
    },
  };
}

export function getCorpusCapabilities() {
  return {
    version: CORPUS_API_VERSION,
    access: "public",
    authentication: "none",
    format: "json",
    entity_kind: "builder",
    pagination: {
      type: "opaque_cursor",
      default_page_size: CORPUS_PAGE_SIZE,
      max_page_size: CORPUS_MAX_PAGE_SIZE,
      terminal_page: {
        next_cursor: null,
        terminal: true,
      },
    },
    observations: {
      since: {
        required: true,
        format: "ISO-8601 timestamp with timezone",
        semantics: "inclusive lower bound; never clamped",
      },
      ordering: ["timestamp", "revision"],
      availability_timestamp: "available_at",
      ingestion_timestamp: "ingested_at",
      revisions: "append_only",
    },
    forecast: {
      channel: CORPUS_FORECAST_CHANNEL,
      type: "forecast",
      kind: "forecast",
      target_channel: CORPUS_FORECAST_TARGET_CHANNEL,
      target: CORPUS_FORECAST_TARGET_CHANNEL,
      prediction_horizon: CORPUS_PREDICTION_HORIZON,
      forecast_horizon: CORPUS_PREDICTION_HORIZON,
      horizon: CORPUS_PREDICTION_HORIZON,
      horizon_days: CORPUS_PREDICTION_HORIZON_DAYS,
      evaluation_status: "prospective_outcomes_accumulating",
      outcome_matching: "For each forecast published at T, use the first target observation at or after T+P30D for the same entity.",
    },
    model_records: {
      registry: "/api/corpus/v1/models",
      forecasts: "/api/corpus/v1/forecasts",
      outcomes: "/api/corpus/v1/outcomes",
      evaluation: "/api/corpus/v1/evaluation",
      manifest: "/api/corpus/v1/manifest",
      model_lineage_recorded_for_new_snapshots: true,
      legacy_lineage: "unknown_when_not_recorded",
      availability_clock_basis: "snapshot_capture_time_proxy",
    },
    agent_interface: {
      protocol: "Model Context Protocol",
      transport: "stateless_streamable_http_json",
      endpoint: "/mcp",
      access: "read_only",
    },
    cadence: {
      target: CORPUS_TARGET_CADENCE,
      scope: "full_roster",
      event_driven_updates: true,
    },
    readiness: "not_ready",
  };
}

/**
 * Populate the immutable corpus ledger for snapshots that predate the
 * mirroring hook. This is intentionally idempotent so multiple production
 * instances can perform the first backfill concurrently during a rollout.
 */
export async function backfillCorpusFromSnapshots(): Promise<number> {
  const missingCheck = await withDatabaseRetry(
    () => db.execute(sql`
      SELECT EXISTS (
        SELECT 1
        FROM ${builderSnapshots} source
        WHERE NOT EXISTS (
          SELECT 1
          FROM ${corpusBuilderObservations} observation
          WHERE observation.source_snapshot_id = source.id
        )
      ) AS has_missing
    `),
    { label: "corpus snapshot backfill completeness check" },
  );
  const missingRows = (missingCheck as unknown as {
    rows?: Array<{ has_missing: boolean | string }>;
  }).rows ?? [];
  if (missingRows[0]?.has_missing === false || missingRows[0]?.has_missing === "false") {
    return 0;
  }

  const result = await withDatabaseRetry(
    () => db.execute(sql`
      WITH ranked AS (
        SELECT
          source.*,
          ROW_NUMBER() OVER (
            PARTITION BY source.builder_id, source.snapshot_at
            ORDER BY source.id
          )::integer AS revision
        FROM ${builderSnapshots} source
      )
      INSERT INTO ${corpusBuilderObservations} (
        builder_id,
        observed_at,
        available_at,
        revision,
        values,
        source_snapshot_id,
        model_version,
        calibration_run_id
      )
      SELECT
        ranked.builder_id,
        ranked.snapshot_at AT TIME ZONE 'UTC',
        ranked.snapshot_at AT TIME ZONE 'UTC',
        ranked.revision,
        jsonb_build_object(
          'obs.builder_score', ranked.score,
          'obs.github_contributions', ranked.github_contributions,
          'obs.github_stars', ranked.github_stars,
          'obs.github_repositories', ranked.github_repos,
          'obs.farcaster_followers', ranked.farcaster_followers,
          'model.bqi_score', ranked.bqi_score
        ),
        ranked.id,
        ranked.model_version,
        ranked.calibration_run_id
      FROM ranked
      ON CONFLICT DO NOTHING
      RETURNING id
    `),
    { label: "corpus snapshot backfill" },
  );

  const rows = (result as unknown as { rows?: unknown[] }).rows ?? [];
  return rows.length;
}

export async function getCorpusEntitiesPage(cursorValue: unknown, requestedLimit: number) {
  const cursorString = parseCursorValue(cursorValue);
  const cursor = cursorString == null
    ? null
    : decodeCorpusCursor(cursorString, "entities") as EntityCursor;
  if (cursor && cursor.limit !== requestedLimit) {
    throw new CorpusApiError("Cursor does not match the requested page size");
  }

  const rows = await withDatabaseRetry(async () => {
    const query = db
      .selectDistinct({ builderId: corpusBuilderObservations.builderId })
      .from(corpusBuilderObservations)
      .where(cursor ? gt(corpusBuilderObservations.builderId, cursor.afterId) : sql`true`)
      .orderBy(asc(corpusBuilderObservations.builderId))
      .limit(requestedLimit + 1);
    return query;
  }, { label: "corpus entities" });

  const hasMore = rows.length > requestedLimit;
  const page = hasMore ? rows.slice(0, requestedLimit) : rows;
  const nextCursor = hasMore && page.length > 0
    ? encodeCorpusCursor({
      v: CURSOR_VERSION,
      kind: "entities",
      limit: requestedLimit,
      afterId: page[page.length - 1].builderId,
    })
    : null;

  return {
    entities: page.map(row => ({ id: `builder:${row.builderId}` })),
    next_cursor: nextCursor,
    terminal: !hasMore,
  };
}

export async function getCorpusObservationsPage(
  entityValue: unknown,
  sinceValue: unknown,
  cursorValue: unknown,
  requestedLimit: number,
) {
  const entity = parseEntityId(entityValue);
  const since = parseSince(sinceValue);
  const cursorString = parseCursorValue(cursorValue);
  const cursor = cursorString == null
    ? null
    : decodeCorpusCursor(cursorString, "observations") as ObservationCursor;
  if (
    cursor &&
    (cursor.limit !== requestedLimit || cursor.entity !== entity.canonical || cursor.since !== since.canonical)
  ) {
    throw new CorpusApiError("Cursor does not match entity, since, or page size");
  }

  const builderExists = await withDatabaseRetry(
    () => db
      .select({ id: corpusBuilderObservations.id })
      .from(corpusBuilderObservations)
      .where(eq(corpusBuilderObservations.builderId, entity.builderId))
      .limit(1),
    { label: "corpus entity validation" },
  );
  if (builderExists.length === 0) {
    throw new CorpusApiError("Entity not found", 404);
  }

  const afterCondition = cursor
    ? sql`AND (
        observed_at > ${cursor.afterAt}::timestamptz
        OR (observed_at = ${cursor.afterAt}::timestamptz AND id > ${cursor.afterId})
      )`
    : sql``;
  const result = await withDatabaseRetry(
    () => db.execute(sql`
      SELECT
        id,
        to_char(observed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS observed_at,
        to_char(available_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS available_at,
        values,
        revision
      FROM corpus_builder_observations
      WHERE builder_id = ${entity.builderId}
        AND observed_at >= ${since.canonical}::timestamptz
      ${afterCondition}
      ORDER BY observed_at ASC, id ASC
      LIMIT ${requestedLimit + 1}
    `),
    { label: "corpus observations" },
  );

  const rawRows = Array.isArray(result) ? result : ((result as { rows?: unknown[] }).rows ?? []);
  const rows = rawRows as CorpusLedgerRow[];
  const hasMore = rows.length > requestedLimit;
  const page = hasMore ? rows.slice(0, requestedLimit) : rows;
  const observations = page.map(ledgerToCorpusObservation);
  const last = page[page.length - 1];
  const nextCursor = hasMore && last
    ? encodeCorpusCursor({
      v: CURSOR_VERSION,
      kind: "observations",
      limit: requestedLimit,
      entity: entity.canonical,
      since: since.canonical,
      afterAt: corpusTimestamp(last.observed_at),
      afterId: Number(last.id),
    })
    : null;

  return {
    observations,
    next_cursor: nextCursor,
    terminal: !hasMore,
  };
}