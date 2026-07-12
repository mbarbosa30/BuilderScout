import OpenAI from "openai";
import crypto from "crypto";
import { storage } from "../storage";
import { trackInference } from "./inference-tracker";
import type { Builder, BuilderSnapshot, RadarExplanation } from "@shared/schema";
import {
  buildPopulationArrays, buildPredictivePopulation,
  computePredictiveScore, computeLiftMap, normalizeHandle,
  getCredNumZero, CREDENTIAL_KEYS_FULL,
} from "./scoring";
import { computeBqiCalibrated } from "./calibrated-scoring";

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
  dimensions: { code: number; social: number; onchain: number; verification: number; ecosystem: number };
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
  - Verification: ${Math.round(input.dimensions.verification * 100)}%
  - Ecosystem: ${Math.round(input.dimensions.ecosystem * 100)}%`);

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

  if (completion.usage) {
    trackInference({
      model,
      promptTokens: completion.usage.prompt_tokens,
      completionTokens: completion.usage.completion_tokens,
      purpose: "radar-explanation",
    }).catch(() => {});
  }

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

  const winnerHandleSet = new Set(allWinners.map(w => normalizeHandle(w.author)));

  const pop = buildPopulationArrays(allBuilders);
  const bqiResult = await computeBqiCalibrated(builder, pop, allBuilders);

  const successHandles = new Set<string>();
  for (const b of allBuilders) {
    if (winnerHandleSet.has(normalizeHandle(b.twitterHandle))) {
      successHandles.add(normalizeHandle(b.twitterHandle));
    }
  }

  const liftMap = computeLiftMap(allBuilders, successHandles, CREDENTIAL_KEYS_FULL);
  const predPop = buildPredictivePopulation(pop);
  const predictiveScore = computePredictiveScore(builder, predPop, liftMap);

  // Use batch computation for population stats to avoid O(N²) single-builder calls
  const { computeBqiBatch } = await import("./calibrated-scoring");
  const allBqiMap = await computeBqiBatch(allBuilders, pop);
  const archetypeCounts: Record<string, number> = {};
  let bqiSum = 0, scoreSum = 0, scoredCount = 0;
  for (const b of allBuilders) {
    const bData = allBqiMap.get(b.id);
    if (bData) {
      bqiSum += bData.bqi;
      archetypeCounts[bData.archetype] = (archetypeCounts[bData.archetype] || 0) + 1;
    }
    if (b.score != null) { scoreSum += b.score; scoredCount++; }
  }

  const radarInput: RadarInput = {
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

  return generateRadarExplanation(radarInput, forceRegenerate);
}
