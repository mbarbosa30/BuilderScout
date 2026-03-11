const DEX_API_BASE = "https://api.dexscreener.com";
const FETCH_TIMEOUT = 10000;

function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

export interface DexPair {
  chainId: string;
  dexId: string;
  pairAddress: string;
  url: string;
  baseToken: {
    address: string;
    name: string;
    symbol: string;
  };
  quoteToken: {
    address: string;
    name: string;
    symbol: string;
  };
  priceUsd: string | null;
  priceNative: string | null;
  txns: {
    h1: { buys: number; sells: number };
    h24: { buys: number; sells: number };
  };
  volume: {
    h1: number | null;
    h6: number | null;
    h24: number | null;
  };
  priceChange: {
    h1: number | null;
    h6: number | null;
    h24: number | null;
  };
  liquidity: {
    usd: number | null;
  };
  fdv: number | null;
  marketCap: number | null;
  pairCreatedAt: number | null;
}

export async function searchPairs(query: string): Promise<DexPair[]> {
  try {
    const res = await fetchWithTimeout(`${DEX_API_BASE}/latest/dex/search?q=${encodeURIComponent(query)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.pairs || []).map(mapPair);
  } catch {
    return [];
  }
}

export async function getTokenPairs(tokenAddress: string): Promise<DexPair[]> {
  try {
    const res = await fetchWithTimeout(`${DEX_API_BASE}/latest/dex/tokens/${tokenAddress}`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.pairs || []).map(mapPair);
  } catch {
    return [];
  }
}

export async function getPairByChain(chainId: string, pairAddress: string): Promise<DexPair | null> {
  try {
    const res = await fetchWithTimeout(`${DEX_API_BASE}/latest/dex/pairs/${chainId}/${pairAddress}`);
    if (!res.ok) return null;
    const data = await res.json();
    const pair = data.pairs?.[0] || data.pair;
    if (!pair) return null;
    return mapPair(pair);
  } catch {
    return null;
  }
}

export async function getBasePairs(tokenSymbol: string): Promise<DexPair[]> {
  const pairs = await searchPairs(tokenSymbol);
  return pairs.filter(p => p.chainId === "base");
}

function mapPair(p: any): DexPair {
  return {
    chainId: p.chainId || "",
    dexId: p.dexId || "",
    pairAddress: p.pairAddress || "",
    url: p.url || "",
    baseToken: {
      address: p.baseToken?.address || "",
      name: p.baseToken?.name || "",
      symbol: p.baseToken?.symbol || "",
    },
    quoteToken: {
      address: p.quoteToken?.address || "",
      name: p.quoteToken?.name || "",
      symbol: p.quoteToken?.symbol || "",
    },
    priceUsd: p.priceUsd || null,
    priceNative: p.priceNative || null,
    txns: {
      h1: { buys: p.txns?.h1?.buys || 0, sells: p.txns?.h1?.sells || 0 },
      h24: { buys: p.txns?.h24?.buys || 0, sells: p.txns?.h24?.sells || 0 },
    },
    volume: {
      h1: p.volume?.h1 ?? null,
      h6: p.volume?.h6 ?? null,
      h24: p.volume?.h24 ?? null,
    },
    priceChange: {
      h1: p.priceChange?.h1 ?? null,
      h6: p.priceChange?.h6 ?? null,
      h24: p.priceChange?.h24 ?? null,
    },
    liquidity: {
      usd: p.liquidity?.usd ?? null,
    },
    fdv: p.fdv ?? null,
    marketCap: p.marketCap ?? null,
    pairCreatedAt: p.pairCreatedAt ?? null,
  };
}
