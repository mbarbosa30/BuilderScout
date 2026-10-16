import { randomUUID } from "crypto";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { builders, type Builder } from "@shared/schema";
import { SOURCE_POLICIES, type Source } from "@shared/source-features";
import { recordSourceAttempt, sourceIdentity } from "./source-evidence";
import { collectSource, SourceFetchError } from "./source-collectors";
import { runWithTracking } from "./system-health";

/** Progress lives in Postgres, not an array offset or process-local timer. */
type QueueDatabase = Pick<typeof db, "execute">;

export async function seedSourceQueue(executor: QueueDatabase = db) {
  await executor.execute(sql`
    WITH changed AS (
    INSERT INTO builder_source_state(builder_id,source,identity_key)
    SELECT b.id,src.source,lower(regexp_replace(trim(coalesce(src.identity,'')),'^@',''))
    FROM builders b CROSS JOIN LATERAL (VALUES
      ('talent',CASE WHEN b.talent_id ~* '^(wallet|local|manual)_' THEN '' ELSE b.talent_id END,'talent'),
      ('github',b.github_handle,'github'),
      ('farcaster',b.credentials->>'farcasterHandle','farcaster'),('x',b.twitter_handle,'x'),
      ('base',b.main_wallet,'wallet'),('npm',b.github_handle,'github'),('hackernews',b.github_handle,'github'),
      ('tranco',b.github_handle,'github'),('wayback',b.github_handle,'github')
     ) AS original(source,raw_identity,provider)
     CROSS JOIN LATERAL (SELECT original.source,
       CASE WHEN original.provider='github' AND NOT COALESCE((
           (b.settings->'connections'->'github'->>'status'='connected'
             AND lower(b.settings->'connections'->'github'->>'identity')=lower(original.raw_identity))
           OR (b.settings->'connections'->'github' IS NULL AND b.talent_id !~* '^(wallet|local|manual)_')
         ),false) THEN ''
         WHEN b.settings->'connections'->original.provider->>'status' IN ('unverified','disconnected')
         THEN '' ELSE original.raw_identity END AS identity) src
    LEFT JOIN builder_source_state existing ON existing.builder_id=b.id AND existing.source=src.source
    WHERE (trim(coalesce(src.identity,''))<>'' OR existing.builder_id IS NOT NULL)
      AND (existing.builder_id IS NULL OR existing.identity_key<>lower(regexp_replace(trim(coalesce(src.identity,'')),'^@','')))
    ON CONFLICT (builder_id,source) DO UPDATE SET
      identity_key=excluded.identity_key, status='pending', last_success_at=NULL,
      success_observation_id=NULL,next_attempt_at=now(),lease_token=NULL,lease_until=NULL
    WHERE builder_source_state.identity_key<>excluded.identity_key
    RETURNING builder_id,source,identity_key,(xmax=0) AS inserted)
    INSERT INTO builder_source_observations(builder_id,source,status,identity,raw,features,fetched_at,available_at,version,error)
    SELECT builder_id,source,'identity_mismatch',
      jsonb_build_object('key',identity_key,'basis','identity_changed','confidence','unknown'),
      '{}'::jsonb,'{}'::jsonb,clock_timestamp(),clock_timestamp(),'source-features/v1','Source identity changed'
    FROM changed WHERE NOT inserted`);
}

export async function claimSourceJob(source: Source, executor: QueueDatabase = db) {
  const token = randomUUID();
  const result = await executor.execute(sql`
    WITH due AS (
      SELECT s.builder_id,s.source FROM builder_source_state s JOIN builders b ON b.id=s.builder_id
      WHERE s.source=${source} AND s.next_attempt_at<=now()
        AND s.identity_key<>''
        AND (s.lease_until IS NULL OR s.lease_until<now())
      ORDER BY s.next_attempt_at,s.last_attempt_at NULLS FIRST,s.builder_id
      FOR UPDATE OF s SKIP LOCKED LIMIT 1
    )
    UPDATE builder_source_state s SET lease_token=${token},lease_until=now()+interval '10 minutes'
    FROM due WHERE s.builder_id=due.builder_id AND s.source=due.source
    RETURNING s.builder_id`);
  const id = Number(result.rows[0]?.builder_id);
  return id ? { builderId: id, token } : null;
}

let running = false;
export async function runSourceRefreshPass() {
  if (running) return;
  running = true;
  try {
    await seedSourceQueue();
    // Hard per-pass limits bound calls, and oldest-due ordering prevents high-score starvation.
    // A 60-second pass serves >=4,320 Talent/FC identities per day when the server is running.
    for (const source of Object.keys(SOURCE_POLICIES) as Source[]) {
      if (source === "x" || (source === "base" && !process.env.ALCHEMY_API_KEY)) continue;
      const budget = source === "talent" || source === "farcaster" ? 3 : 1;
      for (let i = 0; i < budget; i++) {
        const job = await claimSourceJob(source);
        if (!job) break;
        const [builder] = await db.select().from(builders).where(sql`${builders.id}=${job.builderId}`);
        if (!builder) continue; // Deleted builders cannot be claimed in the next pass.
        try {
          const { attempt, patch } = await collectSource(builder, source);
          await recordSourceAttempt(builder.id, attempt, patch, job.token);
        } catch (error) {
          // Never persist request URLs or provider payloads containing configured credentials.
          const status = error instanceof SourceFetchError ? error.status : "failed";
          const message = error instanceof SourceFetchError ? error.message : `${source} collector failed`;
          await recordSourceAttempt(builder.id, {
            source, identity: sourceIdentity(builder as Builder, source), status,
            fetchedAt: new Date().toISOString(), raw: {}, features: {}, error: message,
          }, {}, job.token);
        }
      }
    }
  } finally { running = false; }
}

let timer: ReturnType<typeof setInterval> | undefined;
export function startSourceRefreshService() {
  if (timer) return;
  const tick = () => runWithTracking("source-refresh", runSourceRefreshPass)
    .catch(() => console.error("[source-refresh] Pass failed; durable leases expire and jobs resume"));
  // This is a wake-up mechanism, not the queue. Autoscale idle time is visible as backlog.
  setTimeout(tick, process.env.NODE_ENV === "production" ? 30000 : 600000).unref();
  timer = setInterval(tick, 60000);
  timer.unref();
}
