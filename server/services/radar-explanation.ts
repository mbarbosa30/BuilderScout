import OpenAI from "openai";
import crypto from "crypto";
import { storage } from "../storage";
import type { Builder, BuilderSnapshot, RadarExplanation } from "@shared/schema";

const xai = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: "https://api.x.ai/v1",
});

interface RadarInput {
  builder: Builder;
  snapshot: BuilderSnapshot | undefined;
  bqi: number;
  archetype: string;
  predictiveScore: number;
  dimensions: { code: number; social: number; onchain: number; verification: number };
  baselineStats: {
    avgScore: number;
    avgBqi: number;
    totalBuilders: number;
    archetypeCount: number;
    successRate: number;
  };
}

function computeInputHash(input: RadarInput): string {
  const hashData = {
    builderId: input.builder.id,
    score: input.builder.score,
    rank: input.builder.rankPosition,
    bqi: input.bqi,
    archetype: input.archetype,
    predictiveScore: input.predictiveScore,
    snapshotId: input.snapshot?.id ?? null,
    credentialsHash: input.snapshot?.credentialsHash ?? null,
  };
  return crypto.createHash("sha256").update(JSON.stringify(hashData)).digest("hex").substring(0, 16);
}

function buildExplanationPrompt(input: RadarInput): string {
  const b = input.builder;
  const snap = input.snapshot;
  const name = b.displayName || b.name || "Unknown Builder";

  const sections: string[] = [];

  sections.push(`## Builder Profile
- Name: ${name}
- Talent Protocol Score: ${b.score ?? "N/A"}
- Rank Position: ${b.rankPosition ? `#${b.rankPosition}` : "Unranked"}
- Role: ${b.mainRole || "Not specified"}
- Tags: ${b.tags?.length ? b.tags.join(", ") : "None"}
- Human Verified: ${b.humanCheckmark ? "Yes" : "No"}
- Twitter: ${b.twitterHandle ? `@${b.twitterHandle}` : "Not linked"}
- GitHub: ${b.githubHandle || "Not linked"}`);

  sections.push(`## Radar Score Breakdown
- Builder Quality Index (BQI): ${input.bqi}/100
- Predictive Score: ${input.predictiveScore}/100
- Archetype: ${input.archetype}
- Dimension Scores:
  - Code: ${Math.round(input.dimensions.code * 100)}%
  - Social: ${Math.round(input.dimensions.social * 100)}%
  - Onchain: ${Math.round(input.dimensions.onchain * 100)}%
  - Verification: ${Math.round(input.dimensions.verification * 100)}%`);

  if (snap) {
    sections.push(`## Credential Trajectory (Latest Snapshot)
- GitHub Contributions: ${snap.githubContributions ?? "N/A"}
- GitHub Stars: ${snap.githubStars ?? "N/A"}
- GitHub Repos: ${snap.githubRepos ?? "N/A"}
- GitHub Crypto Commits: ${snap.githubCryptoCommits ?? "N/A"}
- Onchain Contract TX: ${snap.onchainContractTx ?? "N/A"}
- Contracts Deployed: ${snap.onchainContractsDeployed ?? "N/A"}
- Active Contracts: ${snap.onchainActiveContracts ?? "N/A"}
- Farcaster Followers: ${snap.farcasterFollowers ?? "N/A"}
- Farcaster Casts: ${snap.farcasterCasts ?? "N/A"}
- Traction Level: ${snap.tractionLevel ?? "N/A"}`);
  }

  const creds = b.credentials as Record<string, unknown> | null;
  if (creds) {
    const credLines: string[] = [];
    const credKeys = [
      ["githubTotalContributions", "GitHub Total Contributions"],
      ["githubStars", "GitHub Stars"],
      ["githubRepositories", "GitHub Repositories"],
      ["githubCryptoRepoCommits", "Crypto Repo Commits"],
      ["farcasterFollowers", "Farcaster Followers"],
      ["onchainMainnetContractsDeployed", "Mainnet Contracts Deployed"],
      ["onchainTotalContractTx", "Total Contract TX"],
      ["onchainActiveContracts", "Active Contracts"],
    ];
    for (const [key, label] of credKeys) {
      const val = creds[key];
      if (typeof val === "number" && val > 0) {
        credLines.push(`- ${label}: ${val}`);
      }
    }
    if (credLines.length > 0) {
      sections.push(`## Current Credentials\n${credLines.join("\n")}`);
    }
  }

  sections.push(`## Baseline Statistics (Population Context)
- Total Builders Tracked: ${input.baselineStats.totalBuilders}
- Average Builder Score: ${input.baselineStats.avgScore}
- Average BQI: ${input.baselineStats.avgBqi}
- Builders with Same Archetype (${input.archetype}): ${input.baselineStats.archetypeCount}
- Historical Success Rate (Builder → Token Graduation): ${input.baselineStats.successRate.toFixed(1)}%`);

  return `You are Talent Radar, an expert AI analyst that explains why specific builders have been flagged as high-potential by the BuilderScout predictive system.

Given the data below for builder "${name}", write a natural-language explanation covering:

1. **Why This Builder Was Flagged**: Explain what about their profile triggered the high-potential signal. Reference specific scores and how they compare to the baseline population.

2. **Strongest Early Signals**: Identify the 2-3 most notable credential signals. Be specific — mention actual numbers and what they mean in context.

3. **Comparable Builder Patterns**: Reference anonymized statistical patterns, e.g., "builders with similar Day-14 GitHub velocity historically reached Top 5% rank 73% of the time." Use the baseline stats provided to ground your comparisons. Do NOT name specific people.

4. **What to Watch Next**: Suggest 2-3 concrete things a scout should monitor — e.g., "watch for sustained commit frequency over the next 30 days" or "track Farcaster growth trajectory."

${sections.join("\n\n")}

---

Respond in EXACTLY this format:

SUMMARY: <A single compelling sentence (max 120 chars) summarizing why this builder is high-potential>

EXPLANATION:
<2-4 paragraphs covering the four sections above. Be specific, data-driven, and actionable. Write for scouts, ecosystem leads, and recruiters who need to decide whether to engage this builder. Avoid generic language — every sentence should reference specific data or patterns.>`;
}

interface ExplanationResult {
  summary: string;
  fullExplanation: string;
}

function parseExplanationResponse(raw: string): ExplanationResult {
  let summary = "";
  let fullExplanation = raw;

  const summaryMatch = raw.match(/SUMMARY:\s*(.+?)(?:\n|$)/);
  if (summaryMatch) {
    summary = summaryMatch[1].trim().substring(0, 150);
  }

  const explanationMatch = raw.match(/EXPLANATION:\s*\n([\s\S]*)/);
  if (explanationMatch) {
    fullExplanation = explanationMatch[1].trim();
  } else if (summaryMatch) {
    fullExplanation = raw.slice(summaryMatch.index! + summaryMatch[0].length).trim();
  }

  if (!summary) {
    summary = fullExplanation.split(".")[0]?.trim().substring(0, 150) || "High-potential builder identified by Talent Radar";
  }

  return { summary, fullExplanation };
}

export async function generateRadarExplanation(
  input: RadarInput,
  forceRegenerate: boolean = false
): Promise<RadarExplanation> {
  if (!process.env.XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured. Cannot generate radar explanation.");
  }

  const inputHash = computeInputHash(input);

  if (!forceRegenerate) {
    const cached = await storage.getRadarExplanationByHash(input.builder.id, inputHash);
    if (cached) return cached;
  }

  const model = (await storage.getConfigByKey("aiModel"))?.value || "grok-4-1-fast";
  const prompt = buildExplanationPrompt(input);

  const completion = await xai.chat.completions.create({
    model,
    messages: [{ role: "user", content: prompt }],
    max_tokens: 1500,
    temperature: 0.3,
  });

  const raw = completion.choices[0]?.message?.content || "";
  const parsed = parseExplanationResponse(raw);

  if (forceRegenerate) {
    await storage.deleteRadarExplanation(input.builder.id);
  }

  const explanation = await storage.upsertRadarExplanation({
    builderId: input.builder.id,
    inputHash,
    summary: parsed.summary,
    fullExplanation: parsed.fullExplanation,
  });

  return explanation;
}

export async function getOrGenerateExplanation(
  builderId: number,
  forceRegenerate: boolean = false
): Promise<RadarExplanation> {
  const builder = await storage.getBuilderById(builderId);
  if (!builder) throw new Error("Builder not found");

  const allBuilders = await storage.getBuilders({ limit: 500 });
  const allWinners = await storage.getWinners();
  const allScouts = await storage.getScouts();
  const snapshot = await storage.getLatestBuilderSnapshot(builderId);

  const normalizeHandle = (h: string | null | undefined): string =>
    (h || "").replace(/^@/, "").toLowerCase().trim();

  const winnerHandleSet = new Set(allWinners.map(w => normalizeHandle(w.author)));

  const getCredNum = (b: typeof allBuilders[0], key: string): number => {
    const creds = b.credentials as Record<string, unknown> | null;
    if (!creds) return 0;
    const v = creds[key];
    return typeof v === "number" && isFinite(v) ? v : 0;
  };

  const percentileRank = (values: number[], val: number): number => {
    if (values.length === 0 || val <= 0) return 0;
    const below = values.filter(v => v < val).length;
    const equal = values.filter(v => v === val).length;
    return (below + 0.5 * equal) / values.length;
  };

  const allGhContribs = allBuilders.map(b => getCredNum(b, "githubTotalContributions"));
  const allGhStars = allBuilders.map(b => getCredNum(b, "githubStars"));
  const allGhRepos = allBuilders.map(b => getCredNum(b, "githubRepositories"));
  const allGhCrypto = allBuilders.map(b => getCredNum(b, "githubCryptoRepoCommits"));
  const allFcFollowers = allBuilders.map(b => getCredNum(b, "farcasterFollowers"));
  const allContracts = allBuilders.map(b => getCredNum(b, "onchainMainnetContractsDeployed"));
  const allContractTx = allBuilders.map(b => getCredNum(b, "onchainTotalContractTx"));
  const allActiveContracts = allBuilders.map(b => getCredNum(b, "onchainActiveContracts"));

  const computeBqi = (b: typeof allBuilders[0]) => {
    const codeScore = (
      percentileRank(allGhContribs, getCredNum(b, "githubTotalContributions")) * 0.4 +
      percentileRank(allGhStars, getCredNum(b, "githubStars")) * 0.25 +
      percentileRank(allGhRepos, getCredNum(b, "githubRepositories")) * 0.2 +
      percentileRank(allGhCrypto, getCredNum(b, "githubCryptoRepoCommits")) * 0.15
    );
    const socialScore = (
      percentileRank(allFcFollowers, getCredNum(b, "farcasterFollowers")) * 0.7 +
      (b.twitterHandle ? 0.3 : 0)
    );
    const onchainScore = (
      percentileRank(allContracts, getCredNum(b, "onchainMainnetContractsDeployed")) * 0.5 +
      percentileRank(allContractTx, getCredNum(b, "onchainTotalContractTx")) * 0.35 +
      percentileRank(allActiveContracts, getCredNum(b, "onchainActiveContracts")) * 0.15
    );
    const creds = b.credentials as Record<string, unknown> | null;
    const methods = (creds && Array.isArray(creds.humanVerificationMethods)) ? creds.humanVerificationMethods as string[] : [];
    const verifyScore = (
      (b.humanCheckmark ? 0.4 : 0) +
      (methods.includes("coinbase_verified_account") ? 0.3 : 0) +
      (methods.includes("world_id_human") ? 0.3 : 0)
    );

    const bqi = Math.min(Math.round(codeScore * 35 + socialScore * 25 + onchainScore * 30 + verifyScore * 10), 100);

    const maxDim = Math.max(codeScore, socialScore, onchainScore);
    const aboveThreshold = [codeScore, socialScore, onchainScore].filter(d => d >= 0.4).length;
    let archetype = "Emerging";
    if (aboveThreshold >= 3) archetype = "Full Stack";
    else if (maxDim >= 0.15) {
      if (maxDim === codeScore) archetype = "Code-First";
      else if (maxDim === socialScore) archetype = "Social Builder";
      else archetype = "Onchain Native";
    }

    return { bqi, archetype, dimensions: { code: codeScore, social: socialScore, onchain: onchainScore, verification: verifyScore } };
  };

  const bqiResult = computeBqi(builder);

  const liftMap = new Map<string, number>();
  const successHandles = new Set<string>();
  for (const b of allBuilders) {
    if (winnerHandleSet.has(normalizeHandle(b.twitterHandle))) {
      successHandles.add(normalizeHandle(b.twitterHandle));
    }
  }

  const credentialKeys = [
    "twitter", "github", "human_verified", "farcaster",
    "github_stars", "github_repos", "github_crypto_commits",
    "mainnet_contracts", "onchain_transactions",
  ];
  const hasCredential = (b: typeof allBuilders[0], ck: string): boolean => {
    if (ck === "twitter") return !!b.twitterHandle;
    if (ck === "github") return !!b.githubHandle;
    if (ck === "human_verified") return b.humanCheckmark;
    const creds = b.credentials as Record<string, unknown> | null;
    if (!creds) return false;
    if (ck === "farcaster") return (creds.farcasterFollowers != null) || (creds.farcasterCasts != null);
    if (ck === "github_stars") return creds.githubStars != null;
    if (ck === "github_repos") return creds.githubRepositories != null;
    if (ck === "github_crypto_commits") return creds.githubCryptoRepoCommits != null;
    if (ck === "mainnet_contracts") return creds.onchainMainnetContractsDeployed != null;
    if (ck === "onchain_transactions") return creds.onchainTotalContractTx != null;
    return false;
  };
  for (const ck of credentialKeys) {
    let withCred = 0, successWithCred = 0;
    for (const b of allBuilders) {
      if (hasCredential(b, ck)) {
        withCred++;
        if (successHandles.has(normalizeHandle(b.twitterHandle))) successWithCred++;
      }
    }
    const baseRate = allBuilders.length > 0 ? successHandles.size / allBuilders.length : 0;
    const credRate = withCred > 0 ? successWithCred / withCred : 0;
    liftMap.set(ck, baseRate > 0 ? credRate / baseRate : 1);
  }

  const predictiveCredFields = [
    { credField: "githubTotalContributions", credKey: "github", allVals: allGhContribs },
    { credField: "githubStars", credKey: "github_stars", allVals: allGhStars },
    { credField: "githubRepositories", credKey: "github_repos", allVals: allGhRepos },
    { credField: "farcasterFollowers", credKey: "farcaster", allVals: allFcFollowers },
    { credField: "onchainMainnetContractsDeployed", credKey: "mainnet_contracts", allVals: allContracts },
    { credField: "onchainTotalContractTx", credKey: "onchain_transactions", allVals: allContractTx },
    { credField: "githubCryptoRepoCommits", credKey: "github_crypto_commits", allVals: allGhCrypto },
  ];

  let weightedSum = 0, totalWeight = 0;
  for (const pcf of predictiveCredFields) {
    const lift = liftMap.get(pcf.credKey) ?? 1;
    const val = getCredNum(builder, pcf.credField);
    const pctile = percentileRank(pcf.allVals, val);
    weightedSum += pctile * lift;
    totalWeight += lift;
  }
  const hasHuman = builder.humanCheckmark ? 1 : 0;
  const humanLift = liftMap.get("human_verified") ?? 1;
  weightedSum += hasHuman * humanLift;
  totalWeight += humanLift;
  const predictiveScore = totalWeight > 0 ? Math.min(Math.round((weightedSum / totalWeight) * 100), 100) : 0;

  const archetypeCounts: Record<string, number> = {};
  let bqiSum = 0, scoreSum = 0, scoredCount = 0;
  for (const b of allBuilders) {
    const bData = computeBqi(b);
    bqiSum += bData.bqi;
    archetypeCounts[bData.archetype] = (archetypeCounts[bData.archetype] || 0) + 1;
    if (b.score != null) { scoreSum += b.score; scoredCount++; }
  }

  const input: RadarInput = {
    builder,
    snapshot,
    bqi: bqiResult.bqi,
    archetype: bqiResult.archetype,
    predictiveScore,
    dimensions: bqiResult.dimensions,
    baselineStats: {
      avgScore: scoredCount > 0 ? Math.round(scoreSum / scoredCount) : 0,
      avgBqi: allBuilders.length > 0 ? Math.round(bqiSum / allBuilders.length) : 0,
      totalBuilders: allBuilders.length,
      archetypeCount: archetypeCounts[bqiResult.archetype] || 0,
      successRate: allScouts.length > 0 ? (allWinners.filter(w => new Set(allScouts.map(s => normalizeHandle(s.author))).has(normalizeHandle(w.author))).length / allScouts.length) * 100 : 0,
    },
  };

  return generateRadarExplanation(input, forceRegenerate);
}
