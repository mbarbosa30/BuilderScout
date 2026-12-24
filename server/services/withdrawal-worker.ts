import { db, withDatabaseRetry } from "../db";
import { scoutBalances, scoutTransactions, type ScoutTransaction } from "@shared/schema";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { log } from "../logger";
import { isShuttingDown, trackJob } from "../lifecycle";
import {
  POOL_WALLET_ADDRESS,
  SCOUT_TOKEN_ADDRESS,
  WITHDRAWAL_WORKER_INTERVAL_MS,
} from "../config/onchain";
import { BroadcastPersistenceError, sendScoutTokens } from "./talent-market";

let timer: NodeJS.Timeout | null = null;
let running = false;
const RECONCILIATION_AGE_MS = 60 * 60 * 1000;
const RECONCILIATION_LOOKBACK_BLOCKS = BigInt(50_000);

function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

async function refundFailedWithdrawal(
  txId: number,
  userId: string,
  amount: number,
  reason: string,
): Promise<void> {
  await withDatabaseRetry(() => db.transaction(async (tx) => {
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
  }), { label: `withdrawal refund #${txId}` });

  log(`[withdraw-worker] Refunded ${amount} SCOUT to user ${userId} (tx #${txId}): ${reason}`, "withdraw");
}

async function claimNextPendingWithdrawal(): Promise<ScoutTransaction | null> {
  return withDatabaseRetry(() => db.transaction(async (tx) => {
    const [candidate] = await tx
      .select()
      .from(scoutTransactions)
      .where(and(
        eq(scoutTransactions.type, "withdraw"),
        eq(scoutTransactions.status, "pending"),
      ))
      .orderBy(scoutTransactions.createdAt)
      .limit(1)
      .for("update", { skipLocked: true });

    if (!candidate) return null;

    const [claimed] = await tx
      .update(scoutTransactions)
      .set({ status: "processing", processedAt: new Date() })
      .where(and(
        eq(scoutTransactions.id, candidate.id),
        eq(scoutTransactions.status, "pending"),
      ))
      .returning();

    return claimed ?? null;
  }), { label: "withdrawal claim" });
}

type TransferReconciliation =
  | { state: "confirmed"; txHash: string }
  | { state: "absent" }
  | { state: "indeterminate" };

export async function reconcileScoutTransfer(
  walletAddress: string,
  amount: number,
  txHash: string | null,
): Promise<TransferReconciliation> {
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  if (!alchemyKey) return { state: "indeterminate" };
  const { createPublicClient, http, parseUnits } = await import("viem");
  const { base } = await import("viem/chains");
  const client = createPublicClient({
    chain: base,
    transport: http(`https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`),
  });
  if (txHash) {
    try {
      const receipt = await client.getTransactionReceipt({ hash: txHash as `0x${string}` });
      return receipt.status === "success"
        ? { state: "confirmed", txHash }
        : { state: "absent" };
    } catch {
      // Provider errors are not evidence that the broadcast disappeared.
      // Keep the withdrawal processing until an authoritative lookup works.
      return { state: "indeterminate" };
    }
  }

  const latestBlock = await client.getBlockNumber();
  const fromBlock = latestBlock > RECONCILIATION_LOOKBACK_BLOCKS
    ? latestBlock - RECONCILIATION_LOOKBACK_BLOCKS
    : BigInt(0);
  const logs = await client.getLogs({
    address: SCOUT_TOKEN_ADDRESS as `0x${string}`,
    event: {
      type: "event",
      name: "Transfer",
      inputs: [
        { indexed: true, name: "from", type: "address" },
        { indexed: true, name: "to", type: "address" },
        { indexed: false, name: "value", type: "uint256" },
      ],
    },
    args: {
      from: POOL_WALLET_ADDRESS as `0x${string}`,
      to: walletAddress as `0x${string}`,
    },
    fromBlock,
    toBlock: latestBlock,
  });
  const expected = parseUnits(String(amount), 18);
  const matches = logs.filter(entry => entry.args.value === expected);
  // Without a persisted hash, a matching transfer cannot be safely tied to
  // this specific withdrawal (the recipient may have a historical equal send).
  return matches.length === 0 ? { state: "absent" } : { state: "indeterminate" };
}

export async function reconcileStaleProcessingWithdrawals(): Promise<void> {
  const staleBefore = new Date(Date.now() - RECONCILIATION_AGE_MS);
  const stale = await withDatabaseRetry(
    () => db.select().from(scoutTransactions).where(and(
      eq(scoutTransactions.type, "withdraw"),
      eq(scoutTransactions.status, "processing"),
      or(
        lt(scoutTransactions.processedAt, staleBefore),
        and(isNull(scoutTransactions.processedAt), lt(scoutTransactions.createdAt, staleBefore)),
      ),
    )).limit(10),
    { label: "withdrawal reconciliation lookup" },
  );

  for (const withdrawal of stale) {
    try {
      const result = await reconcileScoutTransfer(
        withdrawal.walletAddress,
        withdrawal.amount,
        withdrawal.txHash,
      );
      if (result.state === "confirmed") {
        await withDatabaseRetry(
          () => db.update(scoutTransactions).set({
            status: "completed",
            txHash: result.txHash,
            processedAt: new Date(),
            processedBy: "system:reconciler",
          }).where(and(
            eq(scoutTransactions.id, withdrawal.id),
            eq(scoutTransactions.status, "processing"),
          )),
          { label: `withdrawal reconciliation completion #${withdrawal.id}` },
        );
        log(`[withdraw-worker] Reconciled confirmed withdrawal #${withdrawal.id} → ${result.txHash}`, "withdraw");
        continue;
      }

      // Base confirms quickly. After a full hour and a multi-day log scan,
      // no matching confirmed transfer means no tokens left the pool; refund
      // the reserved in-app balance rather than leaving the user stuck.
      if (result.state === "absent") {
        await refundFailedWithdrawal(
          withdrawal.id,
          withdrawal.userId,
          withdrawal.amount,
          "No confirmed onchain transfer found during reconciliation",
        );
      }
    } catch (error: unknown) {
      log(
        `[withdraw-worker] Reconciliation deferred for #${withdrawal.id}: ${error instanceof Error ? error.message : String(error)}`,
        "withdraw",
      );
    }
  }
}

async function processOnce(): Promise<void> {
  if (isShuttingDown()) return;
  await trackJob(processPending);
}

async function processPending(): Promise<void> {
  if (running) return;
  running = true;
  try {
    if (!process.env.POOL_WALLET_PRIVATE_KEY) return;

    await reconcileStaleProcessingWithdrawals();

    let processed = 0;
    while (processed < 5 && !isShuttingDown()) {
      const claimed = await claimNextPendingWithdrawal();
      if (!claimed) break;

      let broadcastHash: string | null = null;
      try {
        const txHash = await sendScoutTokens(
          claimed.walletAddress,
          claimed.amount,
          async (hash) => {
            broadcastHash = hash;
            await withDatabaseRetry(
              () => db.update(scoutTransactions).set({ txHash: hash }).where(and(
                eq(scoutTransactions.id, claimed.id),
                eq(scoutTransactions.status, "processing"),
              )),
              { label: `withdrawal broadcast record #${claimed.id}` },
            );
          },
        );
        try {
        // The transfer has already been broadcast at this point. Retrying
        // only this idempotent persistence update is safe; never retry the
        // on-chain send itself after an ambiguous error.
        await withDatabaseRetry(
          () => db
            .update(scoutTransactions)
            .set({
              status: "completed",
              txHash,
              processedAt: new Date(),
              processedBy: "system:worker",
            })
            .where(eq(scoutTransactions.id, claimed.id)),
          { label: `withdrawal completion #${claimed.id}` },
        );
        } catch (persistError: unknown) {
          // Do not refund after a successful broadcast. A refund here would
          // let the recipient receive tokens and withdraw the restored in-app
          // balance again. Leave the row in processing for reconciliation.
          const reason = persistError instanceof Error ? persistError.message : String(persistError);
          log(
            `[withdraw-worker] Broadcast ${txHash} for withdrawal #${claimed.id}, but could not persist completion; left processing for reconciliation: ${reason}`,
            "withdraw",
          );
        }
        log(
          `[withdraw-worker] Sent ${claimed.amount} SCOUT to ${claimed.walletAddress} (tx #${claimed.id}) → ${txHash}`,
          "withdraw",
        );
      } catch (err: unknown) {
        if (err instanceof BroadcastPersistenceError || broadcastHash) {
          log(
            `[withdraw-worker] Withdrawal #${claimed.id} broadcast but could not persist recovery state; left processing for safe reconciliation`,
            "withdraw",
          );
          processed += 1;
          continue;
        }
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
