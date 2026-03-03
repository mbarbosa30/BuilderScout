const BASE_URL = "https://api.bankr.bot";

function getApiKey(): string {
  const key = process.env.BANKR_API_KEY;
  if (!key) {
    throw new Error("BANKR_API_KEY is not configured");
  }
  return key;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const apiKey = getApiKey();
  const url = `${BASE_URL}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "X-API-Key": apiKey,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error(`Bankr API error ${res.status} on ${path}: ${body || res.statusText}`);
    throw new Error(`Bankr API request failed (${res.status})`);
  }

  return res.json() as Promise<T>;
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
  const raw = await request<any>("/agent/user-info");
  return {
    wallets: Array.isArray(raw.wallets) ? raw.wallets : [],
    socialAccounts: Array.isArray(raw.socialAccounts) ? raw.socialAccounts : [],
    bankrClub: raw.bankrClub || null,
    refCode: raw.refCode,
    leaderboard: raw.leaderboard,
  };
}

export async function getBalances(chain?: string): Promise<BankrBalances> {
  const params = chain ? `?chain=${encodeURIComponent(chain)}` : "";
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
