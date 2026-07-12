import { storage } from "../storage";
import { log } from "../index";
import { createHash } from "crypto";
import type { Builder, InsertBuilderSnapshot } from "@shared/schema";
import { buildPopulationArrays } from "./scoring";
import { getUserByUsername } from "./twitter";
import { reEnrichUnknownTokens } from "./bankr";
import { scheduleDriver, runWithTracking, markDisabled } from "./system-health";
import { analyzeBuilderTraction } from "./traction";
import { getBuilderCredentials, isConfigured as isTalentConfigured } from "./talent";
import { runModelCalibration, invalidateCalibrationCache } from "./model-calibration";
import { computeBqiCalibrated, computeBqiBatch, computeRadarBatchCalibrated } from "./calibrated-scoring";

const DEFAULT_INTERVAL_HOURS = 24;
const SNAPSHOT_INTERVAL_MS = (parseInt(process.env.BUILDER_SNAPSHOT_INTERVAL_HOURS || String(DEFAULT_INTERVAL_HOURS)) || DEFAULT_INTERVAL_HOURS) * 60 * 60 * 1000;
const PAGE_SIZE = 500;

const TRACTION_BATCH_SIZE = parseInt(process.env.TRACTION_BATCH_SIZE || "50") || 50;
const TRACTION_DELAY_MS = 4000;
const TRACTION_STALE_DAYS = 7;
const TRACTION_MIN_SCORE = 20;

const SCORE_REFRESH_BATCH_SIZE = parseInt(process.env.SCORE_REFRESH_BATCH_SIZE || "100") || 100;
const SCORE_REFRESH_DELAY_MS = 1500;
const SCORE_REFRESH_STALE_DAYS = 3;

const FARCASTER_BATCH_SIZE = parseInt(process.env.FARCASTER_BATCH_SIZE || "50") || 50;
const FARCASTER_DELAY_MS = 600;
const FARCASTER_STALE_DAYS = 3;

const ONCHAIN_BATCH_SIZE = parseInt(process.env.ONCHAIN_BATCH_SIZE || "20") || 20;
const ONCHAIN_DELAY_MS = 300;
const ONCHAIN_STALE_DAYS = 7;

const PG_INT_MAX = 2147483647;

function getCredNum(builder: Builder, key: string): number | null {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return null;
  const val = creds[key];
  if (val == null) return null;
  const num = typeof val === "number" ? val : parseFloat(String(val));
  if (isNaN(num) || !isFinite(num)) return null;
  const rounded = Math.round(num);
  return Math.min(rounded, PG_INT_MAX);
}

function computeCredentialsHash(builder: Builder): string {
  const data = {
    score: builder.score,
    rankPosition: builder.rankPosition,
    humanCheckmark: builder.humanCheckmark,
    credentials: builder.credentials,
    traction: builder.traction,
  };
  return createHash("sha256").update(JSON.stringify(data)).digest("hex").substring(0, 16);
}

function getTractionLevel(builder: Builder): string | null {
  const traction = builder.traction as Record<string, unknown> | null;
  if (!traction) return null;
  return (traction.tractionLevel as string) || null;
}

export async function captureBuilderSnapshot(builder: Builder, allBuilders?: Builder[]): Promise<boolean> {
  const credentialsHash = computeCredentialsHash(builder);

  const lastSnapshot = await storage.getLatestBuilderSnapshot(builder.id);
  if (lastSnapshot && lastSnapshot.credentialsHash === credentialsHash) {
    return false;
  }

  let bqiData = { bqi: 0, archetype: "Emerging" };
  if (allBuilders && allBuilders.length > 0) {
    const pop = buildPopulationArrays(allBuilders);
    const result = await computeBqiCalibrated(builder, pop);
    bqiData = { bqi: result.bqi, archetype: result.archetype };
  }

  const snapshot: InsertBuilderSnapshot = {
    builderId: builder.id,
    talentId: builder.talentId,
    displayName: builder.displayName,
    score: builder.score,
    rankPosition: builder.rankPosition,
    humanCheckmark: builder.humanCheckmark,
    githubContributions: getCredNum(builder, "githubTotalContributions"),
    githubStars: getCredNum(builder, "githubStars"),
    githubRepos: getCredNum(builder, "githubRepositories"),
    githubCryptoCommits: getCredNum(builder, "githubCryptoRepoCommits"),
    onchainContractTx: getCredNum(builder, "onchainTotalContractTx"),
    onchainContractsDeployed: getCredNum(builder, "onchainMainnetContractsDeployed"),
    onchainActiveContracts: getCredNum(builder, "onchainActiveContracts"),
    farcasterFollowers: getCredNum(builder, "farcasterFollowers"),
    farcasterCasts: getCredNum(builder, "farcasterCasts"),
    twitterFollowers: getCredNum(builder, "twitterFollowers"),
    bqiScore: bqiData.bqi,
    archetype: bqiData.archetype,
    tractionLevel: getTractionLevel(builder),
    credentialsHash,
  };

  await storage.createBuilderSnapshot(snapshot);
  return true;
}

async function getAllBuildersPaginated(): Promise<Builder[]> {
  const allBuilders: Builder[] = [];
  let offset = 0;
  while (true) {
    const batch = await storage.getBuilders({ limit: PAGE_SIZE, offset });
    allBuilders.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }
  return allBuilders;
}

const X_REFRESH_DELAY_MS = 300;

async function refreshXFollowers(allBuilders: Builder[]): Promise<void> {
  if (!process.env.X_BEARER_TOKEN) {
    log("Skipping X follower refresh — X_BEARER_TOKEN not set", "builder-snapshots");
    markDisabled("x-follower-refresh", "X_BEARER_TOKEN missing");
    return;
  }

  const eligible = allBuilders.filter(b => b.builderCode != null && b.twitterHandle != null);
  if (eligible.length === 0) return;
  log(`Refreshing X followers for ${eligible.length} builders with builder codes`, "builder-snapshots");
  let updated = 0;
  let failed = 0;

  for (const builder of eligible) {
    try {
      const result = await getUserByUsername(builder.twitterHandle!);
      if (result != null) {
        const prevCreds = (builder.credentials as Record<string, unknown>) || {};
        const newCreds = { ...prevCreds, twitterFollowers: result.followersCount };
        const updatedBuilder = await storage.updateBuilderCredentials(builder.id, newCreds);
        if (updatedBuilder) {
          builder.credentials = updatedBuilder.credentials;
        }
        updated++;
        log(`X followers updated for ${builder.displayName}: ${result.followersCount}`, "builder-snapshots");
      } else {
        failed++;
        log(`X follower fetch returned null for ${builder.displayName} (@${builder.twitterHandle})`, "builder-snapshots");
      }
    } catch (err: any) {
      // 402 = X account has no API credits — bail immediately instead of
      // hammering the API 31 times and marking the driver unhealthy.
      if (err?.xBillingError) {
        log("X follower refresh disabled — account has no API credits (HTTP 402). Top up credits in the X Developer Portal to re-enable.", "builder-snapshots");
        markDisabled("x-follower-refresh", "X API billing error (HTTP 402) — no credits");
        return;
      }
      failed++;
      log(`X follower fetch failed for ${builder.displayName}: ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
    }

    if (eligible.indexOf(builder) < eligible.length - 1) {
      await new Promise(resolve => setTimeout(resolve, X_REFRESH_DELAY_MS));
    }
  }

  log(`X follower refresh complete: ${updated} updated, ${failed} failed out of ${eligible.length}`, "builder-snapshots");
  // Sub-driver health bookkeeping: refreshXFollowers swallows per-item
  // errors (we don't want one bad handle to abort the cycle), but the
  // health tracker would otherwise show "healthy" even when every call
  // failed. Throw if every eligible call failed so the sub-driver
  // surfaces as degraded/unhealthy in the System Health widget.
  if (updated === 0 && failed > 0) {
    throw new Error(`X follower refresh failed for all ${failed} eligible builders`);
  }
}

async function refreshScoresBatch(allBuilders: Builder[]): Promise<void> {
  if (!isTalentConfigured()) {
    log("Score refresh skipped — TALENT_API_KEY not configured", "builder-snapshots");
    markDisabled("score-refresh", "TALENT_API_KEY missing");
    return;
  }

  const staleCutoff = new Date(Date.now() - SCORE_REFRESH_STALE_DAYS * 24 * 60 * 60 * 1000);

  const eligible = allBuilders.filter(b =>
    b.talentId &&
    !b.talentId.startsWith("manual_") &&
    (!b.updatedAt || new Date(b.updatedAt) < staleCutoff)
  );

  if (eligible.length === 0) {
    log("Score refresh: all builders are fresh (updated within stale window)", "builder-snapshots");
    return;
  }

  eligible.sort((a, b) => {
    const credsA = a.credentials as Record<string, unknown> | null;
    const credsB = b.credentials as Record<string, unknown> | null;
    const emptyA = !credsA || Object.keys(credsA).length === 0;
    const emptyB = !credsB || Object.keys(credsB).length === 0;
    if (emptyA && !emptyB) return -1;
    if (!emptyA && emptyB) return 1;
    const dateA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const dateB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return dateA - dateB;
  });

  const batch = eligible.slice(0, SCORE_REFRESH_BATCH_SIZE);
  log(`Score refresh: running for ${batch.length} builders (${eligible.length} stale, batch=${SCORE_REFRESH_BATCH_SIZE})`, "builder-snapshots");

  let refreshed = 0;
  let failed = 0;

  for (let i = 0; i < batch.length; i++) {
    const builder = batch[i];
    try {
      const creds = await getBuilderCredentials(builder.talentId!);
      await storage.updateBuilderCredentials(builder.id, creds);
      if (creds.builderScore != null) {
        const updatedBuilder = await storage.updateBuilder(builder.id, {
          score: creds.builderScore,
          rankPosition: creds.builderScoreRank ?? undefined,
        });
        if (updatedBuilder) {
          builder.score = updatedBuilder.score;
          builder.rankPosition = updatedBuilder.rankPosition;
          builder.credentials = updatedBuilder.credentials;
          builder.updatedAt = updatedBuilder.updatedAt;
        }
      }
      refreshed++;
      log(`Score refreshed for ${builder.displayName}: score=${creds.builderScore ?? "n/a"}, rank=${creds.builderScoreRank ?? "n/a"}`, "builder-snapshots");
    } catch (err) {
      failed++;
      log(`Score refresh failed for ${builder.displayName} (talentId=${builder.talentId}): ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
    }

    if (i < batch.length - 1) {
      await new Promise(resolve => setTimeout(resolve, SCORE_REFRESH_DELAY_MS));
    }
  }

  log(`Score refresh complete: ${refreshed} refreshed, ${failed} failed out of ${batch.length}`, "builder-snapshots");

  if (refreshed === 0 && failed > 0) {
    throw new Error(`Score refresh failed for all ${failed} builders in batch`);
  }
}

async function refreshTractionBatch(allBuilders: Builder[]): Promise<void> {
  const staleCutoff = new Date(Date.now() - TRACTION_STALE_DAYS * 24 * 60 * 60 * 1000);

  const eligible = allBuilders.filter(b => {
    if (!b.githubHandle) return false;
    if ((b.score ?? 0) < TRACTION_MIN_SCORE) return false;
    const tr = b.traction as Record<string, unknown> | null;
    if (!tr) return true;
    const analyzedAt = tr.analyzedAt ? new Date(tr.analyzedAt as string) : null;
    return !analyzedAt || analyzedAt < staleCutoff;
  });

  if (eligible.length === 0) {
    log("Traction refresh: no eligible builders (all fresh or below score threshold)", "builder-snapshots");
    return;
  }

  eligible.sort((a, b) => {
    const ta = (a.traction as Record<string, unknown> | null);
    const tb = (b.traction as Record<string, unknown> | null);
    if (!ta && tb) return -1;
    if (ta && !tb) return 1;
    if (!ta && !tb) {
      const dateA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const dateB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return dateA - dateB;
    }
    const dateA = ta?.analyzedAt ? new Date(ta.analyzedAt as string).getTime() : 0;
    const dateB = tb?.analyzedAt ? new Date(tb.analyzedAt as string).getTime() : 0;
    return dateA - dateB;
  });

  const batch = eligible.slice(0, TRACTION_BATCH_SIZE);
  log(`Traction refresh: running for ${batch.length} builders (${eligible.length} eligible, batch=${TRACTION_BATCH_SIZE})`, "builder-snapshots");

  let refreshed = 0;
  let failed = 0;

  for (let i = 0; i < batch.length; i++) {
    const builder = batch[i];
    try {
      const result = await analyzeBuilderTraction(builder.githubHandle!, builder.twitterHandle);
      await storage.updateBuilderTraction(builder.id, result);
      builder.traction = result as any;
      refreshed++;
      log(`Traction refreshed for ${builder.displayName} (@${builder.githubHandle}): level=${result.tractionLevel}, stars=${result.totalStars}`, "builder-snapshots");
    } catch (err) {
      failed++;
      log(`Traction refresh failed for ${builder.displayName} (@${builder.githubHandle}): ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
    }

    if (i < batch.length - 1) {
      await new Promise(resolve => setTimeout(resolve, TRACTION_DELAY_MS));
    }
  }

  log(`Traction refresh complete: ${refreshed} refreshed, ${failed} failed out of ${batch.length}`, "builder-snapshots");

  if (refreshed === 0 && failed > 0) {
    throw new Error(`Traction refresh failed for all ${failed} builders in batch`);
  }
}

async function fetchFarcasterUser(username: string): Promise<{ username: string; followerCount: number; castCount: number } | null> {
  const url = `https://api.warpcast.com/v2/user-by-username?username=${encodeURIComponent(username)}`;
  const res = await fetch(url, {
    headers: { "Accept": "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = await res.json() as { result?: { user?: { username?: string; followerCount?: number; profile?: { castCount?: { count?: number } } } } };
  const user = json?.result?.user;
  if (!user) return null;
  return {
    username: user.username ?? username,
    followerCount: user.followerCount ?? 0,
    castCount: user.profile?.castCount?.count ?? 0,
  };
}

async function refreshFarcasterBatch(allBuilders: Builder[]): Promise<void> {
  const staleCutoff = new Date(Date.now() - FARCASTER_STALE_DAYS * 24 * 60 * 60 * 1000);

  const eligible = allBuilders.filter(b => {
    const creds = b.credentials as Record<string, unknown> | null;
    const handle = (creds?.farcasterHandle as string | undefined) || b.twitterHandle;
    if (!handle) return false;
    const enrichedAt = creds?.farcasterEnrichedAt as string | undefined;
    return !enrichedAt || new Date(enrichedAt) < staleCutoff;
  });

  if (eligible.length === 0) {
    log("Farcaster refresh: all builders are fresh", "builder-snapshots");
    return;
  }

  eligible.sort((a, b) => {
    const credsA = a.credentials as Record<string, unknown> | null;
    const credsB = b.credentials as Record<string, unknown> | null;
    const hasA = !!(credsA?.farcasterEnrichedAt);
    const hasB = !!(credsB?.farcasterEnrichedAt);
    if (!hasA && hasB) return -1;
    if (hasA && !hasB) return 1;
    const dateA = credsA?.farcasterEnrichedAt ? new Date(credsA.farcasterEnrichedAt as string).getTime() : 0;
    const dateB = credsB?.farcasterEnrichedAt ? new Date(credsB.farcasterEnrichedAt as string).getTime() : 0;
    return dateA - dateB;
  });

  const batch = eligible.slice(0, FARCASTER_BATCH_SIZE);
  log(`Farcaster refresh: running for ${batch.length} builders (${eligible.length} stale, batch=${FARCASTER_BATCH_SIZE})`, "builder-snapshots");

  let refreshed = 0;
  let failed = 0;
  let notFound = 0;

  for (let i = 0; i < batch.length; i++) {
    const builder = batch[i];
    const creds = builder.credentials as Record<string, unknown> | null;
    const username = (creds?.farcasterHandle as string | undefined) || builder.twitterHandle!;
    try {
      const data = await fetchFarcasterUser(username);
      if (data) {
        const prevFollowers = getCredNum(builder, "farcasterFollowers");
        const prevEnrichedAt = creds?.farcasterEnrichedAt as string | undefined;
        let growthRate: number | undefined;
        if (prevFollowers != null && prevEnrichedAt && data.followerCount >= 0) {
          const daysSinceLast = (Date.now() - new Date(prevEnrichedAt).getTime()) / (1000 * 60 * 60 * 24);
          if (daysSinceLast > 0.5) {
            growthRate = ((data.followerCount - prevFollowers) / Math.max(prevFollowers, 1)) / daysSinceLast * 7;
          }
        }
        const patch: Record<string, unknown> = {
          farcasterHandle: data.username,
          farcasterFollowers: data.followerCount,
          farcasterCasts: data.castCount,
          farcasterEnrichedAt: new Date().toISOString(),
        };
        if (growthRate != null && isFinite(growthRate)) patch.farcasterFollowerGrowthRate = growthRate;
        await storage.patchBuilderCredentials(builder.id, patch as any);
        refreshed++;
        log(`Farcaster refreshed for ${builder.displayName} (@${data.username}): followers=${data.followerCount}`, "builder-snapshots");
      } else {
        notFound++;
        await storage.patchBuilderCredentials(builder.id, { farcasterEnrichedAt: new Date().toISOString() } as any);
      }
    } catch (err) {
      failed++;
      log(`Farcaster refresh failed for ${builder.displayName}: ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
    }

    if (i < batch.length - 1) {
      await new Promise(resolve => setTimeout(resolve, FARCASTER_DELAY_MS));
    }
  }

  log(`Farcaster refresh complete: ${refreshed} refreshed, ${notFound} not found, ${failed} failed out of ${batch.length}`, "builder-snapshots");

  if (refreshed === 0 && notFound === 0 && failed > 0) {
    throw new Error(`Farcaster refresh failed for all ${failed} builders in batch`);
  }
}

async function alchemyRpc(method: string, params: unknown[]): Promise<string> {
  const apiKey = process.env.ALCHEMY_API_KEY!;
  const res = await fetch(`https://base-mainnet.g.alchemy.com/v2/${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Alchemy HTTP ${res.status}`);
  const json = await res.json() as { result?: string; error?: { message: string } };
  if (json.error) throw new Error(`Alchemy RPC error: ${json.error.message}`);
  return json.result ?? "0x0";
}

async function refreshOnchainBatch(allBuilders: Builder[]): Promise<void> {
  if (!process.env.ALCHEMY_API_KEY) {
    markDisabled("onchain-enrichment", "ALCHEMY_API_KEY missing");
    return;
  }

  const staleCutoff = new Date(Date.now() - ONCHAIN_STALE_DAYS * 24 * 60 * 60 * 1000);

  const eligible = allBuilders.filter(b => {
    if (!b.mainWallet) return false;
    const creds = b.credentials as Record<string, unknown> | null;
    const enrichedAt = creds?.directEnrichedAt as string | undefined;
    return !enrichedAt || new Date(enrichedAt) < staleCutoff;
  });

  if (eligible.length === 0) {
    log("Onchain enrichment: all builders are fresh", "builder-snapshots");
    return;
  }

  eligible.sort((a, b) => {
    const credsA = a.credentials as Record<string, unknown> | null;
    const credsB = b.credentials as Record<string, unknown> | null;
    const hasA = !!(credsA?.directEnrichedAt);
    const hasB = !!(credsB?.directEnrichedAt);
    if (!hasA && hasB) return -1;
    if (hasA && !hasB) return 1;
    const dateA = credsA?.directEnrichedAt ? new Date(credsA.directEnrichedAt as string).getTime() : 0;
    const dateB = credsB?.directEnrichedAt ? new Date(credsB.directEnrichedAt as string).getTime() : 0;
    return dateA - dateB;
  });

  const batch = eligible.slice(0, ONCHAIN_BATCH_SIZE);
  log(`Onchain enrichment: running for ${batch.length} builders (${eligible.length} eligible, batch=${ONCHAIN_BATCH_SIZE})`, "builder-snapshots");

  let enriched = 0;
  let failed = 0;

  for (let i = 0; i < batch.length; i++) {
    const builder = batch[i];
    try {
      const [balanceHex, txCountHex] = await Promise.all([
        alchemyRpc("eth_getBalance", [builder.mainWallet, "latest"]),
        alchemyRpc("eth_getTransactionCount", [builder.mainWallet, "latest"]),
      ]);
      const ethBalance = parseInt(balanceHex, 16) / 1e18;
      const txCount = parseInt(txCountHex, 16);
      await storage.patchBuilderCredentials(builder.id, {
        directEthBalance: isFinite(ethBalance) ? ethBalance : 0,
        directTxCount: isFinite(txCount) ? txCount : 0,
        directEnrichedAt: new Date().toISOString(),
      });
      enriched++;
      log(`Onchain enriched for ${builder.displayName}: eth=${ethBalance.toFixed(4)}, txCount=${txCount}`, "builder-snapshots");
    } catch (err) {
      failed++;
      log(`Onchain enrichment failed for ${builder.displayName}: ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
    }

    if (i < batch.length - 1) {
      await new Promise(resolve => setTimeout(resolve, ONCHAIN_DELAY_MS));
    }
  }

  log(`Onchain enrichment complete: ${enriched} enriched, ${failed} failed out of ${batch.length}`, "builder-snapshots");

  if (enriched === 0 && failed > 0) {
    throw new Error(`Onchain enrichment failed for all ${failed} builders in batch`);
  }
}

export async function captureAllBuilderSnapshots(filterIds?: number[]): Promise<{ total: number; captured: number; unchanged: number }> {
  const allBuilders = await getAllBuildersPaginated();

  // Track sub-driver health independently so we can see in the UI when X
  // throttling or Bankr re-enrichment is degraded without the parent
  // builder-snapshots driver being marked unhealthy.
  await runWithTracking("x-follower-refresh", () => refreshXFollowers(allBuilders));
  await runWithTracking("score-refresh", () => refreshScoresBatch(allBuilders));
  await runWithTracking("traction-refresh", () => refreshTractionBatch(allBuilders));
  await runWithTracking("farcaster-enrichment", () => refreshFarcasterBatch(allBuilders));
  await runWithTracking("onchain-enrichment", () => refreshOnchainBatch(allBuilders));
  await runWithTracking("bankr-re-enrich", async () => {
    // reEnrichUnknownTokens returns counts instead of throwing on
    // per-token failures. Convert "tried but enriched 0 of N" into
    // a real failure signal so prolonged Bankr/DexScreener
    // degradation surfaces in the system-health widget.
    const result = await reEnrichUnknownTokens();
    if (result.total > 0 && result.enriched === 0) {
      throw new Error(`bankr-re-enrich: 0 enriched, ${result.failed} failed out of ${result.total}`);
    }
  });

  const buildersToCapture = filterIds
    ? allBuilders.filter(b => filterIds.includes(b.id))
    : allBuilders;
  let captured = 0;
  let unchanged = 0;

  for (const builder of buildersToCapture) {
    try {
      const changed = await captureBuilderSnapshot(builder, allBuilders);
      if (changed) captured++;
      else unchanged++;
    } catch (err) {
      console.error(`[BuilderSnapshots] Error capturing snapshot for builder ${builder.id}:`, err);
    }
  }

  log(`Builder snapshot cycle complete: ${captured} captured, ${unchanged} unchanged out of ${buildersToCapture.length} builders`, "builder-snapshots");

  await runWithTracking("model-calibration", async () => {
    await runModelCalibration();
    invalidateCalibrationCache();
  });

  await runWithTracking("score-computation", () => computeAndPersistAllScores(allBuilders));

  return { total: buildersToCapture.length, captured, unchanged };
}

export async function computeAndPersistAllScores(allBuilders?: Builder[]): Promise<{ total: number; updated: number }> {
  const builders = allBuilders ?? await getAllBuildersPaginated();
  if (builders.length === 0) return { total: 0, updated: 0 };

  const pop = buildPopulationArrays(builders);
  const bqiMap = await computeBqiBatch(builders, pop);

  const allSnapshots = await storage.getAllBuilderSnapshots(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000));
  const radarAssessments = await computeRadarBatchCalibrated(builders, allSnapshots);
  const radarMap = new Map(radarAssessments.map(a => [a.builderId, a.radarScore]));

  let updated = 0;
  for (const builder of builders) {
    const bqi = bqiMap.get(builder.id);
    if (!bqi) continue;
    try {
      await storage.updateBuilderComputedScores(builder.id, {
        bqiScore: bqi.bqi,
        archetype: bqi.archetype,
        computedRadarScore: radarMap.get(builder.id) ?? 0,
      });
      updated++;
    } catch (err) {
      log(`Score persist failed for builder ${builder.id}: ${err instanceof Error ? err.message : String(err)}`, "score-computation");
    }
  }

  log(`Score persistence complete: ${updated}/${builders.length} builders updated`, "score-computation");
  return { total: builders.length, updated };
}

export async function seedComputedScoresIfNeeded(): Promise<void> {
  try {
    const nullCount = await storage.countBuildersWithNullBqiScore();
    if (nullCount < 100) {
      log(`Score seed: ${nullCount} builders have null bqi_score (below threshold, skipping)`, "score-computation");
      return;
    }
    log(`Score seed: ${nullCount} builders need scores — running initial computation`, "score-computation");
    const result = await computeAndPersistAllScores();
    log(`Score seed complete: ${result.updated}/${result.total} scores persisted`, "score-computation");
  } catch (err) {
    log(`Score seed error (non-fatal): ${err instanceof Error ? err.message : String(err)}`, "score-computation");
  }
}

export function startBuilderSnapshotService() {
  log("Starting builder snapshot service (24h interval)", "builder-snapshots");
  if (!process.env.BANKR_API_KEY) {
    markDisabled("bankr-re-enrich", "BANKR_API_KEY missing");
  }
  if (!process.env.ALCHEMY_API_KEY) {
    markDisabled("onchain-enrichment", "ALCHEMY_API_KEY missing");
  }
  scheduleDriver("builder-snapshots", async () => {
    await captureAllBuilderSnapshots();
  }, {
    intervalMs: SNAPSHOT_INTERVAL_MS,
    initialDelayMs: 5000,
    logSource: "builder-snapshots",
  });
}
