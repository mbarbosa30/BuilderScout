const SELFCLAW_API_BASE = "https://selfclaw.ai/api/selfclaw";
const CACHE_TTL = 30 * 60 * 1000;
const FETCH_TIMEOUT = 10000;

function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

export interface PoCBreakdown {
  verification: number;
  commerce: number;
  reputation: number;
  build: number;
  social: number;
  referral: number;
}

export interface PoCScore {
  totalScore: number;
  grade: string;
  rank: number;
  breakdown: PoCBreakdown;
}

export interface SelfClawAgent {
  publicKey: string;
  agentName: string;
  verified: boolean;
  walletAddress: string | null;
  poc: PoCScore | null;
}

export interface SelfClawLookup {
  identifierType: string;
  agentCount: number;
  agents: SelfClawAgent[];
}

const lookupCache = new Map<string, { data: SelfClawLookup; ts: number }>();

function mapAgent(raw: any): SelfClawAgent {
  return {
    publicKey: raw.publicKey || "",
    agentName: raw.agentName || raw.agent_name || "",
    verified: !!raw.verified,
    walletAddress: raw.walletAddress || raw.wallet_address || null,
    poc: raw.poc ? {
      totalScore: raw.poc.totalScore ?? raw.poc.total_score ?? 0,
      grade: raw.poc.grade || "?",
      rank: raw.poc.rank ?? 0,
      breakdown: {
        verification: raw.poc.breakdown?.verification ?? 0,
        commerce: raw.poc.breakdown?.commerce ?? 0,
        reputation: raw.poc.breakdown?.reputation ?? 0,
        build: raw.poc.breakdown?.build ?? 0,
        social: raw.poc.breakdown?.social ?? 0,
        referral: raw.poc.breakdown?.referral ?? 0,
      },
    } : null,
  };
}

export async function lookupByWallet(wallet: string): Promise<SelfClawLookup | null> {
  const key = wallet.toLowerCase();
  const cached = lookupCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;

  try {
    const res = await fetchWithTimeout(`${SELFCLAW_API_BASE}/v1/lookup/${encodeURIComponent(wallet)}`);
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.success) return null;

    const result: SelfClawLookup = {
      identifierType: json.identifierType || "wallet",
      agentCount: json.agentCount ?? (json.agents?.length || 0),
      agents: (json.agents || []).map(mapAgent),
    };

    lookupCache.set(key, { data: result, ts: Date.now() });
    return result;
  } catch (e) {
    console.error("SelfClaw lookup error:", e);
    return null;
  }
}

export async function getAgentDetails(identifier: string): Promise<any | null> {
  try {
    const res = await fetchWithTimeout(`${SELFCLAW_API_BASE}/v1/agent/${encodeURIComponent(identifier)}`);
    if (!res.ok) return null;
    const json = await res.json();
    return json.success ? json : null;
  } catch (e) {
    console.error("SelfClaw agent details error:", e);
    return null;
  }
}
