import TwitterApiModule, { type TwitterApi as TwitterApiType } from "twitter-api-v2";
const TwitterApi = (TwitterApiModule as any).default || TwitterApiModule;

function getClient(): TwitterApiType {
  const bearerToken = process.env.X_BEARER_TOKEN;
  if (!bearerToken) {
    throw new Error("X_BEARER_TOKEN is not configured");
  }
  return new TwitterApi(bearerToken);
}

function getUserClient(): TwitterApiType {
  const appKey = process.env.X_API_KEY;
  const appSecret = process.env.X_API_SECRET;
  const accessToken = process.env.X_ACCESS_TOKEN;
  const accessSecret = process.env.X_ACCESS_SECRET;

  if (!appKey || !appSecret || !accessToken || !accessSecret) {
    throw new Error("X API user credentials are not fully configured (X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET)");
  }

  return new TwitterApi({
    appKey,
    appSecret,
    accessToken,
    accessSecret,
  });
}

export interface TweetResult {
  id: string;
  text: string;
  authorId: string;
  authorUsername: string;
  authorName: string;
  createdAt: string;
  metrics: {
    likeCount: number;
    retweetCount: number;
    replyCount: number;
    quoteCount: number;
  };
  url: string;
}

export async function searchTweets(query: string, maxResults = 10): Promise<TweetResult[]> {
  const client = getClient();
  const roClient = client.readOnly;

  const result = await roClient.v2.search(query, {
    max_results: Math.min(Math.max(maxResults, 10), 100),
    "tweet.fields": ["created_at", "public_metrics", "author_id"],
    expansions: ["author_id"],
    "user.fields": ["username", "name"],
  });

  const users = new Map<string, { username: string; name: string }>();
  if (result.includes?.users) {
    for (const user of result.includes.users) {
      users.set(user.id, { username: user.username, name: user.name });
    }
  }

  const tweets: TweetResult[] = [];
  for (const tweet of result.data?.data || []) {
    const author = users.get(tweet.author_id || "") || { username: "unknown", name: "Unknown" };
    tweets.push({
      id: tweet.id,
      text: tweet.text,
      authorId: tweet.author_id || "",
      authorUsername: author.username,
      authorName: author.name,
      createdAt: tweet.created_at || new Date().toISOString(),
      metrics: {
        likeCount: tweet.public_metrics?.like_count || 0,
        retweetCount: tweet.public_metrics?.retweet_count || 0,
        replyCount: tweet.public_metrics?.reply_count || 0,
        quoteCount: tweet.public_metrics?.quote_count || 0,
      },
      url: `https://x.com/${author.username}/status/${tweet.id}`,
    });
  }

  return tweets;
}

export async function postReply(tweetId: string, text: string): Promise<{ id: string; text: string }> {
  const client = getUserClient();
  const result = await client.v2.reply(text, tweetId);
  return {
    id: result.data.id,
    text: result.data.text,
  };
}

export async function sendDM(userId: string, text: string): Promise<{ eventId: string }> {
  const client = getUserClient();
  const result = await client.v2.sendDmInConversation(userId, { text }) as any;
  return {
    eventId: result.data?.dm_event_id || result.dm_event_id || "sent",
  };
}

export interface UserEngagement {
  id: string;
  name: string;
  username: string;
  followersCount: number;
  followingCount: number;
  tweetCount: number;
  // Velocity & trend signals
  likeVelocity: number;       // likes per day across sampled tweets
  engagementRate: number;     // likes / impressions (content quality regardless of follower count)
  tweetsPerWeek: number;      // posting frequency
  momentum: number;           // ratio: recent 5 avg likes / older 5 avg likes (>1 = growing)
  recentTweetCount: number;
  lastTweetAt: string | null;
}

export async function getUserWithEngagement(username: string): Promise<UserEngagement | null> {
  const client = getClient();
  const handle = username.replace(/^@/, "");
  try {
    const userResult = await client.v2.userByUsername(handle, {
      "user.fields": ["public_metrics", "name"],
    });
    if (!userResult.data) return null;

    const user = userResult.data;
    const followersCount = user.public_metrics?.followers_count || 0;
    const followingCount = user.public_metrics?.following_count || 0;
    const tweetCount = user.public_metrics?.tweet_count || 0;

    let likeVelocity = 0, engagementRate = 0, tweetsPerWeek = 0, momentum = 1;
    let recentTweetCount = 0;
    let lastTweetAt: string | null = null;

    try {
      const timeline = await client.v2.userTimeline(user.id, {
        max_results: 20,
        "tweet.fields": ["created_at", "public_metrics"],
        exclude: ["retweets", "replies"],
      });
      const tweets = (timeline.data?.data || [])
        .filter(t => t.created_at)
        .sort((a, b) => new Date(b.created_at!).getTime() - new Date(a.created_at!).getTime());

      recentTweetCount = tweets.length;

      if (tweets.length > 0) {
        lastTweetAt = tweets[0].created_at!;

        const totals = tweets.reduce((acc, t) => ({
          likes: acc.likes + (t.public_metrics?.like_count || 0),
          impressions: acc.impressions + (t.public_metrics?.impression_count || 0),
        }), { likes: 0, impressions: 0 });

        // Span in days between newest and oldest sampled tweet
        const newestMs = new Date(tweets[0].created_at!).getTime();
        const oldestMs = new Date(tweets[tweets.length - 1].created_at!).getTime();
        const spanDays = Math.max((newestMs - oldestMs) / (1000 * 60 * 60 * 24), 1);

        likeVelocity = totals.likes / spanDays;
        engagementRate = totals.impressions > 0 ? totals.likes / totals.impressions : 0;
        tweetsPerWeek = (tweets.length / spanDays) * 7;

        // Momentum: avg likes of most recent 5 vs oldest 5 in the sample
        const avg = (arr: typeof tweets) =>
          arr.length === 0 ? 0 : arr.reduce((s, t) => s + (t.public_metrics?.like_count || 0), 0) / arr.length;
        const recentAvg = avg(tweets.slice(0, 5));
        const olderAvg = avg(tweets.slice(-5));
        momentum = (recentAvg + 1) / (olderAvg + 1); // +1 avoids div-by-zero; >1 = growing
      }
    } catch {
      // Timeline may be restricted — followers-only fallback
    }

    return { id: user.id, name: user.name, username: user.username, followersCount, followingCount, tweetCount, likeVelocity, engagementRate, tweetsPerWeek, momentum, recentTweetCount, lastTweetAt };
  } catch (err: any) {
    const code = err?.code ?? err?.status ?? err?.response?.status;
    const detail = err?.data?.detail || err?.data?.title || err?.message || String(err);
    if (code === 402) {
      throw Object.assign(new Error(`X API billing error (HTTP 402): ${detail}`), { xBillingError: true });
    }
    if (code === 429) {
      throw Object.assign(new Error(`X API rate limited (HTTP 429)`), { xRateLimited: true });
    }
    console.warn(`[Twitter] getUserWithEngagement @${handle} failed${code ? ` (HTTP ${code})` : ""}: ${detail}`);
    return null;
  }
}

export async function getUserByUsername(username: string): Promise<{ id: string; name: string; username: string; followersCount: number } | null> {
  const client = getClient();
  const handle = username.replace(/^@/, "");
  try {
    const result = await client.v2.userByUsername(handle, {
      "user.fields": ["public_metrics", "name"],
    });
    if (!result.data) {
      console.warn(`[Twitter] userByUsername @${handle}: API returned no data (user may not exist or be suspended)`);
      return null;
    }
    return {
      id: result.data.id,
      name: result.data.name,
      username: result.data.username,
      followersCount: result.data.public_metrics?.followers_count || 0,
    };
  } catch (err: any) {
    // Surface the actual failure mode (429 rate limit, 401 auth, 404, etc.)
    // so background X jobs degrade visibly rather than silently returning null.
    const code = err?.code ?? err?.status ?? err?.response?.status;
    const detail = err?.data?.detail || err?.data?.title || err?.message || String(err);
    // 402 = account has no API credits — throw so callers can bail out early
    // instead of retrying across every builder.
    if (code === 402) {
      throw Object.assign(new Error(`X API billing error (HTTP 402): ${detail}`), { xBillingError: true });
    }
    console.warn(`[Twitter] userByUsername @${handle} failed${code ? ` (HTTP ${code})` : ""}: ${detail}`);
    return null;
  }
}

export async function getFollowing(username: string, maxResults = 100): Promise<Array<{ id: string; username: string; name: string }>> {
  const client = getClient();
  const handle = username.replace(/^@/, "");

  try {
    const userResult = await client.v2.userByUsername(handle);
    if (!userResult.data) {
      console.log(`[Twitter] User @${handle} not found`);
      return [];
    }

    const userId = userResult.data.id;
    const following: Array<{ id: string; username: string; name: string }> = [];

    const result = await client.v2.following(userId, {
      max_results: Math.min(maxResults, 1000),
      "user.fields": ["username", "name"],
    });

    if (result.data) {
      for (const user of result.data) {
        following.push({
          id: user.id,
          username: user.username,
          name: user.name,
        });
      }
    }

    console.log(`[Twitter] Found ${following.length} accounts that @${handle} follows`);
    return following;
  } catch (err: any) {
    console.error(`[Twitter] Error fetching following for @${handle}:`, err.message);
    return [];
  }
}

export async function getTweetById(tweetId: string): Promise<TweetResult | null> {
  const client = getClient();
  try {
    const result = await client.v2.singleTweet(tweetId, {
      "tweet.fields": ["created_at", "public_metrics", "author_id"],
      expansions: ["author_id"],
      "user.fields": ["username", "name"],
    });

    if (!result.data) return null;

    const tweet = result.data;
    let author = { username: "unknown", name: "Unknown" };
    if (result.includes?.users?.[0]) {
      author = {
        username: result.includes.users[0].username,
        name: result.includes.users[0].name,
      };
    }

    return {
      id: tweet.id,
      text: tweet.text,
      authorId: tweet.author_id || "",
      authorUsername: author.username,
      authorName: author.name,
      createdAt: tweet.created_at || new Date().toISOString(),
      metrics: {
        likeCount: tweet.public_metrics?.like_count || 0,
        retweetCount: tweet.public_metrics?.retweet_count || 0,
        replyCount: tweet.public_metrics?.reply_count || 0,
        quoteCount: tweet.public_metrics?.quote_count || 0,
      },
      url: `https://x.com/${author.username}/status/${tweet.id}`,
    };
  } catch (err: any) {
    console.error(`[Twitter] Error fetching tweet ${tweetId}:`, err.message);
    return null;
  }
}

export function isConfigured(): { read: boolean; write: boolean } {
  return {
    read: !!process.env.X_BEARER_TOKEN,
    write: !!(process.env.X_API_KEY && process.env.X_API_SECRET && process.env.X_ACCESS_TOKEN && process.env.X_ACCESS_SECRET),
  };
}
