import { db, pool, withDatabaseRetry } from "../db";
import {
  scoutBalances, marketPositions, builderMarketStats,
  marketScoreHistory, marketTransactions, builders,
  builderSnapshots, scoutTransactions, campaignClaims,
  type ScoutBalance, type MarketPosition, type BuilderMarketStats,
  type MarketScoreHistory, type MarketTransaction,
  type Builder, type BuilderSnapshot, type ScoutTransaction,
  type CampaignClaim,
} from "@shared/schema";
import { eq, desc, asc, and, gte, lt, sql, count as drizzleCount } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";
import { buildPopulationArrays, computeBqiDimensionCoverage } from "./scoring";
import { computeBqiBatch, computeRadarBatchCalibrated } from "./calibrated-scoring";
import {
  SCOUT_TOKEN_ADDRESS,
  POOL_WALLET_ADDRESS,
  ERC20_TRANSFER_TOPIC,
  DEPOSIT_MIN_CONFIRMATIONS,
} from "../config/onchain";
import { scheduleDriver } from "./system-health";

const INITIAL_CLAIM_AMOUNT = 1000;
const BUILDER_BUY_FEE_RATE = 0.01;
const UNLOCK_BURN_FEE_RATE = 0.01;
const MIN_SCORE_RATIO = 0.01;

async function setMarketTransactionTimeouts(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
): Promise<void> {
  await tx.execute(sql`SET LOCAL lock_timeout = '8s'`);
  await tx.execute(sql`SET LOCAL statement_timeout = '15s'`);
}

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

async function redistributePool(
  allStats: BuilderMarketStats[],
  globalPool: number,
  txDb: Parameters<Parameters<typeof db.transaction>[0]>[0],
): Promise<void> {
  const totalCV = computeTotalConvictionValue(allStats);
  const updatedAt = new Date();
  const updates: Array<{ id: number; totalScoutLocked: number; sharePrice: number }> = [];
  for (const stat of allStats) {
    if (stat.totalShares <= 0) {
      updates.push({
        id: stat.id,
        totalScoutLocked: 0,
        sharePrice: getScoreRatio(stat.normalizedScore),
      });
      continue;
    }
    const builderPoolShare = totalCV > 0
      ? round4(stat.totalShares * getScoreRatio(stat.normalizedScore) / totalCV * globalPool)
      : 0;
    const newSharePrice = stat.totalShares > 0 ? round4(builderPoolShare / stat.totalShares) : getScoreRatio(stat.normalizedScore);
    updates.push({ id: stat.id, totalScoutLocked: builderPoolShare, sharePrice: newSharePrice });
  }

  const batchSize = 500;
  for (let offset = 0; offset < updates.length; offset += batchSize) {
    const batch = updates.slice(offset, offset + batchSize);
    const values = batch.map((row) =>
      sql`(${row.id}::integer, ${row.totalScoutLocked}::real, ${row.sharePrice}::real)`
    );
    await txDb.execute(sql`
      UPDATE ${builderMarketStats} AS stats
      SET total_scout_locked = updates.total_scout_locked,
          share_price = updates.share_price,
          updated_at = ${updatedAt}
      FROM (VALUES ${sql.join(values, sql`, `)}) AS updates(id, total_scout_locked, share_price)
      WHERE stats.id = updates.id
    `);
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
  const { users } = await import("@shared/models/auth");
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || !user.emailVerified) {
    throw new Error("Please verify your email address before claiming SCOUT tokens.");
  }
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

  const result = await db.transaction(async (tx) => {
    await setMarketTransactionTimeouts(tx);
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

    const [updatedStats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));

    return { stats: updatedStats, transaction, sharesMinted };
  });
  scheduleMarketScoreRefresh("admin seed");
  return result;
}

const CONVICTION_WEIGHT = 0.55;
const INTELLIGENCE_WEIGHT = 0.45;

const BIS_TALENT_WEIGHT = 0.15;
const BIS_BQI_WEIGHT = 0.25;
const BIS_SNAPSHOT_BQI_WEIGHT = 0.15;
const BIS_RADAR_WEIGHT = 0.30;
const BIS_GROWTH_WEIGHT = 0.15;

const LOCK_ACTIVITY_MAX_BOOST = 10;
const HOLDINGS_MIN_REFERENCE = 1000;
const HOLDINGS_MAX_BOOST = 5;

async function computeBuilderIntelligenceScores(
  builderIds: number[],
  txDb: Parameters<Parameters<typeof db.transaction>[0]>[0],
): Promise<Map<number, number>> {
  const bisMap = new Map<number, number>();
  if (builderIds.length === 0) return bisMap;

  const allBuilderRows = await txDb.select().from(builders);
  const builderIdSet = new Set(builderIds);
  const marketBuilderRows = allBuilderRows.filter(b =>
    builderIdSet.has(b.id)
  );

  if (marketBuilderRows.length === 0) return bisMap;

  const allSnapshots = await txDb
    .select()
    .from(builderSnapshots)
    .where(
      sql`${builderSnapshots.builderId} IN (${sql.join(
        builderIds.map(id => sql`${id}`),
        sql`, `
      )})`
    )
    .orderBy(asc(builderSnapshots.snapshotAt), asc(builderSnapshots.id));

  // Market actions use the published intelligence scores. Recomputing BQI and
  // Radar for thousands of builders inside every lock/unlock transaction made
  // market writes slow and could use a different in-flight calibration than
  // the scores shown elsewhere in the app.
  const missingBqi = marketBuilderRows.filter(builder => builder.bqiScore == null);
  const missingRadar = marketBuilderRows.filter(builder => builder.computedRadarScore == null);
  const fallbackBqi = new Map<number, number>();
  const fallbackRadar = new Map<number, number>();
  if (missingBqi.length > 0 || missingRadar.length > 0) {
    const pop = buildPopulationArrays(allBuilderRows);
    if (missingBqi.length > 0) {
      const computed = await computeBqiBatch(missingBqi, pop, allBuilderRows);
      computed.forEach((result, id) => fallbackBqi.set(id, result.bqi));
    }
    if (missingRadar.length > 0) {
      const computed = await computeRadarBatchCalibrated(missingRadar, allSnapshots, {
        universe: allBuilderRows,
      });
      for (const result of computed) fallbackRadar.set(result.builderId, result.radarScore);
    }
  }

  const snapshotsByBuilder = new Map<number, {
    first: BuilderSnapshot;
    last: BuilderSnapshot;
    count: number;
  }>();
  for (const snap of allSnapshots) {
    const existing = snapshotsByBuilder.get(snap.builderId);
    if (!existing) {
      snapshotsByBuilder.set(snap.builderId, { first: snap, last: snap, count: 1 });
    } else {
      existing.last = snap;
      existing.count++;
    }
  }

  for (const builder of marketBuilderRows) {
    // Talent Protocol is deprecating their score (points) in favour of rank position.
    // Convert rank → 0-1 signal: rank 1 = 1.0, rank 10 = 0.75, rank 100 = 0.5, rank 1000 = 0.25.
    // Falls back to normalised score only when rank is unavailable (legacy data).
    const rank = builder.rankPosition;
    const talentSignal = rank != null && rank > 0
      ? Math.max(0, (100 - Math.log10(rank) * 25)) / 100
      : (builder.score ?? 0) / 100;

    const bqiScore = (builder.bqiScore ?? fallbackBqi.get(builder.id) ?? 0) / 100;
    const radarScore = (builder.computedRadarScore ?? fallbackRadar.get(builder.id) ?? 0) / 100;
    const snapshots = snapshotsByBuilder.get(builder.id);

    let snapshotBqiScore = bqiScore;
    if (snapshots?.last.bqiScore != null) {
      snapshotBqiScore = snapshots.last.bqiScore / 100;
    }

    let growthFactor = 0.5;
    if (snapshots && snapshots.count >= 2) {
      const { first, last } = snapshots;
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
      (BIS_TALENT_WEIGHT * talentSignal +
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
    const holdingsRef = Math.max(HOLDINGS_MIN_REFERENCE, stat.totalScoutLocked);
    const holdingsBoost = Math.min(
      HOLDINGS_MAX_BOOST,
      (Math.log(1 + builderHoldings / holdingsRef) / Math.log(2)) * HOLDINGS_MAX_BOOST
    );

    const blended =
      CONVICTION_WEIGHT * (convictionPct + lockActivityBoost) +
      INTELLIGENCE_WEIGHT * (bisPct + holdingsBoost);
    rawScores.push({ id: stat.id, raw: blended });
  }

  const totalRaw = rawScores.reduce((s, r) => s + r.raw, 0);
  const updatedAt = new Date();
  const normalizedUpdates = rawScores.map((entry) => ({
    id: entry.id,
    normalizedScore: round4(totalRaw > 0 ? (entry.raw / totalRaw) * 100 : 0),
  }));
  const batchSize = 500;
  for (let offset = 0; offset < normalizedUpdates.length; offset += batchSize) {
    const batch = normalizedUpdates.slice(offset, offset + batchSize);
    const values = batch.map((row) =>
      sql`(${row.id}::integer, ${row.normalizedScore}::real)`
    );
    await txDb.execute(sql`
      UPDATE ${builderMarketStats} AS stats
      SET normalized_score = updates.normalized_score,
          updated_at = ${updatedAt}
      FROM (VALUES ${sql.join(values, sql`, `)}) AS updates(id, normalized_score)
      WHERE stats.id = updates.id
    `);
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
  prevTotalScoutLocked: number;
}> {
  if (amount <= 0) throw new Error("Amount must be positive");
  if (amount < 1) throw new Error("Minimum lock amount is 1 SCOUT");

  const [builder] = await db.select().from(builders).where(eq(builders.id, builderId));
  if (!builder) throw new Error("Builder not found");
  if (!builder.builderCode) throw new Error("Builder does not have a builder code. Only verified builders can be backed.");

  const builderFee = round4(amount * BUILDER_BUY_FEE_RATE);
  const amountToPool = round4(amount * (1 - BUILDER_BUY_FEE_RATE));

  const result = await db.transaction(async (tx) => {
    await setMarketTransactionTimeouts(tx);
    const [bal] = await tx.select().from(scoutBalances).where(eq(scoutBalances.userId, userId)).for("update");
    if (!bal) throw new Error("No balance record. Claim initial balance first.");
    if (bal.balance < amount) {
      console.log(`[lock] Insufficient balance: userId=${userId}, balance=${bal.balance}, amount=${amount}, builderId=${builderId}`);
      throw new Error("Insufficient SCOUT balance");
    }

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

    const prevTotalScoutLocked = stats.totalScoutLocked;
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

    const [updatedStats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));

    return { position, stats: updatedStats, transaction, builderFee, prevTotalScoutLocked };
  });
  scheduleMarketScoreRefresh("lock");
  return result;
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

  const result = await db.transaction(async (tx) => {
    await setMarketTransactionTimeouts(tx);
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

    const [updatedStats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));

    return { position, stats: updatedStats, transaction, scoutReturned: grossReturned, burnAmount, netReturned };
  });
  scheduleMarketScoreRefresh("unlock");
  return result;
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
  builder: { id: number; displayName: string; imageUrl: string | null; score: number | null; bqiScore: number | null; bqiEvidenceDimensions: number; radarScore: number | null; twitterHandle: string | null; mainRole: string | null; builderCode: string | null; domainTag: string | null; archetype: string | null; rankPosition: number | null };
  priceChange24h: number;
  sparkline7d: number[];
  scoreHistory7d: number[];
  talentScore: number;
  marketCap: number;
  volume7d: number;
  builderFeeEarned: number;
}>> {
  const rows = await db
    .select({
      stats: builderMarketStats,
      builderId: builders.id,
      displayName: builders.displayName,
      imageUrl: builders.imageUrl,
      score: builders.score,
      bqiScore: builders.bqiScore,
      radarScore: builders.computedRadarScore,
      twitterHandle: builders.twitterHandle,
      mainRole: builders.mainRole,
      builderCode: builders.builderCode,
      credentials: builders.credentials,
      archetype: builders.archetype,
      rankPosition: builders.rankPosition,
      githubHandle: builders.githubHandle,
      settings: builders.settings,
      talentId: builders.talentId,
      humanCheckmark: builders.humanCheckmark,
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
  const scoreHistoryMap = new Map<number, number[]>();
  const volume7dMap = new Map<number, number>();
  const feeEarnedMap = new Map<number, number>();

  if (builderIds.length > 0) {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const historyRows = await db
      .select({
        builderId: marketScoreHistory.builderId,
        sharePrice: marketScoreHistory.sharePrice,
        normalizedScore: marketScoreHistory.normalizedScore,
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
      if (!scoreHistoryMap.has(hr.builderId)) {
        scoreHistoryMap.set(hr.builderId, []);
      }
      scoreHistoryMap.get(hr.builderId)!.push(hr.normalizedScore);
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

    const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const volumeRows = await db.select({
      builderId: marketTransactions.builderId,
      totalVolume: sql<number>`COALESCE(SUM(${marketTransactions.scoutAmount}), 0)`.as("total_volume"),
    }).from(marketTransactions)
      .where(
        and(
          sql`${marketTransactions.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`,
          sql`${marketTransactions.createdAt} >= ${since7d}`,
          sql`${marketTransactions.type} IN ('lock', 'unlock')`
        )
      )
      .groupBy(marketTransactions.builderId);

    for (const vr of volumeRows) {
      volume7dMap.set(vr.builderId, Number(vr.totalVolume));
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
    const domainTag = (row.credentials as Record<string, unknown> | null)?.githubDomainTag as string | null ?? null;
    const bqiEvidenceDimensions = Object.values(computeBqiDimensionCoverage({
      talentId: row.talentId,
      githubHandle: row.githubHandle,
      settings: row.settings,
      credentials: row.credentials,
      humanCheckmark: row.humanCheckmark,
      twitterHandle: row.twitterHandle,
    } as Builder)).filter(coverage => coverage > 0).length;
    return {
      stats: row.stats,
      builder: {
        id: row.builderId,
        displayName: row.displayName,
        imageUrl: row.imageUrl,
        score: row.score,
        bqiScore: row.bqiScore,
        bqiEvidenceDimensions,
        radarScore: row.radarScore,
        twitterHandle: row.twitterHandle,
        mainRole: row.mainRole,
        builderCode: row.builderCode,
        domainTag,
        archetype: row.archetype ?? null,
        rankPosition: row.rankPosition ?? null,
      },
      priceChange24h,
      sparkline7d: sparkline,
      scoreHistory7d: scoreHistoryMap.get(row.builderId) ?? [],
      talentScore: row.score ?? 0,
      marketCap: round4(row.stats.totalScoutLocked),
      volume7d: volume7dMap.get(row.builderId) ?? 0,
      builderFeeEarned: feeEarnedMap.get(row.builderId) ?? 0,
    };
  });
}

export async function getDiscoverBuilders(limit = 30): Promise<Array<{
  builder: { id: number; displayName: string; imageUrl: string | null; score: number | null; twitterHandle: string | null; mainRole: string | null; builderCode: string | null };
  bqiScore: number | null;
  radarScore: number | null;
  archetype: string | null;
}>> {
  const latestSnapshotSq = db
    .select({
      builderId: builderSnapshots.builderId,
      maxId: sql<number>`MAX(${builderSnapshots.id})`.as("max_id"),
    })
    .from(builderSnapshots)
    .groupBy(builderSnapshots.builderId)
    .as("latest_snap");

  const lockedBuilderIds = db
    .select({ builderId: builderMarketStats.builderId })
    .from(builderMarketStats)
    .where(sql`${builderMarketStats.totalScoutLocked} > 0`);

  const rows = await db
    .select({
      builderId: builders.id,
      displayName: builders.displayName,
      imageUrl: builders.imageUrl,
      score: builders.score,
      twitterHandle: builders.twitterHandle,
      mainRole: builders.mainRole,
      builderCode: builders.builderCode,
      bqiScore: builderSnapshots.bqiScore,
      radarScore: builders.computedRadarScore,
      archetype: builderSnapshots.archetype,
    })
    .from(builders)
    .leftJoin(latestSnapshotSq, eq(builders.id, latestSnapshotSq.builderId))
    .leftJoin(builderSnapshots, eq(builderSnapshots.id, latestSnapshotSq.maxId))
    .where(
      and(
        sql`${builders.id} NOT IN (${lockedBuilderIds})`,
        sql`${builders.builderCode} IS NOT NULL`,
        sql`COALESCE(${builderSnapshots.bqiScore}, ${builders.score}, 0) > 0`
      )
    )
    .orderBy(sql`COALESCE(${builderSnapshots.bqiScore}, ${builders.score}, 0) DESC`)
    .limit(limit);

  return rows.map(r => ({
    builder: {
      id: r.builderId,
      displayName: r.displayName,
      imageUrl: r.imageUrl,
      score: r.score,
      twitterHandle: r.twitterHandle,
      mainRole: r.mainRole,
      builderCode: r.builderCode,
    },
    bqiScore: r.bqiScore,
    radarScore: r.radarScore,
    archetype: r.archetype,
  }));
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
  totalBuildersTracked: number;
  totalPositions: number;
  totalBurned: number;
  totalBuilderFees: number;
  volume24h: number;
  topGainers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
  topLosers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
}> {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [marketTotals, posCountRows, trackedRows, burnRows, feeRows, volRows, topRows, bottomRows] = await Promise.all([
    db.select({
      totalScoutLocked: sql<number>`COALESCE(SUM(${builderMarketStats.totalScoutLocked}), 0)`,
      activeBuilders: sql<number>`COUNT(*) FILTER (WHERE ${builderMarketStats.totalScoutLocked} > 0)::int`,
    }).from(builderMarketStats),
    db.select({ count: drizzleCount() }).from(marketPositions),
    db.select({ count: drizzleCount() }).from(builders),
    db.select({
      totalBurned: sql<number>`COALESCE(SUM(${marketTransactions.burnAmount}), 0)`,
    }).from(marketTransactions),
    db.select({
      totalFees: sql<number>`COALESCE(SUM(${marketTransactions.builderFee}), 0)`,
    }).from(marketTransactions),
    db.select({
      volume: sql<number>`COALESCE(SUM(${marketTransactions.scoutAmount}), 0)`,
    }).from(marketTransactions).where(
      and(
        sql`${marketTransactions.createdAt} >= ${since24h}`,
        sql`${marketTransactions.type} IN ('lock', 'unlock')`
      )
    ),
    db.select({
      builderId: builderMarketStats.builderId,
      normalizedScore: builderMarketStats.normalizedScore,
      sharePrice: builderMarketStats.sharePrice,
      displayName: builders.displayName,
    }).from(builderMarketStats)
      .innerJoin(builders, eq(builders.id, builderMarketStats.builderId))
      .where(sql`${builderMarketStats.totalScoutLocked} > 0`)
      .orderBy(desc(builderMarketStats.normalizedScore))
      .limit(5),
    db.select({
      builderId: builderMarketStats.builderId,
      normalizedScore: builderMarketStats.normalizedScore,
      sharePrice: builderMarketStats.sharePrice,
      displayName: builders.displayName,
    }).from(builderMarketStats)
      .innerJoin(builders, eq(builders.id, builderMarketStats.builderId))
      .where(sql`${builderMarketStats.totalScoutLocked} > 0`)
      .orderBy(asc(builderMarketStats.normalizedScore))
      .limit(5),
  ]);
  const totalRow = marketTotals[0];
  const posCount = posCountRows[0];
  const trackedRow = trackedRows[0];
  const burnRow = burnRows[0];
  const feeRow = feeRows[0];
  const volRow = volRows[0];

  const toLeader = (stat: typeof topRows[number]) => ({
      builderId: stat.builderId,
      displayName: stat.displayName,
      normalizedScore: Number(stat.normalizedScore),
      sharePrice: Number(stat.sharePrice),
    });

  return {
    totalScoutLocked: round4(Number(totalRow?.totalScoutLocked ?? 0)),
    totalBuilders: Number(totalRow?.activeBuilders ?? 0),
    totalBuildersTracked: trackedRow?.count || 0,
    totalPositions: posCount?.count || 0,
    totalBurned: Number(burnRow?.totalBurned ?? 0),
    totalBuilderFees: Number(feeRow?.totalFees ?? 0),
    volume24h: Number(volRow?.volume ?? 0),
    topGainers: topRows.map(toLeader),
    topLosers: bottomRows.map(toLeader),
  };
}

export async function getScoreHistory(builderId: number, since?: Date): Promise<MarketScoreHistory[]> {
  const conditions = [eq(marketScoreHistory.builderId, builderId)];
  if (since) conditions.push(gte(marketScoreHistory.recordedAt, since));
  return db.select().from(marketScoreHistory)
    .where(and(...conditions))
    .orderBy(asc(marketScoreHistory.recordedAt));
}

export async function getEcosystemSnapshots(days: number = 30): Promise<Array<{
  date: string;
  avgScore: number;
  totalLocked: number;
  activeBuilders: number;
}>> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await db.execute(sql`
    WITH daily_latest AS (
      SELECT DISTINCT ON (builder_id, DATE(recorded_at))
        builder_id,
        DATE(recorded_at) AS snap_date,
        normalized_score,
        total_scout_locked
      FROM market_score_history
      WHERE recorded_at >= ${since}
      ORDER BY builder_id, DATE(recorded_at), recorded_at DESC
    )
    SELECT
      snap_date::text AS date,
      AVG(normalized_score) AS avg_score,
      SUM(total_scout_locked) AS total_locked,
      COUNT(DISTINCT builder_id) AS active_builders
    FROM daily_latest
    GROUP BY snap_date
    ORDER BY snap_date ASC
  `);
  return (rows.rows as Array<{ date: string; avg_score: string; total_locked: string; active_builders: string }>).map(r => ({
    date: String(r.date),
    avgScore: parseFloat(r.avg_score) || 0,
    totalLocked: parseFloat(r.total_locked) || 0,
    activeBuilders: parseInt(r.active_builders) || 0,
  }));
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
  // Use a stable time bucket across retries. If a connection drops after the
  // transaction commits but before the response returns, the retry sees the
  // already-recorded builders rather than creating duplicate history entries.
  const cycleStart = new Date(Math.floor(Date.now() / MARKET_SNAPSHOT_INTERVAL_MS) * MARKET_SNAPSHOT_INTERVAL_MS);
  const cycleEnd = new Date(cycleStart.getTime() + MARKET_SNAPSHOT_INTERVAL_MS);

  await withDatabaseRetry(async () => {
    await db.transaction(async (tx) => {
      // Serialize a scheduled bucket across replicas. This lock is released
      // automatically at transaction end and avoids relying on a schema
      // migration for cross-process snapshot idempotency.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`market-score-snapshot:${cycleStart.toISOString()}`}))`);
      const [allStats, existing] = await Promise.all([
        tx.select().from(builderMarketStats),
        tx.select({ builderId: marketScoreHistory.builderId })
          .from(marketScoreHistory)
          .where(and(
            gte(marketScoreHistory.recordedAt, cycleStart),
            lt(marketScoreHistory.recordedAt, cycleEnd),
          )),
      ]);
      const alreadyRecorded = new Set(existing.map(row => row.builderId));
      const snapshots = allStats
        .filter(stat => stat.totalScoutLocked > 0 && !alreadyRecorded.has(stat.builderId))
        .map(stat => ({
          builderId: stat.builderId,
          normalizedScore: stat.normalizedScore,
          sharePrice: stat.sharePrice,
          totalScoutLocked: stat.totalScoutLocked,
          backersCount: stat.backersCount,
          recordedAt: cycleStart,
        }));
      if (snapshots.length > 0) {
        await tx.insert(marketScoreHistory).values(snapshots);
      }
    });
  }, { label: "market snapshot" });
}

const MARKET_SNAPSHOT_INTERVAL_MS = 4 * 60 * 60 * 1000;

export function startMarketSnapshotService(): void {
  console.log("[market-snapshots] Starting market score refresh and snapshot service (4h interval)");
  scheduleDriver("market-snapshots", async () => {
    const refreshed = await refreshAllNormalizedScores();
    console.log(`[market-snapshots] Refreshed market rankings for ${refreshed} active builders`);
    await recordScoreSnapshot();
    console.log("[market-snapshots] Snapshot recorded");
  }, {
    intervalMs: MARKET_SNAPSHOT_INTERVAL_MS,
    initialDelayMs: 60_000,
    logSource: "market-snapshots",
  });
}

let normalizedScoreRefresh: Promise<number> | null = null;
let normalizedScoreRefreshRequestedAgain = false;

export async function refreshAllNormalizedScores(
  options: { rerunIfBusy?: boolean } = {},
): Promise<number> {
  if (normalizedScoreRefresh) {
    // If new scores publish while a market refresh is already in flight, run
    // once more afterward so this caller cannot accidentally observe old ranks.
    if (options.rerunIfBusy) normalizedScoreRefreshRequestedAgain = true;
    return normalizedScoreRefresh;
  }
  const refresh = (async () => {
    let activeBuilders = 0;
    do {
      normalizedScoreRefreshRequestedAgain = false;
      activeBuilders = await withDatabaseRetry(async () => db.transaction(async (tx) => {
        await recalculateNormalizedScores(tx);
        const updated = await tx.select().from(builderMarketStats);
        return updated.filter(s => s.totalScoutLocked > 0).length;
      }), { attempts: 5, baseDelayMs: 300, label: "market ranking refresh" });
    } while (normalizedScoreRefreshRequestedAgain);
    return activeBuilders;
  })();
  normalizedScoreRefresh = refresh;
  try {
    return await refresh;
  } finally {
    if (normalizedScoreRefresh === refresh) {
      normalizedScoreRefresh = null;
      normalizedScoreRefreshRequestedAgain = false;
    }
  }
}

let marketScoreRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let scheduledMarketRefreshReasons = new Set<string>();

function scheduleMarketScoreRefresh(reason: string): void {
  scheduledMarketRefreshReasons.add(reason);
  if (marketScoreRefreshTimer) clearTimeout(marketScoreRefreshTimer);
  marketScoreRefreshTimer = setTimeout(() => {
    marketScoreRefreshTimer = null;
    const reasons = Array.from(scheduledMarketRefreshReasons).join(", ");
    scheduledMarketRefreshReasons = new Set<string>();
    void refreshAllNormalizedScores()
      .then(activeBuilders => {
        console.log(`[market] rankings refreshed after ${reasons} for ${activeBuilders} active builders`);
      })
      .catch(error => {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[market] ranking refresh after ${reasons} failed after retries: ${message}`);
        const retry = setTimeout(() => {
          void refreshAllNormalizedScores().then(activeBuilders => {
            console.log(`[market] delayed retry refreshed rankings for ${activeBuilders} active builders`);
          }).catch(retryError => {
            console.error(`[market] delayed ranking retry failed: ${retryError instanceof Error ? retryError.message : String(retryError)}`);
          });
        }, 60_000);
        retry.unref?.();
      });
  }, 5_000);
  marketScoreRefreshTimer.unref?.();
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

async function verifyDepositOnchain(txHash: string): Promise<{
  valid: boolean;
  pending: boolean;
  from: string;
  amount: number;
  confirmations: number;
  error?: string;
}> {
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  if (!alchemyKey) throw new Error("ALCHEMY_API_KEY not configured");

  const rpcUrl = `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`;

  const [receiptRes, blockRes] = await Promise.all([
    fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "eth_getTransactionReceipt",
        params: [txHash],
      }),
    }),
    fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "eth_blockNumber",
        params: [],
      }),
    }),
  ]);

  const receiptData = await receiptRes.json() as {
    result?: {
      status: string;
      blockNumber: string;
      logs: Array<{
        address: string;
        topics: string[];
        data: string;
      }>;
    };
    error?: { message: string };
  };
  const blockData = await blockRes.json() as { result?: string; error?: { message: string } };

  if (receiptData.error) return { valid: false, pending: true, from: "", amount: 0, confirmations: 0, error: receiptData.error.message };
  if (!receiptData.result) return { valid: false, pending: true, from: "", amount: 0, confirmations: 0, error: "Transaction not found or still pending" };
  if (receiptData.result.status !== "0x1") return { valid: false, pending: false, from: "", amount: 0, confirmations: 0, error: "Transaction reverted" };

  const transferLog = receiptData.result.logs.find(log =>
    log.address.toLowerCase() === SCOUT_TOKEN_ADDRESS.toLowerCase() &&
    log.topics[0] === ERC20_TRANSFER_TOPIC &&
    log.topics.length >= 3 &&
    ("0x" + log.topics[2].slice(26)).toLowerCase() === POOL_WALLET_ADDRESS.toLowerCase()
  );

  if (!transferLog) return { valid: false, pending: false, from: "", amount: 0, confirmations: 0, error: "No SCOUT transfer to pool wallet found in transaction" };

  const fromAddress = "0x" + transferLog.topics[1].slice(26);
  const rawAmount = BigInt(transferLog.data);
  const decimals = 18;
  const amount = Number(rawAmount) / Math.pow(10, decimals);

  let confirmations = 0;
  if (blockData.result && receiptData.result.blockNumber) {
    const head = Number(BigInt(blockData.result));
    const txBlock = Number(BigInt(receiptData.result.blockNumber));
    confirmations = Math.max(0, head - txBlock + 1);
  }

  if (confirmations < DEPOSIT_MIN_CONFIRMATIONS) {
    return {
      valid: false,
      pending: true,
      from: fromAddress.toLowerCase(),
      amount,
      confirmations,
      error: `Awaiting confirmations (${confirmations}/${DEPOSIT_MIN_CONFIRMATIONS})`,
    };
  }

  return { valid: true, pending: false, from: fromAddress.toLowerCase(), amount, confirmations };
}

export async function depositScout(
  userId: string,
  txHash: string,
  walletAddress: string,
): Promise<ScoutTransaction> {
  const normalizedTx = txHash.toLowerCase().trim();
  const normalizedWallet = walletAddress.toLowerCase().trim();

  const [existing] = await db.select().from(scoutTransactions)
    .where(eq(scoutTransactions.txHash, normalizedTx));
  if (existing && existing.status === "confirmed") {
    throw new Error("This transaction has already been submitted");
  }

  let txRecord: ScoutTransaction;

  if (existing && existing.status === "pending") {
    if (existing.userId !== userId || existing.walletAddress !== normalizedWallet) {
      throw new Error("This transaction is already being processed by another user");
    }
    txRecord = existing;
  } else {
    if (existing && existing.status === "failed") {
      await db.delete(scoutTransactions).where(eq(scoutTransactions.id, existing.id));
    }
    try {
      const [inserted] = await db.insert(scoutTransactions).values({
        userId,
        type: "deposit",
        amount: 0,
        txHash: normalizedTx,
        status: "pending",
        walletAddress: normalizedWallet,
      }).returning();
      txRecord = inserted;
    } catch (err: unknown) {
      throw new Error("This transaction has already been submitted");
    }
  }

  try {
    const verification = await verifyDepositOnchain(normalizedTx);

    if (!verification.valid && verification.pending) {
      console.log(`[deposit] Tx ${normalizedTx} pending confirmations (${verification.confirmations}/${DEPOSIT_MIN_CONFIRMATIONS}) — keeping row pending`);
      await db.update(scoutTransactions).set({
        errorMessage: verification.error || "Awaiting confirmations",
      }).where(eq(scoutTransactions.id, txRecord.id));
      throw new Error(verification.error || "Awaiting onchain confirmations — please retry in ~15s");
    }

    if (!verification.valid) {
      await db.update(scoutTransactions).set({
        status: "failed",
        errorMessage: verification.error || "Verification failed",
      }).where(eq(scoutTransactions.id, txRecord.id));
      throw new Error(verification.error || "Deposit verification failed");
    }

    if (verification.from !== normalizedWallet) {
      await db.update(scoutTransactions).set({
        status: "failed",
        errorMessage: "Transaction sender does not match your wallet",
      }).where(eq(scoutTransactions.id, txRecord.id));
      throw new Error("Transaction sender does not match your wallet");
    }

    if (verification.amount <= 0) {
      await db.update(scoutTransactions).set({
        status: "failed",
        errorMessage: "Transfer amount is zero",
      }).where(eq(scoutTransactions.id, txRecord.id));
      throw new Error("Transfer amount is zero");
    }

    const creditAmount = round4(verification.amount);

    const credited = await db.transaction(async (tx) => {
      // CAS claim: only credit if status is still 'pending' for this row.
      // If concurrent caller already confirmed it, returning array is empty
      // and we abort the credit to prevent double-spend.
      const claimed = await tx
        .update(scoutTransactions)
        .set({
          status: "confirmed",
          amount: creditAmount,
          processedAt: new Date(),
        })
        .where(and(
          eq(scoutTransactions.id, txRecord.id),
          eq(scoutTransactions.status, "pending"),
        ))
        .returning();

      if (claimed.length === 0) {
        return false;
      }

      const [balance] = await tx.select().from(scoutBalances)
        .where(eq(scoutBalances.userId, userId))
        .for("update");

      const currentBalance = balance?.balance ?? 0;
      const currentDeposited = balance?.totalDeposited ?? 0;

      if (balance) {
        await tx.update(scoutBalances).set({
          balance: round4(currentBalance + creditAmount),
          totalDeposited: round4(currentDeposited + creditAmount),
          updatedAt: new Date(),
        }).where(eq(scoutBalances.userId, userId));
      } else {
        await tx.insert(scoutBalances).values({
          userId,
          balance: creditAmount,
          totalDeposited: creditAmount,
          totalWithdrawn: 0,
        });
      }

      return true;
    });

    if (!credited) {
      console.log(`[deposit] CAS lost for tx ${normalizedTx} — already credited by concurrent request`);
    }

    const [confirmed] = await db.select().from(scoutTransactions)
      .where(eq(scoutTransactions.id, txRecord.id));

    console.log(`[deposit] Credited ${creditAmount} SCOUT to user ${userId} (tx: ${normalizedTx})`);
    return confirmed;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    if (!msg.startsWith("Awaiting confirmations") && !msg.startsWith("Awaiting onchain confirmations")) {
      await db.update(scoutTransactions).set({
        status: "failed",
        errorMessage: msg,
      }).where(and(
        eq(scoutTransactions.id, txRecord.id),
        eq(scoutTransactions.status, "pending"),
      ));
    }
    throw err;
  }
}

export async function requestWithdrawal(
  userId: string,
  amount: number,
  walletAddress: string,
): Promise<ScoutTransaction> {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Amount must be positive");
  const normalizedWallet = walletAddress.toLowerCase().trim();
  const roundedAmount = round4(amount);

  return db.transaction(async (tx) => {
    const [balance] = await tx.select().from(scoutBalances)
      .where(eq(scoutBalances.userId, userId))
      .for("update");

    if (!balance) throw new Error("No balance record found");

    const vesting = await getCampaignVesting(userId);
    const unvested = vesting.unvestedAmount;
    const withdrawable = round4(Math.max(0, balance.balance - unvested));
    if (withdrawable < roundedAmount) {
      throw new Error(`Insufficient withdrawable balance. Available: ${withdrawable.toFixed(2)} SCOUT (${unvested.toFixed(0)} SCOUT still vesting from campaign)`);
    }

    const result = await tx.update(scoutBalances).set({
      balance: round4(balance.balance - roundedAmount),
      totalWithdrawn: round4(balance.totalWithdrawn + roundedAmount),
      updatedAt: new Date(),
    }).where(and(
      eq(scoutBalances.userId, userId),
      sql`${scoutBalances.balance} >= ${roundedAmount + unvested}`,
    )).returning();

    if (result.length === 0) throw new Error("Insufficient balance (concurrent update detected)");

    const [txRecord] = await tx.insert(scoutTransactions).values({
      userId,
      type: "withdraw",
      amount: roundedAmount,
      status: "pending",
      walletAddress: normalizedWallet,
    }).returning();

    console.log(`[withdraw] Withdrawal request: ${roundedAmount} SCOUT for user ${userId} to ${normalizedWallet}`);
    return txRecord;
  });
}

export async function adminProcessWithdrawal(
  transactionId: number,
  adminUserId: string,
): Promise<ScoutTransaction> {
  const [locked] = await db.update(scoutTransactions).set({
    status: "processing",
    processedBy: adminUserId,
    processedAt: new Date(),
  }).where(and(
    eq(scoutTransactions.id, transactionId),
    eq(scoutTransactions.type, "withdraw"),
    eq(scoutTransactions.status, "pending"),
  )).returning();

  if (!locked) throw new Error("Pending withdrawal not found or already being processed");

  let broadcastHash: string | null = null;
  try {
    const txHash = await sendScoutTokens(
      locked.walletAddress,
      locked.amount,
      async (hash) => {
        broadcastHash = hash;
        await db.update(scoutTransactions).set({ txHash: hash }).where(and(
          eq(scoutTransactions.id, transactionId),
          eq(scoutTransactions.status, "processing"),
        ));
      },
    );

    const [updated] = await db.update(scoutTransactions).set({
      status: "completed",
      txHash,
      processedAt: new Date(),
    }).where(eq(scoutTransactions.id, transactionId)).returning();

    console.log(`[withdraw] Admin ${adminUserId} processed withdrawal #${transactionId} → tx: ${txHash}`);
    return updated;
  } catch (err: unknown) {
    if (err instanceof BroadcastPersistenceError || broadcastHash) {
      // A broadcast may already have succeeded. Leave it processing for the
      // worker's exact-hash reconciliation; never refund this ambiguous state.
      throw new Error(`Withdrawal broadcast requires reconciliation: ${broadcastHash ?? "hash persistence failed"}`);
    }
    const reason = err instanceof Error ? err.message : "Transaction send failed";
    await db.transaction(async (tx) => {
      await tx.update(scoutTransactions).set({
        status: "failed",
        errorMessage: reason.slice(0, 500),
        processedAt: new Date(),
      }).where(eq(scoutTransactions.id, transactionId));

      const [bal] = await tx.select().from(scoutBalances)
        .where(eq(scoutBalances.userId, locked.userId))
        .for("update");
      if (bal) {
        await tx.update(scoutBalances).set({
          balance: round4(bal.balance + locked.amount),
          totalWithdrawn: round4(Math.max(0, bal.totalWithdrawn - locked.amount)),
          updatedAt: new Date(),
        }).where(eq(scoutBalances.userId, locked.userId));
      }
    });
    console.log(`[withdraw] Refunded ${locked.amount} SCOUT to user ${locked.userId} (admin tx #${transactionId} failed): ${reason}`);
    throw err;
  }
}

export async function getUserTransactions(userId: string): Promise<ScoutTransaction[]> {
  return db.select().from(scoutTransactions)
    .where(eq(scoutTransactions.userId, userId))
    .orderBy(desc(scoutTransactions.createdAt))
    .limit(50);
}

export async function getPendingWithdrawals(): Promise<ScoutTransaction[]> {
  return db.select().from(scoutTransactions)
    .where(and(
      eq(scoutTransactions.type, "withdraw"),
      eq(scoutTransactions.status, "pending"),
    ))
    .orderBy(asc(scoutTransactions.createdAt));
}

export function getPoolWalletAddress(): string {
  return POOL_WALLET_ADDRESS;
}

export function getScoutTokenAddress(): string {
  return SCOUT_TOKEN_ADDRESS;
}

let depositVerifierTimer: NodeJS.Timeout | null = null;
let depositVerifierRunning = false;

export function startDepositVerifier(): void {
  if (depositVerifierTimer) return;
  const intervalMs = 30_000;
  console.log(`[deposit-verifier] Starting (interval=${intervalMs}ms)`);
  const tick = async () => {
    if (depositVerifierRunning) return;
    depositVerifierRunning = true;
    try {
      // The verifier uses a status compare-and-swap before crediting a
      // balance, so a replay after a dropped DB connection is safe.
      const result = await withDatabaseRetry(
        () => verifyPendingDeposits(),
        { label: "deposit verification" },
      );
      if (result.checked > 0 && (result.credited > 0 || result.failed > 0)) {
        console.log(
          `[deposit-verifier] checked=${result.checked} credited=${result.credited} failed=${result.failed} stillPending=${result.stillPending}`,
        );
      }
    } catch (err) {
      console.warn(`[deposit-verifier] Tick failed:`, err instanceof Error ? err.message : err);
    } finally {
      depositVerifierRunning = false;
    }
  };
  setTimeout(() => { void tick(); }, 8_000);
  depositVerifierTimer = setInterval(() => { void tick(); }, intervalMs);
}

/**
 * Background re-verification of pending deposits.
 *
 * When a user submits a deposit that is below the confirmation threshold,
 * the row is left in 'pending' state. This job periodically re-runs
 * verifyDepositOnchain so that:
 *   - Deposits whose confirmations have accrued are credited automatically
 *     (no client retry needed).
 *   - Deposits that turn out to be invalid (wrong recipient, zero amount,
 *     not the SCOUT token, etc.) are marked failed instead of stranded.
 *
 * Uses the same CAS guard as depositScout so concurrent verifiers cannot
 * double-credit a balance. Idempotent: it is safe to run on every tick.
 */
export async function verifyPendingDeposits(): Promise<{
  checked: number;
  credited: number;
  failed: number;
  stillPending: number;
}> {
  const olderThan = new Date(Date.now() - 5_000);
  const pendingRows = await db
    .select()
    .from(scoutTransactions)
    .where(and(
      eq(scoutTransactions.type, "deposit"),
      eq(scoutTransactions.status, "pending"),
    ))
    .orderBy(scoutTransactions.createdAt)
    .limit(20);

  let credited = 0;
  let failed = 0;
  let stillPending = 0;

  for (const row of pendingRows) {
    if (!row.txHash) continue;
    if (row.createdAt > olderThan) continue;

    try {
      const verification = await verifyDepositOnchain(row.txHash);

      if (!verification.valid && verification.pending) {
        stillPending += 1;
        continue;
      }

      if (!verification.valid) {
        await db.update(scoutTransactions).set({
          status: "failed",
          errorMessage: (verification.error || "Verification failed").slice(0, 500),
          processedAt: new Date(),
        }).where(and(
          eq(scoutTransactions.id, row.id),
          eq(scoutTransactions.status, "pending"),
        ));
        failed += 1;
        continue;
      }

      const expectedFrom = (row.walletAddress || "").toLowerCase();
      if (verification.from !== expectedFrom) {
        await db.update(scoutTransactions).set({
          status: "failed",
          errorMessage: "Transaction sender does not match your wallet",
          processedAt: new Date(),
        }).where(and(
          eq(scoutTransactions.id, row.id),
          eq(scoutTransactions.status, "pending"),
        ));
        failed += 1;
        continue;
      }

      if (verification.amount <= 0) {
        await db.update(scoutTransactions).set({
          status: "failed",
          errorMessage: "Transfer amount is zero",
          processedAt: new Date(),
        }).where(and(
          eq(scoutTransactions.id, row.id),
          eq(scoutTransactions.status, "pending"),
        ));
        failed += 1;
        continue;
      }

      const creditAmount = round4(verification.amount);

      const didCredit = await db.transaction(async (tx) => {
        const claimed = await tx
          .update(scoutTransactions)
          .set({
            status: "confirmed",
            amount: creditAmount,
            processedAt: new Date(),
          })
          .where(and(
            eq(scoutTransactions.id, row.id),
            eq(scoutTransactions.status, "pending"),
          ))
          .returning();

        if (claimed.length === 0) return false;

        const [balance] = await tx.select().from(scoutBalances)
          .where(eq(scoutBalances.userId, row.userId))
          .for("update");

        if (balance) {
          await tx.update(scoutBalances).set({
            balance: round4((balance.balance ?? 0) + creditAmount),
            totalDeposited: round4((balance.totalDeposited ?? 0) + creditAmount),
            updatedAt: new Date(),
          }).where(eq(scoutBalances.userId, row.userId));
        } else {
          await tx.insert(scoutBalances).values({
            userId: row.userId,
            balance: creditAmount,
            totalDeposited: creditAmount,
            totalWithdrawn: 0,
          });
        }

        return true;
      });

      if (didCredit) {
        credited += 1;
        console.log(`[deposit-verifier] Credited ${creditAmount} SCOUT to user ${row.userId} (tx ${row.txHash})`);
      }
    } catch (err: unknown) {
      // RPC/network errors leave the row pending for the next tick.
      console.warn(
        `[deposit-verifier] Verify failed for tx ${row.txHash}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  return { checked: pendingRows.length, credited, failed, stillPending };
}

// Module-level nonce cache for the pool wallet.
// All three callers (scout-rewards, fee-distribution, withdrawal-worker) share
// one process, so a shared counter prevents nonce races when they overlap.
// The counter is initialised lazily from the chain ("pending" block to account
// for in-flight txs), then incremented locally for each send.
// Any failure invalidates the cache so the next call re-fetches from the chain.
let _poolWalletNonce: number | null = null;

export function invalidatePoolNonce(): void {
  _poolWalletNonce = null;
}

export class BroadcastPersistenceError extends Error {
  constructor(public readonly txHash: string, cause: unknown) {
    super(`Transfer broadcast as ${txHash}, but its recovery record could not be persisted: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = "BroadcastPersistenceError";
  }
}

export async function sendScoutTokens(
  toAddress: string,
  amount: number,
  onBroadcast?: (txHash: string) => Promise<void>,
): Promise<string> {
  const privateKey = process.env.POOL_WALLET_PRIVATE_KEY;
  if (!privateKey) throw new Error("POOL_WALLET_PRIVATE_KEY not configured");
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  if (!alchemyKey) throw new Error("ALCHEMY_API_KEY not configured");

  const rpcUrl = `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`;
  const pk = privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`;

  const { createWalletClient, createPublicClient, http, parseUnits, encodeFunctionData } = await import("viem");
  const { privateKeyToAccount } = await import("viem/accounts");
  const { base } = await import("viem/chains");

  const account = privateKeyToAccount(pk as `0x${string}`);
  const transport = http(rpcUrl);
  const client = createWalletClient({ account, chain: base, transport });
  const pub = createPublicClient({ chain: base, transport });

  if (_poolWalletNonce === null) {
    _poolWalletNonce = await pub.getTransactionCount({ address: account.address, blockTag: "pending" });
  }
  const nonce = _poolWalletNonce++;

  const transferData = encodeFunctionData({
    abi: [{
      name: "transfer",
      type: "function",
      inputs: [
        { name: "to", type: "address" },
        { name: "amount", type: "uint256" },
      ],
      outputs: [{ type: "bool" }],
    }],
    functionName: "transfer",
    args: [toAddress as `0x${string}`, parseUnits(String(amount), 18)],
  });

  let txHash: `0x${string}`;
  try {
    txHash = await client.sendTransaction({
      to: SCOUT_TOKEN_ADDRESS as `0x${string}`,
      data: transferData,
      nonce,
    });
  } catch (err) {
    invalidatePoolNonce();
    throw err;
  }

  if (onBroadcast) {
    try {
      await onBroadcast(txHash);
    } catch (error: unknown) {
      // The transaction has already left the wallet. Callers must leave the
      // withdrawal processing and reconcile it, never refund it.
      throw new BroadcastPersistenceError(txHash, error);
    }
  }

  // Wait for receipt and verify onchain success (status === "success" / 0x1).
  // A reverted tx (status 0x0) must be treated as a failed send so callers
  // can refund. waitForTransactionReceipt also throws on RPC/timeout failure.
  let receipt;
  try {
    receipt = await pub.waitForTransactionReceipt({
      hash: txHash,
      timeout: 60_000,
      confirmations: 1,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "receipt_wait_failed";
    throw new Error(`Receipt wait failed for ${txHash}: ${msg}`);
  }

  if (receipt.status !== "success") {
    throw new Error(`Onchain tx reverted (status=${receipt.status}) for ${txHash}`);
  }

  console.log(`[sendScout] Sent ${amount} SCOUT to ${toAddress} → tx: ${txHash} (confirmed)`);
  return txHash;
}

const CAMPAIGN_PER_USER_AMOUNT = 100000;
const CAMPAIGN_TOTAL_ALLOCATION = 100000000;
const CAMPAIGN_VEST_PER_MONTH = 10000;
const CAMPAIGN_VEST_MONTHS = 10;

export interface CampaignVesting {
  campaignBalance: number;
  vestedAmount: number;
  unvestedAmount: number;
  monthsElapsed: number;
  totalMonths: number;
  nextVestDate: string | null;
  fullyVested: boolean;
  claimedAt: string | null;
}

export async function getCampaignVesting(userId: string): Promise<CampaignVesting> {
  const [balance] = await db.select().from(scoutBalances).where(eq(scoutBalances.userId, userId));
  const campaignBal = balance?.campaignBalance ?? 0;
  if (campaignBal <= 0) {
    return { campaignBalance: 0, vestedAmount: 0, unvestedAmount: 0, monthsElapsed: 0, totalMonths: CAMPAIGN_VEST_MONTHS, nextVestDate: null, fullyVested: true, claimedAt: null };
  }

  const [claim] = await db.select().from(campaignClaims).where(eq(campaignClaims.userId, userId));
  if (!claim) {
    return { campaignBalance: campaignBal, vestedAmount: 0, unvestedAmount: campaignBal, monthsElapsed: 0, totalMonths: CAMPAIGN_VEST_MONTHS, nextVestDate: null, fullyVested: false, claimedAt: null };
  }

  const claimedAt = claim.claimedAt;
  const now = new Date();
  const diffMs = now.getTime() - claimedAt.getTime();
  const monthsElapsed = Math.min(CAMPAIGN_VEST_MONTHS, Math.floor(diffMs / (30 * 24 * 60 * 60 * 1000)));
  const vestedAmount = Math.min(campaignBal, monthsElapsed * CAMPAIGN_VEST_PER_MONTH);
  const unvestedAmount = Math.max(0, campaignBal - vestedAmount);
  const fullyVested = monthsElapsed >= CAMPAIGN_VEST_MONTHS;

  let nextVestDate: string | null = null;
  if (!fullyVested) {
    const next = new Date(claimedAt.getTime() + (monthsElapsed + 1) * 30 * 24 * 60 * 60 * 1000);
    nextVestDate = next.toISOString();
  }

  return { campaignBalance: campaignBal, vestedAmount, unvestedAmount, monthsElapsed, totalMonths: CAMPAIGN_VEST_MONTHS, nextVestDate, fullyVested, claimedAt: claimedAt.toISOString() };
}

export async function getCampaignConfig() {
  const totalClaimedResult = await db.select({
    totalClaimed: sql<number>`COALESCE(SUM(${campaignClaims.amount}), 0)`,
    claimantCount: drizzleCount(),
  }).from(campaignClaims);

  const totalClaimed = Number(totalClaimedResult[0]?.totalClaimed || 0);
  const claimantCount = Number(totalClaimedResult[0]?.claimantCount || 0);
  const remaining = CAMPAIGN_TOTAL_ALLOCATION - totalClaimed;

  return {
    enabled: remaining > 0,
    totalAllocation: CAMPAIGN_TOTAL_ALLOCATION,
    perUserAmount: CAMPAIGN_PER_USER_AMOUNT,
    totalClaimed,
    claimantCount,
    remaining,
  };
}

export async function checkCampaignEligibility(userId: string, walletAddress: string | null): Promise<{
  eligible: boolean;
  reason: string;
}> {
  if (!walletAddress) {
    return { eligible: false, reason: "no_wallet" };
  }

  const { users } = await import("@shared/models/auth");
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || !user.emailVerified) {
    return { eligible: false, reason: "email_not_verified" };
  }

  const [existing] = await db.select().from(campaignClaims)
    .where(eq(campaignClaims.userId, userId));
  if (existing) {
    return { eligible: false, reason: "already_claimed" };
  }

  const [existingWallet] = await db.select().from(campaignClaims)
    .where(eq(campaignClaims.walletAddress, walletAddress.toLowerCase()));
  if (existingWallet) {
    return { eligible: false, reason: "wallet_already_claimed" };
  }

  const config = await getCampaignConfig();
  if (!config.enabled || config.remaining < CAMPAIGN_PER_USER_AMOUNT) {
    return { eligible: false, reason: "campaign_ended" };
  }

  const [builder] = await db
    .select({ bqiScore: builders.bqiScore, computedRadarScore: builders.computedRadarScore })
    .from(builders)
    .where(eq(builders.mainWallet, walletAddress.toLowerCase()));

  const hasScore = builder != null && (
    (builder.bqiScore != null && builder.bqiScore > 0) ||
    (builder.computedRadarScore != null && builder.computedRadarScore > 0)
  );
  if (!hasScore) {
    return { eligible: false, reason: "no_ml_score" };
  }

  return { eligible: true, reason: "eligible" };
}

export async function claimCampaignScout(
  userId: string,
  walletAddress: string,
): Promise<CampaignClaim> {
  const eligibility = await checkCampaignEligibility(userId, walletAddress);
  if (!eligibility.eligible) {
    const messages: Record<string, string> = {
      no_wallet: "Connect a wallet first",
      email_not_verified: "Please verify your email address before claiming SCOUT tokens.",
      already_claimed: "You have already activated your SCOUT backing budget",
      wallet_already_claimed: "This wallet has already been used to activate a backing budget",
      campaign_ended: "Campaign has ended or allocation is fully distributed",
      no_ml_score: "Your builder score hasn't been computed yet — check back after the next daily scoring run.",
    };
    throw new Error(messages[eligibility.reason] || "Not eligible");
  }

  const normalizedWallet = walletAddress.toLowerCase();

  const [builderRow] = await db
    .select({ talentId: builders.talentId, score: builders.bqiScore })
    .from(builders)
    .where(eq(builders.mainWallet, normalizedWallet));
  const talentId = builderRow?.talentId ?? normalizedWallet;
  const talentScore: number | null = builderRow?.score ?? null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const claimResult = await client.query(
      `INSERT INTO campaign_claims (user_id, wallet_address, amount, talent_id, talent_score)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT DO NOTHING
       RETURNING *`,
      [userId, normalizedWallet, CAMPAIGN_PER_USER_AMOUNT, talentId, talentScore ?? null]
    );
    if (claimResult.rowCount === 0) {
      throw new Error("Already claimed (race condition prevented)");
    }

    await client.query(
      `INSERT INTO scout_balances (user_id, balance, campaign_balance, total_deposited, updated_at)
       VALUES ($1, $2, $2, $2, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         balance = scout_balances.balance + $2,
         campaign_balance = scout_balances.campaign_balance + $2,
         total_deposited = scout_balances.total_deposited + $2,
         updated_at = NOW()`,
      [userId, CAMPAIGN_PER_USER_AMOUNT]
    );

    await client.query("COMMIT");

    const claim: CampaignClaim = {
      id: claimResult.rows[0].id,
      userId,
      walletAddress: normalizedWallet,
      amount: CAMPAIGN_PER_USER_AMOUNT,
      talentId,
      talentScore: talentScore ?? null,
      claimedAt: claimResult.rows[0].claimed_at,
    };

    console.log(`[campaign] User ${userId} claimed ${CAMPAIGN_PER_USER_AMOUNT} SCOUT (wallet: ${walletAddress}, talent: ${talentId})`);
    return claim;
  } catch (err: unknown) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getCampaignClaimants(): Promise<CampaignClaim[]> {
  return db.select().from(campaignClaims)
    .orderBy(desc(campaignClaims.claimedAt))
    .limit(100);
}
