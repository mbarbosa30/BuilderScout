import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { builders, builderSourceObservations, builderSourceState, type Builder } from "@shared/schema";
import {
  FEATURE_VERSION, SOURCE_POLICIES, credentialFeatures, ownedCredentialPatch, fuseTrainingFeatures,
  type Source, type SourceAttempt, type Identity, type HistoricalEvidence,
} from "@shared/source-features";
import { isLocalProfileId, githubSignalsAllowed, githubCredentialsAllowed, withoutGithubCredentials } from "@shared/account-policy";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function sourceIdentity(builder: Builder, source: Source): Identity {
  const creds = builder.credentials as Record<string, unknown> | null;
  let key = source === "talent" ? (isLocalProfileId(builder.talentId) ? "" : builder.talentId) : source === "base" ? builder.mainWallet :
    source === "farcaster" ? creds?.farcasterHandle : source === "x" ? builder.twitterHandle : builder.githubHandle;
  const provider = ["npm", "hackernews", "tranco", "wayback"].includes(source) ? "github" : source === "base" ? "wallet" : source;
  const state = (builder.settings?.connections as Record<string, { status: string }> | undefined)?.[provider];
  if (state && state.status !== "connected") key = "";
  if (provider === "github" && !githubSignalsAllowed(builder)) key = "";
  return {
    key: typeof key === "string" ? key.trim().replace(/^@/, "").toLowerCase() : "",
    basis: source === "base" ? (builder.walletVerified ? "wallet_verified" : "stored_wallet") :
      source === "tranco" || source === "wayback" ? "owned_repository_homepage" :
      source === "farcaster" ? "explicit_farcaster_mapping" : `stored_${source === "talent" ? "talent_id" : source === "x" ? "twitter_handle" : "github_handle"}`,
    confidence: !key ? "unknown" : source === "tranco" || source === "wayback" ? "inferred" :
      source === "base" ? (builder.walletVerified ? "verified" : "inferred") : "linked",
  };
}

/** Call with the builder row locked. Observation and materialized evidence commit together. */
export async function persistAttempt(tx: Tx, builder: Builder, attempt: SourceAttempt,
  patch: Record<string, unknown> = {}, leaseToken?: string): Promise<Record<string, unknown>> {
  const expected = sourceIdentity(builder, attempt.source);
  await tx.insert(builderSourceState).values({
    builderId: builder.id, source: attempt.source, identityKey: expected.key,
  }).onConflictDoNothing();
  const [state] = await tx.select().from(builderSourceState).where(and(
    eq(builderSourceState.builderId, builder.id), eq(builderSourceState.source, attempt.source),
  )).for("update");
  // A worker whose lease expired cannot publish over a newer attempt.
  if (leaseToken && (state.leaseToken !== leaseToken || !state.leaseUntil || state.leaseUntil.getTime() < Date.now())) {
    throw new Error("Source refresh lease expired");
  }
  const fetched = new Date(attempt.fetchedAt);
  if (!Number.isFinite(fetched.getTime()) || fetched.getTime() > Date.now() + 1000) throw new Error("Invalid evidence fetch timestamp");
  const identityOkay = !!expected.key && expected.key === attempt.identity.key.toLowerCase();
  const status = identityOkay ? attempt.status : "identity_mismatch";
  const [observation] = await tx.insert(builderSourceObservations).values({
    builderId: builder.id, source: attempt.source, status, identity: attempt.identity,
    raw: attempt.raw, features: attempt.features, fetchedAt: fetched,
    // clock_timestamp is evaluated at insertion; never backdate availability to a provider event.
    availableAt: sql`clock_timestamp()`, version: FEATURE_VERSION, error: attempt.error ?? null,
  }).returning({ id: builderSourceObservations.id });
  const creds = { ...(builder.credentials as Record<string, unknown> ?? {}) };
  // Late completions remain in history but cannot roll current source state backward.
  if (state.lastAttemptAt && state.lastAttemptAt > fetched) return creds;
  const success = status === "success" || status === "partial";
  const failures = success ? 0 : state.failures + 1;
  const retryMs = success ? SOURCE_POLICIES[attempt.source].days * 86400000 :
    Math.min(86400000, 60000 * 2 ** Math.min(failures, 10));
  await tx.update(builderSourceState).set({
    identityKey: expected.key, status, lastAttemptAt: fetched,
    lastSuccessAt: success ? fetched : state.identityKey === expected.key ? state.lastSuccessAt : null,
    observationId: observation.id,
    successObservationId: success ? observation.id : state.identityKey === expected.key ? state.successObservationId : null,
    failures, error: attempt.error ?? null, nextAttemptAt: new Date(fetched.getTime() + retryMs),
    leaseToken: null, leaseUntil: null,
  }).where(and(eq(builderSourceState.builderId, builder.id), eq(builderSourceState.source, attempt.source)));
  if (!success || !identityOkay) return creds;
  const owners = { ...(creds._sourceOwners as Record<string, { source: Source; fetchedAt: string; identityKey: string }> ?? {}) };
  const quarantined = new Set(creds._quarantinedFields as string[] ?? []);
  for (const [key, feature] of Object.entries(attempt.features)) {
    if (feature.status === "quarantined" && (!owners[key] || owners[key].source === attempt.source)) quarantined.add(key);
  }
  for (const [key, value] of Object.entries(ownedCredentialPatch(attempt.source, patch))) {
    const owner = owners[key];
    const feature = attempt.features[key];
    if (feature && feature.status !== "observed") continue;
    if (owner) {
      if (Date.parse(owner.fetchedAt) > fetched.getTime()) continue;
      if (attempt.source === "talent" && owner.source !== "talent" &&
          fetched.getTime() - Date.parse(owner.fetchedAt) <= SOURCE_POLICIES[owner.source].days * 86400000) continue;
    } else if (attempt.source === "talent" && key.startsWith("farcaster") && creds.farcasterEnrichedAt &&
        fetched.getTime() - Date.parse(String(creds.farcasterEnrichedAt)) <= SOURCE_POLICIES.farcaster.days * 86400000) continue;
    creds[key] = value;
    quarantined.delete(key);
    owners[key] = { source: attempt.source, fetchedAt: attempt.fetchedAt, identityKey: expected.key };
  }
  creds._sourceOwners = owners;
  creds._quarantinedFields = Array.from(quarantined);
  return creds;
}

export async function recordSourceAttempt(builderId: number, attempt: SourceAttempt,
  patch: Record<string, unknown> = {}, leaseToken?: string) {
  return db.transaction(async tx => {
    const [builder] = await tx.select().from(builders).where(eq(builders.id, builderId)).for("update");
    if (!builder) throw new Error("Builder not found");
    const credentials = await persistAttempt(tx, builder, attempt, patch, leaseToken);
    const scoreOwner = (credentials._sourceOwners as Record<string, { fetchedAt: string }> | undefined)?.builderScore;
    const providerScore = attempt.source === "talent" && scoreOwner?.fetchedAt === attempt.fetchedAt &&
      typeof credentials.builderScore === "number" && Number.isFinite(credentials.builderScore) ? Math.round(credentials.builderScore) : undefined;
    const rankOwner = (credentials._sourceOwners as Record<string, { fetchedAt: string }> | undefined)?.builderScoreRank;
    const providerRank = attempt.source === "talent" && rankOwner?.fetchedAt === attempt.fetchedAt &&
      typeof credentials.builderScoreRank === "number" && Number.isFinite(credentials.builderScoreRank) ? Math.round(credentials.builderScoreRank) : undefined;
    await tx.update(builders).set({
      credentials, updatedAt: new Date(),
      ...(providerScore !== undefined ? { score: providerScore } : {}),
      ...(providerRank !== undefined ? { rankPosition: providerRank } : {}),
    }).where(eq(builders.id, builderId));
  });
}

/** Legacy ingestion entrypoints also enter the ledger; a stored spread is not fresh evidence. */
export async function fuseCredentialPatch(tx: Tx, builder: Builder, input: Record<string, unknown>) {
  if (!githubCredentialsAllowed(builder)) {
    input = withoutGithubCredentials(input);
    builder = { ...builder, credentials: withoutGithubCredentials(builder.credentials) };
  }
  const source = input._source === "talent" || input.fetchedAt ? "talent" :
    input.directEnrichedAt ? "base" : input.farcasterEnrichedAt ? "farcaster" :
      input.twitterUpdatedAt ? "x" : null;
  if (!source) {
    // Metadata/domain patches do not claim a provider fetch occurred.
    return { ...(builder.credentials as Record<string, unknown> ?? {}),
      ...Object.fromEntries(Object.entries(input).filter(([key, v]) => v != null && !key.startsWith("_"))) };
  }
  const owned = ownedCredentialPatch(source, input);
  const fetchedAt = String(source === "talent" ? input.fetchedAt : source === "base" ?
    input.directEnrichedAt : source === "farcaster" ? input.farcasterEnrichedAt : input.twitterUpdatedAt);
  const features = credentialFeatures(input, source);
  const clocks = input._sourceClocks as Record<string, string | null> | undefined;
  for (const [key, feature] of Object.entries(features)) feature.eventAt = clocks?.[key] ?? null;
  let creds = await persistAttempt(tx, builder, {
    source, identity: sourceIdentity(builder, source), status: "success", fetchedAt,
    features, raw: { metrics: owned, ...(source === "talent" ? { dataPoints: input._sourceDataPoints ?? [] } : {}) },
  }, owned);
  if (source === "talent" && typeof input._twitterFetchedAt === "string") {
    const xInput = { twitterFollowers: input.twitterFollowers, twitterUpdatedAt: input._twitterFetchedAt };
    creds = await persistAttempt(tx, { ...builder, credentials: creds }, {
      source: "x", identity: sourceIdentity(builder, "x"), status: "success", fetchedAt: input._twitterFetchedAt,
      features: credentialFeatures(xInput, "x"), raw: xInput,
    }, xInput);
  }
  return creds;
}

export async function trainingFeaturesAt(builderId: number, asOf: string) {
  const result = await db.execute(sql`
    WITH eligible AS (
      SELECT *
      FROM builder_source_observations
      WHERE builder_id=${builderId} AND available_at <= ${asOf}::timestamptz AND fetched_at <= ${asOf}::timestamptz
    ), ranked AS (
      SELECT *,row_number() OVER (PARTITION BY source ORDER BY fetched_at DESC,available_at DESC,id DESC) AS rn FROM eligible
    ), feature_latest AS (
      SELECT e.id,row_number() OVER (PARTITION BY e.source,f.key ORDER BY e.fetched_at DESC,e.available_at DESC,e.id DESC) AS feature_rn
      FROM eligible e CROSS JOIN LATERAL jsonb_each(e.features) f
      WHERE e.status IN ('success','partial') AND f.value->>'status' IN ('observed','quarantined')
    )
    SELECT id,source,status,identity,raw,features,error,fetched_at::text,available_at::text,version
    FROM ranked WHERE rn=1 OR id IN (SELECT id FROM feature_latest WHERE feature_rn=1)
    ORDER BY source,fetched_at,id`);
  const rows = result.rows.map(r => ({
    ...r, fetchedAt: String(r.fetched_at), availableAt: String(r.available_at),
  })) as unknown as HistoricalEvidence[];
  return { builderId, ...fuseTrainingFeatures(rows, asOf), sourceObservations: rows };
}

export async function trainingReadiness() {
  const result = await db.execute(sql`
    SELECT s.source,count(*)::int AS total,
      count(s.last_attempt_at)::int AS attempted,
      count(*) FILTER (WHERE s.last_success_at > now() -
        CASE s.source WHEN 'talent' THEN interval '3 days' WHEN 'farcaster' THEN interval '3 days'
          WHEN 'npm' THEN interval '30 days' WHEN 'hackernews' THEN interval '30 days'
          WHEN 'tranco' THEN interval '30 days' WHEN 'wayback' THEN interval '30 days' ELSE interval '7 days' END)::int AS fresh,
      count(*) FILTER (WHERE s.status NOT IN ('pending','success','partial'))::int AS failed,
      count(*) FILTER (WHERE s.last_success_at IS NULL)::int AS missing,
      count(*) FILTER (WHERE s.last_success_at <= now() -
        CASE s.source WHEN 'talent' THEN interval '3 days' WHEN 'farcaster' THEN interval '3 days'
          WHEN 'npm' THEN interval '30 days' WHEN 'hackernews' THEN interval '30 days'
          WHEN 'tranco' THEN interval '30 days' WHEN 'wayback' THEN interval '30 days' ELSE interval '7 days' END)::int AS stale,
      count(*) FILTER (WHERE s.next_attempt_at <= now())::int AS backlog,
      count(*) FILTER (WHERE o.features::text LIKE '%"quarantined"%')::int AS quarantined,
      max(s.last_success_at)::text AS last_success_at,
      (array_agg(s.error ORDER BY s.last_attempt_at DESC) FILTER (WHERE s.error IS NOT NULL))[1] AS last_error
    FROM builder_source_state s JOIN builders b ON b.id=s.builder_id
    LEFT JOIN builder_source_observations o ON o.id=s.observation_id GROUP BY s.source`);
  const [{ totalBuilders }] = await db.select({ totalBuilders: sql<number>`count(*)::int` }).from(builders);
  const familiesResult = await db.execute(sql`
    SELECT family,count(DISTINCT builder_id)::int AS builders FROM (
      SELECT s.builder_id,
        CASE WHEN s.source='github' THEN 'code' WHEN s.source IN ('farcaster','x') THEN 'social'
          WHEN s.source='base' THEN 'onchain' ELSE 'adoption' END AS family
      FROM builder_source_state s JOIN builders b ON b.id=s.builder_id
      JOIN builder_source_observations o ON o.id=s.success_observation_id
      WHERE s.source<>'talent' AND o.identity->>'confidence' IN ('linked','verified')
        AND o.identity->>'key'=s.identity_key AND s.status<>'identity_mismatch'
        AND s.last_success_at > now() - CASE WHEN s.source='farcaster' THEN interval '3 days'
          WHEN s.source IN ('npm','hackernews','tranco','wayback') THEN interval '30 days' ELSE interval '7 days' END
        AND EXISTS (SELECT 1 FROM jsonb_each(o.features) f WHERE f.value->>'status'='observed')
    ) coverage GROUP BY family`);
  return {
    version: FEATURE_VERSION, asOf: new Date().toISOString(), totalBuilders, ready: false,
    blockers: [
      "Legacy observations lack source availability and identity evidence; no historical clocks were invented.",
      "Inspect source backlog, freshness, identity confidence, and quarantines before selecting a training cohort.",
      "Labels, cohort split, and prospective validation are not established by this report.",
      "Refresh timers only run while the app is awake; autoscale idle time can increase backlog.",
      "Unverified wallets and self-declared website associations are not training-eligible identity evidence.",
    ],
    families: familiesResult.rows,
    sources: Object.entries(SOURCE_POLICIES).map(([source, policy]) => {
      const row = result.rows.find(r => r.source === source);
      const attempted = Number(row?.attempted ?? 0), fresh = Number(row?.fresh ?? 0);
      return { source, ...policy, mode: source === "base" && !process.env.ALCHEMY_API_KEY ? "unavailable" : policy.mode,
        total: Number(row?.total ?? 0), attempted, fresh,
        stale: Number(row?.stale ?? 0), missing: Number(row?.missing ?? 0), failed: Number(row?.failed ?? 0),
        backlog: Number(row?.backlog ?? 0), quarantined: Number(row?.quarantined ?? 0),
        lastSuccessAt: row?.last_success_at ?? null, lastError: row?.last_error ?? null };
    }),
  };
}
