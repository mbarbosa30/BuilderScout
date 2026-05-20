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
