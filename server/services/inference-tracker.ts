import { storage } from "../storage";
import { scheduleDriver, markDisabled } from "./system-health";

const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  "grok-4-1-fast": { input: 0.000005, output: 0.000015 },
  "grok-3": { input: 0.000003, output: 0.000015 },
  "grok-3-mini": { input: 0.0000003, output: 0.0000005 },
  "grok-3-mini-fast": { input: 0.0000003, output: 0.0000005 },
  "gpt-4o": { input: 0.0000025, output: 0.00001 },
  "gpt-4o-mini": { input: 0.00000015, output: 0.0000006 },
  "gpt-4-turbo": { input: 0.00001, output: 0.00003 },
};

function estimateCost(model: string, promptTokens: number, completionTokens: number): number {
  const pricing = MODEL_PRICING[model] || { input: 0.000005, output: 0.000015 };
  return promptTokens * pricing.input + completionTokens * pricing.output;
}

export async function trackInference(params: {
  model: string;
  promptTokens: number;
  completionTokens: number;
  purpose: string;
}): Promise<void> {
  try {
    const totalTokens = params.promptTokens + params.completionTokens;
    const estimatedCostUsd = estimateCost(params.model, params.promptTokens, params.completionTokens);
    await storage.logInference({
      model: params.model,
      promptTokens: params.promptTokens,
      completionTokens: params.completionTokens,
      totalTokens,
      estimatedCostUsd,
      purpose: params.purpose,
    });
  } catch (err) {
    console.error("[inference-tracker] Failed to log inference:", err);
  }
}

let lastSnapshotBalanceEth: number | null = null;
let lastSnapshotEthPriceUsd = 3500;
let bankrBalancePollingDisabled = false;

function disableBankrBalancePolling(status: 401 | 404): void {
  if (bankrBalancePollingDisabled) return;

  bankrBalancePollingDisabled = true;
  const reason = status === 401
    ? "Bankr rejected the configured API key with HTTP 401; existing economics data is preserved"
    : "Bankr balance endpoint is unavailable with HTTP 404; existing economics data is preserved";
  markDisabled("inference-tracker", reason);
  console.warn(`[economics] ${reason}; balance polling paused until the service restarts`);
}

async function fetchEthPrice(): Promise<number> {
  try {
    const res = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd", {
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = await res.json() as { ethereum?: { usd?: number } };
      return data.ethereum?.usd ?? lastSnapshotEthPriceUsd;
    }
  } catch {
  }
  return lastSnapshotEthPriceUsd;
}

export async function pollBankrBalanceForRevenue(): Promise<void> {
  // Errors here MUST propagate so scheduleDriver can record the
  // failure and increment the failure streak. Previously this
  // function swallowed all errors which made repeated AbortError /
  // network failures look like "100% healthy" in system health.
  const bankr = await import("./bankr");
  if (!bankr.isConfigured() || bankrBalancePollingDisabled) return;

  let balances: Awaited<ReturnType<typeof bankr.getBalances>>;
  try {
    balances = await bankr.getBalances("base");
  } catch (error) {
    // Authentication and endpoint-availability failures will not heal through
    // retries. Preserve recorded economics and pause only this poller.
    if (error instanceof bankr.BankrApiError && (error.status === 401 || error.status === 404)) {
      disableBankrBalancePolling(error.status);
      return;
    }
    throw error;
  }
  const baseChain = (balances.balances?.["base"] as { nativeBalance?: string; nativeUsd?: string } | undefined)
    || (balances.balances?.["Base"] as { nativeBalance?: string; nativeUsd?: string } | undefined);

  if (!baseChain?.nativeBalance) return;

  const currentBalanceEth = parseFloat(baseChain.nativeBalance);
  const ethPriceUsd = baseChain.nativeUsd
    ? parseFloat(baseChain.nativeUsd) / currentBalanceEth
    : await fetchEthPrice();
  lastSnapshotEthPriceUsd = ethPriceUsd;

  if (lastSnapshotBalanceEth !== null && currentBalanceEth > lastSnapshotBalanceEth) {
    const deltaEth = currentBalanceEth - lastSnapshotBalanceEth;
    const deltaUsd = deltaEth * ethPriceUsd;

    if (deltaEth > 0.000001) {
      await storage.createRevenueEvent({
        type: "partner_fee_earned",
        amountUsd: deltaUsd,
        amountEth: deltaEth,
        description: `Bankr partner fee received: ${deltaEth.toFixed(6)} ETH ($${deltaUsd.toFixed(4)}) — balance ${lastSnapshotBalanceEth.toFixed(6)} → ${currentBalanceEth.toFixed(6)} ETH`,
        txHash: null,
        tokenAddress: null,
      });
      console.log(`[economics] Recorded ${deltaEth.toFixed(6)} ETH ($${deltaUsd.toFixed(4)}) partner fee revenue`);
    }
  }

  lastSnapshotBalanceEth = currentBalanceEth;
}

export async function getEconomicsSummary(): Promise<{
  totalRevenueUsd: number;
  totalCostUsd: number;
  netPnl: number;
  bankrWalletBalanceEth: number | null;
  bankrWalletBalanceUsd: number | null;
  revenueEventCount: number;
  inferenceCallCount: number;
}> {
  const [revenueStats, inferenceStats] = await Promise.all([
    storage.getRevenueStats(),
    storage.getInferenceStats(),
  ]);

  let bankrWalletBalanceEth: number | null = null;
  let bankrWalletBalanceUsd: number | null = null;

  const bankr = await import("./bankr");
  if (bankr.isConfigured() && !bankrBalancePollingDisabled) {
    try {
      const balances = await bankr.getBalances("base");
      const baseChain = (balances.balances?.["base"] as { nativeBalance?: string; nativeUsd?: string } | undefined)
        || (balances.balances?.["Base"] as { nativeBalance?: string; nativeUsd?: string } | undefined);
      if (baseChain?.nativeBalance) {
        bankrWalletBalanceEth = parseFloat(baseChain.nativeBalance);
        if (lastSnapshotBalanceEth === null) {
          lastSnapshotBalanceEth = bankrWalletBalanceEth;
        }
      }
      if (baseChain?.nativeUsd) {
        bankrWalletBalanceUsd = parseFloat(baseChain.nativeUsd);
      }
    } catch (error) {
      if (error instanceof bankr.BankrApiError && (error.status === 401 || error.status === 404)) {
        disableBankrBalancePolling(error.status);
      }
    }
  }

  return {
    totalRevenueUsd: revenueStats.totalRevenueUsd,
    totalCostUsd: inferenceStats.totalCostUsd,
    netPnl: revenueStats.totalRevenueUsd - inferenceStats.totalCostUsd,
    bankrWalletBalanceEth,
    bankrWalletBalanceUsd,
    revenueEventCount: revenueStats.eventCount,
    inferenceCallCount: inferenceStats.callCount,
  };
}

const BALANCE_POLL_INTERVAL_MS = 15 * 60 * 1000;

export function startRevenuePolling(): void {
  if (!process.env.BANKR_API_KEY) {
    markDisabled("inference-tracker", "BANKR_API_KEY missing");
    console.log("[economics] Bankr balance polling disabled (BANKR_API_KEY missing)");
    return;
  }
  console.log("[economics] Started Bankr balance polling (15min interval)");
  scheduleDriver("inference-tracker", async () => {
    await pollBankrBalanceForRevenue();
  }, {
    intervalMs: BALANCE_POLL_INTERVAL_MS,
    initialDelayMs: 0,
    logSource: "economics",
  });
}
