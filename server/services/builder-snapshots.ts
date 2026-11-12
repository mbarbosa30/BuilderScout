import { storage } from "../storage";
import { db, pool, withDatabaseRetry } from "../db";
import { sql } from "drizzle-orm";
import { log } from "../logger";
import { createHash } from "crypto";
import type { Builder, BuilderSnapshot, InsertBuilderSnapshot } from "@shared/schema";
import { isLocalProfileId, githubSignalsAllowed } from "@shared/account-policy";
import { builderMarketStats } from "@shared/schema";
import { credentialNumber } from "@shared/source-features";
import { buildPopulationArrays, deriveTwitterLikeVelocity, deriveTwitterEngagementRate, deriveTwitterTweetsPerWeek, type BqiWeights } from "./scoring";
import { getUserWithEngagement } from "./twitter";
import { scheduleDriver, runWithTracking, markDisabled } from "./system-health";
import { analyzeBuilderTraction } from "./traction";
import { getBuilderCredentials, isConfigured as isTalentConfigured } from "./talent";
import { CURRENT_BQI_MODEL_VERSION } from "@shared/model-version";
import { runModelCalibration, invalidateCalibrationCache, getCalibration } from "./model-calibration";
import { computeBqiCalibrated, computeBqiBatch, computeRadarBatchCalibrated } from "./calibrated-scoring";
import { getTrajectoryModelState, predictTrajectoryForBuilder, runTrajectoryModelUpdate, type TrajectoryForecast } from "./trajectory-potential";

const DEFAULT_INTERVAL_HOURS = 24;
const SNAPSHOT_INTERVAL_MS = (parseInt(process.env.BUILDER_SNAPSHOT_INTERVAL_HOURS || String(DEFAULT_INTERVAL_HOURS)) || DEFAULT_INTERVAL_HOURS) * 60 * 60 * 1000;
const SNAPSHOT_HEARTBEAT_DAYS = 7;
const SNAPSHOT_HEARTBEAT_MS = SNAPSHOT_HEARTBEAT_DAYS * 24 * 60 * 60 * 1000;
const SNAPSHOT_INITIAL_DELAY_MS = Math.min(SNAPSHOT_INTERVAL_MS, 10 * 60 * 1000);
const PRODUCTION_CATCHUP_LOCK_ID = 1_425_711_903;
const CALIBRATION_STALE_MS = 3 * 24 * 60 * 60 * 1000;
const SCORE_PUBLICATION_STALE_MS = 72 * 60 * 60 * 1000;
const PAGE_SIZE = 500;

const TRACTION_BATCH_SIZE = parseInt(process.env.TRACTION_BATCH_SIZE || "50") || 50;
const TRACTION_DELAY_MS = 4000;
const TRACTION_STALE_DAYS = 30;
const TRACTION_MIN_SCORE = 5;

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

/**
 * Consistent smart sort key for all enrichment batches.
 * Lower value = higher priority. Three tiers:
 *   Tier 1 (-Infinity):  No credentials at all — refresh first.
 *   Tier 2 (very low):   Missing the specific enrichment data — high priority.
 *   Tier 3 (timestamp):  Effective staleness = timestamp − score_bonus.
 *                        High-score builders treated as if last updated up to 7d earlier.
 */
function smartSortKey(
  builder: Builder,
  hasEnrichmentData: boolean,
  enrichmentTimestamp: number | null
): number {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds || Object.keys(creds).length === 0) return -Infinity;
  if (!hasEnrichmentData) return -Number.MAX_SAFE_INTEGER / 2;
  const ts = enrichmentTimestamp ?? 0;
  const score = builder.score ?? 0;
  const activeBonus = (score / 100) * 7 * 24 * 60 * 60 * 1000;
  return ts - activeBonus;
}

function getCredNum(builder: Builder, key: string): number | null {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return null;
  const num = credentialNumber(creds, key);
  if (num == null) return null;
  const rounded = Math.round(num);
  return Math.min(rounded, PG_INT_MAX);
}

export function computeCredentialsHash(builder: Builder): string {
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

type SnapshotCaptureContext = {
  lastSnapshot?: BuilderSnapshot | null;
  bqiData?: { bqi: number; archetype: string };
  calibrationRunId?: number | null;
  bqiWeights?: BqiWeights;
  trajectoryForecast?: TrajectoryForecast;
};

export async function captureBuilderSnapshot(
  builder: Builder,
  allBuilders?: Builder[],
  context?: SnapshotCaptureContext,
): Promise<boolean> {
  const credentialsHash = computeCredentialsHash(builder);

  const lastSnapshot = context && Object.prototype.hasOwnProperty.call(context, "lastSnapshot")
    ? context.lastSnapshot ?? undefined
    : await storage.getLatestBuilderSnapshot(builder.id);
  if (lastSnapshot && lastSnapshot.credentialsHash === credentialsHash
    && (context?.calibrationRunId === undefined || lastSnapshot.calibrationRunId === context.calibrationRunId)) {
    const lastSnapshotAt = new Date(lastSnapshot.snapshotAt).getTime();
    const stillInsideHeartbeat = Number.isFinite(lastSnapshotAt)
      && Date.now() - lastSnapshotAt < SNAPSHOT_HEARTBEAT_MS;
    if (stillInsideHeartbeat) return false;
  }

  const calibration = context && Object.prototype.hasOwnProperty.call(context, "calibrationRunId")
    ? null
    : await getCalibration();
  let bqiData = context?.bqiData ?? { bqi: 0, archetype: "Emerging" };
  let hasComputedBqi = context?.bqiData != null;
  if (!context?.bqiData && allBuilders && allBuilders.length > 0) {
    const pop = buildPopulationArrays(allBuilders);
    const result = await computeBqiCalibrated(builder, pop, allBuilders, context?.bqiWeights ?? calibration?.bqiWeights);
    bqiData = { bqi: result.bqi, archetype: result.archetype };
    hasComputedBqi = true;
  }
  const calibrationRunId = context && Object.prototype.hasOwnProperty.call(context, "calibrationRunId")
    ? context.calibrationRunId ?? null
    : calibration?.calibrationId ?? null;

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
    modelVersion: hasComputedBqi ? CURRENT_BQI_MODEL_VERSION : null,
    calibrationRunId: hasComputedBqi ? calibrationRunId : null,
    archetype: bqiData.archetype,
    tractionLevel: getTractionLevel(builder),
    credentialsHash,
  };

  await storage.createBuilderSnapshot(snapshot, context?.trajectoryForecast);

  if (lastSnapshot && lastSnapshot.bqiScore != null && bqiData.bqi - lastSnapshot.bqiScore >= 5) {
    import("./builder-notifications").then(m =>
      m.sendScoreAlert(builder.id, lastSnapshot.bqiScore!, bqiData.bqi)
    ).catch(() => {});
  }

  // Milestone: first time a BQI score is assigned (Scored)
  if ((!lastSnapshot || lastSnapshot.bqiScore == null) && bqiData.bqi > 0) {
    import("./builder-notifications").then(m =>
      m.sendMilestoneAlert(builder.id, `BQI Score assigned: ${bqiData.bqi} (${bqiData.archetype})`, bqiData.bqi)
    ).catch(() => {});
  }

  return true;
}

async function captureBuilderSnapshotBatch(
  builders: Builder[],
  allBuilders: Builder[],
): Promise<{ captured: number; unchanged: number }> {
  const population = buildPopulationArrays(allBuilders);
  const calibration = await getCalibration();
  const [bqiMap, existingSnapshots] = await Promise.all([
    computeBqiBatch(builders, population, allBuilders, calibration.bqiWeights),
    storage.getAllBuilderSnapshots(),
  ]);
  const trajectoryState = await getTrajectoryModelState();

  const latestByBuilder = new Map<number, BuilderSnapshot>();
  for (const snapshot of existingSnapshots) {
    const current = latestByBuilder.get(snapshot.builderId);
    if (!current || new Date(snapshot.snapshotAt).getTime() > new Date(current.snapshotAt).getTime()) {
      latestByBuilder.set(snapshot.builderId, snapshot);
    }
  }

  let captured = 0;
  let unchanged = 0;
  for (let i = 0; i < builders.length; i++) {
    const builder = builders[i];
    try {
      const computed = bqiMap.get(builder.id);
      const credentials = builder.credentials as Record<string, unknown> | null;
      const trajectoryForecast = await predictTrajectoryForBuilder(trajectoryState.activeModel, {
        "obs.github_contributions": credentialNumber(credentials, "githubTotalContributions"),
        "obs.github_stars": credentialNumber(credentials, "githubStars"),
        "obs.github_repositories": credentialNumber(credentials, "githubRepositories"),
        "obs.farcaster_followers": credentialNumber(credentials, "farcasterFollowers"),
        "obs.onchain_contract_transactions": credentialNumber(credentials, "onchainTotalContractTx"),
        "obs.onchain_contracts_deployed": credentialNumber(credentials, "onchainMainnetContractsDeployed"),
      });
      const changed = await captureBuilderSnapshot(builder, undefined, {
        lastSnapshot: latestByBuilder.get(builder.id) ?? null,
        bqiData: computed ? { bqi: computed.bqi, archetype: computed.archetype } : undefined,
        calibrationRunId: calibration.calibrationId,
        bqiWeights: calibration.bqiWeights,
        trajectoryForecast,
      });
      if (changed) captured++;
      else unchanged++;
    } catch (err) {
      console.error(`[BuilderSnapshots] Error capturing snapshot for builder ${builder.id}:`, err);
    }

    if ((i + 1) % 250 === 0 || i + 1 === builders.length) {
      log(`Builder heartbeat progress: ${i + 1}/${builders.length}`, "builder-snapshots");
    }
  }

  return { captured, unchanged };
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

type XRefreshSummary = { updated: number; failed: number; eligible: number };

async function refreshXFollowers(allBuilders: Builder[]): Promise<XRefreshSummary> {
  if (!process.env.X_BEARER_TOKEN) {
    log("Skipping X follower refresh — X_BEARER_TOKEN not set", "builder-snapshots");
    markDisabled("x-follower-refresh", "X_BEARER_TOKEN missing");
    return { updated: 0, failed: 0, eligible: 0 };
  }

  // Fetch builders who either:
  // (a) have NO X follower data yet, or
  // (b) have twitterFollowers from the legacy code path but are missing the computed engagement
  //     metrics (twitterLikeVelocity / twitterEngagementRate) that only getUserWithEngagement provides.
  // Legacy builders stored twitterAvgLikes/twitterAvgImpressions — scoring.ts now derives from
  // those fields, but real computed values are more accurate. Drip-feed them over time.
  const X_BATCH_CAP = 100;
  const noData = allBuilders.filter(b => {
    if (!b.twitterHandle) return false;
    const creds = b.credentials as Record<string, unknown> | null;
    // No data at all — highest priority
    if (!creds?.twitterFollowers) return true;
    // Has legacy data but missing computed engagement metrics — schedule for re-enrichment
    if (creds?.twitterLikeVelocity == null && creds?.twitterEngagementRate == null) return true;
    return false;
  });
  // Priority: SCOUT locked first, then walletVerified, then by score desc
  const lockedIds = new Set((await db.select({ builderId: builderMarketStats.builderId }).from(builderMarketStats).where(sql`total_scout_locked > 0`)).map(r => r.builderId));
  const eligible = noData.sort((a, b) => {
    const aLocked = lockedIds.has(a.id) ? 2 : a.walletVerified ? 1 : 0;
    const bLocked = lockedIds.has(b.id) ? 2 : b.walletVerified ? 1 : 0;
    if (bLocked !== aLocked) return bLocked - aLocked;
    return (b.score ?? 0) - (a.score ?? 0);
  }).slice(0, X_BATCH_CAP);
  if (eligible.length === 0) {
    log("X follower refresh: all builders already have X data — nothing to fetch", "builder-snapshots");
    return { updated: 0, failed: 0, eligible: 0 };
  }
  log(`X follower refresh: fetching ${eligible.length} builders with no X data yet (${noData.length} total missing, cap=${X_BATCH_CAP})`, "builder-snapshots");
  let updated = 0;
  let failed = 0;

  for (const builder of eligible) {
    try {
      const result = await getUserWithEngagement(builder.twitterHandle!);
      if (result != null) {
        const newCreds = {
          twitterFollowers: result.followersCount,
          twitterFollowing: result.followingCount,
          twitterTweetCount: result.tweetCount,
          twitterLikeVelocity: result.likeVelocity,
          twitterEngagementRate: result.engagementRate,
          twitterTweetsPerWeek: result.tweetsPerWeek,
          twitterMomentum: result.momentum,
          twitterRecentTweetCount: result.recentTweetCount,
          twitterLastTweetAt: result.lastTweetAt,
          twitterFollowersUpdatedAt: new Date().toISOString(),
          twitterUpdatedAt: new Date().toISOString(),
        };
        const updatedBuilder = await storage.updateBuilderCredentials(builder.id, newCreds);
        if (updatedBuilder) {
          builder.credentials = updatedBuilder.credentials;
        }
        updated++;
        log(`X updated for ${builder.displayName}: ${result.followersCount} followers, ${result.likeVelocity.toFixed(1)} likes/day, momentum ${result.momentum.toFixed(2)}x`, "builder-snapshots");
      } else {
        failed++;
        log(`X fetch returned null for ${builder.displayName} (@${builder.twitterHandle})`, "builder-snapshots");
      }
    } catch (err: any) {
      // 402 = X account has no API credits — bail immediately.
      if (err?.xBillingError) {
        log("X follower refresh disabled — account has no API credits (HTTP 402). Top up credits in the X Developer Portal to re-enable.", "builder-snapshots");
        markDisabled("x-follower-refresh", "X API billing error (HTTP 402) — no credits");
        return { updated, failed, eligible: eligible.length };
      }
      // 429 = rate limited — stop hitting the API for this cycle, try again next run.
      const code = err?.code ?? err?.status ?? err?.response?.status;
      if (err?.xRateLimited || code === 429) {
        log(`X follower refresh rate limited (429) after ${updated} updated — stopping cycle, will resume next run`, "builder-snapshots");
        break;
      }
      failed++;
      log(`X fetch failed for ${builder.displayName}: ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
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
  return { updated, failed, eligible: eligible.length };
}

export async function runXFollowerRefresh(): Promise<XRefreshSummary> {
  const allBuilders = await getAllBuildersPaginated();
  return refreshXFollowers(allBuilders);
}

async function refreshScoresBatch(allBuilders: Builder[], force = false): Promise<void> {
  if (!isTalentConfigured()) {
    log("Score refresh skipped — TALENT_API_KEY not configured", "builder-snapshots");
    markDisabled("score-refresh", "TALENT_API_KEY missing");
    return;
  }

  const staleCutoff = force ? new Date(0) : new Date(Date.now() - SCORE_REFRESH_STALE_DAYS * 24 * 60 * 60 * 1000);

  const eligible = allBuilders.filter(b =>
    b.talentId &&
    !isLocalProfileId(b.talentId) &&
    (!b.updatedAt || new Date(b.updatedAt) < staleCutoff)
  );

  if (eligible.length === 0) {
    log("Score refresh: all builders are fresh (updated within stale window)", "builder-snapshots");
    return;
  }

  eligible.sort((a, b) => {
    const keyA = smartSortKey(a, true, a.updatedAt ? new Date(a.updatedAt).getTime() : null);
    const keyB = smartSortKey(b, true, b.updatedAt ? new Date(b.updatedAt).getTime() : null);
    return keyA - keyB;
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

async function refreshTractionBatch(allBuilders: Builder[], force = false): Promise<void> {
  const staleCutoff = force ? new Date(0) : new Date(Date.now() - TRACTION_STALE_DAYS * 24 * 60 * 60 * 1000);

  const eligible = allBuilders.filter(b => {
    if (!githubSignalsAllowed(b)) return false;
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

  // Same priority tiers as force refresh: SCOUT locked first (by amount), signed-up second, top 50 rest.
  const allMarketStatsDailyTraction = await db.select({ builderId: builderMarketStats.builderId, totalScoutLocked: builderMarketStats.totalScoutLocked }).from(builderMarketStats);
  const lockedAmountMapDailyTraction = new Map(allMarketStatsDailyTraction.map(s => [s.builderId, s.totalScoutLocked ?? 0]));
  const tier1 = eligible.filter(b => (lockedAmountMapDailyTraction.get(b.id) ?? 0) > 0).sort((a, b) => (lockedAmountMapDailyTraction.get(b.id) ?? 0) - (lockedAmountMapDailyTraction.get(a.id) ?? 0));
  const tier1Ids = new Set(tier1.map(b => b.id));
  const tier2 = eligible.filter(b => !tier1Ids.has(b.id) && b.walletVerified).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const tier2Ids = new Set([...tier1Ids, ...tier2.map(b => b.id)]);
  const tier3 = eligible.filter(b => !tier2Ids.has(b.id)).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const prioritized = [...tier1, ...tier2, ...tier3];

  const batch = prioritized.slice(0, TRACTION_BATCH_SIZE);
  log(`Traction refresh: running for ${batch.length} builders (${eligible.length} eligible, batch=${TRACTION_BATCH_SIZE}, tier1=${tier1.length} tier2=${tier2.length} tier3=${tier3.length})`, "builder-snapshots");

  let refreshed = 0;
  let failed = 0;

  // Fetch winners once for serial-launcher detection across all builders in the batch
  const allWinners = await storage.getWinners().catch(() => [] as Awaited<ReturnType<typeof storage.getWinners>>);

  for (let i = 0; i < batch.length; i++) {
    const builder = batch[i];
    try {
      const prevAnalyzedAt = (builder.traction as any)?.analyzedAt ? new Date((builder.traction as any).analyzedAt) : undefined;
      const prevSocialBuzz = (builder.traction as any)?.socialBuzz ?? null;
      // Daily auto batch: GitHub only — X is never called automatically to prevent runaway spend.
      const result = await analyzeBuilderTraction(builder.githubHandle!, builder.twitterHandle, { sinceDate: prevAnalyzedAt, skipSocialBuzz: true });
      // updateBuilderTraction does a full replace — preserve existing X data so a skipped X call doesn't null it out.
      const resultToSave = (result.socialBuzz === null && prevSocialBuzz) ? { ...result, socialBuzz: prevSocialBuzz } : result;
      await storage.updateBuilderTraction(builder.id, resultToSave, builder.githubHandle!);
      builder.traction = resultToSave as any;

      // Persist domain credentials derived from traction analysis
      if (result.domainCredentials) {
        try {
          let matchedWinners: typeof allWinners = [];
          if (builder.builderCode) {
            matchedWinners = allWinners.filter(w => w.builderCode === builder.builderCode);
          } else if (builder.twitterHandle) {
            const handle = builder.twitterHandle.replace(/^@/, "").toLowerCase();
            matchedWinners = allWinners.filter(w => w.author.replace(/^@/, "").toLowerCase() === handle);
          }
          // Count distinct tokens (by tokenAddress, falling back to ticker)
          const distinctTokens = new Set(matchedWinners.map(w => w.tokenAddress ?? w.ticker));
          const serialLauncherCount = distinctTokens.size;
          const rawDomainTag = (result.domainCredentials as Record<string, unknown>).githubDomainTag as string | null ?? null;
          const finalDomainTag = rawDomainTag ?? (serialLauncherCount >= 2 ? "Serial Launcher" : null);
          // Write-through: materialize derived twitter keys from legacy raw fields (no extra API call).
          // Builders with twitterAvgLikes but no twitterLikeVelocity get the computed proxy
          // written to credentials so future reads via getCredNumZero work correctly.
          const derivedTwitterPatch: Record<string, unknown> = {};
          const creds = builder.credentials as Record<string, unknown> | null;
          if (creds?.twitterLikeVelocity == null) {
            const v = deriveTwitterLikeVelocity(builder); if (v > 0) derivedTwitterPatch.twitterLikeVelocity = v;
          }
          if (creds?.twitterEngagementRate == null) {
            const v = deriveTwitterEngagementRate(builder); if (v > 0) derivedTwitterPatch.twitterEngagementRate = v;
          }
          if (creds?.twitterTweetsPerWeek == null) {
            const v = deriveTwitterTweetsPerWeek(builder); if (v > 0) derivedTwitterPatch.twitterTweetsPerWeek = v;
          }
          await storage.patchBuilderCredentials(builder.id, {
            ...result.domainCredentials,
            ...derivedTwitterPatch,
            githubDomainTag: finalDomainTag,
            serialLauncherCount,
          } as any, builder.githubHandle!);
        } catch (credErr) {
          log(`Domain credential patch failed for ${builder.displayName}: ${credErr instanceof Error ? credErr.message : String(credErr)}`, "builder-snapshots");
        }
      }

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

async function refreshFarcasterBatch(allBuilders: Builder[], force = false): Promise<void> {
  const staleCutoff = force ? new Date(0) : new Date(Date.now() - FARCASTER_STALE_DAYS * 24 * 60 * 60 * 1000);

  const eligible = allBuilders.filter(b => {
    const creds = b.credentials as Record<string, unknown> | null;
    const handle = creds?.farcasterHandle as string | undefined;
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
    const tsA = credsA?.farcasterEnrichedAt ? new Date(credsA.farcasterEnrichedAt as string).getTime() : null;
    const tsB = credsB?.farcasterEnrichedAt ? new Date(credsB.farcasterEnrichedAt as string).getTime() : null;
    const keyA = smartSortKey(a, !!credsA?.farcasterEnrichedAt, tsA);
    const keyB = smartSortKey(b, !!credsB?.farcasterEnrichedAt, tsB);
    return keyA - keyB;
  });

  const batch = eligible.slice(0, FARCASTER_BATCH_SIZE);
  log(`Farcaster refresh: running for ${batch.length} builders (${eligible.length} stale, batch=${FARCASTER_BATCH_SIZE})`, "builder-snapshots");

  let refreshed = 0;
  let failed = 0;
  let notFound = 0;

  for (let i = 0; i < batch.length; i++) {
    const builder = batch[i];
    const creds = builder.credentials as Record<string, unknown> | null;
    const username = creds?.farcasterHandle as string;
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
        const engagementRate = data.followerCount > 0 ? data.castCount / data.followerCount : 0;
        const patch: Record<string, unknown> = {
          farcasterHandle: data.username,
          farcasterFollowers: data.followerCount,
          farcasterCasts: data.castCount,
          farcasterEngagementRate: isFinite(engagementRate) ? engagementRate : 0,
          farcasterEnrichedAt: new Date().toISOString(),
        };
        if (growthRate != null && isFinite(growthRate)) patch.farcasterFollowerGrowthRate = growthRate;
        await storage.patchBuilderCredentials(builder.id, patch as any);
        refreshed++;
        log(`Farcaster refreshed for ${builder.displayName} (@${data.username}): followers=${data.followerCount}`, "builder-snapshots");
      } else {
        notFound++;
        // A failed lookup must not advance the successful-enrichment clock.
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

async function alchemyPost(method: string, params: unknown[]): Promise<unknown> {
  const apiKey = process.env.ALCHEMY_API_KEY!;
  const res = await fetch(`https://base-mainnet.g.alchemy.com/v2/${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Alchemy HTTP ${res.status}`);
  const json = await res.json() as { result?: unknown; error?: { message: string } };
  if (json.error) throw new Error(`Alchemy RPC error: ${(json.error as { message: string }).message}`);
  return json.result ?? null;
}

async function alchemyRpc(method: string, params: unknown[]): Promise<string> {
  return ((await alchemyPost(method, params)) as string) ?? "0x0";
}

function ethBalanceBucket(eth: number): string {
  if (eth < 0.01) return "dust";
  if (eth < 0.1) return "low";
  if (eth < 1) return "medium";
  return "high";
}

async function refreshOnchainBatch(allBuilders: Builder[], force = false): Promise<void> {
  if (!process.env.ALCHEMY_API_KEY) {
    markDisabled("onchain-enrichment", "ALCHEMY_API_KEY missing");
    return;
  }

  const staleCutoff = force ? new Date(0) : new Date(Date.now() - ONCHAIN_STALE_DAYS * 24 * 60 * 60 * 1000);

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
    const tsA = credsA?.directEnrichedAt ? new Date(credsA.directEnrichedAt as string).getTime() : null;
    const tsB = credsB?.directEnrichedAt ? new Date(credsB.directEnrichedAt as string).getTime() : null;
    const keyA = smartSortKey(a, !!credsA?.directEnrichedAt, tsA);
    const keyB = smartSortKey(b, !!credsB?.directEnrichedAt, tsB);
    return keyA - keyB;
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
      const ethBalance = parseInt(balanceHex as string, 16) / 1e18;
      const txCount = parseInt(txCountHex as string, 16);

      let firstTxDate: string | undefined;
      try {
        type TransferResult = { transfers?: Array<{ metadata?: { blockTimestamp?: string } }> };
        const transfersResult = await alchemyPost("alchemy_getAssetTransfers", [{
          fromBlock: "0x0",
          toBlock: "latest",
          fromAddress: builder.mainWallet,
          maxCount: "0x1",
          order: "asc",
          withMetadata: true,
          category: ["external"],
        }]) as TransferResult | null;
        const ts = transfersResult?.transfers?.[0]?.metadata?.blockTimestamp;
        if (ts) firstTxDate = ts;
      } catch {
        // first tx date is best-effort; silently skip
      }

      const safeEth = isFinite(ethBalance) ? ethBalance : 0;
      const safeTx = isFinite(txCount) ? txCount : 0;
      const patch: Record<string, unknown> = {
        directEthBalance: safeEth,
        directEthBalanceBucket: ethBalanceBucket(safeEth),
        directTxCount: safeTx,
        directEnrichedAt: new Date().toISOString(),
      };
      if (firstTxDate) patch.directFirstTxDate = firstTxDate;
      await storage.patchBuilderCredentials(builder.id, patch as any);
      enriched++;
      log(`Onchain enriched for ${builder.displayName}: eth=${safeEth.toFixed(4)} (${ethBalanceBucket(safeEth)}), txCount=${safeTx}${firstTxDate ? `, firstTx=${firstTxDate}` : ""}`, "builder-snapshots");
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

/**
 * Lightweight incremental domain scoring for builders who have a GitHub handle
 * but no githubDomainScore yet. Only calls GitHub (no X API), caps at 15/day,
 * and only patches domain credentials — does NOT update builder.traction.
 *
 * This covers the 87% of builders that traction refresh (score >= 20 gate) skips.
 */
export async function enrichMissingDomainScores(allBuilders: Builder[]): Promise<void> {
  const DOMAIN_ENRICH_BATCH = parseInt(process.env.DOMAIN_ENRICH_BATCH || "15") || 15;
  const DOMAIN_ENRICH_DELAY_MS = 3000;

  const missing = allBuilders.filter(b => {
    if (!githubSignalsAllowed(b)) return false;
    const creds = b.credentials as Record<string, unknown> | null;
    if (creds?.githubDomainScore != null) return false; // already enriched
    return true;
  });

  if (missing.length === 0) {
    log("Domain enrichment: all github builders already have domain scores", "builder-snapshots");
    return;
  }

  // Priority: walletVerified first, then score desc, then all others
  const prioritized = missing.sort((a, b) => {
    if (a.walletVerified && !b.walletVerified) return -1;
    if (!a.walletVerified && b.walletVerified) return 1;
    return (b.score ?? 0) - (a.score ?? 0);
  }).slice(0, DOMAIN_ENRICH_BATCH);

  log(`Domain enrichment: enriching ${prioritized.length} builders missing domain scores (${missing.length} total missing, cap=${DOMAIN_ENRICH_BATCH})`, "builder-snapshots");

  let enriched = 0;
  let failed = 0;

  for (let i = 0; i < prioritized.length; i++) {
    const builder = prioritized[i];
    try {
      const result = await analyzeBuilderTraction(builder.githubHandle!, null, { skipSocialBuzz: true });
      if (result.domainCredentials) {
        await storage.patchBuilderCredentials(builder.id, result.domainCredentials as Record<string, unknown>, builder.githubHandle!);
        enriched++;
      }
    } catch (err) {
      failed++;
      log(`Domain enrichment failed for ${builder.displayName ?? builder.githubHandle}: ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
    }
    if (i < prioritized.length - 1) {
      await new Promise(resolve => setTimeout(resolve, DOMAIN_ENRICH_DELAY_MS));
    }
  }

  log(`Domain enrichment complete: ${enriched} enriched, ${failed} failed out of ${prioritized.length}`, "builder-snapshots");
  if (enriched === 0 && failed > 0) {
    throw new Error(`Domain enrichment failed for all ${failed} builders in batch`);
  }
}

export async function captureAllBuilderSnapshots(filterIds?: number[]): Promise<{ total: number; captured: number; unchanged: number }> {
  const allBuilders = await getAllBuildersPaginated();
  const buildersToCapture = filterIds
    ? allBuilders.filter(b => filterIds.includes(b.id))
    : allBuilders;

  // The immutable full-roster heartbeat is the primary job. Capture it before
  // slower network enrichments so autoscale restarts cannot leave the corpus
  // with only a small prefix of the roster represented.
  const { captured, unchanged } = await captureBuilderSnapshotBatch(buildersToCapture, allBuilders);
  log(`Builder snapshot cycle complete: ${captured} captured, ${unchanged} unchanged out of ${buildersToCapture.length} builders`, "builder-snapshots");

  // Track data-source refresh health independently from the parent snapshot
  // driver.
  const { runSourceRefreshPass } = await import("./source-refresh");
  await runWithTracking("source-refresh", () => runSourceRefreshPass());
  // The evidence ledger does not replace the existing display/activity analysis.
  await runWithTracking("traction-refresh", () => refreshTractionBatch(allBuilders));
  await runWithTracking("domain-enrichment", () => enrichMissingDomainScores(allBuilders));
  await runWithTracking("model-calibration", async () => {
    await runModelCalibration();
    invalidateCalibrationCache();
  });

  return { total: buildersToCapture.length, captured, unchanged };
}

export async function runProductionDataPipelineCatchup(): Promise<{
  skipped: boolean;
  reason?: string;
  snapshotAgeHours?: number;
  calibrationAgeHours?: number;
  coveredBuilders?: number;
  totalBuilders?: number;
  staleScoreBuilders?: number;
  capture?: { total: number; captured: number; unchanged: number };
  bootstrap?: { scores: number; traction: number; farcaster: number; onchain: number; calibrated: boolean };
  scoreRefresh?: { calibrationId: number | null; refreshedAt: string; marketScoresUpdated?: number; marketRefreshError?: string };
}> {
  if (process.env.NODE_ENV !== "production") {
    return { skipped: true, reason: "not_production" };
  }

  const lockClient = await pool.connect();
  let lockAcquired = false;
  try {
    const lockResult = await lockClient.query<{ acquired: boolean }>(
      "SELECT pg_try_advisory_lock($1) AS acquired",
      [PRODUCTION_CATCHUP_LOCK_ID],
    );
    lockAcquired = lockResult.rows[0]?.acquired === true;
    if (!lockAcquired) {
      log("Production data catch-up skipped: another instance holds the pipeline lock", "builder-snapshots");
      return { skipped: true, reason: "already_running" };
    }

    const [snapshotStats, latestCalibration, coverageResult, scoreFreshnessResult] = await Promise.all([
      withDatabaseRetry(() => storage.getBuilderSnapshotStats(), { label: "snapshot freshness check" }),
      withDatabaseRetry(() => storage.getLatestCalibration(), { label: "calibration freshness check" }),
      withDatabaseRetry(() => db.execute(sql`
        SELECT
          (SELECT COUNT(*)::integer FROM builders) AS total_builders,
          COUNT(DISTINCT builder_id) FILTER (
            WHERE snapshot_at >= NOW() - (${SNAPSHOT_HEARTBEAT_DAYS} * INTERVAL '1 day')
          )::integer AS covered_builders
        FROM builder_snapshots
      `), { label: "roster snapshot coverage check" }),
      withDatabaseRetry(() => db.execute(sql`
        SELECT COUNT(*) FILTER (
          WHERE b.scored_at IS NULL
            OR b.scored_at < NOW() - (${SCORE_PUBLICATION_STALE_MS} * INTERVAL '1 millisecond')
            OR b.score_calibration_id IS DISTINCT FROM (SELECT MAX(id) FROM model_calibration)
        )::integer AS stale_score_builders
        FROM builders b
      `), { label: "score freshness check" }),
    ]);
    const coverage = (coverageResult as unknown as {
      rows?: Array<{ total_builders?: number | string; covered_builders?: number | string }>;
    }).rows?.[0];
    const totalBuilders = Number(coverage?.total_builders ?? 0);
    const coveredBuilders = Number(coverage?.covered_builders ?? 0);
    const scoreFreshness = (scoreFreshnessResult as unknown as {
      rows?: Array<{ stale_score_builders?: number | string }>;
    }).rows?.[0];
    const staleScoreBuilders = Number(scoreFreshness?.stale_score_builders ?? totalBuilders);
    const now = Date.now();
    const latestSnapshotAt = snapshotStats.latestSnapshot
      ? new Date(snapshotStats.latestSnapshot).getTime()
      : Number.NaN;
    const latestCalibrationAt = latestCalibration?.runAt
      ? new Date(latestCalibration.runAt).getTime()
      : Number.NaN;
    const snapshotAgeMs = Number.isFinite(latestSnapshotAt) ? now - latestSnapshotAt : Infinity;
    const calibrationAgeMs = Number.isFinite(latestCalibrationAt) ? now - latestCalibrationAt : Infinity;
    const snapshotAgeHours = Number.isFinite(snapshotAgeMs) ? Math.round(snapshotAgeMs / (60 * 60 * 1000)) : undefined;
    const calibrationAgeHours = Number.isFinite(calibrationAgeMs) ? Math.round(calibrationAgeMs / (60 * 60 * 1000)) : undefined;
    const snapshotsStale = totalBuilders === 0
      || coveredBuilders < totalBuilders
      || snapshotAgeMs >= SNAPSHOT_HEARTBEAT_MS;
    const calibrationStale = calibrationAgeMs >= CALIBRATION_STALE_MS;
    const scoresStale = staleScoreBuilders > 0;

    if (!snapshotsStale && !calibrationStale && !scoresStale) {
      log(
        `Production data catch-up skipped: ${coveredBuilders}/${totalBuilders} builders covered in ${SNAPSHOT_HEARTBEAT_DAYS}d, snapshots ${snapshotAgeHours}h old, calibration ${calibrationAgeHours}h old, scores current`,
        "builder-snapshots",
      );
      return {
        skipped: true,
        reason: "fresh",
        snapshotAgeHours,
        calibrationAgeHours,
        coveredBuilders,
        totalBuilders,
        staleScoreBuilders,
      };
    }

    let capture: { total: number; captured: number; unchanged: number } | undefined;
    if (snapshotsStale) {
      log(
        `Production data catch-up: ${coveredBuilders}/${totalBuilders} builders covered in ${SNAPSHOT_HEARTBEAT_DAYS}d; starting ingestion, normalization, and full-roster capture`,
        "builder-snapshots",
      );
      capture = await captureAllBuilderSnapshots();
    }

    let bootstrap: { scores: number; traction: number; farcaster: number; onchain: number; calibrated: boolean } | undefined;
    let scoreRefresh: {
      calibrationId: number | null;
      refreshedAt: string;
      marketScoresUpdated?: number;
      marketRefreshError?: string;
    } | undefined;
    if (!snapshotsStale && calibrationStale) {
      log("Production data catch-up: calibration is stale; recalibrating and publishing BQI/Radar", "builder-snapshots");
      bootstrap = await runBootstrapCycle();
    } else if (!snapshotsStale && scoresStale) {
      log(`Production data catch-up: checking publication gaps among ${staleScoreBuilders} stale or unscored builders`, "builder-snapshots");
      const { resumeScorePublication } = await import("./score-publication");
      const publication = await resumeScorePublication(latestCalibration?.id);
      if (publication.busy) {
        throw new Error("Score publication is already running; recovery will retry");
      }
      let marketScoresUpdated = 0;
      if (publication.updated > 0) {
        const { refreshAllNormalizedScores } = await import("./talent-market");
        marketScoresUpdated = await refreshAllNormalizedScores({ rerunIfBusy: true });
      }
      scoreRefresh = {
        calibrationId: latestCalibration?.id ?? null,
        refreshedAt: new Date().toISOString(),
        marketScoresUpdated,
      };
    }
    log("Production data catch-up: complete", "builder-snapshots");

    return {
      skipped: false,
      snapshotAgeHours,
      calibrationAgeHours,
      coveredBuilders,
      totalBuilders,
      staleScoreBuilders,
      capture,
      bootstrap,
      scoreRefresh,
    };
  } finally {
    if (lockAcquired) {
      await lockClient.query("SELECT pg_advisory_unlock($1)", [PRODUCTION_CATCHUP_LOCK_ID]).catch(err => {
        log(`Production data catch-up lock release warning: ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
      });
    }
    lockClient.release();
  }
}

let forceTractionRefreshAborted = false;
export function abortForceTractionRefresh() { forceTractionRefreshAborted = true; }

export async function runForceTractionRefresh(): Promise<{ refreshed: number; failed: number; eligible: number; skipped: number }> {
  forceTractionRefreshAborted = false;
  const allBuilders = await getAllBuildersPaginated();

  // Fetch market stats to know who has SCOUT locked
  const allMarketStats = await db.select({ builderId: builderMarketStats.builderId, totalScoutLocked: builderMarketStats.totalScoutLocked }).from(builderMarketStats);
  const lockedBuilderIds = new Set(allMarketStats.filter(s => (s.totalScoutLocked ?? 0) > 0).map(s => s.builderId));

  // Base eligibility: must have a GitHub handle.
  // The tier system caps tier 3 at 50 — score filtering is handled there, not here.
  // Tier 1 (SCOUT locked) and tier 2 (signed-up) should never be excluded by score.
  const baseEligible = allBuilders.filter(githubSignalsAllowed);

  // Incremental: skip builders analyzed within the staleness window.
  // For stale builders, sinceDate is passed so only NEW commits/activity are fetched — not a full re-fetch.
  const staleCutoff = new Date(Date.now() - TRACTION_STALE_DAYS * 24 * 60 * 60 * 1000);
  const eligible = baseEligible.filter(b => {
    const tr = b.traction as Record<string, unknown> | null;
    if (!tr) return true; // never analyzed — full fetch needed
    const analyzedAt = tr.analyzedAt ? new Date(tr.analyzedAt as string) : null;
    return !analyzedAt || analyzedAt < staleCutoff; // stale → incremental update, fresh → skip
  });
  const skipped = baseEligible.length - eligible.length;

  // Priority order (within each tier, highest score first):
  //   Tier 1: builders with SCOUT locked in conviction market (most committed community)
  //   Tier 2: signed-up builders (walletVerified = true)
  //   Tier 3: top 50 by score (everyone else — cap at 50)
  const lockedAmountMap = new Map(allMarketStats.filter(s => (s.totalScoutLocked ?? 0) > 0).map(s => [s.builderId, s.totalScoutLocked ?? 0]));
  // Tier 1: sort by SCOUT locked descending — most committed community first
  const tier1 = eligible.filter(b => lockedBuilderIds.has(b.id)).sort((a, b) => (lockedAmountMap.get(b.id) ?? 0) - (lockedAmountMap.get(a.id) ?? 0));
  const tier1Ids = new Set(tier1.map(b => b.id));
  const tier2 = eligible.filter(b => !tier1Ids.has(b.id) && b.walletVerified).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const tier2Ids = new Set([...tier1Ids, ...tier2.map(b => b.id)]);
  const tier3 = eligible.filter(b => !tier2Ids.has(b.id)).sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 50);
  const prioritized = [...tier1, ...tier2, ...tier3];

  log(
    `Force traction refresh: processing ${prioritized.length} builders — tier1(SCOUT locked)=${tier1.length} tier2(signed-up)=${tier2.length} tier3(top50 rest)=${tier3.length} | ${skipped} of ${baseEligible.length} skipped (fresh)`,
    "builder-snapshots"
  );

  const allWinners = await storage.getWinners().catch(() => [] as Awaited<ReturnType<typeof storage.getWinners>>);
  let refreshed = 0;
  let failed = 0;

  // Run 5 builders concurrently — ~5x faster than sequential.
  const CONCURRENCY = 5;
  const BUILDER_TIMEOUT_MS = 90_000; // 90s max per builder — prevents any single hung GitHub call from blocking forever
  const processBuilder = async (builder: typeof prioritized[number]) => {
    try {
      const prevAnalyzedAt = (builder.traction as any)?.analyzedAt ? new Date((builder.traction as any).analyzedAt) : undefined;
      // Skip X if builder already has social buzz data — never call the X API again for paid data.
      const prevSocialBuzz = (builder.traction as any)?.socialBuzz ?? null;
      const hasSocialBuzz = !!prevSocialBuzz;
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Traction fetch timed out after ${BUILDER_TIMEOUT_MS / 1000}s`)), BUILDER_TIMEOUT_MS)
      );
      const result = await Promise.race([
        analyzeBuilderTraction(builder.githubHandle!, builder.twitterHandle, { sinceDate: prevAnalyzedAt, skipSocialBuzz: hasSocialBuzz }),
        timeoutPromise,
      ]);
      // updateBuilderTraction does a full replace — preserve existing X data so a skipped X call doesn't null it out.
      const resultToSave = (result.socialBuzz === null && prevSocialBuzz) ? { ...result, socialBuzz: prevSocialBuzz } : result;
      await storage.updateBuilderTraction(builder.id, resultToSave, builder.githubHandle!);
      builder.traction = resultToSave as any;

      if (result.domainCredentials) {
        try {
          let matchedWinners: typeof allWinners = [];
          if (builder.builderCode) {
            matchedWinners = allWinners.filter(w => w.builderCode === builder.builderCode);
          } else if (builder.twitterHandle) {
            const handle = builder.twitterHandle.replace(/^@/, "").toLowerCase();
            matchedWinners = allWinners.filter(w => w.author.replace(/^@/, "").toLowerCase() === handle);
          }
          const distinctTokens = new Set(matchedWinners.map(w => w.tokenAddress ?? w.ticker));
          const serialLauncherCount = distinctTokens.size;
          const rawDomainTag = (result.domainCredentials as Record<string, unknown>).githubDomainTag as string | null ?? null;
          const finalDomainTag = rawDomainTag ?? (serialLauncherCount >= 2 ? "Serial Launcher" : null);
          // Write-through: materialize derived twitter keys from legacy raw fields (no extra API call).
          const derivedTwitterPatch2: Record<string, unknown> = {};
          const creds2 = builder.credentials as Record<string, unknown> | null;
          if (creds2?.twitterLikeVelocity == null) {
            const v = deriveTwitterLikeVelocity(builder); if (v > 0) derivedTwitterPatch2.twitterLikeVelocity = v;
          }
          if (creds2?.twitterEngagementRate == null) {
            const v = deriveTwitterEngagementRate(builder); if (v > 0) derivedTwitterPatch2.twitterEngagementRate = v;
          }
          if (creds2?.twitterTweetsPerWeek == null) {
            const v = deriveTwitterTweetsPerWeek(builder); if (v > 0) derivedTwitterPatch2.twitterTweetsPerWeek = v;
          }
          await storage.patchBuilderCredentials(builder.id, {
            ...result.domainCredentials,
            ...derivedTwitterPatch2,
            githubDomainTag: finalDomainTag,
            serialLauncherCount,
          } as any, builder.githubHandle!);
        } catch (_) { /* ignore credential patch errors */ }
      }
      refreshed++;
    } catch (err) {
      log(`Force traction refresh failed for ${builder.displayName}: ${err instanceof Error ? err.message : String(err)}`, "builder-snapshots");
      failed++;
    }
  };

  for (let i = 0; i < prioritized.length; i += CONCURRENCY) {
    if (forceTractionRefreshAborted) {
      log(`Force traction refresh aborted after ${refreshed} builders`, "builder-snapshots");
      break;
    }
    await Promise.all(prioritized.slice(i, i + CONCURRENCY).map(processBuilder));
  }

  log(`Force traction refresh complete: ${refreshed} refreshed, ${failed} failed, ${skipped} skipped of ${baseEligible.length} base-eligible`, "builder-snapshots");
  return { refreshed, failed, eligible: prioritized.length, skipped };
}

export async function runBootstrapCycle(): Promise<{ scores: number; traction: number; farcaster: number; onchain: number; calibrated: boolean }> {
  // Bootstrap = re-train model on whatever data is already in the DB.
  // No external API fetching — the daily background schedule handles that.
  // Should complete in seconds.
  log("Bootstrap cycle: re-calibrating model on current DB data", "builder-snapshots");

  await runModelCalibration(true);
  invalidateCalibrationCache();

  const allBuilders = await getAllBuildersPaginated();

  const scoreCount = allBuilders.filter(b => !isLocalProfileId(b.talentId)).length;
  const farcasterCount = allBuilders.filter(b => {
    const creds = b.credentials as Record<string, unknown> | null;
    return !!(creds?.farcasterHandle || b.twitterHandle);
  }).length;
  const onchainCount = allBuilders.filter(b => !!b.mainWallet).length;

  log("Bootstrap cycle: complete", "builder-snapshots");
  return { scores: scoreCount, traction: 0, farcaster: farcasterCount, onchain: onchainCount, calibrated: true };
}

export async function computeAndPersistAllScores(allBuilders?: Builder[]): Promise<{ total: number; updated: number }> {
  // The durable publisher always loads the full roster, never a caller's subset.
  const { resumeScorePublication } = await import("./score-publication");
  return resumeScorePublication();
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

export function startBuilderSnapshotService(options: { deferInitialRun?: boolean } = {}) {
  log(
    `Starting builder snapshot service (${SNAPSHOT_INTERVAL_MS / (60 * 60 * 1000)}h checks, ${SNAPSHOT_HEARTBEAT_DAYS}d full-roster heartbeat)`,
    "builder-snapshots",
  );
  markDisabled("bankr-re-enrich", "Background builder-token tracking is disabled");
  if (!process.env.ALCHEMY_API_KEY) {
    markDisabled("onchain-enrichment", "ALCHEMY_API_KEY missing");
  }
  scheduleDriver("builder-snapshots", async () => {
    await captureAllBuilderSnapshots();
  }, {
    intervalMs: SNAPSHOT_INTERVAL_MS,
    initialDelayMs: options.deferInitialRun ? SNAPSHOT_INTERVAL_MS : SNAPSHOT_INITIAL_DELAY_MS,
    logSource: "builder-snapshots",
  });
  scheduleDriver("trajectory-model-learning", async () => {
    await runTrajectoryModelUpdate();
  }, {
    intervalMs: 24 * 60 * 60 * 1000,
    initialDelayMs: 5 * 60 * 1000,
    logSource: "trajectory-model",
  });
}
