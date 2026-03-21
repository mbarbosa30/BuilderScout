import OpenAI from "openai";
import * as twitter from "./twitter";
import * as talent from "./talent";
import * as github from "./github";
import { storage } from "../storage";
import { log } from "../index";
import { trackInference } from "./inference-tracker";

const xai = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: "https://api.x.ai/v1",
});

let scoutInterval: NodeJS.Timeout | null = null;
let lastScanTime: Date | null = null;
let isRunning = false;
let scanInProgress = false;

function parseFrequency(freq: string): number {
  const match = freq.match(/^(\d+)(m|h)$/);
  if (!match) return 6 * 60 * 60 * 1000;
  const val = parseInt(match[1]);
  const unit = match[2];
  if (unit === "m") return val * 60 * 1000;
  return val * 60 * 60 * 1000;
}

export function getScoutStatus() {
  return {
    isRunning,
    scanInProgress,
    lastScanTime: lastScanTime?.toISOString() || null,
  };
}

export async function startScouting() {
  if (isRunning) return;

  const xConfig = twitter.isConfigured();
  if (!xConfig.read) {
    throw new Error("X/Twitter Bearer Token is not configured. Cannot start scouting.");
  }

  isRunning = true;
  log("Scouting service started", "scout");

  await storage.createHistoryLog({
    action: "Scouting started",
    reason: "Automated X/Twitter monitoring activated.",
  });

  await runScanCycle();

  const allConfig = await storage.getConfig();
  const freqConfig = allConfig.find(c => c.key === "scoutFrequency");
  const intervalMs = parseFrequency(freqConfig?.value || "6h");

  scoutInterval = setInterval(async () => {
    if (!scanInProgress) {
      await runScanCycle();
    }
  }, intervalMs);

  log(`Scouting interval set to ${intervalMs / 1000}s`, "scout");
}

export async function stopScouting() {
  if (!isRunning) return;

  isRunning = false;
  if (scoutInterval) {
    clearInterval(scoutInterval);
    scoutInterval = null;
  }

  log("Scouting service stopped", "scout");

  await storage.createHistoryLog({
    action: "Scouting stopped",
    reason: "Automated X/Twitter monitoring deactivated.",
  });
}

async function getConfigMap(): Promise<Record<string, string>> {
  const allConfig = await storage.getConfig();
  const cfg: Record<string, string> = {};
  for (const c of allConfig) {
    cfg[c.key] = c.value;
  }
  return cfg;
}

let cachedFollowing: string[] = [];
let followingLastFetched: Date | null = null;
const FOLLOWING_CACHE_TTL = 30 * 60 * 1000;

async function getFollowedAccounts(xHandle: string): Promise<string[]> {
  if (cachedFollowing.length > 0 && followingLastFetched && (Date.now() - followingLastFetched.getTime()) < FOLLOWING_CACHE_TTL) {
    return cachedFollowing;
  }

  try {
    const following = await twitter.getFollowing(xHandle, 200);
    cachedFollowing = following.map(u => u.username);
    followingLastFetched = new Date();
    log(`Fetched ${cachedFollowing.length} followed accounts from @${xHandle.replace(/^@/, "")}`, "scout");
    return cachedFollowing;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log(`Failed to fetch following list: ${message}`, "scout");
    return cachedFollowing;
  }
}

async function buildSearchQueries(cfg: Record<string, string>): Promise<string[]> {
  const queries: string[] = [];

  const keywords = cfg.keywords || "";
  if (keywords) {
    const keywordList = keywords.split(",").map(k => k.trim()).filter(Boolean);
    for (const kw of keywordList) {
      queries.push(`${kw} -is:retweet`);
    }
  }

  const manualWatchAccounts: string[] = [];
  const watchAccounts = cfg.watchAccounts || "";
  if (watchAccounts) {
    const accounts = watchAccounts.split(",").map(a => a.trim().replace(/^@/, "")).filter(Boolean);
    manualWatchAccounts.push(...accounts);
  }

  const xHandle = cfg.xHandle || cfg.xProfileUsername || "";
  let followedAccounts: string[] = [];
  if (xHandle) {
    followedAccounts = await getFollowedAccounts(xHandle);
  }

  const allAccounts = new Set([...manualWatchAccounts, ...followedAccounts]);

  if (allAccounts.size > 0) {
    const accountList = Array.from(allAccounts);
    const batchSize = 10;
    for (let i = 0; i < accountList.length; i += batchSize) {
      const batch = accountList.slice(i, i + batchSize);
      const fromParts = batch.map(a => `from:${a}`).join(" OR ");
      queries.push(`(${fromParts}) -is:retweet`);
    }
    log(`Watching ${allAccounts.size} accounts (${manualWatchAccounts.length} manual + ${followedAccounts.length} from following list)`, "scout");
  }

  if (queries.length === 0) {
    queries.push("AI agent builder crypto -is:retweet");
    queries.push("web3 AI tool launch Base -is:retweet");
    log("No watched accounts or keywords configured, using default queries", "scout");
  }

  return queries;
}

async function getExistingTweetUrls(): Promise<Set<string>> {
  const scouts = await storage.getScouts();
  const urls = new Set<string>();
  for (const s of scouts) {
    if (s.tweetUrl) urls.add(s.tweetUrl);
  }
  return urls;
}

interface ScoredTweet {
  project: string;
  ticker: string | null;
  score: number;
  description: string;
  agentNote: string;
  status: string;
}

async function scoreTweetsWithAI(
  tweets: twitter.TweetResult[],
  cfg: Record<string, string>
): Promise<Map<string, ScoredTweet>> {
  const threshold = parseInt(cfg.minThreshold || "85");
  const model = cfg.aiModel || "grok-4-1-fast";

  const builderLookups = await Promise.all(
    tweets.map(async (t) => {
      try {
        return await storage.getBuilderByTwitterHandle(t.authorUsername) || null;
      } catch { return null; }
    })
  );

  const githubSummaries: (string | null)[] = new Array(builderLookups.length).fill(null);
  const ghQueue = builderLookups
    .map((builder, i) => ({ builder, i }))
    .filter(({ builder }) => builder?.githubHandle);

  for (let j = 0; j < ghQueue.length; j += 3) {
    const batch = ghQueue.slice(j, j + 3);
    const results = await Promise.all(
      batch.map(async ({ builder, i }) => {
        try {
          const result = await github.getGithubSummary(builder!.githubHandle!);
          return { i, summary: result.summary || null };
        } catch { return { i, summary: null }; }
      })
    );
    for (const { i, summary } of results) {
      githubSummaries[i] = summary;
    }
  }

  const tweetSummaries = tweets.map((t, i) => {
    const builder = builderLookups[i];
    const ghSummary = githubSummaries[i];
    let summary = `[${i}] @${t.authorUsername}: "${t.text}" (Likes: ${t.metrics.likeCount}, RTs: ${t.metrics.retweetCount}, Replies: ${t.metrics.replyCount})`;
    if (builder?.score) {
      summary += ` [Builder Score: ${builder.score}]`;
    }
    if (ghSummary) {
      summary += ` [GitHub: ${ghSummary}]`;
    } else if (builder?.githubHandle) {
      summary += ` [Has GitHub: github.com/${builder.githubHandle}]`;
    }
    return summary;
  }).join("\n");

  const prompt = `You are BuilderScout, an AI token scout analyzing tweets to find promising builder projects.

Analyze these tweets and identify which ones are about real builder projects (AI apps, agents, tools, protocols, dApps). 
For each relevant tweet, provide a score (0-100) based on:
- Project substance and technical merit (30%)
- Builder credibility and engagement (25%) — if GitHub activity data is provided (repos, stars, recent commits, languages), factor code quality and activity into credibility. A builder with many repos, stars, and recent commits is more credible. Builder Score from Talent Protocol is also a positive signal.
- Community traction (likes, RTs, replies) (20%)
- Relevance to AI/crypto/web3 (25%)

Only include tweets that are actually about a project or builder. Ignore promotions, memes, general commentary.
Minimum threshold for inclusion: ${threshold}/100.

Tweets:
${tweetSummaries}

Respond in JSON format only. No markdown, no explanation. Return an array:
[
  {
    "index": 0,
    "project": "Project Name",
    "ticker": "$TICKER or null",
    "score": 85,
    "description": "Brief description of what the project does",
    "agentNote": "Why this scored well or poorly",
    "status": "Evaluating"
  }
]

If no tweets meet the threshold, return an empty array: []`;

  try {
    const completion = await xai.chat.completions.create({
      model,
      messages: [{ role: "user", content: prompt }],
      max_tokens: 1500,
      temperature: 0.3,
    });

    const usage = completion.usage;
    if (usage) {
      trackInference({
        model,
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        purpose: "tweet-scoring",
      }).catch(() => {});
    }

    const raw = completion.choices[0]?.message?.content || "[]";
    const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const results: Array<ScoredTweet & { index: number }> = JSON.parse(cleaned);

    const scored = new Map<string, ScoredTweet>();
    for (const r of results) {
      if (r.index >= 0 && r.index < tweets.length && r.score >= threshold) {
        scored.set(tweets[r.index].id, {
          project: r.project,
          ticker: r.ticker,
          score: r.score,
          description: r.description,
          agentNote: r.agentNote,
          status: r.status || "Evaluating",
        });
      }
    }

    return scored;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log(`AI scoring error: ${message}`, "scout");
    return new Map();
  }
}

async function runScanCycle() {
  if (scanInProgress) return;
  scanInProgress = true;

  try {
    const cfg = await getConfigMap();

    if (cfg.systemPaused === "true") {
      log("System is paused, skipping scan cycle", "scout");
      scanInProgress = false;
      return;
    }

    log("Starting scan cycle...", "scout");

    const queries = await buildSearchQueries(cfg);
    const existingUrls = await getExistingTweetUrls();
    const allTweets: twitter.TweetResult[] = [];

    for (const query of queries) {
      try {
        const tweets = await twitter.searchTweets(query, 10);
        allTweets.push(...tweets);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Unknown error";
        log(`Search query failed: "${query}" — ${message}`, "scout");
      }
    }

    const uniqueTweets = new Map<string, twitter.TweetResult>();
    for (const t of allTweets) {
      if (!existingUrls.has(t.url) && !uniqueTweets.has(t.id)) {
        uniqueTweets.set(t.id, t);
      }
    }

    const newTweets = Array.from(uniqueTweets.values());
    log(`Found ${newTweets.length} new tweets to evaluate`, "scout");

    if (newTweets.length === 0) {
      lastScanTime = new Date();
      await storage.createHistoryLog({
        action: "Scan completed",
        reason: `No new tweets found across ${queries.length} queries.`,
      });
      scanInProgress = false;
      return;
    }

    log(`Evaluating tweets from: ${Array.from(new Set(newTweets.map(t => `@${t.authorUsername}`))).join(", ")}`, "scout");
    const scored = await scoreTweetsWithAI(newTweets, cfg);
    log(`AI scored ${scored.size}/${newTweets.length} tweets above threshold`, "scout");
    let addedCount = 0;

    for (const tweetId of Array.from(scored.keys())) {
      const scoreData = scored.get(tweetId)!;
      const tweet = uniqueTweets.get(tweetId);
      if (!tweet) continue;

      let talentScore: number | null = null;
      let talentName: string | null = null;
      let githubHandle: string | null = null;
      try {
        const talentData = await talent.getScoreByTwitterHandle(tweet.authorUsername);
        if (talentData?.score?.points) {
          talentScore = talentData.score.points;
        }
        if (talentData?.profile?.displayName) {
          talentName = talentData.profile.displayName;
        }
      } catch (err) {
        console.error(`[Scout] Talent lookup failed for @${tweet.authorUsername}:`, err);
      }

      try {
        const builder = await storage.getBuilderByTwitterHandle(tweet.authorUsername);
        if (builder?.githubHandle) {
          githubHandle = builder.githubHandle;
        }
      } catch {}

      let githubSummaryText: string | null = null;
      if (githubHandle) {
        try {
          const ghResult = await github.getGithubSummary(githubHandle);
          githubSummaryText = ghResult.summary || null;
        } catch {}
      }

      const talentParts: string[] = [];
      if (talentScore) talentParts.push(`Talent Score: ${talentScore}`);
      if (talentName) talentParts.push(`Talent Profile: ${talentName}`);
      if (githubSummaryText) {
        talentParts.push(`GitHub (${githubHandle}): ${githubSummaryText}`);
      } else if (githubHandle) {
        talentParts.push(`GitHub: github.com/${githubHandle}`);
      }
      const finalNote = talentParts.length > 0
        ? `${scoreData.agentNote} | ${talentParts.join(" | ")}`
        : scoreData.agentNote;

      await storage.createScout({
        type: "scout",
        author: `@${tweet.authorUsername}`,
        project: scoreData.project,
        ticker: scoreData.ticker,
        score: scoreData.score,
        status: scoreData.status,
        volume: null,
        description: scoreData.description,
        agentNote: finalNote,
        tweetUrl: tweet.url,
      });

      addedCount++;
    }

    lastScanTime = new Date();

    await storage.createHistoryLog({
      action: "Scan completed",
      reason: `Scanned ${newTweets.length} tweets across ${queries.length} queries. Added ${addedCount} projects above threshold.`,
    });

    log(`Scan complete: ${addedCount} projects added from ${newTweets.length} tweets`, "scout");
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error during scan cycle.";
    log(`Scan cycle error: ${message}`, "scout");
    await storage.createHistoryLog({
      action: "Scan error",
      reason: message,
    });
  } finally {
    scanInProgress = false;
  }
}

export async function evaluateTweetUrl(url: string) {
  const tweetIdMatch = url.match(/status\/(\d+)/);
  if (!tweetIdMatch) {
    throw new Error("Invalid tweet URL. Expected a URL like https://x.com/user/status/123456789");
  }

  const tweetId = tweetIdMatch[1];
  log(`Evaluating single tweet: ${url}`, "scout");

  const tweet = await twitter.getTweetById(tweetId);
  if (!tweet) {
    throw new Error("Could not fetch tweet. It may have been deleted or the URL is invalid.");
  }

  const existingUrls = await getExistingTweetUrls();
  if (existingUrls.has(tweet.url)) {
    throw new Error("This tweet has already been scouted.");
  }

  const cfg = await getConfigMap();
  const scored = await scoreTweetsWithAI([tweet], cfg);

  let scoreData = scored.get(tweet.id);

  if (!scoreData) {
    scoreData = {
      project: "Manual Review",
      ticker: null,
      score: 0,
      description: tweet.text.substring(0, 200),
      agentNote: "This tweet did not meet the AI scoring threshold. Added for manual review.",
      status: "Below Threshold",
    };
  }

  let talentScore: number | null = null;
  let talentName: string | null = null;
  let evalGithubHandle: string | null = null;
  try {
    const talentData = await talent.getScoreByTwitterHandle(tweet.authorUsername);
    if (talentData?.score?.points) {
      talentScore = talentData.score.points;
    }
    if (talentData?.profile?.displayName) {
      talentName = talentData.profile.displayName;
    }
  } catch (err) {
    log(`Talent lookup failed for @${tweet.authorUsername}`, "scout");
  }

  try {
    const builderMatch = await storage.getBuilderByTwitterHandle(tweet.authorUsername);
    if (builderMatch?.githubHandle) {
      evalGithubHandle = builderMatch.githubHandle;
    }
  } catch {}

  let evalGithubSummary: string | null = null;
  if (evalGithubHandle) {
    try {
      const ghResult = await github.getGithubSummary(evalGithubHandle);
      evalGithubSummary = ghResult.summary || null;
    } catch {}
  }

  const talentParts: string[] = [];
  if (talentScore) talentParts.push(`Talent Score: ${talentScore}`);
  if (talentName) talentParts.push(`Talent Profile: ${talentName}`);
  if (evalGithubSummary) {
    talentParts.push(`GitHub (${evalGithubHandle}): ${evalGithubSummary}`);
  } else if (evalGithubHandle) {
    talentParts.push(`GitHub: github.com/${evalGithubHandle}`);
  }
  const finalNote = talentParts.length > 0
    ? `${scoreData.agentNote} | ${talentParts.join(" | ")}`
    : scoreData.agentNote;

  const saved = await storage.createScout({
    type: "scout",
    author: `@${tweet.authorUsername}`,
    project: scoreData.project,
    ticker: scoreData.ticker,
    score: scoreData.score,
    status: scoreData.status,
    volume: null,
    description: scoreData.description,
    agentNote: finalNote,
    tweetUrl: tweet.url,
  });

  await storage.createHistoryLog({
    action: "Manual tweet evaluated",
    reason: `Evaluated tweet from @${tweet.authorUsername}: score ${scoreData.score}/100. ${scoreData.score >= parseInt(cfg.minThreshold || "85") ? "Above" : "Below"} threshold.`,
  });

  log(`Tweet evaluated: @${tweet.authorUsername} scored ${scoreData.score}/100`, "scout");

  return saved;
}

export async function triggerManualScan() {
  if (scanInProgress) {
    throw new Error("A scan is already in progress. Please wait.");
  }
  await runScanCycle();
  return {
    message: "Manual scan completed.",
    lastScanTime: lastScanTime?.toISOString() || null,
  };
}
