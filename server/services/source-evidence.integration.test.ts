import { randomUUID } from "crypto";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { builders, builderSourceObservations, builderSourceState } from "@shared/schema";
import { db, pool } from "../db";
import { storage } from "../storage";
import { recordSourceAttempt, sourceIdentity, trainingFeaturesAt, trainingReadiness } from "./source-evidence";
import { claimSourceJob, seedSourceQueue } from "./source-refresh";
import { credentialFeatures, measurement, type SourceAttempt } from "@shared/source-features";

describe("source evidence database invariants", () => {
  let id: number;
  beforeAll(async () => {
    if (process.env.NODE_ENV === "production") throw new Error("Development database tests only");
    const [b] = await db.insert(builders).values({
      talentId: `__source_test_${randomUUID()}`, displayName: "Source evidence test",
      githubHandle: "source-test", twitterHandle: "source-test",
      credentials: { farcasterHandle: "source-test", directTxCount: 5, twitterFollowers: 7 },
    }).returning();
    id = b.id;
  });
  afterAll(async () => {
    if (id) {
      await db.delete(builderSourceObservations).where(eq(builderSourceObservations.builderId, id));
      await db.delete(builderSourceState).where(eq(builderSourceState.builderId, id));
      await db.delete(builders).where(eq(builders.id, id));
    }
    await pool.end();
  });
  it("discovers the registered migration and starts/resumes its queue in a clean schema", async () => {
    // Exercise the same journal discovery used by the existing production migrator.
    const migrations = readMigrationFiles({ migrationsFolder: "migrations" });
    const migration = migrations.find(m => m.sql.some(statement => statement.includes("CREATE TABLE IF NOT EXISTS builder_source_observations")));
    expect(migration).toBeDefined();
    const client = await pool.connect();
    const namespace = `source_migration_test_${randomUUID().replace(/-/g, "")}`;
    try {
      await client.query("BEGIN");
      await client.query(`CREATE SCHEMA "${namespace}"`);
      await client.query(`SET LOCAL search_path TO "${namespace}"`);
      // Only the columns used by queue discovery; no existing evidence tables are visible.
      await client.query(`CREATE TABLE builders (
        id integer PRIMARY KEY,talent_id text,github_handle text,twitter_handle text,
        main_wallet text,credentials jsonb,settings jsonb
      )`);
      for (const statement of migration!.sql) await client.query(statement);
      await client.query("INSERT INTO builders (id,talent_id,github_handle) VALUES (1,'fresh-talent','fresh-github')");
      const isolated = drizzle(client);
      await seedSourceQueue(isolated);
      const first = await claimSourceJob("github", isolated);
      expect(first?.builderId).toBe(1);
      expect(await claimSourceJob("github", isolated)).toBeNull();
      await client.query("UPDATE builder_source_state SET lease_until=now()-interval '1 second' WHERE source='github'");
      const resumed = await claimSourceJob("github", isolated);
      expect(resumed?.builderId).toBe(1);
      expect(resumed?.token).not.toBe(first?.token);
      const tables = await client.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema=$1 AND table_name IN ('builder_source_observations','builder_source_state')", [namespace]);
      expect(tables.rows[0].n).toBe(2);
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  });
  it("concurrent source refreshes retain unrelated fields, and null is not a deletion", async () => {
    await Promise.all([
      storage.updateBuilderCredentials(id, { _source: "talent", fetchedAt: new Date().toISOString(), githubTotalContributions: 20, twitterFollowers: null }),
      storage.patchBuilderCredentials(id, { farcasterFollowers: 0, farcasterEnrichedAt: new Date().toISOString() }),
      storage.patchBuilderCredentials(id, { twitterFollowers: 9, twitterUpdatedAt: new Date().toISOString() }),
    ]);
    const b = await storage.getBuilderById(id);
    expect(b?.credentials).toMatchObject({ githubTotalContributions: 20, directTxCount: 5, twitterFollowers: 9, farcasterFollowers: 0 });
    await storage.updateBuilderCredentials(id, { _source: "talent", fetchedAt: new Date().toISOString(), farcasterFollowers: 500, githubStars: null });
    expect((await storage.getBuilderById(id))?.credentials?.farcasterFollowers).toBe(0);
  });
  it("records failures without replacing last good evidence, and freezes an as-of feature set", async () => {
    const builder = (await storage.getBuilderById(id))!;
    const attempt: SourceAttempt = {
      source: "github", identity: sourceIdentity(builder, "github"), status: "success",
      fetchedAt: new Date().toISOString(), raw: { githubRepositories: 4 },
      features: credentialFeatures({ githubRepositories: 4 }, "github"),
    };
    await recordSourceAttempt(id, attempt, { githubRepositories: 4 });
    const clock = await db.execute(sql`SELECT clock_timestamp()::text AS at`);
    const asOf = String(clock.rows[0].at);
    const before = await trainingFeaturesAt(id, asOf);
    await recordSourceAttempt(id, { ...attempt, fetchedAt: new Date().toISOString(), status: "failed", features: {}, error: "Provider HTTP 429" });
    expect((await storage.getBuilderById(id))?.credentials?.githubRepositories).toBe(4);
    expect(await trainingFeaturesAt(id, asOf)).toEqual(before);
    const laterClock = await db.execute(sql`SELECT clock_timestamp()::text AS at`);
    const later = await trainingFeaturesAt(id, String(laterClock.rows[0].at));
    expect(later.features.githubRepositories).toMatchObject({ value: 4, latestFetchStatus: "failed" });
  });
  it("rejects mismatched identities and preserves quarantine evidence without overwriting valid metrics", async () => {
    const b = (await storage.getBuilderById(id))!;
    await recordSourceAttempt(id, {
      source: "github", identity: { key: "impostor", confidence: "linked", basis: "wrong_response" },
      status: "success", fetchedAt: new Date().toISOString(), raw: {}, features: { githubRepositories: measurement(800) },
    }, { githubRepositories: 800 });
    expect((await storage.getBuilderById(id))?.credentials?.githubRepositories).toBe(4);
    await storage.updateBuilderCredentials(id, {
      fetchedAt: new Date().toISOString(), githubTotalContributions: 18, githubStars: 18, githubRepositories: 18,
    });
    expect((await storage.getBuilderById(id))?.credentials?.githubRepositories).toBe(4);
    const report = await trainingReadiness();
    expect(report.ready).toBe(false);
    expect(report.sources.find(s => s.source === "talent")?.quarantined).toBeGreaterThanOrEqual(1);
  });
  it("leases survive new callers, expired leases resume, and changed identities invalidate history only prospectively", async () => {
    await seedSourceQueue();
    // Restrict claims to the fixture without claiming other builders' work.
    await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(727201)`);
      await tx.execute(sql`UPDATE builder_source_state SET next_attempt_at=now()-interval '10 years', lease_until=NULL WHERE builder_id=${id} AND source='github'`);
    });
    const first = await claimSourceJob("github");
    expect(first?.builderId).toBe(id);
    await expect(recordSourceAttempt(id, {
      source: "github", identity: sourceIdentity((await storage.getBuilderById(id))!, "github"),
      status: "success", fetchedAt: new Date().toISOString(), raw: {}, features: {},
    }, {}, "not-the-lease")).rejects.toThrow("lease expired");
    await db.execute(sql`UPDATE builder_source_state SET lease_until=now()-interval '1 second' WHERE builder_id=${id} AND source='github'`);
    expect((await claimSourceJob("github"))?.builderId).toBe(id);
    await storage.updateBuilder(id, { githubHandle: "changed-source-test" });
    await seedSourceQueue();
    const clock = await db.execute(sql`SELECT clock_timestamp()::text AS at`);
    const featureSet = await trainingFeaturesAt(id, String(clock.rows[0].at));
    expect(featureSet.features.githubRepositories).toMatchObject({ eligible: false });
  });
});
