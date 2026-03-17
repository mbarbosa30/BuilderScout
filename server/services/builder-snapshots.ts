import { storage } from "../storage";
import { log } from "../index";
import { createHash } from "crypto";
import type { Builder, InsertBuilderSnapshot } from "@shared/schema";

const DEFAULT_INTERVAL_HOURS = 24;
const SNAPSHOT_INTERVAL_MS = (parseInt(process.env.BUILDER_SNAPSHOT_INTERVAL_HOURS || String(DEFAULT_INTERVAL_HOURS)) || DEFAULT_INTERVAL_HOURS) * 60 * 60 * 1000;
const PAGE_SIZE = 500;

function getCredNum(builder: Builder, key: string): number | null {
  const creds = builder.credentials as Record<string, unknown> | null;
  if (!creds) return null;
  const val = creds[key];
  if (val == null) return null;
  const num = typeof val === "number" ? val : parseFloat(String(val));
  return isNaN(num) ? null : num;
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

function percentileRank(values: number[], value: number | null): number {
  if (value == null || value <= 0 || values.length === 0) return 0;
  const below = values.filter(v => v < value).length;
  const equal = values.filter(v => v === value).length;
  return (below + 0.5 * equal) / values.length;
}

function computeBqi(builder: Builder, allBuilders: Builder[]): { bqi: number; archetype: string } {
  const getCredNumZero = (b: Builder, key: string): number => {
    const val = getCredNum(b, key);
    return val ?? 0;
  };

  const extractAll = (key: string): number[] => {
    return allBuilders.map(b => getCredNumZero(b, key));
  };

  const allGhContribs = extractAll("githubTotalContributions");
  const allGhStars = extractAll("githubStars");
  const allGhRepos = extractAll("githubRepositories");
  const allGhCrypto = extractAll("githubCryptoRepoCommits");
  const allFcFollowers = extractAll("farcasterFollowers");
  const allContracts = extractAll("onchainMainnetContractsDeployed");
  const allContractTx = extractAll("onchainTotalContractTx");
  const allActiveContracts = extractAll("onchainActiveContracts");

  const codeScore = (
    percentileRank(allGhContribs, getCredNumZero(builder, "githubTotalContributions")) * 0.4 +
    percentileRank(allGhStars, getCredNumZero(builder, "githubStars")) * 0.25 +
    percentileRank(allGhRepos, getCredNumZero(builder, "githubRepositories")) * 0.2 +
    percentileRank(allGhCrypto, getCredNumZero(builder, "githubCryptoRepoCommits")) * 0.15
  );

  const fcF = getCredNumZero(builder, "farcasterFollowers");
  const hasTwitter = builder.twitterHandle ? 1 : 0;
  const socialScore = (
    percentileRank(allFcFollowers, fcF) * 0.7 +
    hasTwitter * 0.3
  );

  const onchainScore = (
    percentileRank(allContracts, getCredNumZero(builder, "onchainMainnetContractsDeployed")) * 0.5 +
    percentileRank(allContractTx, getCredNumZero(builder, "onchainTotalContractTx")) * 0.35 +
    percentileRank(allActiveContracts, getCredNumZero(builder, "onchainActiveContracts")) * 0.15
  );

  const creds = builder.credentials as Record<string, unknown> | null;
  const methods = (creds && Array.isArray(creds.humanVerificationMethods)) ? creds.humanVerificationMethods as string[] : [];
  const verifyScore = (
    (builder.humanCheckmark ? 0.4 : 0) +
    (methods.includes("coinbase_verified_account") ? 0.3 : 0) +
    (methods.includes("world_id_human") ? 0.3 : 0)
  );

  const bqi = Math.min(Math.round(
    codeScore * 35 + socialScore * 25 + onchainScore * 30 + verifyScore * 10
  ), 100);

  const maxDim = Math.max(codeScore, socialScore, onchainScore);
  const threshold = 0.4;
  const aboveThreshold = [codeScore, socialScore, onchainScore].filter(d => d >= threshold).length;

  let archetype = "Emerging";
  if (aboveThreshold >= 3) archetype = "Full Stack";
  else if (maxDim >= 0.15) {
    if (maxDim === codeScore) archetype = "Code-First";
    else if (maxDim === socialScore) archetype = "Social Builder";
    else archetype = "Onchain Native";
  }

  return { bqi, archetype };
}

export async function captureBuilderSnapshot(builder: Builder, allBuilders?: Builder[]): Promise<boolean> {
  const credentialsHash = computeCredentialsHash(builder);

  const lastSnapshot = await storage.getLatestBuilderSnapshot(builder.id);
  if (lastSnapshot && lastSnapshot.credentialsHash === credentialsHash) {
    return false;
  }

  let bqiData = { bqi: 0, archetype: "Emerging" };
  if (allBuilders && allBuilders.length > 0) {
    bqiData = computeBqi(builder, allBuilders);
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

export async function captureAllBuilderSnapshots(filterIds?: number[]): Promise<{ total: number; captured: number; unchanged: number }> {
  const allBuilders = await getAllBuildersPaginated();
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
  setTimeout(() => captureAllBuilderSnapshots(), 5000);
  setInterval(captureAllBuilderSnapshots, SNAPSHOT_INTERVAL_MS);
}
