import { storage } from "../storage";
import { getTokenPairs } from "./dexscreener";
import { log } from "../logger";
import { db } from "../db";
import { builderProjects } from "@shared/schema";
import { isNotNull } from "drizzle-orm";
import { SCOUT_TOKEN_ADDRESS } from "../config/onchain";
import { scheduleDriver } from "./system-health";

const SNAPSHOT_INTERVAL_MS = 60 * 60 * 1000;

async function captureTokenSnapshot(address: string, symbol: string | null): Promise<boolean> {
  try {
    const pairs = await getTokenPairs(address);
    const basePair = pairs.find(p => p.chainId === "base") || pairs[0];
    if (basePair) {
      await storage.createTokenSnapshot({
        tokenAddress: address.toLowerCase(),
        symbol: symbol || basePair.baseToken?.symbol || null,
        priceUsd: basePair.priceUsd,
        marketCap: basePair.marketCap,
        volume24h: basePair.volume?.h24 ?? null,
        liquidity: basePair.liquidity?.usd ?? null,
        priceChange24h: basePair.priceChange?.h24 ?? null,
      });
      return true;
    }
  } catch {}
  return false;
}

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

    const captured = new Set<string>([SCOUT_TOKEN_ADDRESS.toLowerCase()]);

    const allWinners = await storage.getWinners();
    const withTokens = allWinners.filter(w => w.tokenAddress);
    for (const winner of withTokens) {
      const addr = winner.tokenAddress!.toLowerCase();
      if (captured.has(addr)) continue;
      await captureTokenSnapshot(addr, winner.ticker);
      captured.add(addr);
    }

    const projects = await db.select().from(builderProjects)
      .where(isNotNull(builderProjects.tokenAddress));
    let projectCount = 0;
    for (const project of projects) {
      const addr = project.tokenAddress!.toLowerCase();
      if (captured.has(addr)) continue;
      const ok = await captureTokenSnapshot(addr, project.tokenSymbol);
      if (ok) projectCount++;
      captured.add(addr);
    }

    log(`Snapshot cycle complete: SCOUT + ${withTokens.length} portfolio tokens + ${projectCount} builder project tokens`, "snapshots");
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
