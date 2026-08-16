const BASE_URL = "https://api.bankr.bot";

export class BankrApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "BankrApiError";
  }
}

function getBaseRpc(): string {
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  if (alchemyKey) return `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`;
  return "https://mainnet.base.org";
}

export async function getErc20Metadata(tokenAddress: string): Promise<{ name: string | null; symbol: string | null }> {
  if (!/^0x[a-fA-F0-9]{40}$/.test(tokenAddress)) return { name: null, symbol: null };

  const rpcUrl = getBaseRpc();
  const nameSelector = "0x06fdde03";
  const symbolSelector = "0x95d89b41";

  function decodeStringResult(hex: string): string | null {
    if (!hex || hex === "0x" || hex.length < 66) return null;
    const data = hex.slice(2);

    if (data.length === 64) {
      const bytes = new Uint8Array(data.match(/.{2}/g)!.map(b => parseInt(b, 16)));
      const nullIdx = bytes.indexOf(0);
      const trimmed = nullIdx >= 0 ? bytes.slice(0, nullIdx) : bytes;
      if (trimmed.length === 0) return null;
      return new TextDecoder().decode(trimmed).trim() || null;
    }

    try {
      const offset = parseInt(data.slice(0, 64), 16) * 2;
      const len = parseInt(data.slice(offset, offset + 64), 16);
      if (len === 0 || len > 256) return null;
      const strHex = data.slice(offset + 64, offset + 64 + len * 2);
      const bytes = new Uint8Array(strHex.match(/.{2}/g)!.map(b => parseInt(b, 16)));
      return new TextDecoder().decode(bytes).trim() || null;
    } catch {
      return null;
    }
  }

  async function callErc20(selector: string): Promise<string | null> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_call",
          params: [{ to: tokenAddress, data: selector }, "latest"],
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const json = await res.json() as any;
      return decodeStringResult(json.result);
    } catch (err) {
      console.warn(`[erc20] Failed to fetch metadata for ${tokenAddress}:`, (err as Error).message);
      return null;
    }
  }

  const [name, symbol] = await Promise.all([
    callErc20(nameSelector),
    callErc20(symbolSelector),
  ]);
  return { name, symbol };
}

function getApiKey(): string {
  const key = process.env.BANKR_API_KEY;
  if (!key) {
    throw new Error("BANKR_API_KEY is not configured");
  }
  return key;
}

async function request<T>(path: string, options: RequestInit = {}, timeoutMs = 15000): Promise<T> {
  const apiKey = getApiKey();
  const url = `${BASE_URL}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
  const res = await fetch(url, {
    ...options,
    signal: controller.signal,
    headers: {
      "X-API-Key": apiKey,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`Bankr API error ${res.status} on ${path}: ${body || res.statusText}`);
    throw new BankrApiError(`Bankr API request failed (${res.status})`, res.status);
  }

  return res.json() as Promise<T>;
  } finally {
    clearTimeout(timer);
  }
}

export interface BankrUserInfo {
  wallets: Array<{ address: string; chain: string }>;
  socialAccounts: Array<{ platform: string; username: string }>;
  bankrClub: { active: boolean; subscriptionType?: string; renewOrCancelOn?: string } | null;
  refCode?: string;
  leaderboard?: { score: number; rank: number };
}

export interface BankrBalances {
  address?: string;
  balances: Record<string, {
    nativeBalance?: string;
    nativeUsd?: string;
    tokenBalances?: Array<{
      network?: string;
      token?: {
        balance?: number;
        balanceUSD?: number;
        baseToken?: {
          name?: string;
          address?: string;
          symbol?: string;
          price?: number;
          imgUrl?: string;
        };
      };
    }>;
    total?: string;
  }>;
  nfts?: any[];
}

export interface BankrPromptResponse {
  success: boolean;
  jobId: string;
  threadId?: string;
  status: string;
  message?: string;
}

export interface BankrJobStatus {
  success: boolean;
  jobId: string;
  status: string;
  prompt?: string;
  response?: string;
  createdAt?: string;
  completedAt?: string;
  processingTime?: number;
}

export async function getUserInfo(): Promise<BankrUserInfo> {
  let profile: Record<string, unknown> | null = null;
  try {
    profile = await request<Record<string, unknown>>("/agent/profile");
  } catch {
    profile = null;
  }

  const wallets: Array<{ address: string; chain: string }> = [];
  const socialAccounts: Array<{ platform: string; username: string }> = [];

  if (profile) {
    if (typeof profile.twitterUsername === "string" && profile.twitterUsername) {
      socialAccounts.push({ platform: "twitter", username: profile.twitterUsername });
    }
    if (typeof profile.tokenChainId === "string" && typeof profile.tokenAddress === "string") {
      wallets.push({ address: profile.tokenAddress, chain: profile.tokenChainId });
    }
  }

  try {
    const balances = await getBalances();
    if (balances.balances && typeof balances.balances === "object") {
      const evmChains = ["base", "mainnet", "polygon", "unichain"];
      const evmAddress = wallets.find(w => evmChains.includes(w.chain))?.address;
      for (const chain of Object.keys(balances.balances)) {
        if (!wallets.some(w => w.chain === chain)) {
          if (evmChains.includes(chain) && evmAddress) {
            wallets.push({ address: evmAddress, chain });
          }
        }
      }
    }
  } catch {
  }

  return {
    wallets,
    socialAccounts,
    bankrClub: null,
    refCode: undefined,
    leaderboard: undefined,
  };
}

export async function getBalances(chain?: string): Promise<BankrBalances> {
  // Bankr accepts a `chains` filter (plural). The old `chain` parameter
  // returns a 404 and prevents the economics poller from recording data.
  const params = chain ? `?chains=${encodeURIComponent(chain)}` : "";
  const raw = await request<any>(`/agent/balances${params}`);
  return {
    address: raw.address,
    balances: raw.balances && typeof raw.balances === "object" ? raw.balances : {},
    nfts: Array.isArray(raw.nfts) ? raw.nfts : [],
  };
}

export async function submitPrompt(prompt: string): Promise<BankrPromptResponse> {
  const raw = await request<any>("/agent/prompt", {
    method: "POST",
    body: JSON.stringify({ prompt }),
  });
  return {
    success: !!raw.success,
    jobId: raw.jobId || "",
    threadId: raw.threadId,
    status: raw.status || "pending",
    message: raw.message,
  };
}

export async function getJobStatus(jobId: string): Promise<BankrJobStatus> {
  const raw = await request<any>(`/agent/job/${encodeURIComponent(jobId)}`);
  return {
    success: !!raw.success,
    jobId: raw.jobId || jobId,
    status: raw.status || "unknown",
    prompt: raw.prompt,
    response: raw.response,
    createdAt: raw.createdAt,
    completedAt: raw.completedAt,
    processingTime: raw.processingTime,
  };
}

export function isConfigured(): boolean {
  return !!process.env.BANKR_API_KEY;
}

export interface BankrToken {
  name: string;
  tokenSymbol: string | null;
  tokenAddress: string;
}

const tokenCache = new Map<string, { tokens: BankrToken[]; timestamp: number }>();
const TOKEN_CACHE_TTL = 5 * 60 * 1000;
const pendingLookups = new Map<string, Promise<BankrToken[]>>();

function parseTokensFromResponse(response: string): BankrToken[] {
  const tokens: BankrToken[] = [];
  const addressRegex = /0x[a-fA-F0-9]{40}/g;
  const addresses = response.match(addressRegex) || [];

  if (addresses.length === 0) return tokens;

  const seen = new Set<string>();
  for (const addr of addresses) {
    const lower = addr.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);

    let name: string | null = null;
    let symbol: string | null = null;

    const addrIdx = response.indexOf(addr);
    const context = response.substring(Math.max(0, addrIdx - 200), addrIdx + 80);

    const symbolMatch = context.match(/\$([A-Z][A-Z0-9]{1,9})/);
    if (symbolMatch) symbol = `$${symbolMatch[1]}`;
    if (!symbol) {
      const tickerMatch = context.match(/\(([A-Z][A-Z0-9]{1,9})\)/);
      if (tickerMatch) symbol = tickerMatch[1];
    }
    if (!symbol) {
      const symbolAlt = context.match(/Symbol:\s*\$?([A-Z][A-Z0-9]{1,9})/i);
      if (symbolAlt) symbol = symbolAlt[1];
    }

    const namePatterns = [
      /\*\*([A-Za-z0-9_ ]+?)\*\*/,
      /(?:^|\n)\d+\.\s*([A-Za-z0-9_ ]+?)(?:\s*\(|\s*[-–—:])/,
      /(?:^|\n)-\s*([A-Za-z0-9_ ]+?)(?:\s*\(|\s*[-–—:])/,
      /Token Name:\s*([A-Za-z0-9_ ]+)/i,
      /Name:\s*([A-Za-z0-9_ ]+)/i,
    ];
    const beforeAddr = response.substring(Math.max(0, addrIdx - 200), addrIdx);
    for (const pat of namePatterns) {
      const m = beforeAddr.match(pat);
      if (m) { name = m[1].trim(); break; }
    }

    tokens.push({
      name: name || "Unknown Token",
      tokenSymbol: symbol,
      tokenAddress: addr,
    });
  }

  return tokens;
}

async function enrichTokensWithDexScreener(tokens: BankrToken[]): Promise<BankrToken[]> {
  const { getTokenPairs } = await import("./dexscreener");
  const enriched: BankrToken[] = [];
  for (const token of tokens) {
    let name = token.name;
    let symbol = token.tokenSymbol;

    try {
      const pairs = await getTokenPairs(token.tokenAddress);
      const basePair = pairs.find(p => p.chainId === "base" && p.baseToken.address.toLowerCase() === token.tokenAddress.toLowerCase());
      if (basePair) {
        name = basePair.baseToken.name || name;
        symbol = basePair.baseToken.symbol || symbol;
      }
    } catch (err: unknown) {
      console.warn(`[bankr-tokens] DexScreener enrichment failed for ${token.tokenAddress}: ${err instanceof Error ? err.message : String(err)}`);
    }

    if (!name || name === "Unknown Token" || !symbol) {
      try {
        const onchain = await getErc20Metadata(token.tokenAddress);
        if (onchain.name && (!name || name === "Unknown Token")) name = onchain.name;
        if (onchain.symbol && !symbol) symbol = onchain.symbol;
      } catch (err: unknown) {
        console.warn(`[bankr-tokens] Onchain metadata failed for ${token.tokenAddress}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    enriched.push({
      name: name || token.name,
      tokenSymbol: symbol || token.tokenSymbol,
      tokenAddress: token.tokenAddress,
    });
  }
  return enriched;
}

async function fetchTokensByHandle(cleanHandle: string, cacheKey: string): Promise<BankrToken[]> {
  try {
    const prompt = `List all tokens on Base where @${cleanHandle} is the fee recipient or deployer. For each token, include the token name, symbol, and contract address. Format each clearly.`;
    console.log(`[bankr-tokens] Submitting token lookup prompt for @${cleanHandle}...`);
    const job = await submitPrompt(prompt);
    if (!job.jobId) {
      console.log(`[bankr-tokens] No jobId returned for @${cleanHandle}`);
      return [];
    }
    console.log(`[bankr-tokens] Job ${job.jobId} submitted for @${cleanHandle}, polling...`);

    const maxWait = 60000;
    const pollInterval = 3000;
    const start = Date.now();

    while (Date.now() - start < maxWait) {
      await new Promise(r => setTimeout(r, pollInterval));
      try {
        const status = await getJobStatus(job.jobId);
        console.log(`[bankr-tokens] Poll @${cleanHandle} job=${job.jobId} status=${status.status} elapsed=${Math.round((Date.now() - start) / 1000)}s`);
        if (status.status === "completed" && status.response) {
          let tokens = parseTokensFromResponse(status.response);
          tokens = await enrichTokensWithDexScreener(tokens);
          console.log(`[bankr-tokens] Found ${tokens.length} tokens for @${cleanHandle}: ${tokens.map(t => t.name).join(", ")}`);
          tokenCache.set(cacheKey, { tokens, timestamp: Date.now() });
          return tokens;
        }
        if (status.status === "failed" || status.status === "cancelled") {
          console.log(`[bankr-tokens] Job ${status.status} for @${cleanHandle}`);
          tokenCache.set(cacheKey, { tokens: [], timestamp: Date.now() });
          return [];
        }
      } catch (pollErr) {
        console.error(`[bankr-tokens] Poll error for @${cleanHandle}:`, pollErr);
      }
    }

    console.log(`[bankr-tokens] Timeout (${maxWait / 1000}s) for @${cleanHandle}`);
    return [];
  } catch (err) {
    console.error(`[bankr-tokens] Lookup failed for @${cleanHandle}:`, err);
    return [];
  } finally {
    pendingLookups.delete(cacheKey);
  }
}

export function getTokensByHandleCached(handle: string): BankrToken[] {
  const cleanHandle = handle.replace(/^@/, "");
  const cacheKey = cleanHandle.toLowerCase();
  const cached = tokenCache.get(cacheKey);

  if (cached) {
    if (Date.now() - cached.timestamp >= TOKEN_CACHE_TTL && !pendingLookups.has(cacheKey) && isConfigured()) {
      const lookup = fetchTokensByHandle(cleanHandle, cacheKey);
      pendingLookups.set(cacheKey, lookup);
    }
    return cached.tokens;
  }

  if (!pendingLookups.has(cacheKey) && isConfigured()) {
    const lookup = fetchTokensByHandle(cleanHandle, cacheKey);
    pendingLookups.set(cacheKey, lookup);
  }

  return [];
}

export async function getTokensByHandle(handle: string): Promise<BankrToken[]> {
  if (!isConfigured()) return [];

  const cleanHandle = handle.replace(/^@/, "");
  const cacheKey = cleanHandle.toLowerCase();
  const cached = tokenCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < TOKEN_CACHE_TTL) {
    return cached.tokens;
  }

  if (pendingLookups.has(cacheKey)) {
    return pendingLookups.get(cacheKey)!;
  }

  const lookup = fetchTokensByHandle(cleanHandle, cacheKey);
  pendingLookups.set(cacheKey, lookup);
  return lookup;
}

function getPartnerKey(): string {
  const key = process.env.BANKR_PARTNER_KEY;
  if (!key) {
    throw new Error("BANKR_PARTNER_KEY is not configured");
  }
  return key;
}

async function partnerRequest<T>(path: string, options: RequestInit = {}, timeoutMs = 30000): Promise<T> {
  const partnerKey = getPartnerKey();
  const url = `${BASE_URL}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
  const res = await fetch(url, {
    ...options,
    signal: controller.signal,
    headers: {
      "X-Partner-Key": partnerKey,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`Bankr Partner API error ${res.status} on ${path}: ${body || res.statusText}`);
    throw new Error(`Bankr Partner API request failed (${res.status})`);
  }

  return res.json() as Promise<T>;
  } finally {
    clearTimeout(timer);
  }
}

export interface FeeRecipient {
  type: "x" | "wallet" | "farcaster" | "ens";
  value: string;
}

export interface DeployTokenParams {
  tokenName: string;
  tokenSymbol?: string;
  description?: string;
  image?: string;
  tweetUrl?: string;
  websiteUrl?: string;
  feeRecipient: FeeRecipient;
  simulateOnly?: boolean;
}

export interface DeployTokenResponse {
  success: boolean;
  tokenAddress: string;
  poolId: string;
  txHash?: string;
  activityId: string;
  chain: string;
  feeDistribution: {
    creator?: { percentage: number; recipient: string };
    bankr?: { percentage: number };
    partner?: { percentage: number; recipient: string };
    ecosystem?: { percentage: number };
    protocol?: { percentage: number };
  };
}

export async function deployToken(params: DeployTokenParams): Promise<DeployTokenResponse> {
  const raw = await partnerRequest<any>("/token-launches/deploy", {
    method: "POST",
    body: JSON.stringify({
      tokenName: params.tokenName,
      tokenSymbol: params.tokenSymbol,
      description: params.description,
      image: params.image,
      tweetUrl: params.tweetUrl,
      websiteUrl: params.websiteUrl,
      feeRecipient: params.feeRecipient,
      simulateOnly: params.simulateOnly || false,
    }),
  });
  return {
    success: !!raw.success,
    tokenAddress: raw.tokenAddress || "",
    poolId: raw.poolId || "",
    txHash: raw.txHash,
    activityId: raw.activityId || "",
    chain: raw.chain || "base",
    feeDistribution: raw.feeDistribution || {},
  };
}

export async function simulateToken(params: Omit<DeployTokenParams, "simulateOnly">): Promise<DeployTokenResponse> {
  return deployToken({ ...params, simulateOnly: true });
}

export function isPartnerConfigured(): boolean {
  return !!process.env.BANKR_PARTNER_KEY;
}

export function getPartnerInfo() {
  return {
    configured: isPartnerConfigured(),
    deployWallet: process.env.BANKR_DEPLOY_WALLET || null,
    feeWallet: process.env.BANKR_FEE_WALLET || null,
    feeSplit: process.env.BANKR_FEE_SPLIT || "50",
  };
}

export async function reEnrichUnknownTokens(): Promise<{ total: number; enriched: number; failed: number }> {
  const { db } = await import("../db");
  const { builderProjects } = await import("@shared/schema");
  const { eq, or, isNull } = await import("drizzle-orm");
  const { getTokenPairs } = await import("./dexscreener");

  const unknowns = await db.select().from(builderProjects).where(
    or(
      eq(builderProjects.name, "Unknown Token"),
      isNull(builderProjects.tokenSymbol)
    )
  );

  if (unknowns.length === 0) return { total: 0, enriched: 0, failed: 0 };

  console.log(`[bankr-tokens] Re-enriching ${unknowns.length} unknown tokens`);
  let enriched = 0;
  let failed = 0;

  for (const proj of unknowns) {
    if (!proj.tokenAddress) { failed++; continue; }

    let name: string | null = null;
    let symbol: string | null = null;

    try {
      const pairs = await getTokenPairs(proj.tokenAddress);
      const basePair = pairs.find(p => p.chainId === "base" && p.baseToken.address.toLowerCase() === proj.tokenAddress!.toLowerCase());
      if (basePair) {
        name = basePair.baseToken.name || null;
        symbol = basePair.baseToken.symbol || null;
      }
    } catch (err: unknown) {
      console.warn(`[bankr-tokens] DexScreener re-enrich failed for ${proj.tokenAddress}: ${err instanceof Error ? err.message : String(err)}`);
    }

    if (!name || !symbol) {
      try {
        const onchain = await getErc20Metadata(proj.tokenAddress);
        if (onchain.name && !name) name = onchain.name;
        if (onchain.symbol && !symbol) symbol = onchain.symbol;
      } catch (err: unknown) {
        console.warn(`[bankr-tokens] Onchain re-enrich failed for ${proj.tokenAddress}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const updates: Record<string, string> = {};
    if (name && (proj.name === "Unknown Token" || !proj.name)) updates.name = name;
    if (symbol && !proj.tokenSymbol) updates.tokenSymbol = symbol;

    if (Object.keys(updates).length > 0) {
      await db.update(builderProjects)
        .set(updates)
        .where(eq(builderProjects.id, proj.id));
      enriched++;
      console.log(`[bankr-tokens] Re-enriched token ${proj.tokenAddress}: ${JSON.stringify(updates)}`);
    } else {
      failed++;
    }
  }

  console.log(`[bankr-tokens] Re-enrichment complete: ${enriched} enriched, ${failed} failed out of ${unknowns.length}`);
  return { total: unknowns.length, enriched, failed };
}
