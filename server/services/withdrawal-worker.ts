import { db } from "../db";
import { scoutBalances, scoutTransactions, type ScoutTransaction } from "@shared/schema";
import { and, eq, sql } from "drizzle-orm";
import { log } from "../index";
import { WITHDRAWAL_WORKER_INTERVAL_MS } from "../config/onchain";
import { sendScoutTokens } from "./talent-market";

let timer: NodeJS.Timeout | null = null;
let running = false;

function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

async function refundFailedWithdrawal(
  txId: number,
  userId: string,
  amount: number,
  reason: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(scoutTransactions)
      .where(eq(scoutTransactions.id, txId))
      .for("update");

    if (!current) return;
    if (current.status !== "processing" && current.status !== "pending") {
      log(`[withdraw-worker] Skipping refund for #${txId} (status=${current.status})`, "withdraw");
      return;
    }

    await tx
      .update(scoutTransactions)
      .set({
        status: "failed",
        errorMessage: reason.slice(0, 500),
        processedAt: new Date(),
      })
      .where(eq(scoutTransactions.id, txId));

    const [bal] = await tx
      .select()
      .from(scoutBalances)
      .where(eq(scoutBalances.userId, userId))
      .for("update");

    if (bal) {
      await tx
        .update(scoutBalances)
        .set({
          balance: round4(bal.balance + amount),
          totalWithdrawn: round4(Math.max(0, bal.totalWithdrawn - amount)),
          updatedAt: new Date(),
        })
        .where(eq(scoutBalances.userId, userId));
    } else {
      await tx.insert(scoutBalances).values({
        userId,
        balance: amount,
        totalDeposited: 0,
        totalWithdrawn: 0,
      });
    }
  });

  log(`[withdraw-worker] Refunded ${amount} SCOUT to user ${userId} (tx #${txId}): ${reason}`, "withdraw");
}

async function claimNextPendingWithdrawal(): Promise<ScoutTransaction | null> {
  const rows = await db.execute<ScoutTransaction>(sql`
    UPDATE scout_transactions
    SET status = 'processing'
    WHERE id = (
      SELECT id FROM scout_transactions
      WHERE type = 'withdraw' AND status = 'pending'
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING *;
  `);

  const r: any = rows;
  const list: any[] = Array.isArray(r) ? r : (r.rows || []);
  if (!list.length) return null;
  const row = list[0];
  return {
    id: row.id,
    userId: row.user_id ?? row.userId,
    type: row.type,
    amount: Number(row.amount),
    txHash: row.tx_hash ?? row.txHash ?? null,
    status: row.status,
    walletAddress: row.wallet_address ?? row.walletAddress,
    errorMessage: row.error_message ?? row.errorMessage ?? null,
    processedBy: row.processed_by ?? row.processedBy ?? null,
    processedAt: row.processed_at ?? row.processedAt ?? null,
    createdAt: row.created_at ?? row.createdAt,
  } as ScoutTransaction;
}

async function processOnce(): Promise<void> {
  if (running) return;
  running = true;
  try {
    if (!process.env.POOL_WALLET_PRIVATE_KEY) return;

    let processed = 0;
    while (processed < 5) {
      const claimed = await claimNextPendingWithdrawal();
      if (!claimed) break;

      try {
        const txHash = await sendScoutTokens(claimed.walletAddress, claimed.amount);
        await db
          .update(scoutTransactions)
          .set({
            status: "completed",
            txHash,
            processedAt: new Date(),
            processedBy: "system:worker",
          })
          .where(eq(scoutTransactions.id, claimed.id));
        log(
          `[withdraw-worker] Sent ${claimed.amount} SCOUT to ${claimed.walletAddress} (tx #${claimed.id}) → ${txHash}`,
          "withdraw",
        );
      } catch (err: unknown) {
        const reason = err instanceof Error ? err.message : "send_failed";
        await refundFailedWithdrawal(claimed.id, claimed.userId, claimed.amount, reason);
      }
      processed += 1;
    }
  } catch (err: unknown) {
    log(`[withdraw-worker] Tick failed: ${err instanceof Error ? err.message : String(err)}`, "withdraw");
  } finally {
    running = false;
  }
}

export function startWithdrawalWorker(): void {
  if (timer) return;
  if (!process.env.POOL_WALLET_PRIVATE_KEY) {
    log("[withdraw-worker] POOL_WALLET_PRIVATE_KEY not set — worker disabled", "withdraw");
    return;
  }
  log(`[withdraw-worker] Starting (interval=${WITHDRAWAL_WORKER_INTERVAL_MS}ms)`, "withdraw");
  setTimeout(() => { void processOnce(); }, 5000);
  timer = setInterval(() => { void processOnce(); }, WITHDRAWAL_WORKER_INTERVAL_MS);
}

export async function retryFailedWithdrawal(
  txId: number,
  adminUserId: string,
): Promise<ScoutTransaction> {
  const updated = await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(scoutTransactions)
      .where(eq(scoutTransactions.id, txId))
      .for("update");

    if (!current) throw new Error("Transaction not found");
    if (current.type !== "withdraw") throw new Error("Not a withdrawal");
    if (current.status !== "failed") throw new Error(`Cannot retry from status: ${current.status}`);

    const [bal] = await tx
      .select()
      .from(scoutBalances)
      .where(eq(scoutBalances.userId, current.userId))
      .for("update");

    if (!bal) throw new Error("User balance not found");
    if (bal.balance < current.amount) {
      throw new Error(
        `Insufficient balance for retry. Available: ${bal.balance.toFixed(2)} SCOUT, required: ${current.amount.toFixed(2)} SCOUT (the original refund may have been spent)`,
      );
    }

    await tx
      .update(scoutBalances)
      .set({
        balance: round4(bal.balance - current.amount),
        totalWithdrawn: round4(bal.totalWithdrawn + current.amount),
        updatedAt: new Date(),
      })
      .where(eq(scoutBalances.userId, current.userId));

    const [requeued] = await tx
      .update(scoutTransactions)
      .set({
        status: "pending",
        errorMessage: null,
        processedBy: adminUserId,
        processedAt: null,
      })
      .where(and(eq(scoutTransactions.id, txId), eq(scoutTransactions.status, "failed")))
      .returning();

    if (!requeued) throw new Error("Failed to requeue (concurrent state change)");
    return requeued;
  });

  log(`[withdraw-worker] Admin ${adminUserId} requeued withdrawal #${txId} (re-deducted ${updated.amount} SCOUT)`, "withdraw");
  setTimeout(() => { void processOnce(); }, 1000);
  return updated;
}

export async function processOnceNow(): Promise<void> {
  await processOnce();
}
