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

function extractAmount(text: string | undefined, symbol: string): number | null {
  if (!text) return null;
  // Match patterns like "1234.56 SCOUT" or "0.123 WETH"
  const re = new RegExp(`([0-9][0-9,]*\\.?[0-9]*)\\s*${symbol}\\b`, "i");
  const m = text.match(re);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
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

async function patch(id: number, data: Partial<FeeDistributionRun>): Promise<FeeDistributionRun> {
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

    // STEP 1: claim
    if (!run.claimJobId || run.status === "pending" || run.status === "claim_failed") {
      const claimPrompt = `Claim all available trading fees from every Uniswap v4 position the wallet ${FEE_WALLET} owns where ${SCOUT_TOKEN_ADDRESS} (SCOUT) is one of the pool tokens, on Base. Collect both SCOUT and WETH fees into the wallet. Then reply with: "Claimed X SCOUT and Y WETH" and the transaction hash.`;
      log(`fee-distribution: submitting claim prompt (manual=${!!opts.manual})`, "fees");
      const job = await submitPrompt(claimPrompt);
      run = await patch(run.id, { status: "claiming", claimJobId: job.jobId });
      const result = await pollJob(job.jobId);
      const scoutClaimed = extractAmount(result.response, "SCOUT") ?? 0;
      const wethClaimed = extractAmount(result.response, "WETH") ?? 0;
      if (result.status !== "completed" && result.status !== "succeeded" && result.status !== "success" && result.status !== "done") {
        run = await patch(run.id, { status: "claim_failed", claimResponse: result.response, error: `Claim job ${result.status}` });
        return run;
      }
      run = await patch(run.id, { status: "claimed", claimResponse: result.response, scoutClaimed, wethClaimed });
    }

    // STEP 2: split + transfer to A
    const scoutTotal = run.scoutClaimed ?? 0;
    const wethTotal = run.wethClaimed ?? 0;
    const scoutToA = scoutTotal >= FEE_DIST_DUST_SCOUT ? scoutTotal / 2 : 0;
    const wethToA = wethTotal >= FEE_DIST_DUST_WETH ? wethTotal / 2 : 0;
    const scoutToB = scoutToA;
    const wethToB = wethToA;

    if (scoutToA === 0 && wethToA === 0) {
      run = await patch(run.id, {
        status: "completed",
        scoutToA, wethToA, scoutToB, wethToB,
        completedAt: new Date(),
        error: "No funds above dust thresholds; nothing to transfer",
      });
      return run;
    }

    if (run.status === "claimed" || run.status === "transfer_a_failed") {
      const parts: string[] = [];
      if (scoutToA > 0) parts.push(`${scoutToA} SCOUT (${SCOUT_TOKEN_ADDRESS})`);
      if (wethToA > 0) parts.push(`${wethToA} WETH`);
      const transferAPrompt = `From wallet ${FEE_WALLET} on Base, send ${parts.join(" and ")} to ${FEE_RECIPIENT_A}. Reply with the transaction hash for each transfer.`;
      log(`fee-distribution: submitting transfer A prompt`, "fees");
      const jobA = await submitPrompt(transferAPrompt);
      run = await patch(run.id, { status: "transferring_a", transferAJobId: jobA.jobId, scoutToA, wethToA, scoutToB, wethToB });
      const resA = await pollJob(jobA.jobId);
      const txA = extractTxHash(resA.response);
      if (resA.status !== "completed" && resA.status !== "succeeded" && resA.status !== "success" && resA.status !== "done") {
        run = await patch(run.id, { status: "transfer_a_failed", transferAResponse: resA.response, error: `Transfer A ${resA.status}` });
        return run;
      }
      run = await patch(run.id, { status: "transferred_a", transferAResponse: resA.response, transferATxHash: txA });
    }

    // STEP 3: transfer to B
    if (run.status === "transferred_a" || run.status === "transfer_b_failed") {
      const partsB: string[] = [];
      if (scoutToB > 0) partsB.push(`${scoutToB} SCOUT (${SCOUT_TOKEN_ADDRESS})`);
      if (wethToB > 0) partsB.push(`${wethToB} WETH`);
      const transferBPrompt = `From wallet ${FEE_WALLET} on Base, send ${partsB.join(" and ")} to ${FEE_RECIPIENT_B}. Reply with the transaction hash for each transfer.`;
      log(`fee-distribution: submitting transfer B prompt`, "fees");
      const jobB = await submitPrompt(transferBPrompt);
      run = await patch(run.id, { status: "transferring_b", transferBJobId: jobB.jobId });
      const resB = await pollJob(jobB.jobId);
      const txB = extractTxHash(resB.response);
      if (resB.status !== "completed" && resB.status !== "succeeded" && resB.status !== "success" && resB.status !== "done") {
        run = await patch(run.id, { status: "transfer_b_failed", transferBResponse: resB.response, error: `Transfer B ${resB.status}` });
        return run;
      }
      run = await patch(run.id, {
        status: "completed",
        transferBResponse: resB.response,
        transferBTxHash: txB,
        completedAt: new Date(),
        error: null as unknown as string,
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

  const tick = async () => {
    try {
      const now = new Date();
      const utcHour = now.getUTCHours();
      if (utcHour < FEE_DIST_HOUR_UTC) return;
      const date = todayUtcDate();
      const [existing] = await db.select().from(feeDistributionRuns).where(eq(feeDistributionRuns.runDate, date));
      if (existing && existing.status === "completed") return;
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
