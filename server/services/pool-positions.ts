import { storage } from "../storage";

const POSM_ADDRESS = "0x7C5f5A4bBd8fD63184577525326123B519429bDc";
const DEFAULT_POOL_WALLET = "0x3fE8269BB22Ea3901DFE4db18b241a87807F95D2";

function getBaseRpc(): string {
  const alchemyKey = process.env.ALCHEMY_API_KEY;
  if (alchemyKey) return `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`;
  return "https://mainnet.base.org";
}

const TOKEN_URI_SELECTOR = "0xc87b56dd";

interface PoolPosition {
  tokenId: number;
  pairName: string;
  token0: { symbol: string; address: string };
  token1: { symbol: string; address: string };
  feeTier: string;
  poolManager: string;
  hookAddress: string | null;
  liquidityUSD: number | null;
  volume24h: number | null;
  priceUsd: string | null;
  priceChange24h: number | null;
  fdv: number | null;
  estimatedDailyFees: number | null;
  dexScreenerUrl: string | null;
  buys24h: number | null;
  sells24h: number | null;
}

interface PoolPositionsResult {
  positions: PoolPosition[];
  summary: {
    totalLiquidityUSD: number;
    totalVolume24h: number;
    totalEstimatedDailyFees: number;
    poolCount: number;
    poolWallet: string;
  };
}

let cachedResult: PoolPositionsResult | null = null;
let cacheTimestamp = 0;
const CACHE_TTL = 5 * 60 * 1000;

async function rpcCall(method: string, params: any[], retries = 2): Promise<any> {
  const rpcUrl = getBaseRpc();
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", method, params, id: 1 }),
      });
      const text = await res.text();
      if (!text.startsWith("{")) throw new Error("Non-JSON RPC response");
      const data = JSON.parse(text);
      if (data.error) throw new Error(data.error.message);
      return data.result;
    } catch (err) {
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
}

function padTokenId(tokenId: number): string {
  return tokenId.toString(16).padStart(64, "0");
}

async function getTokenURI(tokenId: number): Promise<{ pairName: string; token0Address: string; token1Address: string; feeTier: string; poolManager: string; hookAddress: string | null; token0Symbol: string; token1Symbol: string } | null> {
  try {
    const data = TOKEN_URI_SELECTOR + padTokenId(tokenId);
    const result = await rpcCall("eth_call", [{ to: POSM_ADDRESS, data }, "latest"]);

    const hex = result.slice(2);
    const offset = parseInt(hex.slice(0, 64), 16) * 2;
    const length = parseInt(hex.slice(offset, offset + 64), 16);
    const rawBytes = hex.slice(offset + 64, offset + 64 + length * 2);

    const decoded = Buffer.from(rawBytes, "hex").toString("utf-8");

    if (decoded.startsWith("data:application/json;base64,")) {
      const base64 = decoded.replace("data:application/json;base64,", "");
      const json = JSON.parse(Buffer.from(base64, "base64").toString("utf-8"));

      const name = json.name || "";
      const pairMatch = name.match(/- (\w+\/\w+) -/);
      const pairName = pairMatch ? pairMatch[1] : name;

      const desc = json.description || "";
      let poolManager = "";
      let hookAddress: string | null = null;
      let token0Address = "";
      let token1Address = "";

      const pmMatch = desc.match(/Pool Manager Address:\s*(0x[0-9a-fA-F]+)/);
      if (pmMatch) poolManager = pmMatch[1];

      const hookMatch = desc.match(/Hook Address:\s*(0x[0-9a-fA-F]+|No Hook)/);
      if (hookMatch && hookMatch[1] !== "No Hook") hookAddress = hookMatch[1];

      const addrMatches = [...desc.matchAll(/(\w+) Address:\s*(0x[0-9a-fA-F]+)/g)];
      for (const m of addrMatches) {
        if (m[1] !== "Pool" && m[1] !== "Hook" && m[1] !== "Manager") {
          if (!token0Address) token0Address = m[2];
          else if (!token1Address) token1Address = m[2];
        }
      }

      const feeMatch = desc.match(/Fee Tier:\s*(\d+(?:\.\d+)?%)/);
      const feeTier = feeMatch ? feeMatch[1] : "1%";

      const symbolsFromName = pairName.split("/").map(s => s.trim());
      const token0Symbol = symbolsFromName[0] || "TOKEN0";
      const token1Symbol = symbolsFromName[1] || "TOKEN1";

      return { pairName, token0Address, token1Address, feeTier, poolManager, hookAddress, token0Symbol, token1Symbol };
    }
  } catch (err) {
    console.error(`Failed to decode tokenURI for ${tokenId}:`, err);
  }
  return null;
}

async function getDexScreenerData(token0: string, token1: string): Promise<any | null> {
  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${token0},${token1}`);
    const data = await res.json();
    const pairs = data.pairs || [];

    const match = pairs.find((p: any) => {
      const base = p.baseToken?.address?.toLowerCase();
      const quote = p.quoteToken?.address?.toLowerCase();
      const t0 = token0.toLowerCase();
      const t1 = token1.toLowerCase();
      return (base === t0 && quote === t1) || (base === t1 && quote === t0);
    });

    return match || null;
  } catch {
    return null;
  }
}

export async function getPoolPositions(): Promise<PoolPositionsResult> {
  if (cachedResult && Date.now() - cacheTimestamp < CACHE_TTL) {
    return cachedResult;
  }

  const poolWalletConfig = await storage.getConfigByKey("poolWalletAddress");
  const poolWallet = poolWalletConfig?.value || DEFAULT_POOL_WALLET;

  const tokenIdsConfig = await storage.getConfigByKey("poolPositionTokenIds");
  if (!tokenIdsConfig?.value) {
    return { positions: [], summary: { totalLiquidityUSD: 0, totalVolume24h: 0, totalEstimatedDailyFees: 0, poolCount: 0, poolWallet } };
  }

  const tokenIds = tokenIdsConfig.value
    .split(",")
    .map(s => parseInt(s.trim()))
    .filter(n => !isNaN(n));

  if (tokenIds.length === 0) {
    return { positions: [], summary: { totalLiquidityUSD: 0, totalVolume24h: 0, totalEstimatedDailyFees: 0, poolCount: 0, poolWallet } };
  }

  const positions: PoolPosition[] = [];

  await Promise.all(
    tokenIds.map(async (tokenId) => {
      try {
        const uriData = await getTokenURI(tokenId);
        if (!uriData) {
          console.warn(`Could not decode tokenURI for position ${tokenId}, skipping`);
          return;
        }

        const dexData = await getDexScreenerData(uriData.token0Address, uriData.token1Address);

        const volume24h = dexData?.volume?.h24 ?? null;
        const feeTierNum = parseFloat(uriData.feeTier);
        const estimatedDailyFees = volume24h != null && !isNaN(feeTierNum) && feeTierNum > 0 ? volume24h * (feeTierNum / 100) : null;

        positions.push({
          tokenId,
          pairName: uriData.pairName.replace(/\s+/g, " ").trim(),
          token0: { symbol: dexData?.baseToken?.symbol || uriData.token0Symbol, address: uriData.token0Address },
          token1: { symbol: dexData?.quoteToken?.symbol || uriData.token1Symbol, address: uriData.token1Address },
          feeTier: uriData.feeTier,
          poolManager: uriData.poolManager,
          hookAddress: uriData.hookAddress,
          liquidityUSD: dexData?.liquidity?.usd ?? null,
          volume24h,
          priceUsd: dexData?.priceUsd ?? null,
          priceChange24h: dexData?.priceChange?.h24 ?? null,
          fdv: dexData?.fdv ?? null,
          estimatedDailyFees,
          dexScreenerUrl: dexData?.url ?? null,
          buys24h: dexData?.txns?.h24?.buys ?? null,
          sells24h: dexData?.txns?.h24?.sells ?? null,
        });
      } catch (err) {
        console.error(`Failed to fetch position ${tokenId}:`, err);
      }
    })
  );

  positions.sort((a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0));

  const summary = {
    totalLiquidityUSD: positions.reduce((sum, p) => sum + (p.liquidityUSD ?? 0), 0),
    totalVolume24h: positions.reduce((sum, p) => sum + (p.volume24h ?? 0), 0),
    totalEstimatedDailyFees: positions.reduce((sum, p) => sum + (p.estimatedDailyFees ?? 0), 0),
    poolCount: positions.length,
    poolWallet,
  };

  cachedResult = { positions, summary };
  cacheTimestamp = Date.now();

  return cachedResult;
}

export function clearPoolPositionsCache() {
  cachedResult = null;
  cacheTimestamp = 0;
}
