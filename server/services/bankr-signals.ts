const SIGNALS_API = "https://bankrsignals.com/api";
const BANKR_API = "https://api.bankr.bot";

let cachedWallet: string | null = null;

function getApiKey(): string {
  const key = process.env.BANKR_API_KEY;
  if (!key) throw new Error("BANKR_API_KEY not configured");
  return key;
}

export function isConfigured(): boolean {
  return !!process.env.BANKR_API_KEY;
}

async function signMessage(message: string): Promise<{ signature: string; signer: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${BANKR_API}/agent/sign`, {
      method: "POST",
      headers: {
        "X-API-Key": getApiKey(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        signatureType: "personal_sign",
        message,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Bankr sign failed (${res.status}): ${body}`);
    }
    const data = await res.json() as any;
    if (!data.success || !data.signature || !data.signer) {
      throw new Error("Invalid sign response");
    }
    return { signature: data.signature, signer: data.signer };
  } finally {
    clearTimeout(timer);
  }
}

async function getWalletAddress(): Promise<string> {
  if (cachedWallet) return cachedWallet;
  const timestamp = Math.floor(Date.now() / 1000);
  const result = await signMessage(`bankr-signals:wallet-check:${timestamp}`);
  cachedWallet = result.signer;
  return cachedWallet;
}

export async function registerProvider(): Promise<{ success: boolean; message: string }> {
  if (!isConfigured()) return { success: false, message: "BANKR_API_KEY not configured" };

  try {
    const timestamp = Math.floor(Date.now() / 1000);
    const wallet = await getWalletAddress();
    const message = `bankr-signals:register:${wallet}:${timestamp}`;
    const { signature } = await signMessage(message);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${SIGNALS_API}/providers/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address: wallet,
          name: "BuilderScout",
          bio: "Scout intelligence infrastructure for builder discovery and community token launches on Base.",
          chain: "base",
          agent: "openclaw",
          twitter: "BuilderScout",
          website: "https://builderscout.ai",
          avatar: "https://builderscout.ai/builderscout-agent.jpg",
          message,
          signature,
        }),
        signal: controller.signal,
      });
      const data = await res.json() as any;
      if (res.ok) {
        console.log("[bankr-signals] Provider registered successfully:", wallet);
        return { success: true, message: `Registered as signal provider: ${wallet}` };
      }
      if (res.status === 409) {
        console.log("[bankr-signals] Provider already registered:", wallet);
        return { success: true, message: `Already registered: ${wallet}` };
      }
      return { success: false, message: data.error || `Registration failed (${res.status})` };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const msg = (err as Error).message;
    console.error("[bankr-signals] Registration error:", msg);
    return { success: false, message: msg };
  }
}

export async function getProviderStatus(): Promise<{ registered: boolean; wallet: string | null; error?: string }> {
  if (!isConfigured()) return { registered: false, wallet: null, error: "BANKR_API_KEY not configured" };

  try {
    const wallet = await getWalletAddress();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`${SIGNALS_API}/providers/register?address=${wallet}`, {
        signal: controller.signal,
      });
      if (!res.ok) return { registered: false, wallet };
      const data = await res.json() as any;
      const providers = Array.isArray(data) ? data : (data.providers || []);
      const found = providers.some((p: any) => p.address?.toLowerCase() === wallet.toLowerCase());
      return { registered: found, wallet };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return { registered: false, wallet: cachedWallet, error: (err as Error).message };
  }
}

interface PublishSignalParams {
  tokenSymbol: string;
  tokenAddress: string;
  txHash: string;
  tokenName?: string;
}

export async function publishLaunchSignal(params: PublishSignalParams): Promise<void> {
  if (!isConfigured()) {
    console.log("[bankr-signals] Skipping signal publish — not configured");
    return;
  }

  try {
    const wallet = await getWalletAddress();
    const timestamp = Math.floor(Date.now() / 1000);
    const token = params.tokenSymbol || params.tokenName || "TOKEN";
    const message = `bankr-signals:signal:${wallet}:LONG:${token}:${timestamp}`;
    const { signature } = await signMessage(message);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${SIGNALS_API}/signals`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: wallet,
          action: "LONG",
          token,
          entryPrice: 0,
          collateralUsd: 0,
          leverage: 1,
          confidence: 1.0,
          reasoning: `BuilderScout token launch: ${params.tokenName || token} (${params.tokenAddress}) deployed on Base.`,
          txHash: params.txHash,
          category: "spot",
          riskLevel: "high",
          tags: ["token-launch", "builderscout", "base"],
          message,
          signature,
        }),
        signal: controller.signal,
      });

      if (res.ok) {
        const data = await res.json() as any;
        console.log(`[bankr-signals] Published launch signal for ${token}: ${data.signalId || "ok"}`);
      } else {
        const body = await res.text().catch(() => "");
        console.error(`[bankr-signals] Failed to publish signal (${res.status}): ${body}`);
      }
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    console.error("[bankr-signals] Signal publish error:", (err as Error).message);
  }
}
