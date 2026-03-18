import { db } from "../db";
import pg from "pg";
import {
  scoutBalances, marketPositions, builderMarketStats,
  marketScoreHistory, marketTransactions, builders,
  builderSnapshots,
  type ScoutBalance, type MarketPosition, type BuilderMarketStats,
  type MarketScoreHistory, type MarketTransaction,
  type Builder, type BuilderSnapshot,
} from "@shared/schema";
import { eq, desc, asc, and, gte, sql, count as drizzleCount } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";
import { computeBqi, buildPopulationArrays } from "./scoring";
import { computeTalentRadarBatch } from "./talentRadar";

const INITIAL_CLAIM_AMOUNT = 1000;
const BUILDER_BUY_FEE_RATE = 0.01;
const UNLOCK_BURN_FEE_RATE = 0.01;
const MIN_SCORE_RATIO = 0.01;

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function getScoreRatio(normalizedScore: number): number {
  return Math.max(MIN_SCORE_RATIO, normalizedScore / 100);
}

function computeTotalConvictionValue(allStats: BuilderMarketStats[]): number {
  let total = 0;
  for (const s of allStats) {
    if (s.totalShares > 0) {
      total += s.totalShares * getScoreRatio(s.normalizedScore);
    }
  }
  return total;
}

function computeConvictionUnitPrice(
  builderScore: number,
  globalPool: number,
  totalConvictionValue: number,
): number {
  if (totalConvictionValue <= 0 || globalPool <= 0) return getScoreRatio(builderScore);
  return round4(getScoreRatio(builderScore) * globalPool / totalConvictionValue);
}

function redistributePool(
  allStats: BuilderMarketStats[],
  globalPool: number,
  txDb: Parameters<Parameters<typeof db.transaction>[0]>[0],
): Promise<void> {
  const totalCV = computeTotalConvictionValue(allStats);
  const updates: Promise<unknown>[] = [];
  for (const stat of allStats) {
    if (stat.totalShares <= 0) {
      updates.push(
        txDb.update(builderMarketStats).set({
          totalScoutLocked: 0,
          sharePrice: getScoreRatio(stat.normalizedScore),
          updatedAt: new Date(),
        }).where(eq(builderMarketStats.id, stat.id))
      );
      continue;
    }
    const builderPoolShare = totalCV > 0
      ? round4(stat.totalShares * getScoreRatio(stat.normalizedScore) / totalCV * globalPool)
      : 0;
    const newSharePrice = stat.totalShares > 0 ? round4(builderPoolShare / stat.totalShares) : getScoreRatio(stat.normalizedScore);
    updates.push(
      txDb.update(builderMarketStats).set({
        totalScoutLocked: builderPoolShare,
        sharePrice: newSharePrice,
        updatedAt: new Date(),
      }).where(eq(builderMarketStats.id, stat.id))
    );
  }
  return Promise.all(updates).then(() => {});
}

async function checkPoolInvariant(
  txDb: Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db,
  context: string,
): Promise<void> {
  const allStats = await txDb.select().from(builderMarketStats);
  const globalPool = allStats.reduce((s, stat) => s + stat.totalScoutLocked, 0);
  const allPositions = await txDb.select().from(marketPositions);

  let totalPositionValue = 0;
  for (const pos of allPositions) {
    const stats = allStats.find(s => s.builderId === pos.builderId);
    if (!stats || stats.totalShares <= 0) continue;
    const posValue = pos.shares * stats.sharePrice;
    totalPositionValue += posValue;
  }

  const diff = Math.abs(globalPool - totalPositionValue);
  const tolerance = Math.max(1, globalPool * 0.001);
  if (diff > tolerance) {
    console.warn(
      `[pool-invariant] ${context}: MISMATCH globalPool=${globalPool.toFixed(2)} positionValues=${totalPositionValue.toFixed(2)} diff=${diff.toFixed(4)}`
    );
  }
}

export async function getOrCreateBalance(userId: string): Promise<ScoutBalance> {
  const [existing] = await db.select().from(scoutBalances).where(eq(scoutBalances.userId, userId));
  if (existing) return existing;
  const [created] = await db.insert(scoutBalances).values({
    userId,
    balance: 0,
    totalDeposited: 0,
    totalWithdrawn: 0,
  }).returning();
  return created;
}

export async function claimInitialBalance(userId: string): Promise<ScoutBalance> {
  const bal = await getOrCreateBalance(userId);
  if (bal.lastClaimedAt) {
    throw new Error("Already claimed initial balance");
  }
  const result = await db.update(scoutBalances).set({
    balance: round4(bal.balance + INITIAL_CLAIM_AMOUNT),
    totalDeposited: round4(bal.totalDeposited + INITIAL_CLAIM_AMOUNT),
    lastClaimedAt: new Date(),
    updatedAt: new Date(),
  }).where(and(eq(scoutBalances.userId, userId), sql`${scoutBalances.lastClaimedAt} IS NULL`)).returning();
  if (result.length === 0) {
    throw new Error("Already claimed initial balance");
  }
  return result[0];
}

export async function adminAdjustBalance(userId: string, amount: number, reason: string): Promise<ScoutBalance> {
  const bal = await getOrCreateBalance(userId);
  const newBalance = round4(bal.balance + amount);
  if (newBalance < 0) throw new Error("Adjustment would result in negative balance");
  const updates: Partial<Pick<ScoutBalance, "balance" | "updatedAt" | "totalDeposited" | "totalWithdrawn">> = {
    balance: newBalance,
    updatedAt: new Date(),
  };
  if (amount > 0) updates.totalDeposited = round4(bal.totalDeposited + amount);
  else updates.totalWithdrawn = round4(bal.totalWithdrawn + Math.abs(amount));
  const [updated] = await db.update(scoutBalances).set(updates).where(eq(scoutBalances.userId, userId)).returning();
  return updated;
}

export async function adminSeedBuilderPool(builderId: number, amount: number, adminUserId: string = "system_admin"): Promise<{
  stats: BuilderMarketStats;
  transaction: MarketTransaction;
  sharesMinted: number;
}> {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Amount must be a positive number");
  if (amount < 1) throw new Error("Minimum seed amount is 1 SCOUT");

  const [builder] = await db.select().from(builders).where(eq(builders.id, builderId));
  if (!builder) throw new Error("Builder not found");
  if (!builder.builderCode) throw new Error("Builder does not have a builder code");

  return await db.transaction(async (tx) => {
    let [stats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId)).for("update");
    if (!stats) {
      const [created] = await tx.insert(builderMarketStats).values({
        builderId,
        totalScoutLocked: 0,
        totalShares: 0,
        sharePrice: 1,
        normalizedScore: 0,
        backersCount: 0,
      }).onConflictDoNothing().returning();
      if (created) {
        stats = created;
      } else {
        [stats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId)).for("update");
      }
    }

    const allStats = await tx.select().from(builderMarketStats);
    const globalPool = allStats.reduce((s, st) => s + st.totalScoutLocked, 0);
    const scoreRatio = getScoreRatio(stats.normalizedScore);
    const sharesMinted = round4(amount / scoreRatio);

    const newTotalShares = round4(stats.totalShares + sharesMinted);
    const newGlobalPool = globalPool + amount;

    await tx.update(builderMarketStats).set({
      totalShares: newTotalShares,
      updatedAt: new Date(),
    }).where(eq(builderMarketStats.id, stats.id));

    const updatedAllStats = await tx.select().from(builderMarketStats);
    const idx = updatedAllStats.findIndex(s => s.builderId === builderId);
    if (idx >= 0) {
      updatedAllStats[idx] = { ...updatedAllStats[idx], totalShares: newTotalShares };
    }
    await redistributePool(updatedAllStats, newGlobalPool, tx);

    const [transaction] = await tx.insert(marketTransactions).values({
      userId: adminUserId,
      builderId,
      type: "admin_seed",
      scoutAmount: amount,
      shares: sharesMinted,
      pricePerShare: scoreRatio,
    }).returning();

    await recalculateNormalizedScores(tx);

    const [updatedStats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));

    return { stats: updatedStats, transaction, sharesMinted };
  });
}

const CONVICTION_WEIGHT = 0.55;
const INTELLIGENCE_WEIGHT = 0.45;

const BIS_TALENT_WEIGHT = 0.15;
const BIS_BQI_WEIGHT = 0.25;
const BIS_SNAPSHOT_BQI_WEIGHT = 0.15;
const BIS_RADAR_WEIGHT = 0.30;
const BIS_GROWTH_WEIGHT = 0.15;

const LOCK_ACTIVITY_MAX_BOOST = 10;
const HOLDINGS_REFERENCE_AMOUNT = 10000;
const HOLDINGS_MAX_BOOST = 5;

async function computeBuilderIntelligenceScores(
  builderIds: number[],
  txDb: Parameters<Parameters<typeof db.transaction>[0]>[0],
): Promise<Map<number, number>> {
  const bisMap = new Map<number, number>();
  if (builderIds.length === 0) return bisMap;

  const allBuilderRows = await txDb.select().from(builders);
  const marketBuilderRows = allBuilderRows.filter(b =>
    builderIds.includes(b.id)
  );

  if (marketBuilderRows.length === 0) return bisMap;

  const pop = buildPopulationArrays(allBuilderRows);

  const allSnapshots = await txDb
    .select()
    .from(builderSnapshots)
    .where(
      sql`${builderSnapshots.builderId} IN (${sql.join(
        builderIds.map(id => sql`${id}`),
        sql`, `
      )})`
    )
    .orderBy(asc(builderSnapshots.snapshotAt));

  const radarResults = computeTalentRadarBatch(
    marketBuilderRows,
    allSnapshots,
  );
  const radarMap = new Map<number, number>();
  for (const r of radarResults) {
    radarMap.set(r.builderId, r.radarScore);
  }

  const snapshotsByBuilder = new Map<number, BuilderSnapshot[]>();
  for (const snap of allSnapshots) {
    const existing = snapshotsByBuilder.get(snap.builderId) ?? [];
    existing.push(snap);
    snapshotsByBuilder.set(snap.builderId, existing);
  }

  for (const builder of marketBuilderRows) {
    const talentScore = (builder.score ?? 0) / 100;

    const bqiResult = computeBqi(builder, pop);
    const bqiScore = bqiResult.bqi / 100;

    const radarScore = (radarMap.get(builder.id) ?? 0) / 100;

    const snaps = snapshotsByBuilder.get(builder.id) ?? [];

    let snapshotBqiScore = bqiScore;
    if (snaps.length > 0) {
      const sorted = [...snaps].sort(
        (a, b) => new Date(a.snapshotAt).getTime() - new Date(b.snapshotAt).getTime()
      );
      const latestBqi = sorted[sorted.length - 1].bqiScore;
      if (latestBqi != null) {
        snapshotBqiScore = latestBqi / 100;
      }
    }

    let growthFactor = 0.5;
    if (snaps.length >= 2) {
      const sorted = [...snaps].sort(
        (a, b) => new Date(a.snapshotAt).getTime() - new Date(b.snapshotAt).getTime()
      );
      const first = sorted[0];
      const last = sorted[sorted.length - 1];

      let improvements = 0;
      let totalChecks = 0;
      const checkGrowth = (firstVal: number | null, lastVal: number | null) => {
        totalChecks++;
        if ((lastVal ?? 0) > (firstVal ?? 0)) improvements++;
      };
      checkGrowth(first.githubContributions, last.githubContributions);
      checkGrowth(first.githubStars, last.githubStars);
      checkGrowth(first.farcasterFollowers, last.farcasterFollowers);
      checkGrowth(first.onchainContractTx, last.onchainContractTx);
      checkGrowth(first.onchainContractsDeployed, last.onchainContractsDeployed);
      checkGrowth(first.score, last.score);
      checkGrowth(first.bqiScore, last.bqiScore);

      growthFactor = totalChecks > 0 ? improvements / totalChecks : 0.5;
    }

    const bis = Math.min(100, Math.max(0, Math.round(
      (BIS_TALENT_WEIGHT * talentScore +
       BIS_BQI_WEIGHT * bqiScore +
       BIS_SNAPSHOT_BQI_WEIGHT * snapshotBqiScore +
       BIS_RADAR_WEIGHT * radarScore +
       BIS_GROWTH_WEIGHT * growthFactor) * 100
    )));

    bisMap.set(builder.id, bis);
  }

  return bisMap;
}

async function recalculateNormalizedScores(txDb: Parameters<Parameters<typeof db.transaction>[0]>[0]): Promise<void> {
  const allStats = await txDb.select().from(builderMarketStats);
  const totalConvictionUnits = allStats.reduce((sum: number, s: BuilderMarketStats) => sum + s.totalShares, 0);
  const globalPool = allStats.reduce((s: number, stat: BuilderMarketStats) => s + stat.totalScoutLocked, 0);

  const builderIds = allStats.map(s => s.builderId);
  const bisMap = await computeBuilderIntelligenceScores(builderIds, txDb);

  const holdingsMap = new Map<number, number>();
  if (builderIds.length > 0) {
    const builderUserIds = builderIds.map(id => `builder_${id}`);
    const balRows = await txDb.select().from(scoutBalances)
      .where(sql`${scoutBalances.userId} IN (${sql.join(builderUserIds.map(uid => sql`${uid}`), sql`, `)})`);
    for (const row of balRows) {
      const match = row.userId.match(/^builder_(\d+)$/);
      if (match) {
        holdingsMap.set(parseInt(match[1], 10), row.balance);
      }
    }
  }

  const allBis = Array.from(bisMap.values());
  const maxBis = Math.max(...allBis, 1);

  const rawScores: Array<{ id: number; raw: number }> = [];
  for (const stat of allStats) {
    const convictionPct = totalConvictionUnits > 0
      ? (stat.totalShares / totalConvictionUnits) * 100
      : 0;

    let lockActivityBoost = 0;
    if (globalPool > 0) {
      const lockPct = (stat.totalScoutLocked / globalPool) * 100;
      lockActivityBoost = Math.min(LOCK_ACTIVITY_MAX_BOOST, lockPct * 0.1);
    }

    const bisPct = ((bisMap.get(stat.builderId) ?? 0) / maxBis) * 100;

    const builderHoldings = holdingsMap.get(stat.builderId) ?? 0;
    const holdingsBoost = Math.min(
      HOLDINGS_MAX_BOOST,
      (Math.log(1 + builderHoldings / HOLDINGS_REFERENCE_AMOUNT) / Math.log(2)) * HOLDINGS_MAX_BOOST
    );

    const blended =
      CONVICTION_WEIGHT * (convictionPct + lockActivityBoost) +
      INTELLIGENCE_WEIGHT * (bisPct + holdingsBoost);
    rawScores.push({ id: stat.id, raw: blended });
  }

  const totalRaw = rawScores.reduce((s, r) => s + r.raw, 0);
  for (const entry of rawScores) {
    const normalized = totalRaw > 0 ? (entry.raw / totalRaw) * 100 : 0;
    await txDb.update(builderMarketStats).set({
      normalizedScore: round4(normalized),
      updatedAt: new Date(),
    }).where(eq(builderMarketStats.id, entry.id));
  }

  const updatedStats = await txDb.select().from(builderMarketStats);
  const newGlobalPool = updatedStats.reduce((s, stat) => s + stat.totalScoutLocked, 0);
  await redistributePool(updatedStats, newGlobalPool, txDb);
}

export async function lockScout(userId: string, builderId: number, amount: number): Promise<{
  position: MarketPosition;
  stats: BuilderMarketStats;
  transaction: MarketTransaction;
  builderFee: number;
}> {
  if (amount <= 0) throw new Error("Amount must be positive");
  if (amount < 1) throw new Error("Minimum lock amount is 1 SCOUT");

  const [builder] = await db.select().from(builders).where(eq(builders.id, builderId));
  if (!builder) throw new Error("Builder not found");
  if (!builder.builderCode) throw new Error("Builder does not have a builder code. Only verified builders can be backed.");

  const builderFee = round4(amount * BUILDER_BUY_FEE_RATE);
  const amountToPool = round4(amount * (1 - BUILDER_BUY_FEE_RATE));

  return await db.transaction(async (tx) => {
    const [bal] = await tx.select().from(scoutBalances).where(eq(scoutBalances.userId, userId)).for("update");
    if (!bal) throw new Error("No balance record. Claim initial balance first.");
    if (bal.balance < amount) throw new Error("Insufficient SCOUT balance");

    const allStats = await tx.select().from(builderMarketStats).orderBy(asc(builderMarketStats.id)).for("update");

    let stats = allStats.find(s => s.builderId === builderId);
    if (!stats) {
      const [created] = await tx.insert(builderMarketStats).values({
        builderId,
        totalScoutLocked: 0,
        totalShares: 0,
        sharePrice: 1,
        normalizedScore: 0,
        backersCount: 0,
      }).onConflictDoNothing().returning();
      if (created) {
        stats = created;
        allStats.push(created);
      } else {
        const [existing] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId)).for("update");
        stats = existing;
        allStats.push(existing);
      }
    }

    const globalPool = allStats.reduce((s, st) => s + st.totalScoutLocked, 0);
    const scoreRatio = getScoreRatio(stats.normalizedScore);

    const unitsToMint = round4(amountToPool / scoreRatio);

    await tx.update(scoutBalances).set({
      balance: round4(bal.balance - amount),
      updatedAt: new Date(),
    }).where(eq(scoutBalances.userId, userId));

    if (builderFee > 0) {
      const builderUserId = `builder_${builderId}`;
      const [builderBal] = await tx.select().from(scoutBalances).where(eq(scoutBalances.userId, builderUserId));
      if (builderBal) {
        await tx.update(scoutBalances).set({
          balance: round4(builderBal.balance + builderFee),
          totalDeposited: round4(builderBal.totalDeposited + builderFee),
          updatedAt: new Date(),
        }).where(eq(scoutBalances.userId, builderUserId));
      } else {
        await tx.insert(scoutBalances).values({
          userId: builderUserId,
          balance: builderFee,
          totalDeposited: builderFee,
          totalWithdrawn: 0,
        });
      }
    }

    const newTotalShares = round4(stats.totalShares + unitsToMint);
    const newGlobalPool = globalPool + amountToPool;

    const [existingPos] = await tx.select().from(marketPositions)
      .where(and(eq(marketPositions.userId, userId), eq(marketPositions.builderId, builderId)));

    const backersCountDelta = existingPos ? 0 : 1;

    await tx.update(builderMarketStats).set({
      totalShares: newTotalShares,
      backersCount: stats.backersCount + backersCountDelta,
      updatedAt: new Date(),
    }).where(eq(builderMarketStats.id, stats.id));

    const freshAllStats = await tx.select().from(builderMarketStats);
    await redistributePool(freshAllStats, newGlobalPool, tx);

    let position: MarketPosition;
    if (existingPos) {
      const newShares = round4(existingPos.shares + unitsToMint);
      const newTotalLocked = round4(existingPos.totalScoutLocked + amountToPool);
      const newAvgEntry = round4(newTotalLocked / newShares);
      const [updated] = await tx.update(marketPositions).set({
        shares: newShares,
        totalScoutLocked: newTotalLocked,
        avgEntryPrice: newAvgEntry,
        updatedAt: new Date(),
      }).where(eq(marketPositions.id, existingPos.id)).returning();
      position = updated;
    } else {
      const [created] = await tx.insert(marketPositions).values({
        userId,
        builderId,
        shares: unitsToMint,
        totalScoutLocked: amountToPool,
        avgEntryPrice: scoreRatio,
      }).returning();
      position = created;
    }

    const [transaction] = await tx.insert(marketTransactions).values({
      userId,
      builderId,
      type: "lock",
      scoutAmount: amount,
      shares: unitsToMint,
      pricePerShare: scoreRatio,
      builderFee,
    }).returning();

    await recalculateNormalizedScores(tx);
    await checkPoolInvariant(tx, "lockScout");

    const [updatedStats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));

    return { position, stats: updatedStats, transaction, builderFee };
  });
}

export async function unlockScout(userId: string, builderId: number, sharesToSell: number): Promise<{
  position: MarketPosition | null;
  stats: BuilderMarketStats;
  transaction: MarketTransaction;
  scoutReturned: number;
  burnAmount: number;
  netReturned: number;
}> {
  if (sharesToSell <= 0) throw new Error("Shares must be positive");

  return await db.transaction(async (tx) => {
    const [pos] = await tx.select().from(marketPositions)
      .where(and(eq(marketPositions.userId, userId), eq(marketPositions.builderId, builderId)))
      .for("update");

    if (!pos || pos.shares <= 0) throw new Error("No position found");
    if (sharesToSell > pos.shares * 1.001) throw new Error("Cannot sell more shares than owned");

    const actualUnitsToSell = round4(Math.min(sharesToSell, pos.shares));

    await tx.select().from(builderMarketStats).orderBy(asc(builderMarketStats.id)).for("update");

    const [stats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));
    if (!stats) throw new Error("Builder market stats not found");

    const currentPrice = stats.totalShares > 0 ? stats.sharePrice : 0;
    const grossReturned = round4(actualUnitsToSell * currentPrice);
    const burnAmount = round4(grossReturned * UNLOCK_BURN_FEE_RATE);
    const netReturned = round4(grossReturned - burnAmount);

    const [bal] = await tx.select().from(scoutBalances).where(eq(scoutBalances.userId, userId)).for("update");
    if (!bal) throw new Error("No balance record found");

    await tx.update(scoutBalances).set({
      balance: round4(bal.balance + netReturned),
      updatedAt: new Date(),
    }).where(eq(scoutBalances.userId, userId));

    const newTotalShares = round4(Math.max(0, stats.totalShares - actualUnitsToSell));
    const remainingShares = round4(pos.shares - actualUnitsToSell);
    const isFullExit = remainingShares < 0.001;

    await tx.update(builderMarketStats).set({
      totalShares: newTotalShares,
      backersCount: isFullExit ? Math.max(0, stats.backersCount - 1) : stats.backersCount,
      updatedAt: new Date(),
    }).where(eq(builderMarketStats.id, stats.id));

    const allStats = await tx.select().from(builderMarketStats);
    const oldGlobalPool = allStats.reduce((s, st) => s + st.totalScoutLocked, 0);
    const newGlobalPool = Math.max(0, oldGlobalPool - grossReturned);
    await redistributePool(allStats, newGlobalPool, tx);

    let position: MarketPosition | null = null;
    if (isFullExit) {
      await tx.delete(marketPositions).where(eq(marketPositions.id, pos.id));
    } else {
      const proportionSold = actualUnitsToSell / pos.shares;
      const scoutRemoved = round4(pos.totalScoutLocked * proportionSold);
      const [updated] = await tx.update(marketPositions).set({
        shares: remainingShares,
        totalScoutLocked: round4(pos.totalScoutLocked - scoutRemoved),
        updatedAt: new Date(),
      }).where(eq(marketPositions.id, pos.id)).returning();
      position = updated;
    }

    const [transaction] = await tx.insert(marketTransactions).values({
      userId,
      builderId,
      type: "unlock",
      scoutAmount: grossReturned,
      shares: actualUnitsToSell,
      pricePerShare: currentPrice,
      burnAmount,
    }).returning();

    await recalculateNormalizedScores(tx);
    await checkPoolInvariant(tx, "unlockScout");

    const [updatedStats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));

    return { position, stats: updatedStats, transaction, scoutReturned: grossReturned, burnAmount, netReturned };
  });
}

export async function getUserPositions(userId: string): Promise<Array<{
  position: MarketPosition;
  builder: { id: number; displayName: string; imageUrl: string | null; score: number | null; twitterHandle: string | null };
  currentPrice: number;
  currentValue: number;
  pnl: number;
  pnlPercent: number;
}>> {
  const positions = await db.select().from(marketPositions)
    .where(eq(marketPositions.userId, userId))
    .orderBy(desc(marketPositions.updatedAt));

  const results = [];
  for (const pos of positions) {
    const [builder] = await db.select().from(builders).where(eq(builders.id, pos.builderId));
    if (!builder) continue;
    const [stats] = await db.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, pos.builderId));
    const currentPrice = stats && stats.totalShares > 0 ? stats.sharePrice : 0;
    const currentValue = round4(pos.shares * currentPrice);
    const pnl = round4(currentValue - pos.totalScoutLocked);
    const pnlPercent = pos.totalScoutLocked > 0 ? round4((pnl / pos.totalScoutLocked) * 100) : 0;

    results.push({
      position: pos,
      builder: {
        id: builder.id,
        displayName: builder.displayName,
        imageUrl: builder.imageUrl,
        score: builder.score,
        twitterHandle: builder.twitterHandle,
      },
      currentPrice,
      currentValue,
      pnl,
      pnlPercent,
    });
  }

  return results;
}

export async function getBuilderMarketData(builderId: number): Promise<{
  stats: BuilderMarketStats;
  builder: { id: number; displayName: string; imageUrl: string | null; score: number | null; twitterHandle: string | null };
} | null> {
  const [builder] = await db.select().from(builders).where(eq(builders.id, builderId));
  if (!builder) return null;
  let [stats] = await db.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));
  if (!stats) {
    const [created] = await db.insert(builderMarketStats).values({
      builderId,
      totalScoutLocked: 0,
      totalShares: 0,
      sharePrice: 1,
      normalizedScore: 0,
      backersCount: 0,
    }).returning();
    stats = created;
  }
  return {
    stats,
    builder: {
      id: builder.id,
      displayName: builder.displayName,
      imageUrl: builder.imageUrl,
      score: builder.score,
      twitterHandle: builder.twitterHandle,
    },
  };
}

export async function getMarketLeaderboard(limit = 50, offset = 0): Promise<Array<{
  stats: BuilderMarketStats;
  builder: { id: number; displayName: string; imageUrl: string | null; score: number | null; twitterHandle: string | null; mainRole: string | null; builderCode: string | null };
  priceChange24h: number;
  sparkline7d: number[];
  talentScore: number;
  marketCap: number;
  volume24h: number;
  builderFeeEarned: number;
}>> {
  const rows = await db
    .select({
      stats: builderMarketStats,
      builderId: builders.id,
      displayName: builders.displayName,
      imageUrl: builders.imageUrl,
      score: builders.score,
      twitterHandle: builders.twitterHandle,
      mainRole: builders.mainRole,
      builderCode: builders.builderCode,
    })
    .from(builderMarketStats)
    .innerJoin(builders, and(
      eq(builderMarketStats.builderId, builders.id),
      sql`${builders.builderCode} IS NOT NULL`,
      sql`${builderMarketStats.totalScoutLocked} > 0`
    ))
    .orderBy(desc(builderMarketStats.normalizedScore))
    .limit(limit)
    .offset(offset);

  const builderIds = rows.map(r => r.builderId);
  const prevPriceMap = new Map<number, number>();
  const sparklineMap = new Map<number, number[]>();
  const volume24hMap = new Map<number, number>();
  const feeEarnedMap = new Map<number, number>();

  if (builderIds.length > 0) {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const historyRows = await db
      .select({
        builderId: marketScoreHistory.builderId,
        sharePrice: marketScoreHistory.sharePrice,
        recordedAt: marketScoreHistory.recordedAt,
      })
      .from(marketScoreHistory)
      .where(
        and(
          sql`${marketScoreHistory.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`,
          sql`${marketScoreHistory.recordedAt} >= ${since}`
        )
      )
      .orderBy(asc(marketScoreHistory.recordedAt));

    for (const hr of historyRows) {
      if (!sparklineMap.has(hr.builderId)) {
        sparklineMap.set(hr.builderId, []);
      }
      sparklineMap.get(hr.builderId)!.push(hr.sharePrice);
    }

    const olderResult = await db.execute(sql`
      SELECT DISTINCT ON (builder_id) builder_id, share_price
      FROM market_score_history
      WHERE builder_id IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})
        AND recorded_at < NOW() - INTERVAL '20 hours'
      ORDER BY builder_id, recorded_at DESC
    `);
    const olderRows = olderResult.rows as Array<{ builder_id: number; share_price: number }>;

    for (const hr of olderRows) {
      prevPriceMap.set(hr.builder_id, hr.share_price);
    }

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const volumeRows = await db.select({
      builderId: marketTransactions.builderId,
      totalVolume: sql<number>`COALESCE(SUM(${marketTransactions.scoutAmount}), 0)`.as("total_volume"),
    }).from(marketTransactions)
      .where(
        and(
          sql`${marketTransactions.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`,
          sql`${marketTransactions.createdAt} >= ${since24h}`,
          sql`${marketTransactions.type} IN ('lock', 'unlock')`
        )
      )
      .groupBy(marketTransactions.builderId);

    for (const vr of volumeRows) {
      volume24hMap.set(vr.builderId, Number(vr.totalVolume));
    }

    const feeRows = await db.select({
      builderId: marketTransactions.builderId,
      totalFees: sql<number>`COALESCE(SUM(${marketTransactions.builderFee}), 0)`.as("total_fees"),
    }).from(marketTransactions)
      .where(
        and(
          sql`${marketTransactions.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`,
          sql`${marketTransactions.builderFee} > 0`
        )
      )
      .groupBy(marketTransactions.builderId);

    for (const fr of feeRows) {
      feeEarnedMap.set(fr.builderId, Number(fr.totalFees));
    }
  }

  return rows.map(row => {
    const prevPrice = prevPriceMap.get(row.builderId);
    const currentPrice = row.stats.sharePrice;
    const priceChange24h = prevPrice != null && prevPrice > 0
      ? ((currentPrice - prevPrice) / prevPrice) * 100
      : 0;
    const sparkline = sparklineMap.get(row.builderId) ?? [];
    if (sparkline.length === 0 || sparkline[sparkline.length - 1] !== currentPrice) {
      sparkline.push(currentPrice);
    }
    return {
      stats: row.stats,
      builder: {
        id: row.builderId,
        displayName: row.displayName,
        imageUrl: row.imageUrl,
        score: row.score,
        twitterHandle: row.twitterHandle,
        mainRole: row.mainRole,
        builderCode: row.builderCode,
      },
      priceChange24h,
      sparkline7d: sparkline,
      talentScore: row.score ?? 0,
      marketCap: round4(row.stats.totalScoutLocked),
      volume24h: volume24hMap.get(row.builderId) ?? 0,
      builderFeeEarned: feeEarnedMap.get(row.builderId) ?? 0,
    };
  });
}

export async function getTopScouts(limit = 50): Promise<Array<{
  userId: string;
  totalPnl: number;
  totalPositions: number;
  totalValue: number;
}>> {
  const allPositions = await db.select().from(marketPositions);
  const userMap = new Map<string, { totalPnl: number; totalPositions: number; totalValue: number }>();

  for (const pos of allPositions) {
    const [stats] = await db.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, pos.builderId));
    const currentPrice = stats && stats.totalShares > 0 ? stats.sharePrice : 0;
    const currentValue = round4(pos.shares * currentPrice);
    const pnl = round4(currentValue - pos.totalScoutLocked);

    const existing = userMap.get(pos.userId) || { totalPnl: 0, totalPositions: 0, totalValue: 0 };
    existing.totalPnl = round4(existing.totalPnl + pnl);
    existing.totalPositions += 1;
    existing.totalValue = round4(existing.totalValue + currentValue);
    userMap.set(pos.userId, existing);
  }

  const sorted = Array.from(userMap.entries())
    .map(([userId, data]) => ({ userId, ...data }))
    .sort((a, b) => b.totalPnl - a.totalPnl)
    .slice(0, limit);

  return sorted;
}

export async function getMarketOverview(): Promise<{
  totalScoutLocked: number;
  totalBuilders: number;
  totalPositions: number;
  totalBurned: number;
  totalBuilderFees: number;
  volume24h: number;
  topGainers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
  topLosers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
}> {
  const allStats = await db.select().from(builderMarketStats);
  const totalScoutLocked = round4(allStats.reduce((s, stat) => s + stat.totalScoutLocked, 0));
  const activeStats = allStats.filter(s => s.totalScoutLocked > 0);

  const [posCount] = await db.select({ count: drizzleCount() }).from(marketPositions);

  const [burnRow] = await db.select({
    totalBurned: sql<number>`COALESCE(SUM(${marketTransactions.burnAmount}), 0)`,
  }).from(marketTransactions);

  const [feeRow] = await db.select({
    totalFees: sql<number>`COALESCE(SUM(${marketTransactions.builderFee}), 0)`,
  }).from(marketTransactions);

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [volRow] = await db.select({
    volume: sql<number>`COALESCE(SUM(${marketTransactions.scoutAmount}), 0)`,
  }).from(marketTransactions).where(
    and(
      sql`${marketTransactions.createdAt} >= ${since24h}`,
      sql`${marketTransactions.type} IN ('lock', 'unlock')`
    )
  );

  const withBuilders = [];
  for (const stat of activeStats) {
    const [builder] = await db.select().from(builders).where(eq(builders.id, stat.builderId));
    if (builder) {
      withBuilders.push({
        builderId: builder.id,
        displayName: builder.displayName,
        normalizedScore: stat.normalizedScore,
        sharePrice: stat.sharePrice,
      });
    }
  }

  withBuilders.sort((a, b) => b.normalizedScore - a.normalizedScore);

  return {
    totalScoutLocked,
    totalBuilders: activeStats.length,
    totalPositions: posCount?.count || 0,
    totalBurned: Number(burnRow?.totalBurned ?? 0),
    totalBuilderFees: Number(feeRow?.totalFees ?? 0),
    volume24h: Number(volRow?.volume ?? 0),
    topGainers: withBuilders.slice(0, 5),
    topLosers: withBuilders.slice(-5).reverse(),
  };
}

export async function getScoreHistory(builderId: number, since?: Date): Promise<MarketScoreHistory[]> {
  const conditions = [eq(marketScoreHistory.builderId, builderId)];
  if (since) conditions.push(gte(marketScoreHistory.recordedAt, since));
  return db.select().from(marketScoreHistory)
    .where(and(...conditions))
    .orderBy(asc(marketScoreHistory.recordedAt));
}

export async function getBuilderFeeEarnings(): Promise<Array<{
  builderId: number;
  totalFees: number;
  transactionCount: number;
}>> {
  const results = await db.select({
    builderId: marketTransactions.builderId,
    totalFees: sql<number>`COALESCE(SUM(${marketTransactions.builderFee}), 0)`.as("total_fees"),
    transactionCount: drizzleCount().as("tx_count"),
  }).from(marketTransactions)
    .where(sql`${marketTransactions.builderFee} > 0`)
    .groupBy(marketTransactions.builderId)
    .orderBy(desc(sql`total_fees`));
  return results.map(r => ({
    builderId: r.builderId,
    totalFees: Number(r.totalFees),
    transactionCount: Number(r.transactionCount),
  }));
}

export async function recordScoreSnapshot(): Promise<void> {
  const allStats = await db.select().from(builderMarketStats);
  for (const stat of allStats) {
    if (stat.totalScoutLocked <= 0) continue;
    await db.insert(marketScoreHistory).values({
      builderId: stat.builderId,
      normalizedScore: stat.normalizedScore,
      sharePrice: stat.sharePrice,
      totalScoutLocked: stat.totalScoutLocked,
      backersCount: stat.backersCount,
    });
  }
}

const MARKET_SNAPSHOT_INTERVAL_MS = 4 * 60 * 60 * 1000;

export function startMarketSnapshotService(): void {
  console.log("[market-snapshots] Starting market score snapshot service (4h interval)");
  setTimeout(async () => {
    try {
      await recordScoreSnapshot();
      console.log("[market-snapshots] Initial snapshot recorded");
    } catch (err: unknown) {
      console.error("[market-snapshots] Initial snapshot failed:", err instanceof Error ? err.message : String(err));
    }
  }, 10_000);
  setInterval(async () => {
    try {
      await recordScoreSnapshot();
      console.log("[market-snapshots] Periodic snapshot recorded");
    } catch (err: unknown) {
      console.error("[market-snapshots] Periodic snapshot failed:", err instanceof Error ? err.message : String(err));
    }
  }, MARKET_SNAPSHOT_INTERVAL_MS);
}

export async function refreshAllNormalizedScores(): Promise<number> {
  return await db.transaction(async (tx) => {
    await recalculateNormalizedScores(tx);
    const updated = await tx.select().from(builderMarketStats);
    return updated.filter(s => s.totalScoutLocked > 0).length;
  });
}

function jitter(base: number, factor: number): number {
  return base * (1 + (Math.random() - 0.5) * factor);
}

export async function adminReseedAll(totalSystemScout = 500_000): Promise<{
  buildersSeeded: number;
  totalLocked: number;
  historyEntries: number;
  positionsCreated: number;
}> {
  const pool = new (await import("pg")).default.Pool({
    connectionString: process.env.DATABASE_URL,
  });

  const buildersResult = await pool.query(
    "SELECT id, display_name, score FROM builders WHERE builder_code IS NOT NULL ORDER BY score DESC NULLS LAST"
  );
  const builderRows = buildersResult.rows as Array<{ id: number; display_name: string; score: number | null }>;
  if (builderRows.length === 0) {
    await pool.end();
    throw new Error("No builders with builder codes found");
  }

  const usersResult = await pool.query("SELECT id FROM users LIMIT 20");
  const userIds: string[] = usersResult.rows.map((r: { id: string }) => r.id);

  const rawWeights = builderRows.map((b: { score: number | null }) =>
    Math.max(1, b.score ?? 0)
  );
  const weightSum = rawWeights.reduce((a: number, b: number) => a + b, 0);
  const normalizedWeights = rawWeights.map((w: number) => w / weightSum);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM market_score_history");
    await client.query("DELETE FROM market_positions");
    await client.query("DELETE FROM market_transactions");
    await client.query("DELETE FROM builder_market_stats");

    const statsEntries: Array<{
      builderId: number;
      normalizedScore: number;
      convictionUnits: number;
      scoutLocked: number;
      sharePrice: number;
      backers: number;
    }> = [];

    const totalBuilders = builderRows.length;
    const scoreWeights = builderRows.map((b, i) => normalizedWeights[i]);
    const totalWeight = scoreWeights.reduce((a, b) => a + b, 0);

    for (let i = 0; i < builderRows.length; i++) {
      const builder = builderRows[i];
      const normalizedScore = (scoreWeights[i] / totalWeight) * 100;
      const scoreRatio = Math.max(MIN_SCORE_RATIO, normalizedScore / 100);
      const baseScout = totalSystemScout * normalizedWeights[i];
      const scoutLocked = Math.max(1, Math.round(jitter(baseScout, 0.4)));
      const convictionUnits = round4(scoutLocked / scoreRatio);
      const sharePrice = round4(scoutLocked / convictionUnits);
      const backers = Math.max(1, Math.round(jitter(Math.sqrt(scoutLocked / 10), 0.5)));

      statsEntries.push({
        builderId: builder.id,
        normalizedScore: round4(normalizedScore),
        convictionUnits,
        scoutLocked,
        sharePrice,
        backers,
      });
    }

    const totalLocked = statsEntries.reduce((s, e) => s + e.scoutLocked, 0);

    for (const entry of statsEntries) {
      await client.query(
        `INSERT INTO builder_market_stats (builder_id, total_scout_locked, total_shares, share_price, normalized_score, backers_count, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (builder_id) DO UPDATE SET
           total_scout_locked = $2, total_shares = $3, share_price = $4,
           normalized_score = $5, backers_count = $6, updated_at = NOW()`,
        [entry.builderId, entry.scoutLocked, entry.convictionUnits, entry.sharePrice, entry.normalizedScore, entry.backers]
      );

      const days = 7;
      for (let d = days; d >= 0; d--) {
        const dayFactor = 1 + (Math.random() - 0.5) * 0.3;
        const histLocked = Math.round(entry.scoutLocked * dayFactor * (0.6 + 0.4 * (1 - d / days)));
        const histPrice = Math.round(entry.sharePrice * dayFactor * 1000) / 1000;
        const histScore = entry.normalizedScore * dayFactor;
        const histBackers = Math.max(1, Math.round(entry.backers * (0.7 + 0.3 * (1 - d / days))));

        await client.query(
          `INSERT INTO market_score_history (builder_id, normalized_score, share_price, total_scout_locked, backers_count, recorded_at)
           VALUES ($1, $2, $3, $4, $5, NOW() - make_interval(days => $6))`,
          [entry.builderId, histScore, histPrice, histLocked, histBackers, d]
        );
      }
    }

    let positionsCreated = 0;
    const builderRemainingUnits = new Map<number, number>();
    for (const entry of statsEntries) {
      builderRemainingUnits.set(entry.builderId, entry.convictionUnits);
    }

    if (userIds.length > 0 && statsEntries.length > 0) {
      const shuffled = [...statsEntries].sort(() => Math.random() - 0.5);
      for (const userId of userIds) {
        const count = Math.floor(Math.random() * Math.min(5, statsEntries.length)) + 1;
        const backed = shuffled.slice(0, count);
        for (const builder of backed) {
          const remaining = builderRemainingUnits.get(builder.builderId) ?? 0;
          if (remaining < 1) continue;
          const unitFraction = 0.02 + Math.random() * 0.08;
          const posUnits = Math.max(1, Math.round(Math.min(builder.convictionUnits * unitFraction, remaining)));
          builderRemainingUnits.set(builder.builderId, remaining - posUnits);
          const scoutAmount = Math.round(posUnits * builder.sharePrice);
          const entryPrice = Math.round(builder.sharePrice * (0.85 + Math.random() * 0.2) * 1000) / 1000;
          const daysAgo = Math.floor(Math.random() * 7);

          await client.query(
            `INSERT INTO market_positions (user_id, builder_id, shares, total_scout_locked, avg_entry_price, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, NOW() - make_interval(days => $6), NOW())
             ON CONFLICT (user_id, builder_id) DO UPDATE SET
               shares = market_positions.shares + $3,
               total_scout_locked = market_positions.total_scout_locked + $4,
               updated_at = NOW()`,
            [userId, builder.builderId, posUnits, scoutAmount, entryPrice, daysAgo]
          );
          positionsCreated++;
        }
      }
    }

    const SYSTEM_POOL_USER = "system_pool_reserve";
    for (const entry of statsEntries) {
      const remainder = builderRemainingUnits.get(entry.builderId) ?? 0;
      if (remainder >= 1) {
        const remainUnits = Math.round(remainder);
        const scoutAmount = Math.round(remainUnits * entry.sharePrice);
        await client.query(
          `INSERT INTO market_positions (user_id, builder_id, shares, total_scout_locked, avg_entry_price, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
           ON CONFLICT (user_id, builder_id) DO UPDATE SET
             shares = $3,
             total_scout_locked = $4,
             updated_at = NOW()`,
          [SYSTEM_POOL_USER, entry.builderId, remainUnits, scoutAmount, entry.sharePrice]
        );
        positionsCreated++;
      }
    }

    await client.query("COMMIT");

    await refreshAllNormalizedScores();
    await checkPoolInvariant(db, "adminReseedAll");

    return {
      buildersSeeded: statsEntries.length,
      totalLocked,
      historyEntries: statsEntries.length * 8,
      positionsCreated,
    };
  } catch (err: unknown) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}
