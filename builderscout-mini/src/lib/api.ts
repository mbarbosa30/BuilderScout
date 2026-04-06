import { API_URL } from "./constants";

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `API error ${res.status}`);
  }
  return res.json();
}

export interface LeaderboardEntry {
  stats: {
    builderId: number;
    totalScoutLocked: number;
    totalShares: number;
    sharePrice: number;
    normalizedScore: number;
    backersCount: number;
  };
  builder: {
    id: number;
    displayName: string;
    imageUrl: string | null;
    score: number | null;
    twitterHandle: string | null;
    mainRole: string | null;
    builderCode: string | null;
    githubHandle: string | null;
  };
  priceChange24h: number;
  sparkline7d: number[];
  scoreHistory7d: number[];
  talentScore: number;
  marketCap: number;
  volume24h: number;
  builderFeeEarned: number;
}

export interface MarketOverview {
  totalScoutLocked: number;
  totalBuilders: number;
  totalPositions: number;
  totalBurned: number;
  totalBuilderFees: number;
  volume24h: number;
  topGainers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
  topLosers: Array<{ builderId: number; displayName: string; normalizedScore: number; sharePrice: number }>;
}

export interface Position {
  position: {
    id: number;
    userId: string;
    builderId: number;
    shares: number;
    totalScoutLocked: number;
    avgEntryPrice: number;
  };
  builder: {
    id: number;
    displayName: string;
    imageUrl: string | null;
    score: number | null;
    twitterHandle: string | null;
  };
  currentPrice: number;
  currentValue: number;
  pnl: number;
  pnlPercent: number;
}

export interface Balance {
  id: number;
  userId: string;
  balance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  campaignBalance: number;
  vesting?: {
    vestedAmount: number;
    unvestedAmount: number;
    monthsElapsed: number;
  };
}

export function getLeaderboard(limit = 50, offset = 0) {
  return apiFetch<LeaderboardEntry[]>(`/api/market/leaderboard?limit=${limit}&offset=${offset}`);
}

export function getMarketOverview() {
  return apiFetch<MarketOverview>("/api/market/overview");
}

export function getPositions() {
  return apiFetch<Position[]>("/api/market/positions");
}

export function getBalance() {
  return apiFetch<Balance>("/api/market/balance");
}

export function getBuilderMarketData(builderId: number) {
  return apiFetch<LeaderboardEntry>(`/api/market/builder/${builderId}`);
}

export function lockScout(builderId: number, amount: number) {
  return apiFetch<{ message: string }>("/api/market/lock", {
    method: "POST",
    body: JSON.stringify({ builderId, amount }),
  });
}

export function unlockScout(builderId: number, shares: number) {
  return apiFetch<{ message: string }>("/api/market/unlock", {
    method: "POST",
    body: JSON.stringify({ builderId, shares }),
  });
}

export function getNonce() {
  return apiFetch<{ nonce: string }>("/api/auth/nonce");
}

export function walletAuth(walletAddress: string, signature: string) {
  return apiFetch<{ user: { id: string; walletAddress: string } }>("/api/auth/wallet", {
    method: "POST",
    body: JSON.stringify({ walletAddress, signature }),
  });
}

export function getAuthUser() {
  return apiFetch<{ user: { id: string; walletAddress?: string } | null }>("/api/auth/user");
}
