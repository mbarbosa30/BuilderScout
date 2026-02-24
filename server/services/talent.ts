const TALENT_API_BASE = "https://api.talentprotocol.com";

function getApiKey(): string {
  const key = process.env.TALENT_API_KEY;
  if (!key) {
    throw new Error("TALENT_API_KEY is not configured");
  }
  return key;
}

export interface TalentProfile {
  id: string;
  displayName: string;
  name: string;
  bio: string;
  location: string;
  imageUrl: string;
  mainWallet: string;
  humanCheckmark: boolean;
  ens: string;
  rankPosition: number | null;
  tags: string[];
  mainRole: string;
}

export interface TalentScore {
  slug: string;
  points: number;
  rankPosition: number | null;
  lastCalculatedAt: string | null;
}

export async function getProfile(id: string, accountSource?: string): Promise<TalentProfile | null> {
  const apiKey = getApiKey();
  try {
    const params = new URLSearchParams({ id });
    if (accountSource && ["wallet", "github", "farcaster"].includes(accountSource)) {
      params.set("account_source", accountSource);
    }
    const res = await fetch(`${TALENT_API_BASE}/profile?${params}`, {
      headers: { "X-API-KEY": apiKey },
    });
    if (!res.ok) {
      if (res.status === 404 && !accountSource) {
        const searchResult = await searchByIdentity(id, 1);
        if (searchResult.profiles.length > 0) return searchResult.profiles[0];
      }
      return null;
    }
    const data = await res.json();
    if (!data.profile) return null;
    return mapProfile(data.profile);
  } catch {
    return null;
  }
}

export async function getScore(id: string, accountSource?: string, scorerSlug?: string): Promise<TalentScore | null> {
  const apiKey = getApiKey();
  try {
    const params = new URLSearchParams({ id });
    if (accountSource && ["wallet", "github", "farcaster"].includes(accountSource)) {
      params.set("account_source", accountSource);
    }
    if (scorerSlug) params.set("scorer_slug", scorerSlug);
    const res = await fetch(`${TALENT_API_BASE}/score?${params}`, {
      headers: { "X-API-KEY": apiKey },
    });
    if (!res.ok) {
      if (res.status === 404 && !accountSource) {
        const searchResult = await searchByIdentity(id, 1);
        if (searchResult.profiles.length > 0 && searchResult.profiles[0].mainWallet) {
          const retryParams = new URLSearchParams({ id: searchResult.profiles[0].mainWallet });
          if (scorerSlug) retryParams.set("scorer_slug", scorerSlug);
          const retryRes = await fetch(`${TALENT_API_BASE}/score?${retryParams}`, {
            headers: { "X-API-KEY": apiKey },
          });
          if (retryRes.ok) {
            const retryData = await retryRes.json();
            if (retryData.score) {
              return {
                slug: retryData.score.slug || "builder_score",
                points: retryData.score.points || 0,
                rankPosition: retryData.score.rank_position ?? null,
                lastCalculatedAt: retryData.score.last_calculated_at ?? null,
              };
            }
          }
        }
      }
      return null;
    }
    const data = await res.json();
    if (!data.score) return null;
    return {
      slug: data.score.slug || "builder_score",
      points: data.score.points || 0,
      rankPosition: data.score.rank_position ?? null,
      lastCalculatedAt: data.score.last_calculated_at ?? null,
    };
  } catch {
    return null;
  }
}

export async function searchProfiles(query: Record<string, any>, page = 1, perPage = 25): Promise<{ profiles: TalentProfile[]; total: number }> {
  const apiKey = getApiKey();
  try {
    const params = new URLSearchParams({
      query: JSON.stringify(query),
      page: String(page),
      per_page: String(perPage),
    });
    const res = await fetch(`${TALENT_API_BASE}/search/advanced/profiles?${params}`, {
      headers: { "X-API-KEY": apiKey },
    });
    if (!res.ok) return { profiles: [], total: 0 };
    const data = await res.json();
    return {
      profiles: (data.profiles || []).map(mapProfile),
      total: data.pagination?.total || 0,
    };
  } catch {
    return { profiles: [], total: 0 };
  }
}

export async function searchByIdentity(identity: string, page = 1): Promise<{ profiles: TalentProfile[]; total: number }> {
  return searchProfiles({ identity }, page);
}

async function getScoreDirect(id: string, scorerSlug?: string): Promise<TalentScore | null> {
  const apiKey = getApiKey();
  try {
    const params = new URLSearchParams({ id });
    if (scorerSlug) params.set("scorer_slug", scorerSlug);
    const res = await fetch(`${TALENT_API_BASE}/score?${params}`, {
      headers: { "X-API-KEY": apiKey },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.score) return null;
    return {
      slug: data.score.slug || "builder_score",
      points: data.score.points || 0,
      rankPosition: data.score.rank_position ?? null,
      lastCalculatedAt: data.score.last_calculated_at ?? null,
    };
  } catch {
    return null;
  }
}

export async function getScoreByTwitterHandle(handle: string): Promise<{ profile: TalentProfile | null; score: TalentScore | null }> {
  const cleanHandle = handle.replace(/^@/, "");
  console.log(`[Talent] Looking up X handle: @${cleanHandle}`);

  let result = await searchProfiles({ identity: `twitter:${cleanHandle}`, exactMatch: true }, 1, 1);
  if (result.profiles.length === 0) {
    result = await searchProfiles({ identity: `twitter:${cleanHandle}` }, 1, 1);
  }
  if (result.profiles.length === 0) {
    result = await searchProfiles({ identity: `x:${cleanHandle}` }, 1, 1);
  }
  if (result.profiles.length === 0) {
    console.log(`[Talent] No profile found for @${cleanHandle}`);
    return { profile: null, score: null };
  }

  const profile = result.profiles[0];
  console.log(`[Talent] Found profile for @${cleanHandle}: "${profile.displayName}" (id: ${profile.id}, wallet: ${profile.mainWallet || "none"})`);

  let score: TalentScore | null = null;
  if (profile.id) {
    score = await getScoreDirect(profile.id);
  }
  if (!score && profile.mainWallet) {
    score = await getScoreDirect(profile.mainWallet);
  }

  if (score) {
    console.log(`[Talent] Score for @${cleanHandle}: ${score.points} points (rank: ${score.rankPosition ?? "unranked"})`);
  } else {
    console.log(`[Talent] No score found for @${cleanHandle}`);
  }

  return { profile, score };
}

export async function getTopBuilders(page = 1, perPage = 25): Promise<{ profiles: TalentProfile[]; total: number }> {
  return searchProfiles({ humanCheckmark: true }, page, perPage);
}

function mapProfile(p: any): TalentProfile {
  return {
    id: p.id || "",
    displayName: p.display_name || "",
    name: p.name || "",
    bio: p.bio || "",
    location: p.location || "",
    imageUrl: p.image_url || "",
    mainWallet: p.main_wallet_address || "",
    humanCheckmark: p.human_checkmark || false,
    ens: p.ens || "",
    rankPosition: p.rank_position ?? null,
    tags: p.tags || [],
    mainRole: p.main_role || "",
  };
}

export function isConfigured(): boolean {
  return !!process.env.TALENT_API_KEY;
}
