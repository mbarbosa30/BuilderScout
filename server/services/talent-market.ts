import { db } from "../db";
import pg from "pg";
import {
  scoutBalances, marketPositions, builderMarketStats,
  marketScoreHistory, marketTransactions, builders,
  type ScoutBalance, type MarketPosition, type BuilderMarketStats,
  type MarketScoreHistory, type MarketTransaction,
} from "@shared/schema";
import { eq, desc, asc, and, gte, sql, count as drizzleCount } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";

const INITIAL_CLAIM_AMOUNT = 1000;
const PRICE_PREMIUM_FACTOR = 0.01;
const BUILDER_BUY_FEE_RATE = 0.01;
const UNLOCK_BURN_FEE_RATE = 0.01;

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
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

    const buyPrice = stats.totalShares > 0 ? computeBuyPrice(stats.totalScoutLocked, stats.totalShares) : 1;
    const sharesMinted = round4(amount / buyPrice);

    const newTotalScout = round4(stats.totalScoutLocked + amount);
    const newTotalShares = round4(stats.totalShares + sharesMinted);
    const newPrice = round4(computeSharePrice(newTotalScout, newTotalShares));

    await tx.update(builderMarketStats).set({
      totalScoutLocked: newTotalScout,
      totalShares: newTotalShares,
      sharePrice: newPrice,
      updatedAt: new Date(),
    }).where(eq(builderMarketStats.id, stats.id));

    const [transaction] = await tx.insert(marketTransactions).values({
      userId: adminUserId,
      builderId,
      type: "admin_seed",
      scoutAmount: amount,
      shares: sharesMinted,
      pricePerShare: buyPrice,
    }).returning();

    await recalculateNormalizedScores(tx);

    const [updatedStats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId));

    return { stats: updatedStats, transaction, sharesMinted };
  });
}

export function computeSharePrice(totalScoutLocked: number, totalShares: number): number {
  if (totalShares <= 0 || totalScoutLocked <= 0) return 1;
  return totalScoutLocked / totalShares;
}

export function computeBuyPrice(totalScoutLocked: number, totalShares: number): number {
  const basePrice = computeSharePrice(totalScoutLocked, totalShares);
  return round4(basePrice * (1 + PRICE_PREMIUM_FACTOR * Math.sqrt(totalScoutLocked + 1)));
}

const CONVICTION_WEIGHT = 0.7;
const REPUTATION_WEIGHT = 0.3;
const MAX_TALENT_SCORE = 100;

async function recalculateNormalizedScores(txDb: Parameters<Parameters<typeof db.transaction>[0]>[0]): Promise<void> {
  const allStats = await txDb.select().from(builderMarketStats);
  const totalScoutInSystem = allStats.reduce((sum: number, s: BuilderMarketStats) => sum + s.totalScoutLocked, 0);

  const builderIds = allStats.map(s => s.builderId);
  const builderRows = builderIds.length > 0
    ? await txDb.select({ id: builders.id, score: builders.score }).from(builders).where(
        sql`${builders.id} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`
      )
    : [];
  const talentScoreMap = new Map<number, number>();
  for (const b of builderRows) {
    talentScoreMap.set(b.id, b.score ?? 0);
  }

  const rawScores: Array<{ id: number; raw: number }> = [];
  for (const stat of allStats) {
    const convictionPct = totalScoutInSystem > 0
      ? (stat.totalScoutLocked / totalScoutInSystem) * 100
      : 0;
    const reputationPct = ((talentScoreMap.get(stat.builderId) ?? 0) / MAX_TALENT_SCORE) * 100;
    const blended = CONVICTION_WEIGHT * convictionPct + REPUTATION_WEIGHT * reputationPct;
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

    const buyPrice = computeBuyPrice(stats.totalScoutLocked, stats.totalShares);
    const sharesToMint = round4(amountToPool / buyPrice);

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

    const newTotalScout = round4(stats.totalScoutLocked + amountToPool);
    const newTotalShares = round4(stats.totalShares + sharesToMint);
    const newPrice = round4(computeSharePrice(newTotalScout, newTotalShares));

    const [existingPos] = await tx.select().from(marketPositions)
      .where(and(eq(marketPositions.userId, userId), eq(marketPositions.builderId, builderId)));

    const backersCountDelta = existingPos ? 0 : 1;

    await tx.update(builderMarketStats).set({
      totalScoutLocked: newTotalScout,
      totalShares: newTotalShares,
      sharePrice: newPrice,
      backersCount: stats.backersCount + backersCountDelta,
      updatedAt: new Date(),
    }).where(eq(builderMarketStats.id, stats.id));

    let position: MarketPosition;
    if (existingPos) {
      const newShares = round4(existingPos.shares + sharesToMint);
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
        shares: sharesToMint,
        totalScoutLocked: amountToPool,
        avgEntryPrice: buyPrice,
      }).returning();
      position = created;
    }

    const [transaction] = await tx.insert(marketTransactions).values({
      userId,
      builderId,
      type: "lock",
      scoutAmount: amount,
      shares: sharesToMint,
      pricePerShare: buyPrice,
      builderFee,
    }).returning();

    await recalculateNormalizedScores(tx);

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

    const actualSharesToSell = round4(Math.min(sharesToSell, pos.shares));

    const [stats] = await tx.select().from(builderMarketStats).where(eq(builderMarketStats.builderId, builderId)).for("update");
    if (!stats) throw new Error("Builder market stats not found");

    const currentPrice = computeSharePrice(stats.totalScoutLocked, stats.totalShares);
    const grossReturned = round4(actualSharesToSell * currentPrice);
    const burnAmount = round4(grossReturned * UNLOCK_BURN_FEE_RATE);
    const netReturned = round4(grossReturned - burnAmount);

    const [bal] = await tx.select().from(scoutBalances).where(eq(scoutBalances.userId, userId)).for("update");
    if (!bal) throw new Error("No balance record found");

    await tx.update(scoutBalances).set({
      balance: round4(bal.balance + netReturned),
      updatedAt: new Date(),
    }).where(eq(scoutBalances.userId, userId));

    const newTotalScout = round4(Math.max(0, stats.totalScoutLocked - grossReturned));
    const newTotalShares = round4(Math.max(0, stats.totalShares - actualSharesToSell));
    const newPrice = round4(computeSharePrice(newTotalScout, newTotalShares));

    const remainingShares = round4(pos.shares - actualSharesToSell);
    const isFullExit = remainingShares < 0.001;

    await tx.update(builderMarketStats).set({
      totalScoutLocked: newTotalScout,
      totalShares: newTotalShares,
      sharePrice: newPrice,
      backersCount: isFullExit ? Math.max(0, stats.backersCount - 1) : stats.backersCount,
      updatedAt: new Date(),
    }).where(eq(builderMarketStats.id, stats.id));

    let position: MarketPosition | null = null;
    if (isFullExit) {
      await tx.delete(marketPositions).where(eq(marketPositions.id, pos.id));
    } else {
      const proportionSold = actualSharesToSell / pos.shares;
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
      shares: actualSharesToSell,
      pricePerShare: currentPrice,
      burnAmount,
    }).returning();

    await recalculateNormalizedScores(tx);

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
    const currentPrice = stats ? computeSharePrice(stats.totalScoutLocked, stats.totalShares) : 1;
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

    const olderRows = await db
      .select({
        builderId: marketScoreHistory.builderId,
        sharePrice: marketScoreHistory.sharePrice,
      })
      .from(marketScoreHistory)
      .where(
        and(
          sql`${marketScoreHistory.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`,
          sql`${marketScoreHistory.recordedAt} < NOW() - INTERVAL '20 hours'`
        )
      )
      .orderBy(desc(marketScoreHistory.recordedAt));

    for (const hr of olderRows) {
      if (!prevPriceMap.has(hr.builderId)) {
        prevPriceMap.set(hr.builderId, hr.sharePrice);
      }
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
    const currentPrice = stats ? computeSharePrice(stats.totalScoutLocked, stats.totalShares) : 1;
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
  topGainers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
  topLosers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
}> {
  const allStats = await db.select().from(builderMarketStats);
  const totalScoutLocked = round4(allStats.reduce((s, stat) => s + stat.totalScoutLocked, 0));
  const activeStats = allStats.filter(s => s.totalScoutLocked > 0);

  const [posCount] = await db.select({ count: drizzleCount() }).from(marketPositions);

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

export async function refreshAllNormalizedScores(): Promise<number> {
  return await db.transaction(async (tx) => {
    await recalculateNormalizedScores(tx);
    const updated = await tx.select().from(builderMarketStats);
    return updated.filter(s => s.totalScoutLocked > 0).length;
  });
}
