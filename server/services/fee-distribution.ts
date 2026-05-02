import { db } from "../db";
import { feeDistributionRuns, type FeeDistributionRun } from "@shared/schema";
import { eq, desc } from "drizzle-orm";
import { submitPrompt, getJobStatus, isConfigured as bankrConfigured } from "./bankr";
import { log } from "../index";
import { verifyClaim, verifyTransfers, toUnits, getLatestBlockNumber, scanOutgoingTransfers, type ExpectedTransfer } from "./onchain-verify";
import { recordSuccess, recordFailure, markDisabled, scheduleDriver } from "./system-health";

import {
  SCOUT_TOKEN_ADDRESS,
  WETH_BASE_ADDRESS,
  FEE_WALLET,
  FEE_RECIPIENT_A,
  FEE_RECIPIENT_B,
} from "../config/onchain";

const FEE_DRIVER = "fee-distribution";

/** Marker for post-condition failures: these MUST NOT auto-retry. */
const POSTCOND_PREFIX = "[POSTCOND]";

function isPostConditionError(error: string | null): boolean {
  return !!error && error.startsWith(POSTCOND_PREFIX);
}

const FEE_DIST_HOUR_UTC = parseInt(process.env.FEE_DIST_HOUR_UTC || "12", 10);
const FEE_DIST_DUST_SCOUT = parseFloat(process.env.FEE_DIST_DUST_SCOUT || "1");
const FEE_DIST_DUST_WETH = parseFloat(process.env.FEE_DIST_DUST_WETH || "0.0001");

const POLL_INTERVAL_MS = 8_000;
const POLL_TIMEOUT_MS = 5 * 60 * 1000;

let inFlight = false;

function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function extractAllTxHashes(text: string | undefined): string[] {
  if (!text) return [];
  const matches = text.match(/0x[a-fA-F0-9]{64}/g);
  if (!matches) return [];
  return Array.from(new Set(matches));
}

// Derive a resumable step-failed status from persisted fields when a row was
// left in the generic "failed" state by the catch handler.
function deriveResumeStatus(run: FeeDistributionRun): FeeDistributionRun["status"] {
  if (run.status !== "failed") return run.status;
  // Prefer the in-progress states whenever a job ID exists but no
  // post-job result has been persisted yet. This handles a process
  // crash between "submit prompt" and "store response": instead of
  // resubmitting (which would double-execute the transfer) we resume
  // by polling the existing job ID. The transfer-step blocks below
  // already gate resubmission on `!run.transferXJobId`.
  if (run.transferBResponse) return "transferred_b";
  if (run.transferBJobId && !run.transferBResponse) return "transferring_b";
  if (run.transferATxHash || run.transferAResponse) return "transfer_b_failed";
  if (run.transferAJobId && !run.transferAResponse) return "transferring_a";
  if (run.scoutBalance != null || run.wethBalance != null) return "transfer_a_failed";
  if (run.claimResponse) return "claimed";
  if (run.claimJobId) return "claiming";
  return "claim_failed";
}

async function pollJob(jobId: string): Promise<{ status: string; response?: string }> {
  const start = Date.now();
  while (Date.now() - start < POLL_TIMEOUT_MS) {
    const status = await getJobStatus(jobId);
    const s = (status.status || "").toLowerCase();
    if (s === "completed" || s === "succeeded" || s === "success" || s === "done") {
      return { status: s, response: status.response };
    }
    if (s === "failed" || s === "error" || s === "rejected") {
      return { status: s, response: status.response };
    }
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
  }
  return { status: "timeout" };
}

function isJobOk(status: string): boolean {
  return status === "completed" || status === "succeeded" || status === "success" || status === "done";
}

async function readErc20Balance(tokenAddress: string, owner: string): Promise<number> {
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  const rpcUrl = alchemyKey ? `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}` : "https://mainnet.base.org";
  const ownerPadded = owner.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  const data = "0x70a08231" + ownerPadded; // balanceOf(address)
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to: tokenAddress, data }, "latest"],
    }),
  });
  const json = await res.json() as { result?: string; error?: { message: string } };
  if (json.error) throw new Error(`balanceOf failed for ${tokenAddress}: ${json.error.message}`);
  if (!json.result || json.result === "0x") return 0;
  const raw = BigInt(json.result);
  return Number(raw) / 1e18;
}

export async function getOrCreateTodayRun(): Promise<FeeDistributionRun> {
  const date = todayUtcDate();
  const [existing] = await db.select().from(feeDistributionRuns).where(eq(feeDistributionRuns.runDate, date));
  if (existing) return existing;
  const [created] = await db.insert(feeDistributionRuns).values({ runDate: date, status: "pending" }).returning();
  return created;
}

export async function listFeeDistributionRuns(limit = 30): Promise<FeeDistributionRun[]> {
  return db.select().from(feeDistributionRuns).orderBy(desc(feeDistributionRuns.startedAt)).limit(limit);
}

type RunPatch = Partial<Omit<FeeDistributionRun, "id" | "startedAt">>;

async function patch(id: number, data: RunPatch): Promise<FeeDistributionRun> {
  const [updated] = await db.update(feeDistributionRuns).set(data).where(eq(feeDistributionRuns.id, id)).returning();
  return updated;
}

const HEX40_ADDR = /^0x[a-fA-F0-9]{40}$/;

export async function runFeeDistribution(opts: { manual?: boolean } = {}): Promise<FeeDistributionRun> {
  if (!bankrConfigured()) {
    throw new Error("BANKR_API_KEY is not configured");
  }
  // Hard preflight: even on a manual run, we must NEVER submit a
  // Bankr transfer prompt without a verified recipient address.
  // The scheduler's disable check is not sufficient because the
  // admin "Run now" endpoint calls runFeeDistribution() directly.
  // Without this guard, a misconfigured environment would let Bankr
  // pick the recipient — a fund-loss path. Post-condition checks run
  // AFTER the transfer; this check prevents the transfer entirely.
  if (!FEE_RECIPIENT_A || !HEX40_ADDR.test(FEE_RECIPIENT_A)) {
    throw new Error("FEE_RECIPIENT_A is missing or invalid; refusing to run fee distribution");
  }
  if (!FEE_RECIPIENT_B || !HEX40_ADDR.test(FEE_RECIPIENT_B)) {
    throw new Error("FEE_RECIPIENT_B is missing or invalid; refusing to run fee distribution");
  }
  if (inFlight) {
    throw new Error("A fee distribution run is already in progress");
  }
  inFlight = true;
  const runStartedMs = Date.now();
  try {
    let run = await getOrCreateTodayRun();
    // Capture the head block when this run is FIRST started, persist
    // it on the row, and reuse it across all retries/resumes. This is
    // the floor for the stale-hash freshness guard AND for the final
    // cross-tx siphon sweep. Using invocation-time block here would
    // falsely reject legitimate tx mined during an earlier resume of
    // the same run. We FAIL-CLOSED if the head block is unavailable —
    // without it the sweep cannot run and we'd lose the anti-siphon
    // guarantee. Operator can retry; transient RPC failure is recoverable.
    if (!run.startBlockNumber) {
      const head = await getLatestBlockNumber();
      if (head === null) {
        const errMsg = `Cannot start fee distribution: failed to fetch start block from RPC (anti-siphon sweep requires it)`;
        log(`fee-distribution: ${errMsg}`, "fees");
        // Don't persist this as a [POSTCOND] failure — it's a transient
        // infra issue, not a verification failure. A retry will succeed
        // once RPC recovers. Outer catch records the failure once.
        throw new Error(errMsg);
      }
      run = await patch(run.id, { startBlockNumber: head.toString() });
    }
    let runStartBlock: bigint;
    try {
      runStartBlock = BigInt(run.startBlockNumber!);
    } catch {
      throw new Error(`Corrupt startBlockNumber on run ${run.id}: ${run.startBlockNumber}`);
    }
    if (run.status === "completed") {
      log(`fee-distribution: already completed for ${run.runDate}`, "fees");
      recordSuccess(FEE_DRIVER, Date.now() - runStartedMs);
      return run;
    }

    // Refuse to auto-retry post-condition failures. Operator must clear
    // the error via /api/admin/fee-distribution/clear-postcondition after
    // reviewing the offending tx hashes on chain.
    if (isPostConditionError(run.error)) {
      const msg = `Run ${run.runDate} blocked pending operator review: ${run.error}`;
      log(`fee-distribution: ${msg}`, "fees");
      // Outer catch records the failure once; no inner recordFailure here.
      throw new Error(msg);
    }

    // Recover from generic "failed" state by mapping to the appropriate
    // step-failed status so the resume logic below picks it up.
    if (run.status === "failed") {
      const resumeFrom = deriveResumeStatus(run);
      log(`fee-distribution: resuming failed run from ${resumeFrom}`, "fees");
      run = await patch(run.id, { status: resumeFrom, error: null });
    }

    // STEP 1: claim — resumes a stuck "claiming" run by re-polling its stored job id
    if (run.status === "pending" || run.status === "claim_failed" || (run.status === "claiming" && !run.claimJobId)) {
      const claimPrompt = `Claim all available trading fees from every Uniswap v4 position the wallet ${FEE_WALLET} owns where ${SCOUT_TOKEN_ADDRESS} (SCOUT) is one of the pool tokens, on Base. Collect both SCOUT and WETH fees into the wallet. After claiming, reply with the transaction hash.`;
      log(`fee-distribution: submitting claim prompt (manual=${!!opts.manual})`, "fees");
      const job = await submitPrompt(claimPrompt);
      run = await patch(run.id, { status: "claiming", claimJobId: job.jobId });
    }
    if (run.status === "claiming" && run.claimJobId) {
      log(`fee-distribution: polling claim job ${run.claimJobId}`, "fees");
      const result = await pollJob(run.claimJobId);
      if (!isJobOk(result.status)) {
        const failed = await patch(run.id, { status: "claim_failed", claimResponse: result.response, error: `Claim job ${result.status}` });
        recordFailure(FEE_DRIVER, new Error(`Claim job ${result.status}`));
        return failed;
      }
      const claimHashes = extractAllTxHashes(result.response);

      // Post-condition (mandatory): the claim job MUST return at least
      // one tx hash, and at least one of those receipts MUST contain a
      // SCOUT or WETH Transfer event whose recipient is the fee wallet.
      // A "completed" Bankr response with no hashes — or hashes whose
      // receipts don't credit the fee wallet — is a hard failure and
      // marks the run [POSTCOND]-blocked. We never advance to claimed
      // without verification, since that would let a hallucinated
      // success advance the splitter step.
      if (claimHashes.length === 0) {
        const errMsg = `${POSTCOND_PREFIX} Claim post-condition failed: Bankr reported success but returned no tx hash`;
        log(`fee-distribution: ${errMsg}`, "fees");
        const failed = await patch(run.id, {
          status: "claim_failed",
          claimResponse: result.response,
          error: errMsg,
        });
        recordFailure(FEE_DRIVER, new Error(errMsg));
        return failed;
      }
      log(`fee-distribution: verifying claim onchain (${claimHashes.length} tx)`, "fees");
      const v = await verifyClaim(claimHashes, {
        feeWallet: FEE_WALLET,
        scoutToken: SCOUT_TOKEN_ADDRESS,
        wethToken: WETH_BASE_ADDRESS,
        minBlockNumber: runStartBlock,
      });
      if (!v.ok) {
        const errMsg = `${POSTCOND_PREFIX} Claim post-condition failed: ${v.reason}`;
        log(`fee-distribution: ${errMsg}`, "fees");
        const failed = await patch(run.id, {
          status: "claim_failed",
          claimResponse: result.response,
          claimTxHash: claimHashes[0] ?? null,
          claimTxHashes: claimHashes,
          error: errMsg,
        });
        recordFailure(FEE_DRIVER, new Error(errMsg));
        return failed;
      }

      run = await patch(run.id, { status: "claimed", claimResponse: result.response, claimTxHash: claimHashes[0] ?? null, claimTxHashes: claimHashes });
    }

    // STEP 1.5: read CANONICAL on-chain balances of fee wallet (source of truth)
    if (run.status === "claimed") {
      log(`fee-distribution: reading on-chain balances of ${FEE_WALLET}`, "fees");
      const [scoutBalance, wethBalance] = await Promise.all([
        readErc20Balance(SCOUT_TOKEN_ADDRESS, FEE_WALLET),
        readErc20Balance(WETH_BASE_ADDRESS, FEE_WALLET),
      ]);

      const scoutSkippedDust = scoutBalance < FEE_DIST_DUST_SCOUT;
      const wethSkippedDust = wethBalance < FEE_DIST_DUST_WETH;
      const scoutToA = scoutSkippedDust ? 0 : scoutBalance / 2;
      const wethToA = wethSkippedDust ? 0 : wethBalance / 2;
      const scoutToB = scoutToA;
      const wethToB = wethToA;

      run = await patch(run.id, {
        scoutBalance,
        wethBalance,
        scoutClaimed: scoutBalance,
        wethClaimed: wethBalance,
        scoutToA, wethToA, scoutToB, wethToB,
        scoutSkippedDust,
        wethSkippedDust,
        status: "balances_read",
      });

      if (scoutToA === 0 && wethToA === 0) {
        // Dust-only completion still runs the cross-tx anti-siphon
        // sweep before marking completed. Otherwise an attacker who
        // can drain the wallet to dust could complete a run with no
        // verification of any siphon txs in the window.
        const sweepErr = await runCrossTxSiphonSweep(run, runStartBlock);
        if (sweepErr !== null) {
          const failed = await patch(run.id, {
            status: "failed",
            error: sweepErr,
          });
          recordFailure(FEE_DRIVER, new Error(sweepErr));
          return failed;
        }
        return await patch(run.id, {
          status: "completed",
          completedAt: new Date(),
          error: "Both SCOUT and WETH balances below dust thresholds; nothing to transfer",
        });
      }
    }

    // STEP 2: transfer to A — resumes a stuck "transferring_a" run by re-polling
    if (run.status === "balances_read" || run.status === "transfer_a_failed" || (run.status === "transferring_a" && !run.transferAJobId)) {
      const scoutToA = run.scoutToA ?? 0;
      const wethToA = run.wethToA ?? 0;
      const parts: string[] = [];
      if (scoutToA > 0) parts.push(`${scoutToA} SCOUT (${SCOUT_TOKEN_ADDRESS})`);
      if (wethToA > 0) parts.push(`${wethToA} WETH`);
      const transferAPrompt = `From wallet ${FEE_WALLET} on Base, send ${parts.join(" and ")} to ${FEE_RECIPIENT_A}. Reply with the transaction hash for each transfer.`;
      log(`fee-distribution: submitting transfer A prompt`, "fees");
      const jobA = await submitPrompt(transferAPrompt);
      run = await patch(run.id, { status: "transferring_a", transferAJobId: jobA.jobId });
    }
    if (run.status === "transferring_a" && run.transferAJobId) {
      log(`fee-distribution: polling transfer A job ${run.transferAJobId}`, "fees");
      const resA = await pollJob(run.transferAJobId);
      if (!isJobOk(resA.status)) {
        const failed = await patch(run.id, { status: "transfer_a_failed", transferAResponse: resA.response, error: `Transfer A ${resA.status}` });
        recordFailure(FEE_DRIVER, new Error(`Transfer A ${resA.status}`));
        return failed;
      }
      const aHashes = extractAllTxHashes(resA.response);

      // Post-condition: each requested Transfer (SCOUT and/or WETH) must
      // be present in the receipts with the correct token, recipient,
      // and amount within dust tolerance. Bankr can hallucinate hashes,
      // pick the wrong recipient, or send the wrong token; this is the
      // independent guard that catches all of those cases. Additionally:
      //   * forbidExtraOutgoingFrom rejects unauthorized SCOUT/WETH
      //     transfers from the fee wallet in the same tx — defends
      //     against a malicious "expected + siphon" combined tx.
      //   * minBlockNumber rejects stale/replayed hashes from previous
      //     runs (a hash mined before this run started cannot be the
      //     answer for a Bankr prompt submitted today).
      const expectedA = buildExpectedTransfers(run.scoutToA ?? 0, run.wethToA ?? 0, FEE_RECIPIENT_A);
      if (expectedA.length > 0) {
        log(`fee-distribution: verifying transfer A onchain (${aHashes.length} tx, ${expectedA.length} expected)`, "fees");
        const v = await verifyTransfers(aHashes, expectedA, {
          forbidExtraOutgoingFrom: FEE_WALLET,
          watchedTokens: [SCOUT_TOKEN_ADDRESS, WETH_BASE_ADDRESS],
          minBlockNumber: runStartBlock,
        });
        if (!v.ok) {
          const errMsg = `${POSTCOND_PREFIX} Transfer A post-condition failed: ${v.reason}`;
          log(`fee-distribution: ${errMsg}`, "fees");
          const failed = await patch(run.id, {
            status: "transfer_a_failed",
            transferAResponse: resA.response,
            transferATxHash: aHashes[0] ?? null,
            transferATxHashes: aHashes,
            error: errMsg,
          });
          recordFailure(FEE_DRIVER, new Error(errMsg));
          return failed;
        }
      }

      run = await patch(run.id, { status: "transferred_a", transferAResponse: resA.response, transferATxHash: aHashes[0] ?? null, transferATxHashes: aHashes });
    }

    // STEP 3: transfer to B — resumes a stuck "transferring_b" run by re-polling
    if (run.status === "transferred_a" || run.status === "transfer_b_failed" || (run.status === "transferring_b" && !run.transferBJobId)) {
      const scoutToB = run.scoutToB ?? 0;
      const wethToB = run.wethToB ?? 0;
      const partsB: string[] = [];
      if (scoutToB > 0) partsB.push(`${scoutToB} SCOUT (${SCOUT_TOKEN_ADDRESS})`);
      if (wethToB > 0) partsB.push(`${wethToB} WETH`);
      const transferBPrompt = `From wallet ${FEE_WALLET} on Base, send ${partsB.join(" and ")} to ${FEE_RECIPIENT_B}. Reply with the transaction hash for each transfer.`;
      log(`fee-distribution: submitting transfer B prompt`, "fees");
      const jobB = await submitPrompt(transferBPrompt);
      run = await patch(run.id, { status: "transferring_b", transferBJobId: jobB.jobId });
    }
    if (run.status === "transferring_b" && run.transferBJobId) {
      log(`fee-distribution: polling transfer B job ${run.transferBJobId}`, "fees");
      const resB = await pollJob(run.transferBJobId);
      if (!isJobOk(resB.status)) {
        const failed = await patch(run.id, { status: "transfer_b_failed", transferBResponse: resB.response, error: `Transfer B ${resB.status}` });
        recordFailure(FEE_DRIVER, new Error(`Transfer B ${resB.status}`));
        return failed;
      }
      const bHashes = extractAllTxHashes(resB.response);

      // Post-condition: same as transfer A but for recipient B.
      const expectedB = buildExpectedTransfers(run.scoutToB ?? 0, run.wethToB ?? 0, FEE_RECIPIENT_B);
      if (expectedB.length > 0) {
        log(`fee-distribution: verifying transfer B onchain (${bHashes.length} tx, ${expectedB.length} expected)`, "fees");
        const v = await verifyTransfers(bHashes, expectedB, {
          forbidExtraOutgoingFrom: FEE_WALLET,
          watchedTokens: [SCOUT_TOKEN_ADDRESS, WETH_BASE_ADDRESS],
          minBlockNumber: runStartBlock,
        });
        if (!v.ok) {
          const errMsg = `${POSTCOND_PREFIX} Transfer B post-condition failed: ${v.reason}`;
          log(`fee-distribution: ${errMsg}`, "fees");
          const failed = await patch(run.id, {
            status: "transfer_b_failed",
            transferBResponse: resB.response,
            transferBTxHash: bHashes[0] ?? null,
            transferBTxHashes: bHashes,
            error: errMsg,
          });
          recordFailure(FEE_DRIVER, new Error(errMsg));
          return failed;
        }
      }

      run = await patch(run.id, {
        status: "transferred_b",
        transferBResponse: resB.response,
        transferBTxHash: bHashes[0] ?? null,
        transferBTxHashes: bHashes,
      });
    }

    // FINAL POST-CONDITION: cross-tx siphon sweep.
    //
    // verifyTransfers + verifyClaim only inspect the tx hashes Bankr
    // returned. A malicious or hallucinated Bankr response could
    // omit a separate unauthorized siphon tx. Here we scan the chain
    // for ALL outgoing SCOUT/WETH Transfer events from FEE_WALLET in
    // the [runStartBlock, latest] window and require every one of
    // them to appear in claim/transferA/transferB tx hash lists.
    // Any unaccounted-for outflow is a [POSTCOND] block.
    //
    // FAIL-CLOSED policy: if we cannot fetch the head block or any
    // log-scan call fails, we throw (NOT [POSTCOND]) so the catch
    // handler marks the run failed-with-resume. The next invocation
    // will retry the sweep from the persisted transferred_b state
    // without re-executing transfers. Marking [POSTCOND] would block
    // operator-free recovery from a transient RPC blip.
    if (run.status === "transferred_b") {
      const sweepErr = await runCrossTxSiphonSweep(run, runStartBlock);
      if (sweepErr !== null) {
        const failed = await patch(run.id, {
          status: "failed",
          error: sweepErr,
        });
        recordFailure(FEE_DRIVER, new Error(sweepErr));
        return failed;
      }
      run = await patch(run.id, {
        status: "completed",
        completedAt: new Date(),
        error: null,
      });
    }

    recordSuccess(FEE_DRIVER, Date.now() - runStartedMs);
    return run;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    log(`fee-distribution: error ${errMsg}`, "fees");
    recordFailure(FEE_DRIVER, err);
    const date = todayUtcDate();
    const [row] = await db.select().from(feeDistributionRuns).where(eq(feeDistributionRuns.runDate, date));
    if (row) {
      // Critical: never overwrite a [POSTCOND] error in the catch path.
      // Otherwise a follow-up exception (e.g. the throw we raise above
      // when re-entering a blocked run) would clear the marker and
      // re-enable auto-retry. Operator clear-postcondition is the only
      // path that may unset [POSTCOND].
      if (isPostConditionError(row.error)) {
        return row;
      }
      // Don't widen a step-failed error to generic "failed" if the row
      // already carries a more specific status we want to resume from.
      return await patch(row.id, { status: "failed", error: errMsg });
    }
    throw err;
  } finally {
    inFlight = false;
  }
}

/**
 * Run the cross-tx anti-siphon sweep. Returns:
 *   - null if every outgoing watched-token Transfer from FEE_WALLET in
 *     [runStartBlock, latest] is in the allowed set (claim + transferA + transferB).
 *   - A `[POSTCOND]` error string if an unaccounted outflow is found.
 *
 * On RPC failure (head block or log scan unavailable), THROWS so the
 * caller's catch handler marks the run failed-with-resume — a transient
 * infra blip should not require operator clear-postcondition.
 */
async function runCrossTxSiphonSweep(run: FeeDistributionRun, runStartBlock: bigint): Promise<string | null> {
  const latest = await getLatestBlockNumber();
  if (latest === null) {
    throw new Error("Cross-tx siphon sweep failed: getLatestBlockNumber RPC unavailable; will retry");
  }
  if (latest < runStartBlock) {
    throw new Error(`Cross-tx siphon sweep aborted: head block ${latest.toString()} < start ${runStartBlock.toString()} (RPC inconsistency)`);
  }
  const allowed = new Set<string>();
  for (const h of run.claimTxHashes ?? []) allowed.add(h.toLowerCase());
  for (const h of run.transferATxHashes ?? []) allowed.add(h.toLowerCase());
  for (const h of run.transferBTxHashes ?? []) allowed.add(h.toLowerCase());
  const watched: Array<{ token: string; symbol: string }> = [
    { token: SCOUT_TOKEN_ADDRESS, symbol: "SCOUT" },
    { token: WETH_BASE_ADDRESS, symbol: "WETH" },
  ];
  for (const w of watched) {
    const outgoing = await scanOutgoingTransfers(w.token, FEE_WALLET, runStartBlock, latest);
    if (outgoing === null) {
      throw new Error(`Cross-tx siphon scan failed for ${w.symbol}: eth_getLogs unavailable; will retry`);
    }
    for (const t of outgoing) {
      if (!allowed.has(t.txHash.toLowerCase())) {
        const errMsg = `${POSTCOND_PREFIX} Cross-tx siphon detected: outgoing ${w.symbol} Transfer in tx ${t.txHash.slice(0, 12)}... amount=${t.amount.toString()} to=${t.to.slice(0, 10)}... not in allowed tx set`;
        log(`fee-distribution: ${errMsg}`, "fees");
        return errMsg;
      }
    }
    log(`fee-distribution: ${w.symbol} siphon scan clean (${outgoing.length} outflows, all accounted)`, "fees");
  }
  return null;
}

/**
 * Build the expected ERC-20 Transfer events for a half-of-balance split.
 * Tolerance is FEE_DIST_DUST_SCOUT (≈1 SCOUT) for SCOUT and FEE_DIST_DUST_WETH
 * (≈0.0001 WETH) for WETH — generous enough to absorb gas-token rounding
 * but tight enough to catch a hijacked recipient or hallucinated amount.
 */
function buildExpectedTransfers(scoutAmount: number, wethAmount: number, recipient: string): ExpectedTransfer[] {
  const out: ExpectedTransfer[] = [];
  if (scoutAmount > 0) {
    out.push({
      token: SCOUT_TOKEN_ADDRESS,
      to: recipient,
      fromWallet: FEE_WALLET,
      expectedAmount: toUnits(scoutAmount),
      toleranceUnits: toUnits(FEE_DIST_DUST_SCOUT),
    });
  }
  if (wethAmount > 0) {
    out.push({
      token: WETH_BASE_ADDRESS,
      to: recipient,
      fromWallet: FEE_WALLET,
      expectedAmount: toUnits(wethAmount),
      toleranceUnits: toUnits(FEE_DIST_DUST_WETH),
    });
  }
  return out;
}

/**
 * Clear a [POSTCOND] error after operator review. This is the only path
 * to resume a post-condition-failed run — we never auto-retry, since a
 * mismatched on-chain transfer means either Bankr misexecuted or there
 * is a config drift, both of which require human inspection first.
 */
export async function clearPostConditionBlock(): Promise<FeeDistributionRun | null> {
  const date = todayUtcDate();
  const [row] = await db.select().from(feeDistributionRuns).where(eq(feeDistributionRuns.runDate, date));
  if (!row) return null;
  if (!isPostConditionError(row.error)) return row;
  log(`fee-distribution: operator cleared post-condition block on ${date}`, "fees");
  return await patch(row.id, { error: null });
}

let schedulerStarted = false;

export function startFeeDistributionScheduler() {
  if (schedulerStarted) return;
  if (!bankrConfigured()) {
    log("fee-distribution scheduler skipped (BANKR_API_KEY missing)", "fees");
    markDisabled(FEE_DRIVER, "BANKR_API_KEY missing");
    return;
  }
  if (!FEE_RECIPIENT_A || !FEE_RECIPIENT_B) {
    log("fee-distribution scheduler skipped (FEE_RECIPIENT_A/B missing)", "fees");
    markDisabled(FEE_DRIVER, "FEE_RECIPIENT_A or FEE_RECIPIENT_B missing");
    return;
  }
  schedulerStarted = true;
  log(`fee-distribution scheduler armed for ${FEE_DIST_HOUR_UTC}:00 UTC daily`, "fees");

  // Per-day randomized jitter (±5 minutes) so the trigger doesn't always land on the
  // exact hour boundary — picked once per UTC day.
  let jitterDate: string | null = null;
  let jitterMinutes = 0;

  // The scheduler tick runs every 10 minutes. It only starts a run when
  // the wall clock is past the configured UTC hour (+ jitter) AND no
  // run row exists for today yet — so most ticks are a quick no-op.
  // Driver health is tracked by runFeeDistribution itself; here we
  // throw so scheduleDriver records the tick failure (e.g. DB outage).
  const tick = async (): Promise<void> => {
    const now = new Date();
    const utcHour = now.getUTCHours();
    const utcMin = now.getUTCMinutes();
    const date = todayUtcDate();
    if (jitterDate !== date) {
      jitterDate = date;
      jitterMinutes = Math.floor(Math.random() * 11) - 5; // -5..+5
    }
    const targetMinutes = FEE_DIST_HOUR_UTC * 60 + jitterMinutes;
    if (utcHour * 60 + utcMin < targetMinutes) return;
    const [existing] = await db.select().from(feeDistributionRuns).where(eq(feeDistributionRuns.runDate, date));
    // Scheduler only auto-starts a fresh day. Same-day failures wait for next
    // day or a manual "Run Now" trigger — we do not auto-retry every 10min.
    if (existing) return;
    if (inFlight) return;
    log(`fee-distribution: triggering scheduled run for ${date}`, "fees");
    await runFeeDistribution({ manual: false });
  };

  // Use a separate driver name for the *scheduler* so its tick health
  // doesn't conflict with the per-run health that runFeeDistribution
  // records on FEE_DRIVER. The scheduler tick is a "did we check
  // whether to start a run" health signal; the run itself is tracked
  // separately under FEE_DRIVER.
  scheduleDriver(`${FEE_DRIVER}-scheduler`, tick, {
    intervalMs: 10 * 60 * 1000,
    initialDelayMs: 30_000,
    logSource: "fees",
  });
}
