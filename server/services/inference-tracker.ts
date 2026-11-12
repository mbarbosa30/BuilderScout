import { storage } from "../storage";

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

export async function pollBankrBalanceForRevenue(): Promise<void> {
  // Retained as a compatibility no-op. Background balance monitoring is
  // disabled; Bankr remains available only to explicitly invoked workflows.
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

  return {
    totalRevenueUsd: revenueStats.totalRevenueUsd,
    totalCostUsd: inferenceStats.totalCostUsd,
    netPnl: revenueStats.totalRevenueUsd - inferenceStats.totalCostUsd,
    bankrWalletBalanceEth: null,
    bankrWalletBalanceUsd: null,
    revenueEventCount: revenueStats.eventCount,
    inferenceCallCount: inferenceStats.callCount,
  };
}

export function startRevenuePolling(): void {
  console.log("[economics] Background Bankr balance monitoring is disabled");
}
