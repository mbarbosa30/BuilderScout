import OpenAI from "openai";
import * as twitter from "./twitter";
import * as github from "./github";
import { storage } from "../storage";
import { trackInference } from "./inference-tracker";
import type { Builder, BuilderReview } from "@shared/schema";

const xai = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: "https://api.x.ai/v1",
});

interface ReviewScores {
  overallScore: number;
  twitterScore: number | null;
  githubScore: number | null;
  builderProfileScore: number | null;
  reviewText: string;
}

export async function deepReviewBuilder(builder: Builder): Promise<BuilderReview> {
  if (!process.env.XAI_API_KEY) {
    throw new Error("XAI_API_KEY is not configured. Cannot perform AI review.");
  }
  const model = (await storage.getConfigByKey("aiModel"))?.value || "grok-4-1-fast";

  const dataSections: string[] = [];

  dataSections.push(buildProfileSection(builder));

  let tweetsSection: string | null = null;
  if (builder.twitterHandle) {
    tweetsSection = await fetchTwitterData(builder.twitterHandle);
    dataSections.push(tweetsSection);
  } else {
    dataSections.push("## X/Twitter Data\nNo X handle available for this builder.");
  }

  let githubSection: string | null = null;
  if (builder.githubHandle) {
    githubSection = await fetchGithubData(builder.githubHandle);
    dataSections.push(githubSection);
  } else {
    dataSections.push("## GitHub Data\nNo GitHub handle available for this builder.");
  }

  const prompt = buildReviewPrompt(builder, dataSections);

  const completion = await xai.chat.completions.create({
    model,
    messages: [{ role: "user", content: prompt }],
    max_tokens: 2000,
    temperature: 0.3,
  });

  if (completion.usage) {
    trackInference({
      model,
      promptTokens: completion.usage.prompt_tokens,
      completionTokens: completion.usage.completion_tokens,
      purpose: "builder-review",
    }).catch(() => {});
  }

  const raw = completion.choices[0]?.message?.content || "";
  const scores = parseReviewResponse(raw, !!builder.twitterHandle, !!builder.githubHandle);

  const review = await storage.createBuilderReview({
    builderId: builder.id,
    reviewText: scores.reviewText,
    overallScore: scores.overallScore,
    twitterScore: scores.twitterScore,
    githubScore: scores.githubScore,
    builderProfileScore: scores.builderProfileScore,
  });

  return review;
}

function buildProfileSection(builder: Builder): string {
  const lines = ["## Builder Profile (Talent Protocol)"];
  lines.push(`- Name: ${builder.displayName || builder.name || "Unknown"}`);
  if (builder.rankPosition) lines.push(`- Rank: #${builder.rankPosition}`);
  if (builder.score) lines.push(`- Builder Score: ${builder.score}`);
  if (builder.mainRole) lines.push(`- Role: ${builder.mainRole}`);
  if (builder.tags?.length > 0) lines.push(`- Tags: ${builder.tags.join(", ")}`);
  if (builder.humanCheckmark) lines.push(`- Human Verified: Yes`);
  if (builder.bio) lines.push(`- Bio: ${builder.bio}`);
  if (builder.mainWallet) lines.push(`- Main Wallet: ${builder.mainWallet}`);
  return lines.join("\n");
}

async function fetchTwitterData(handle: string): Promise<string> {
  try {
    const tweets = await twitter.searchTweets(`from:${handle}`, 20);
    if (tweets.length === 0) {
      return "## X/Twitter Data\nNo recent tweets found for @" + handle;
    }

    const lines = [`## X/Twitter Data (@${handle})`];
    lines.push(`Found ${tweets.length} recent tweets:\n`);

    let totalLikes = 0, totalRTs = 0, totalReplies = 0;
    for (const t of tweets) {
      totalLikes += t.metrics.likeCount;
      totalRTs += t.metrics.retweetCount;
      totalReplies += t.metrics.replyCount;
      lines.push(`- "${t.text.slice(0, 200)}${t.text.length > 200 ? "..." : ""}" (Likes: ${t.metrics.likeCount}, RTs: ${t.metrics.retweetCount}, Replies: ${t.metrics.replyCount}, Date: ${t.createdAt})`);
    }

    lines.push(`\nEngagement Summary: ${totalLikes} total likes, ${totalRTs} total RTs, ${totalReplies} total replies across ${tweets.length} tweets`);
    lines.push(`Average per tweet: ${(totalLikes / tweets.length).toFixed(1)} likes, ${(totalRTs / tweets.length).toFixed(1)} RTs`);

    return lines.join("\n");
  } catch (err) {
    return `## X/Twitter Data\nFailed to fetch tweets for @${handle}: ${err instanceof Error ? err.message : "Unknown error"}`;
  }
}

async function fetchGithubData(handle: string): Promise<string> {
  try {
    const result = await github.getGithubSummary(handle);
    const lines = [`## GitHub Data (${handle})`];

    if (result.profile) {
      const p = result.profile;
      lines.push(`- Public Repos: ${p.publicRepos}`);
      lines.push(`- Followers: ${p.followers}`);
      lines.push(`- Account Created: ${p.createdAt}`);
      if (p.bio) lines.push(`- Bio: ${p.bio}`);
    }

    if (result.topRepos.length > 0) {
      lines.push(`\nTop Repositories:`);
      for (const repo of result.topRepos) {
        lines.push(`- ${repo.name}: ${repo.stars} stars, ${repo.forks} forks, language: ${repo.language || "N/A"}, last push: ${repo.pushedAt}${repo.description ? ` — "${repo.description}"` : ""}`);
      }
    }

    lines.push(`\nSummary: ${result.summary}`);
    return lines.join("\n");
  } catch (err) {
    return `## GitHub Data\nFailed to fetch GitHub data for ${handle}: ${err instanceof Error ? err.message : "Unknown error"}`;
  }
}

function buildReviewPrompt(builder: Builder, dataSections: string[]): string {
  const name = builder.displayName || builder.name || "Unknown Builder";
  return `You are BuilderScout, an expert AI analyst specializing in evaluating web3 builders and developers.

Perform a comprehensive deep review of the builder "${name}". Analyze all available data below and provide a thorough assessment.

${dataSections.join("\n\n")}

---

Provide your review in the following EXACT format. Start with the JSON scores block, then provide the detailed review text.

SCORES_JSON:
{
  "overallScore": <0-100>,
  "twitterScore": <0-100 or null if no X data>,
  "githubScore": <0-100 or null if no GitHub data>,
  "builderProfileScore": <0-100 or null if no profile data>
}

REVIEW:
Provide a detailed review covering these sections:

### Overall Assessment
A 2-3 sentence summary of this builder's credibility, activity, and potential.

### X/Twitter Analysis
${builder.twitterHandle ? "Analyze their content themes, posting quality, engagement levels, community building, and whether they share genuine technical insights vs just hype." : "Skip — no X handle available."}

### GitHub Analysis
${builder.githubHandle ? "Analyze their code activity, project quality, language diversity, repo popularity (stars/forks), contribution patterns, and how recently they've been active." : "Skip — no GitHub handle available."}

### Builder Profile
Evaluate their Talent Protocol profile signals: rank position, builder score, role, tags, verification status, and what these indicate about their reputation.

### Strengths
List 2-4 key strengths of this builder.

### Weaknesses / Risks
List 1-3 potential concerns or areas where data is lacking.

### Recommendation
A concise recommendation on whether this builder is worth watching, partnering with, or supporting.

Scoring guidelines:
- 80-100: Exceptional builder with strong activity, code quality, and community presence
- 60-79: Solid builder with good signals but some gaps
- 40-59: Average or emerging builder, limited track record
- 20-39: Below average, weak signals or concerning patterns
- 0-19: Very little evidence of building activity`;
}

function parseReviewResponse(raw: string, hasTwitter: boolean, hasGithub: boolean): ReviewScores {
  let overallScore = 50;
  let twitterScore: number | null = null;
  let githubScore: number | null = null;
  let builderProfileScore: number | null = null;
  let reviewText = raw;

  const jsonPatterns = [
    /SCORES_JSON:\s*\n?\s*```(?:json)?\s*\n?([\s\S]*?)```/,
    /SCORES_JSON:\s*\n?\s*(\{[\s\S]*?\})/,
  ];

  for (const pattern of jsonPatterns) {
    const match = raw.match(pattern);
    if (match) {
      try {
        const scores = JSON.parse(match[1].trim());
        overallScore = Math.max(0, Math.min(100, scores.overallScore ?? 50));
        twitterScore = scores.twitterScore != null ? Math.max(0, Math.min(100, scores.twitterScore)) : null;
        githubScore = scores.githubScore != null ? Math.max(0, Math.min(100, scores.githubScore)) : null;
        builderProfileScore = scores.builderProfileScore != null ? Math.max(0, Math.min(100, scores.builderProfileScore)) : null;
        break;
      } catch {}
    }
  }

  const reviewMatch = raw.match(/REVIEW:\s*\n([\s\S]*)/);
  if (reviewMatch) {
    reviewText = reviewMatch[1].trim();
  } else {
    const scoreBlockEnd = raw.match(/SCORES_JSON:[\s\S]*?\}\s*\n/);
    if (scoreBlockEnd) {
      reviewText = raw.slice(scoreBlockEnd.index! + scoreBlockEnd[0].length).trim();
    }
  }

  reviewText = reviewText.replace(/```json[\s\S]*?```/g, "").trim();

  return { overallScore, twitterScore, githubScore, builderProfileScore, reviewText };
}
