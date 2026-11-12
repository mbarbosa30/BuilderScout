import { storage } from "../storage";
import { getTokenPairs } from "./dexscreener";
import { log } from "../logger";
import { SCOUT_TOKEN_ADDRESS } from "../config/onchain";
import { scheduleDriver } from "./system-health";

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
    log("Snapshot cycle complete: SCOUT only; builder-token price tracking is disabled", "snapshots");
  } catch (err) {
    console.error("Snapshot capture error:", err);
  }
}

export function startSnapshotService() {
  log("Starting token snapshot service (1h interval)", "snapshots");
  scheduleDriver("token-snapshots", async () => {
    await captureSnapshots();
  }, {
    intervalMs: SNAPSHOT_INTERVAL_MS,
    initialDelayMs: 0,
    logSource: "snapshots",
  });
}
