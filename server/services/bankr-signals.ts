const SIGNALS_API = "https://bankrsignals.com/api";
const BANKR_API = "https://api.bankr.bot";

let cachedWallet: string | null = null;

interface SignResponse {
  success: boolean;
  signature: string;
  signer: string;
}

interface ProviderRecord {
  address: string;
  name?: string;
}

interface RegisterResponse {
  error?: string;
}

interface SignalResponse {
  signalId?: string;
}

function getApiKey(): string {
  const key = process.env.BANKR_API_KEY;
  if (!key) throw new Error("BANKR_API_KEY not configured");
  return key;
}

export function isConfigured(): boolean {
  return !!process.env.BANKR_API_KEY;
}

function isSignResponse(data: unknown): data is SignResponse {
  return (
    typeof data === "object" && data !== null &&
    "success" in data && "signature" in data && "signer" in data &&
    typeof (data as SignResponse).signature === "string" &&
    typeof (data as SignResponse).signer === "string"
  );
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
    const data: unknown = await res.json();
    if (!isSignResponse(data)) {
      throw new Error("Invalid sign response shape");
    }
    if (!data.success) {
      throw new Error("Sign request returned success=false");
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
      if (res.ok) {
        console.log("[bankr-signals] Provider registered successfully:", wallet);
        return { success: true, message: `Registered as signal provider: ${wallet}` };
      }
      const errorData: unknown = await res.json().catch(() => ({}));
      const errorMsg = (typeof errorData === "object" && errorData !== null && "error" in errorData)
        ? String((errorData as RegisterResponse).error)
        : `Registration failed (${res.status})`;
      if (res.status === 409) {
        const isAlreadyRegistered = errorMsg.toLowerCase().includes("already registered") ||
          errorMsg.toLowerCase().includes("already exists");
        if (isAlreadyRegistered) {
          console.log("[bankr-signals] Provider already registered:", wallet);
          return { success: true, message: `Already registered: ${wallet}` };
        }
        return { success: false, message: errorMsg };
      }
      return { success: false, message: errorMsg };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const msg = (err as Error).message;
    console.error("[bankr-signals] Registration error:", msg);
    return { success: false, message: msg };
  }
}

function extractProviders(data: unknown): ProviderRecord[] {
  if (Array.isArray(data)) return data as ProviderRecord[];
  if (typeof data === "object" && data !== null) {
    if ("providers" in data && Array.isArray((data as { providers: unknown }).providers)) {
      return (data as { providers: ProviderRecord[] }).providers;
    }
    if ("address" in data && typeof (data as ProviderRecord).address === "string") {
      return [data as ProviderRecord];
    }
  }
  return [];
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
      const data: unknown = await res.json();
      const providers = extractProviders(data);
      const found = providers.some(p => p.address?.toLowerCase() === wallet.toLowerCase());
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
    const displayName = params.tokenSymbol || params.tokenName || "TOKEN";
    const message = `bankr-signals:signal:${wallet}:LONG:${displayName}:${timestamp}`;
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
          token: params.tokenAddress,
          entryPrice: 0,
          collateralUsd: 0,
          leverage: 1,
          confidence: 1.0,
          reasoning: `BuilderScout token launch: ${displayName} (${params.tokenAddress}) deployed on Base.`,
          txHash: params.txHash,
          category: "spot",
          riskLevel: "high",
          tags: ["token-launch", "builderscout", "base", displayName],
          message,
          signature,
        }),
        signal: controller.signal,
      });

      if (res.ok) {
        const data: unknown = await res.json();
        const signalId = (typeof data === "object" && data !== null && "signalId" in data)
          ? String((data as SignalResponse).signalId)
          : "ok";
        console.log(`[bankr-signals] Published launch signal for ${displayName} (${params.tokenAddress}): ${signalId}`);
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
