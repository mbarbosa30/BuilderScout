import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, and, sql } from "drizzle-orm";
import * as schema from "@shared/schema";
import { users } from "@shared/models/auth";
import {
  scoutBalances,
  builders,
  builderMarketStats,
  marketPositions,
  marketTransactions,
  marketScoreHistory,
} from "@shared/schema";

const TEST_PREFIX = "__conctest__";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

function testUserId(n: number) {
  return `${TEST_PREFIX}user_${n}`;
}
const testTalentId = `${TEST_PREFIX}talent_1`;

async function cleanup() {
  await db.delete(marketTransactions).where(sql`${marketTransactions.userId} LIKE ${TEST_PREFIX + "%"}`);
  await db.delete(marketPositions).where(sql`${marketPositions.userId} LIKE ${TEST_PREFIX + "%"}`);
  await db.delete(marketScoreHistory).where(sql`${marketScoreHistory.builderId} IN (SELECT id FROM builders WHERE talent_id = ${testTalentId})`);
  await db.delete(builderMarketStats).where(sql`${builderMarketStats.builderId} IN (SELECT id FROM builders WHERE talent_id = ${testTalentId})`);
  await db.delete(scoutBalances).where(sql`${scoutBalances.userId} LIKE ${TEST_PREFIX + "%"}`);
  await db.delete(users).where(sql`${users.id} LIKE ${TEST_PREFIX + "%"}`);
  await db.delete(builders).where(eq(builders.talentId, testTalentId));
}

async function createTestBuilder(): Promise<number> {
  const [b] = await db
    .insert(builders)
    .values({
      talentId: testTalentId,
      displayName: "Concurrency Test Builder",
      tags: [],
    })
    .returning();
  return b.id;
}

async function seedBalance(userId: string, amount: number) {
  await db.insert(users).values({
    id: userId,
    email: `${userId}@example.test`,
    role: "user",
    emailVerified: true,
  }).onConflictDoNothing();
  await db.insert(scoutBalances).values({
    userId,
    balance: amount,
    totalDeposited: amount,
    totalWithdrawn: 0,
    lastClaimedAt: null,
  });
}

async function seedClaimedBalance(userId: string, amount: number) {
  await db.insert(users).values({
    id: userId,
    email: `${userId}@example.test`,
    role: "user",
    emailVerified: true,
  }).onConflictDoNothing();
  await db.insert(scoutBalances).values({
    userId,
    balance: amount,
    totalDeposited: amount,
    totalWithdrawn: 0,
    lastClaimedAt: new Date(),
  });
}

async function getBalance(userId: string): Promise<number> {
  const [row] = await db.select().from(scoutBalances).where(eq(scoutBalances.userId, userId));
  return row?.balance ?? 0;
}

async function countTransactions(userId: string, type: string): Promise<number> {
  const rows = await db
    .select()
    .from(marketTransactions)
    .where(and(eq(marketTransactions.userId, userId), eq(marketTransactions.type, type)));
  return rows.length;
}

async function callClaimInitialBalance(userId: string): Promise<{ ok: boolean; error?: string }> {
  const { claimInitialBalance } = await import("./talent-market");
  try {
    await claimInitialBalance(userId);
    return { ok: true };
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function callLockScout(
  userId: string,
  builderId: number,
  amount: number
): Promise<{ ok: boolean; error?: string }> {
  const { lockScout } = await import("./talent-market");
  try {
    await lockScout(userId, builderId, amount);
    return { ok: true };
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function callUnlockScout(
  userId: string,
  builderId: number,
  shares: number
): Promise<{ ok: boolean; error?: string }> {
  const { unlockScout } = await import("./talent-market");
  try {
    await unlockScout(userId, builderId, shares);
    return { ok: true };
  } catch (e: unknown) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

describe("Market concurrency integration tests", () => {
  let builderId: number;

  beforeAll(async () => {
    await cleanup();
    builderId = await createTestBuilder();
  });

  afterAll(async () => {
    await cleanup();
    await pool.end();
  });

  beforeEach(async () => {
    await db.delete(marketTransactions).where(sql`${marketTransactions.userId} LIKE ${TEST_PREFIX + "%"}`);
    await db.delete(marketPositions).where(sql`${marketPositions.userId} LIKE ${TEST_PREFIX + "%"}`);
    await db.delete(marketScoreHistory).where(sql`${marketScoreHistory.builderId} = ${builderId}`);
    await db.delete(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));
    await db.delete(scoutBalances).where(sql`${scoutBalances.userId} LIKE ${TEST_PREFIX + "%"}`);
  });

  describe("claimInitialBalance concurrency", () => {
    it("exactly one of 5 concurrent claims succeeds", async () => {
      const userId = testUserId(1);
      await seedBalance(userId, 0);

      const results = await Promise.all(
        Array.from({ length: 5 }, () => callClaimInitialBalance(userId))
      );

      const successes = results.filter((r) => r.ok);
      const failures = results.filter((r) => !r.ok);

      expect(successes.length).toBe(1);
      expect(failures.length).toBe(4);
      failures.forEach((f) => {
        expect(f.error).toContain("Already claimed");
      });

      const balance = await getBalance(userId);
      expect(balance).toBe(1000);
    });

    it("concurrent claims by different users each succeed independently", async () => {
      const userIds = [testUserId(10), testUserId(11), testUserId(12)];
      for (const uid of userIds) {
        await seedBalance(uid, 0);
      }

      const results = await Promise.all(
        userIds.map((uid) => callClaimInitialBalance(uid))
      );

      expect(results.every((r) => r.ok)).toBe(true);

      for (const uid of userIds) {
        const balance = await getBalance(uid);
        expect(balance).toBe(1000);
      }
    });
  });

  describe("lockScout concurrency", () => {
    it("allows backing a builder without a builder code", async () => {
      const userId = testUserId(23);
      await seedClaimedBalance(userId, 100);

      const result = await callLockScout(userId, builderId, 10);

      expect(result.ok).toBe(true);
      expect(await getBalance(userId)).toBeLessThan(100);
      expect(await countTransactions(userId, "lock")).toBe(1);
    });

    it("concurrent locks do not overspend balance", async () => {
      const userId = testUserId(2);
      const startingBalance = 100;
      await seedClaimedBalance(userId, startingBalance);

      const results = await Promise.all(
        Array.from({ length: 5 }, () => callLockScout(userId, builderId, 30))
      );

      const successes = results.filter((r) => r.ok).length;
      const failures = results.filter((r) => !r.ok).length;

      expect(successes).toBeGreaterThanOrEqual(1);
      expect(successes).toBeLessThanOrEqual(3);
      expect(successes + failures).toBe(5);

      const finalBalance = await getBalance(userId);
      expect(finalBalance).toBeGreaterThanOrEqual(0);
      expect(finalBalance).toBeCloseTo(startingBalance - successes * 30, 1);

      const txCount = await countTransactions(userId, "lock");
      expect(txCount).toBe(successes);
    });

    it("concurrent locks from different users for same builder all succeed", async () => {
      const userIds = [testUserId(20), testUserId(21), testUserId(22)];
      for (const uid of userIds) {
        await seedClaimedBalance(uid, 100);
      }

      const results = await Promise.all(
        userIds.map((uid) => callLockScout(uid, builderId, 10))
      );

      expect(results.every((r) => r.ok)).toBe(true);

      for (const uid of userIds) {
        const balance = await getBalance(uid);
        expect(balance).toBeLessThan(100);
        expect(balance).toBeGreaterThan(0);
      }
    });
  });

  describe("unlockScout concurrency", () => {
    it("concurrent unlocks do not over-sell shares", async () => {
      const userId = testUserId(3);
      await seedClaimedBalance(userId, 500);

      const lockResult = await callLockScout(userId, builderId, 100);
      expect(lockResult.ok).toBe(true);

      const [pos] = await db
        .select()
        .from(marketPositions)
        .where(
          and(
            eq(marketPositions.userId, userId),
            eq(marketPositions.builderId, builderId)
          )
        );
      expect(pos).toBeTruthy();
      const totalShares = pos.shares;
      expect(totalShares).toBeGreaterThan(0);

      const sellPortion = totalShares * 0.3;

      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          callUnlockScout(userId, builderId, sellPortion)
        )
      );

      const successes = results.filter((r) => r.ok).length;
      const failures = results.filter((r) => !r.ok).length;

      expect(successes).toBeGreaterThanOrEqual(1);
      expect(successes).toBeLessThanOrEqual(3);
      expect(successes + failures).toBe(5);

      const [finalPos] = await db
        .select()
        .from(marketPositions)
        .where(
          and(
            eq(marketPositions.userId, userId),
            eq(marketPositions.builderId, builderId)
          )
        );

      if (finalPos) {
        expect(finalPos.shares).toBeGreaterThanOrEqual(0);
        expect(finalPos.shares).toBeLessThan(totalShares);
      }

      const [stats] = await db
        .select()
        .from(builderMarketStats)
        .where(eq(builderMarketStats.builderId, builderId));
      if (stats) {
        expect(stats.totalShares).toBeGreaterThanOrEqual(0);
        expect(stats.totalScoutLocked).toBeGreaterThanOrEqual(0);
      }

      const txCount = await countTransactions(userId, "unlock");
      expect(txCount).toBe(successes);
    });

    it("full concurrent sell-alls result in exactly one full exit", async () => {
      const userId = testUserId(4);
      await seedClaimedBalance(userId, 500);

      const lockResult = await callLockScout(userId, builderId, 50);
      expect(lockResult.ok).toBe(true);

      const [pos] = await db
        .select()
        .from(marketPositions)
        .where(
          and(
            eq(marketPositions.userId, userId),
            eq(marketPositions.builderId, builderId)
          )
        );
      const totalShares = pos.shares;

      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          callUnlockScout(userId, builderId, totalShares)
        )
      );

      const successes = results.filter((r) => r.ok).length;
      expect(successes).toBe(1);

      const remaining = await db
        .select()
        .from(marketPositions)
        .where(
          and(
            eq(marketPositions.userId, userId),
            eq(marketPositions.builderId, builderId)
          )
        );
      expect(remaining.length).toBe(0);

      const txCount = await countTransactions(userId, "unlock");
      expect(txCount).toBe(1);
    });
  });
});
