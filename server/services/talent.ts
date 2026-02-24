const TALENT_API_BASE = "https://api.talentprotocol.com/api/v2";

function getApiKey(): string {
  const key = process.env.TALENT_API_KEY;
  if (!key) {
    throw new Error("TALENT_API_KEY is not configured");
  }
  return key;
}

export interface TalentPassport {
  passportId: number;
  score: number;
  activityScore: number;
  identityScore: number;
  skillsScore: number;
  humanCheckmark: boolean;
  lastCalculatedAt: string;
  mainWallet: string;
  displayName: string;
  bio: string;
  location: string;
  tags: string[];
}

export async function getPassportByWallet(walletAddress: string): Promise<TalentPassport | null> {
  const apiKey = getApiKey();
  try {
    const res = await fetch(`${TALENT_API_BASE}/passports/${walletAddress}`, {
      headers: { "X-API-KEY": apiKey },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const p = data.passport;
    if (!p) return null;
    return mapPassport(p);
  } catch {
    return null;
  }
}

export async function searchPassports(query: string): Promise<TalentPassport[]> {
  const apiKey = getApiKey();
  try {
    const res = await fetch(`${TALENT_API_BASE}/passports?keyword=${encodeURIComponent(query)}`, {
      headers: { "X-API-KEY": apiKey },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.passports || []).map(mapPassport);
  } catch {
    return [];
  }
}

export async function getTopBuilders(page = 1, perPage = 20): Promise<{ passports: TalentPassport[]; total: number }> {
  const apiKey = getApiKey();
  try {
    const res = await fetch(`${TALENT_API_BASE}/passports?page=${page}&per_page=${perPage}`, {
      headers: { "X-API-KEY": apiKey },
    });
    if (!res.ok) return { passports: [], total: 0 };
    const data = await res.json();
    return {
      passports: (data.passports || []).map(mapPassport),
      total: data.pagination?.total || 0,
    };
  } catch {
    return { passports: [], total: 0 };
  }
}

function mapPassport(p: any): TalentPassport {
  return {
    passportId: p.passport_id,
    score: p.score || 0,
    activityScore: p.activity_score || 0,
    identityScore: p.identity_score || 0,
    skillsScore: p.skills_score || 0,
    humanCheckmark: p.human_checkmark || false,
    lastCalculatedAt: p.last_calculated_at || "",
    mainWallet: p.main_wallet || "",
    displayName: p.passport_profile?.display_name || "",
    bio: p.passport_profile?.bio || "",
    location: p.passport_profile?.location || "",
    tags: p.passport_profile?.tags || [],
  };
}

export function isConfigured(): boolean {
  return !!process.env.TALENT_API_KEY;
}
