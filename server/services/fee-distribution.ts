import { db } from "../db";
import { feeDistributionRuns, type FeeDistributionRun } from "@shared/schema";
import { eq, desc } from "drizzle-orm";
import { submitPrompt, getJobStatus, isConfigured as bankrConfigured } from "./bankr";
import { log } from "../index";

const FEE_RECIPIENT_A = (process.env.FEE_RECIPIENT_A || "0xC925bD0E839E8e22A7DDEbe7f4C21b187deeC358").trim();
const FEE_RECIPIENT_B = (process.env.FEE_RECIPIENT_B || "0xe2a7bc6e978158827d3b82201f9e20ef71405000").trim();
const FEE_DIST_HOUR_UTC = parseInt(process.env.FEE_DIST_HOUR_UTC || "12", 10);
const FEE_DIST_DUST_SCOUT = parseFloat(process.env.FEE_DIST_DUST_SCOUT || "1");
const FEE_DIST_DUST_WETH = parseFloat(process.env.FEE_DIST_DUST_WETH || "0.0001");

const SCOUT_TOKEN_ADDRESS = "0x8fe435d4f6900bbbe6b48431b91833f69beacba3";
const WETH_BASE_ADDRESS = "0x4200000000000000000000000000000000000006";
const FEE_WALLET = "0x3fe8269bb22ea3901dfe4db18b241a87807f95d2";

const POLL_INTERVAL_MS = 8_000;
const POLL_TIMEOUT_MS = 5 * 60 * 1000;

let inFlight = false;

function todayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function extractTxHash(text: string | undefined): string | null {
  if (!text) return null;
  const m = text.match(/0x[a-fA-F0-9]{64}/);
  return m ? m[0] : null;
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
  if (run.transferATxHash || run.transferAResponse) return "transfer_b_failed";
  if (run.scoutBalance != null || run.wethBalance != null) return "transfer_a_failed";
  if (run.claimResponse) return "claimed";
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

export async function runFeeDistribution(opts: { manual?: boolean } = {}): Promise<FeeDistributionRun> {
  if (!bankrConfigured()) {
    throw new Error("BANKR_API_KEY is not configured");
  }
  if (inFlight) {
    throw new Error("A fee distribution run is already in progress");
  }
  inFlight = true;
  try {
    let run = await getOrCreateTodayRun();
    if (run.status === "completed") {
      log(`fee-distribution: already completed for ${run.runDate}`, "fees");
      return run;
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
        return await patch(run.id, { status: "claim_failed", claimResponse: result.response, error: `Claim job ${result.status}` });
      }
      const claimHashes = extractAllTxHashes(result.response);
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
        return await patch(run.id, { status: "transfer_a_failed", transferAResponse: resA.response, error: `Transfer A ${resA.status}` });
      }
      const aHashes = extractAllTxHashes(resA.response);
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
        return await patch(run.id, { status: "transfer_b_failed", transferBResponse: resB.response, error: `Transfer B ${resB.status}` });
      }
      const bHashes = extractAllTxHashes(resB.response);
      run = await patch(run.id, {
        status: "completed",
        transferBResponse: resB.response,
        transferBTxHash: bHashes[0] ?? null,
        transferBTxHashes: bHashes,
        completedAt: new Date(),
        error: null,
      });
    }

    return run;
  } catch (err) {
    log(`fee-distribution: error ${err instanceof Error ? err.message : String(err)}`, "fees");
    const date = todayUtcDate();
    const [row] = await db.select().from(feeDistributionRuns).where(eq(feeDistributionRuns.runDate, date));
    if (row) {
      return await patch(row.id, { status: "failed", error: err instanceof Error ? err.message : String(err) });
    }
    throw err;
  } finally {
    inFlight = false;
  }
}

let schedulerStarted = false;

export function startFeeDistributionScheduler() {
  if (schedulerStarted) return;
  if (!bankrConfigured()) {
    log("fee-distribution scheduler skipped (BANKR_API_KEY missing)", "fees");
    return;
  }
  schedulerStarted = true;
  log(`fee-distribution scheduler armed for ${FEE_DIST_HOUR_UTC}:00 UTC daily`, "fees");

  // Per-day randomized jitter (±5 minutes) so the trigger doesn't always land on the
  // exact hour boundary — picked once per UTC day.
  let jitterDate: string | null = null;
  let jitterMinutes = 0;
  const tick = async () => {
    try {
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
    } catch (err) {
      log(`fee-distribution scheduler error: ${err instanceof Error ? err.message : String(err)}`, "fees");
    }
  };

  setInterval(tick, 10 * 60 * 1000);
  setTimeout(tick, 30_000);
}
