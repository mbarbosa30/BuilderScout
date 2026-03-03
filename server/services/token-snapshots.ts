import { storage } from "../storage";
import { getTokenPairs } from "./dexscreener";
import { log } from "../index";

const SCOUT_TOKEN_ADDRESS = process.env.SCOUT_TOKEN_ADDRESS || "0x8fe435d4f6900bbbe6b48431b91833f69beacba3";
const SNAPSHOT_INTERVAL_MS = 60 * 60 * 1000;

async function captureSnapshots() {
  try {
    const scoutPairs = await getTokenPairs(SCOUT_TOKEN_ADDRESS);
    if (scoutPairs.length > 0) {
      const mainPair = scoutPairs.reduce((best, p) =>
        (p.liquidity?.usd || 0) > (best.liquidity?.usd || 0) ? p : best
      , scoutPairs[0]);

      const totalVolume = scoutPairs.reduce((sum, p) => sum + (p.volume?.h24 || 0), 0);
      const totalLiquidity = scoutPairs.reduce((sum, p) => sum + (p.liquidity?.usd || 0), 0);

      await storage.createTokenSnapshot({
        tokenAddress: SCOUT_TOKEN_ADDRESS.toLowerCase(),
        symbol: "SCOUT",
        priceUsd: mainPair.priceUsd,
        marketCap: mainPair.marketCap,
        volume24h: totalVolume,
        liquidity: totalLiquidity,
        priceChange24h: mainPair.priceChange?.h24 ?? null,
      });
      log(`Captured SCOUT snapshot: $${mainPair.priceUsd}, vol=$${totalVolume.toFixed(0)}`, "snapshots");
    }

    const allWinners = await storage.getWinners();
    const withTokens = allWinners.filter(w => w.tokenAddress);
    for (const winner of withTokens) {
      try {
        const pairs = await getTokenPairs(winner.tokenAddress!);
        const basePair = pairs.find(p => p.chainId === "base") || pairs[0];
        if (basePair) {
          await storage.createTokenSnapshot({
            tokenAddress: winner.tokenAddress!.toLowerCase(),
            symbol: winner.ticker,
            priceUsd: basePair.priceUsd,
            marketCap: basePair.marketCap,
            volume24h: basePair.volume?.h24 ?? null,
            liquidity: basePair.liquidity?.usd ?? null,
            priceChange24h: basePair.priceChange?.h24 ?? null,
          });
        }
      } catch {
      }
    }

    log(`Snapshot cycle complete: SCOUT + ${withTokens.length} portfolio tokens`, "snapshots");
  } catch (err) {
    console.error("Snapshot capture error:", err);
  }
}

export function startSnapshotService() {
  log("Starting token snapshot service (1h interval)", "snapshots");
  captureSnapshots();
  setInterval(captureSnapshots, SNAPSHOT_INTERVAL_MS);
}
