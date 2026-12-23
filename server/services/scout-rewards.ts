import { db } from "../db";
import { scoutDailyRewards, scoutDailyRewardEntries, builders, type ScoutDailyReward, type ScoutDailyRewardEntry } from "@shared/schema";
import { eq, and, isNotNull, gt, desc } from "drizzle-orm";
import { log } from "../logger";
import { sendScoutTokens } from "./talent-market";
import { trackJob } from "../lifecycle";
import { recordSuccess, recordFailure, markDisabled, scheduleDriver } from "./system-health";

const REWARDS_DRIVER = "scout-rewards";

const SCOUT_REWARDS_HOUR_UTC = (() => {
  const v = parseInt(process.env.SCOUT_REWARDS_HOUR_UTC || "10", 10);
  return Number.isFinite(v) ? v : 10;
})();

const SCOUT_REWARDS_DAILY_CAP = (() => {
  const v = parseFloat(process.env.SCOUT_REWARDS_DAILY_CAP || "1000000");
  return Number.isFinite(v) && v > 0 ? v : 1000000;
})();

const SCOUT_REWARDS_DUST_THRESHOLD = (() => {
  const v = parseInt(process.env.SCOUT_REWARDS_DUST_THRESHOLD || "10", 10);
  return Number.isFinite(v) && v >= 0 ? v : 10;
})();

let inFlight = false;
let schedulerStarted = false;

function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

type RunPatch = Partial<Omit<ScoutDailyReward, "id" | "startedAt">>;

async function patch(id: number, data: RunPatch): Promise<ScoutDailyReward> {
  const [updated] = await db
    .update(scoutDailyRewards)
    .set(data)
    .where(eq(scoutDailyRewards.id, id))
    .returning();
  return updated;
}

export async function getOrCreateTodayRewardRun(): Promise<ScoutDailyReward> {
  const date = todayUtcDate();
  const [existing] = await db
    .select()
    .from(scoutDailyRewards)
    .where(eq(scoutDailyRewards.runDate, date));
  if (existing) return existing;
  const [created] = await db
    .insert(scoutDailyRewards)
    .values({ runDate: date, status: "pending" })
    .returning();
  return created;
}

export async function listScoutRewardRuns(limit = 30): Promise<ScoutDailyReward[]> {
  return db
    .select()
    .from(scoutDailyRewards)
    .orderBy(desc(scoutDailyRewards.startedAt))
    .limit(limit);
}

export async function listRunEntries(runId: number): Promise<ScoutDailyRewardEntry[]> {
  return db
    .select()
    .from(scoutDailyRewardEntries)
    .where(eq(scoutDailyRewardEntries.rewardId, runId))
    .orderBy(desc(scoutDailyRewardEntries.scoutAmount));
}

export async function resetBroadcastingEntry(entryId: number): Promise<ScoutDailyRewardEntry> {
  const [entry] = await db
    .select()
    .from(scoutDailyRewardEntries)
    .where(eq(scoutDailyRewardEntries.id, entryId));
  if (!entry) throw new Error(`Entry ${entryId} not found`);
  if (entry.status !== "broadcasting")
    throw new Error(`Entry ${entryId} is not in broadcasting state (current status: ${entry.status})`);
  const [updated] = await db
    .update(scoutDailyRewardEntries)
    .set({ status: "failed", error: "Manually reset from broadcasting by admin" })
    .where(eq(scoutDailyRewardEntries.id, entryId))
    .returning();
  return updated;
}

export async function listBuilderRewardHistory(builderId: number, limit = 30) {
  return db
    .select({
      id: scoutDailyRewardEntries.id,
      runDate: scoutDailyRewards.runDate,
      bqiScore: scoutDailyRewardEntries.bqiScore,
      scoutAmount: scoutDailyRewardEntries.scoutAmount,
      txHash: scoutDailyRewardEntries.txHash,
      status: scoutDailyRewardEntries.status,
      error: scoutDailyRewardEntries.error,
      processedAt: scoutDailyRewardEntries.processedAt,
    })
    .from(scoutDailyRewardEntries)
    .innerJoin(scoutDailyRewards, eq(scoutDailyRewardEntries.rewardId, scoutDailyRewards.id))
    .where(eq(scoutDailyRewardEntries.builderId, builderId))
    .orderBy(desc(scoutDailyRewards.runDate))
    .limit(limit);
}

interface EligibleBuilder {
  id: number;
  displayName: string;
  mainWallet: string;
  bqiScore: number;
}

async function fetchEligibleBuilders(): Promise<EligibleBuilder[]> {
  const rows = await db
    .select({
      id: builders.id,
      displayName: builders.displayName,
      mainWallet: builders.mainWallet,
      bqiScore: builders.bqiScore,
    })
    .from(builders)
    .where(
      and(
        isNotNull(builders.mainWallet),
        isNotNull(builders.bqiScore),
        gt(builders.bqiScore, SCOUT_REWARDS_DUST_THRESHOLD),
      ),
    );

  return rows
    .filter((r): r is EligibleBuilder =>
      r.mainWallet !== null &&
      /^0x[a-fA-F0-9]{40}$/.test(r.mainWallet) &&
      r.bqiScore !== null &&
      r.bqiScore > SCOUT_REWARDS_DUST_THRESHOLD,
    );
}

export async function runScoutRewards(opts: { manual?: boolean } = {}): Promise<ScoutDailyReward> {
  if (!process.env.POOL_WALLET_PRIVATE_KEY) {
    throw new Error("POOL_WALLET_PRIVATE_KEY is not configured");
  }
  if (!process.env.ALCHEMY_API_KEY) {
    throw new Error("ALCHEMY_API_KEY is not configured");
  }
  if (inFlight) {
    throw new Error("A scout rewards run is already in progress");
  }

  inFlight = true;
  const runStartedMs = Date.now();

  try {
    let run = await getOrCreateTodayRewardRun();

    if (run.status === "completed") {
      log(`scout-rewards: already completed for ${run.runDate}`, "rewards");
      recordSuccess(REWARDS_DRIVER, Date.now() - runStartedMs);
      return run;
    }

    // Resume a failed run — clear error and re-run (partial failures will be retried below)
    if (run.status === "failed") {
      log(`scout-rewards: resuming failed run for ${run.runDate}`, "rewards");
      run = await patch(run.id, { status: "pending", error: null });
    }

    run = await patch(run.id, { status: "running" });

    // Fetch eligible builders
    const eligible = await fetchEligibleBuilders();
    log(`scout-rewards: found ${eligible.length} eligible builders (manual=${!!opts.manual})`, "rewards");

    if (eligible.length === 0) {
      const done = await patch(run.id, {
        status: "completed",
        totalBuilders: 0,
        totalScoutAllocated: 0,
        totalScoutSent: 0,
        completedAt: new Date(),
      });
      recordSuccess(REWARDS_DRIVER, Date.now() - runStartedMs);
      return done;
    }

    // Compute amounts — proportional to bqiScore, scaled by cap
    const totalAllocated = eligible.reduce((s, b) => s + b.bqiScore, 0);
    const cappedAt = totalAllocated > SCOUT_REWARDS_DAILY_CAP ? SCOUT_REWARDS_DAILY_CAP : null;
    const scaleFactor = totalAllocated > SCOUT_REWARDS_DAILY_CAP
      ? SCOUT_REWARDS_DAILY_CAP / totalAllocated
      : 1;

    run = await patch(run.id, {
      totalBuilders: eligible.length,
      totalScoutAllocated: totalAllocated,
      cappedAt: cappedAt ?? undefined,
    });

    // Load already-processed entries for this run (resume safety).
    //
    // Status lifecycle within a single run:
    //   pending → broadcasting (written to DB before onchain tx)
    //           → sent (txHash stored after confirmed) | failed (error stored)
    //
    // On resume after a crash:
    //   • "sent"         — final, always skip (never re-send).
    //   • "broadcasting" — tx may or may not have landed; do NOT retry without
    //                      onchain reconciliation (prevents double-sends). Keep
    //                      skipped; mark run "failed" so admin can verify on
    //                      BaseScan, then manually reset entry to "failed" to retry.
    //   • "failed"/"pending" — safe to retry.
    const existingEntries = await db
      .select()
      .from(scoutDailyRewardEntries)
      .where(eq(scoutDailyRewardEntries.rewardId, run.id));

    // Skip both confirmed-sent and stuck-broadcasting (crash-recovery safety)
    const skipBuilderIds = new Set(
      existingEntries
        .filter(e => e.status === "sent" || e.status === "broadcasting")
        .map(e => e.builderId),
    );
    // Only retry failed/pending entries
    const retryEntryMap = new Map(
      existingEntries
        .filter(e => e.status === "failed" || e.status === "pending")
        .map(e => [e.builderId, e.id]),
    );

    const stuckBroadcasting = existingEntries.filter(e => e.status === "broadcasting");
    if (stuckBroadcasting.length > 0) {
      log(
        `scout-rewards: WARNING — ${stuckBroadcasting.length} entries stuck in "broadcasting" (probable prior crash). ` +
        `Skipping to prevent double-send. Verify tx on BaseScan for wallets: ` +
        stuckBroadcasting.map(e => e.walletAddress).join(", "),
        "rewards",
      );
    }

    let totalSent = existingEntries
      .filter(e => e.status === "sent")
      .reduce((s, e) => s + e.scoutAmount, 0);

    for (const builder of eligible) {
      // Skip builders whose payment is confirmed or whose tx is unreconciled
      if (skipBuilderIds.has(builder.id)) continue;

      const amount = Math.round(builder.bqiScore * scaleFactor * 1000) / 1000;
      if (amount <= 0) continue;

      // Reuse existing failed/pending entry if present, else insert new
      const existingEntryId = retryEntryMap.get(builder.id);
      let entryId: number;

      if (existingEntryId != null) {
        await db
          .update(scoutDailyRewardEntries)
          .set({
            status: "pending",
            error: null,
            txHash: null,
            processedAt: null,
            bqiScore: builder.bqiScore,
            scoutAmount: amount,
            walletAddress: builder.mainWallet,
          })
          .where(eq(scoutDailyRewardEntries.id, existingEntryId));
        entryId = existingEntryId;
      } else {
        const [entry] = await db
          .insert(scoutDailyRewardEntries)
          .values({
            rewardId: run.id,
            builderId: builder.id,
            walletAddress: builder.mainWallet,
            bqiScore: builder.bqiScore,
            scoutAmount: amount,
            status: "pending",
          })
          .returning();
        entryId = entry.id;
      }

      try {
        log(`scout-rewards: sending ${amount} SCOUT → ${builder.mainWallet} (${builder.displayName})`, "rewards");

        // Write "broadcasting" to DB BEFORE the onchain call.
        // If the process crashes after the tx lands but before the DB update below,
        // this row will be left as "broadcasting" and will NOT be retried on resume,
        // preventing a double-send. Admin must verify BaseScan and reset to "failed".
        await db
          .update(scoutDailyRewardEntries)
          .set({ status: "broadcasting" })
          .where(eq(scoutDailyRewardEntries.id, entryId));

        const txHash = await sendScoutTokens(builder.mainWallet, amount);

        await db
          .update(scoutDailyRewardEntries)
          .set({ status: "sent", txHash, processedAt: new Date() })
          .where(eq(scoutDailyRewardEntries.id, entryId));
        totalSent += amount;
        log(`scout-rewards: sent ${amount} SCOUT to ${builder.displayName} — ${txHash}`, "rewards");
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        log(`scout-rewards: failed sending to ${builder.displayName}: ${errMsg}`, "rewards");
        await db
          .update(scoutDailyRewardEntries)
          .set({ status: "failed", error: errMsg.slice(0, 500), processedAt: new Date() })
          .where(eq(scoutDailyRewardEntries.id, entryId));
      }
    }

    // Run is "completed" only when every entry is "sent".
    // "failed", "broadcasting", or "pending" entries all block completion.
    // A stuck "broadcasting" entry keeps the run in "failed" state so it is
    // visible to admins and can be resolved before the next day's run.
    const finalEntries = await db
      .select()
      .from(scoutDailyRewardEntries)
      .where(eq(scoutDailyRewardEntries.rewardId, run.id));
    const sentCount = finalEntries.filter(e => e.status === "sent").length;
    const incompleteEntries = finalEntries.filter(
      e => e.status !== "sent",
    );
    const finalStatus = incompleteEntries.length === 0 ? "completed" : "failed";
    const finalError = incompleteEntries.length > 0
      ? `${incompleteEntries.length} of ${finalEntries.length} entries not sent ` +
        `[${[...new Set(incompleteEntries.map(e => e.status))].join(", ")}] — ` +
        (stuckBroadcasting.length > 0
          ? "broadcasting entries require admin BaseScan verification before retry"
          : "re-run to retry failed entries")
      : null;

    const done = await patch(run.id, {
      status: finalStatus,
      totalScoutSent: Math.round(totalSent * 1000) / 1000,
      completedAt: new Date(),
      error: finalError ?? undefined,
    });

    log(
      `scout-rewards: ${finalStatus} for ${run.runDate} — sent ${totalSent.toFixed(3)} SCOUT to ` +
      `${sentCount}/${finalEntries.length} builders`,
      "rewards",
    );

    if (finalStatus === "completed") {
      recordSuccess(REWARDS_DRIVER, Date.now() - runStartedMs);
    } else {
      recordFailure(REWARDS_DRIVER, new Error(finalError!));
    }
    return done;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    log(`scout-rewards: run failed — ${errMsg}`, "rewards");
    try {
      const run = await getOrCreateTodayRewardRun();
      await patch(run.id, { status: "failed", error: errMsg.slice(0, 1000) });
    } catch {
      // best-effort
    }
    recordFailure(REWARDS_DRIVER, err instanceof Error ? err : new Error(errMsg));
    throw err;
  } finally {
    inFlight = false;
  }
}

export function startScoutRewardsScheduler(): void {
  if (schedulerStarted) return;

  if (!process.env.POOL_WALLET_PRIVATE_KEY) {
    log("scout-rewards scheduler skipped (POOL_WALLET_PRIVATE_KEY missing)", "rewards");
    markDisabled(REWARDS_DRIVER, "POOL_WALLET_PRIVATE_KEY missing");
    return;
  }
  if (!process.env.ALCHEMY_API_KEY) {
    log("scout-rewards scheduler skipped (ALCHEMY_API_KEY missing)", "rewards");
    markDisabled(REWARDS_DRIVER, "ALCHEMY_API_KEY missing");
    return;
  }
  if (!process.env.SCOUT_REWARDS_AUTO) {
    log("scout-rewards auto-scheduler disabled (SCOUT_REWARDS_AUTO not set) — use admin panel to trigger manually", "rewards");
    markDisabled(REWARDS_DRIVER, "manual-only mode (SCOUT_REWARDS_AUTO not set)");
    return;
  }

  schedulerStarted = true;
  log(`scout-rewards scheduler armed for ${SCOUT_REWARDS_HOUR_UTC}:00 UTC daily (cap=${SCOUT_REWARDS_DAILY_CAP} SCOUT, dust>${SCOUT_REWARDS_DUST_THRESHOLD})`, "rewards");

  let jitterDate: string | null = null;
  let jitterMinutes = 0;

  const tick = async (): Promise<void> => {
    const now = new Date();
    const utcHour = now.getUTCHours();
    const utcMin = now.getUTCMinutes();
    const date = todayUtcDate();
    if (jitterDate !== date) {
      jitterDate = date;
      jitterMinutes = Math.floor(Math.random() * 11) - 5;
    }
    const targetMinutes = SCOUT_REWARDS_HOUR_UTC * 60 + jitterMinutes;
    if (utcHour * 60 + utcMin < targetMinutes) return;

    const [existing] = await db
      .select()
      .from(scoutDailyRewards)
      .where(eq(scoutDailyRewards.runDate, date));
    if (existing && (existing.status === "completed" || existing.status === "running")) return;
    if (inFlight) return;

    log(`scout-rewards: triggering scheduled run for ${date}`, "rewards");
    trackJob(() => runScoutRewards({ manual: false })).catch(err => {
      log(`scout-rewards: scheduled run error — ${err instanceof Error ? err.message : String(err)}`, "rewards");
    });
  };

  scheduleDriver(`${REWARDS_DRIVER}-scheduler`, tick, {
    intervalMs: 10 * 60 * 1000,
    initialDelayMs: 45_000,
    logSource: "rewards",
  });
}
