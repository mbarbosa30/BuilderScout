import { storage } from "../storage";
import { log } from "../index";
import { createHash } from "crypto";
import type { Builder, InsertBuilderSnapshot } from "@shared/schema";
import { computeBqi as sharedComputeBqi, buildPopulationArrays } from "./scoring";
import { getUserByUsername } from "./twitter";
import { reEnrichUnknownTokens } from "./bankr";
import { scheduleDriver, runWithTracking, markDisabled } from "./system-health";

const DEFAULT_INTERVAL_HOURS = 24;
const SNAPSHOT_INTERVAL_MS = (parseInt(process.env.BUILDER_SNAPSHOT_INTERVAL_HOURS || String(DEFAULT_INTERVAL_HOURS)) || DEFAULT_INTERVAL_HOURS) * 60 * 60 * 1000;
const PAGE_SIZE = 500;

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

function computeBqiLocal(builder: Builder, allBuilders: Builder[]): { bqi: number; archetype: string } {
  const pop = buildPopulationArrays(allBuilders);
  const result = sharedComputeBqi(builder, pop);
  return { bqi: result.bqi, archetype: result.archetype };
}

export async function captureBuilderSnapshot(builder: Builder, allBuilders?: Builder[]): Promise<boolean> {
  const credentialsHash = computeCredentialsHash(builder);

  const lastSnapshot = await storage.getLatestBuilderSnapshot(builder.id);
  if (lastSnapshot && lastSnapshot.credentialsHash === credentialsHash) {
    return false;
  }

  let bqiData = { bqi: 0, archetype: "Emerging" };
  if (allBuilders && allBuilders.length > 0) {
    bqiData = computeBqiLocal(builder, allBuilders);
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

export async function captureAllBuilderSnapshots(filterIds?: number[]): Promise<{ total: number; captured: number; unchanged: number }> {
  const allBuilders = await getAllBuildersPaginated();

  // Track sub-driver health independently so we can see in the UI when X
  // throttling or Bankr re-enrichment is degraded without the parent
  // builder-snapshots driver being marked unhealthy.
  await runWithTracking("x-follower-refresh", () => refreshXFollowers(allBuilders));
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

  return { total: buildersToCapture.length, captured, unchanged };
}

export function startBuilderSnapshotService() {
  log("Starting builder snapshot service (24h interval)", "builder-snapshots");
  if (!process.env.BANKR_API_KEY) {
    markDisabled("bankr-re-enrich", "BANKR_API_KEY missing");
  }
  scheduleDriver("builder-snapshots", async () => {
    await captureAllBuilderSnapshots();
  }, {
    intervalMs: SNAPSHOT_INTERVAL_MS,
    initialDelayMs: 5000,
    logSource: "builder-snapshots",
  });
}
