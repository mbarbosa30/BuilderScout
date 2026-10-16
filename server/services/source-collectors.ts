import type { Builder } from "@shared/schema";
import {
  credentialFeatures, measurement, type Source, type SourceAttempt, type Feature,
} from "@shared/source-features";
import { sourceIdentity } from "./source-evidence";
import { getBuilderCredentials } from "./talent";
import { githubFetch, type GithubRepo } from "./github";
import { computeDomainCredentials } from "./traction";
import { db } from "../db";
import { sql } from "drizzle-orm";

export class SourceFetchError extends Error {
  constructor(message: string, public status: SourceAttempt["status"] = "failed") { super(message); }
}

async function json(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new SourceFetchError(`Provider HTTP ${res.status}`, res.status === 404 ? "not_found" : "failed");
  return res.json();
}

/** Discovery is itself a timed, identity-bound GitHub observation, not a guessed domain/name. */
async function projectsFor(builder: Builder): Promise<any[]> {
  const result = await db.execute(sql`
    SELECT raw FROM builder_source_observations WHERE builder_id=${builder.id}
      AND source='github' AND status='success' AND identity->>'key'=${sourceIdentity(builder, "github").key}
      AND fetched_at > now()-interval '7 days' ORDER BY available_at DESC,id DESC LIMIT 1`);
  const raw = result.rows[0]?.raw as { repositories?: unknown } | undefined;
  if (!Array.isArray(raw?.repositories)) throw new SourceFetchError("Fresh, identity-matched GitHub project discovery required", "unavailable");
  return raw.repositories.filter(r => !r.fork).slice(0, 5);
}

export async function collectSource(builder: Builder, source: Source): Promise<{ attempt: SourceAttempt; patch: Record<string, unknown> }> {
  const identity = sourceIdentity(builder, source);
  let raw: Record<string, unknown> = {};
  let patch: Record<string, unknown> = {};
  let features: Record<string, Feature> = {};
  let status: SourceAttempt["status"] = "success";
  if (!identity.key) throw new SourceFetchError("No explicitly linked source identity", "unavailable");
  if (source === "talent") {
    const creds = await getBuilderCredentials(builder.talentId);
    patch = creds as unknown as Record<string, unknown>;
    features = credentialFeatures(patch, source);
    const clocks = patch._sourceClocks as Record<string, string | null> | undefined;
    for (const [key, feature] of Object.entries(features)) feature.eventAt = clocks?.[key] ?? null;
    raw = { dataPoints: patch._sourceDataPoints ?? [], metrics: Object.fromEntries(Object.entries(patch).filter(([key]) => !key.startsWith("_"))) };
  } else if (source === "github") {
    const [profile, repos] = await Promise.all([
      githubFetch(`/users/${encodeURIComponent(identity.key)}`),
      githubFetch(`/users/${encodeURIComponent(identity.key)}/repos?sort=pushed&per_page=20&type=owner`),
    ]);
    if (!profile || !Array.isArray(repos)) throw new SourceFetchError("GitHub profile or repository fetch failed");
    if (String(profile.login).toLowerCase() !== identity.key ||
        repos.some(r => String(r.owner?.login).toLowerCase() !== identity.key)) {
      throw new SourceFetchError("GitHub response identity mismatch", "identity_mismatch");
    }
    const owned = repos.filter(r => !r.fork);
    const selected = owned.map(r => ({
      name: r.name, fullName: r.full_name, stars: r.stargazers_count, forks: r.forks_count,
      homepage: r.homepage, url: r.html_url, language: r.language, description: r.description,
      topics: r.topics, fork: false, pushedAt: r.pushed_at,
    }));
    raw = { profile: { id: profile.id, login: profile.login, publicRepos: profile.public_repos, followers: profile.followers }, repositories: selected };
    features = {
      githubRepositories: measurement(profile.public_repos),
      githubFollowers: measurement(profile.followers),
      githubSampledStars: measurement(owned.every(r => Number.isFinite(r.stargazers_count)) ?
        owned.reduce((n, r) => n + r.stargazers_count, 0) : null, "count", "20_most_recent_owned_nonfork_repos"),
      githubSampledForks: measurement(owned.every(r => Number.isFinite(r.forks_count)) ?
        owned.reduce((n, r) => n + r.forks_count, 0) : null, "count", "20_most_recent_owned_nonfork_repos"),
    };
    const domainPatch = computeDomainCredentials(selected.map(r => ({
      ...r, isFork: false, forks: r.forks, openIssues: 0,
    })) as GithubRepo[]);
    features = { ...features, ...credentialFeatures(domainPatch, "github") };
    patch = { githubRepositories: profile.public_repos, githubFollowers: profile.followers, ...domainPatch };
  } else if (source === "farcaster") {
    const data = await json(`https://api.warpcast.com/v2/user-by-username?username=${encodeURIComponent(identity.key)}`);
    const user = data?.result?.user;
    if (!user) throw new SourceFetchError("Farcaster user not found", "not_found");
    if (String(user.username).toLowerCase() !== identity.key) throw new SourceFetchError("Farcaster response identity mismatch", "identity_mismatch");
    raw = { fid: user.fid, username: user.username, followers: user.followerCount, casts: user.profile?.castCount?.count };
    patch = { farcasterFollowers: raw.followers, farcasterCasts: raw.casts, farcasterEnrichedAt: new Date().toISOString() };
    features = credentialFeatures({ farcasterFollowers: raw.followers ?? null, farcasterCasts: raw.casts ?? null }, source);
  } else if (source === "base") {
    if (!process.env.ALCHEMY_API_KEY) throw new SourceFetchError("Existing Base RPC configuration is unavailable", "unavailable");
    if (!/^0x[0-9a-f]{40}$/.test(identity.key)) throw new SourceFetchError("Invalid wallet identity", "identity_mismatch");
    const rpc = async (method: string, params: unknown[]) => {
      const response = await json(`https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      if (response.error || !/^0x[0-9a-f]+$/i.test(response.result)) throw new SourceFetchError(`Invalid Base ${method} response`);
      return response.result as string;
    };
    const [chain, block] = await Promise.all([rpc("eth_chainId", []), rpc("eth_blockNumber", [])]);
    if (BigInt(chain) !== BigInt(8453)) throw new SourceFetchError("RPC is not Base mainnet", "identity_mismatch");
    const [balance, nonce] = await Promise.all([
      rpc("eth_getBalance", [identity.key, block]), rpc("eth_getTransactionCount", [identity.key, block]),
    ]);
    raw = { chainId: 8453, block, wei: BigInt(balance).toString(), nonce: BigInt(nonce).toString() };
    const txCount = BigInt(nonce) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(BigInt(nonce)) : null;
    patch = { directEthBalance: Number(BigInt(balance)) / 1e18, directTxCount: txCount, directEnrichedAt: new Date().toISOString() };
    features = {
      directEthBalance: measurement(patch.directEthBalance, "ETH", `base_block:${block}`),
      directTxCount: measurement(txCount, "count", `base_block:${block}`),
    };
  } else if (source === "x") {
    throw new SourceFetchError("X is manual-only; automatic refresh does not spend API credits", "unavailable");
  } else {
    const repos = await projectsFor(builder);
    if (!repos.length) throw new SourceFetchError("No owned projects discovered", "unavailable");
    const values: { key: string; value: unknown; eventAt?: string | null }[] = [];
    const errors: string[] = [];
    let checked = 0;
    if (source === "npm") {
      for (const repo of repos) {
        // Package association must come from this builder's owned repository, not a name guess.
        const manifest = await githubFetch(`/repos/${encodeURIComponent(identity.key)}/${encodeURIComponent(repo.name)}/contents/package.json`);
        if (!manifest?.content) { errors.push(`Package discovery unavailable for ${repo.name}`); continue; }
        let name: unknown;
        try { name = JSON.parse(Buffer.from(manifest.content, "base64").toString()).name; } catch { errors.push("Invalid package manifest"); continue; }
        if (typeof name !== "string" || !name) continue;
        checked++;
        try {
          const registry = await json(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`);
          const registryRepo = typeof registry.repository === "string" ? registry.repository : registry.repository?.url;
          const canonical = (url: string) => url.toLowerCase().replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/\.git$/, "").replace(/\/$/, "");
          if (typeof registryRepo !== "string" || canonical(registryRepo) !== canonical(String(repo.url))) {
            errors.push(`npm repository identity mismatch for ${name}`);
            continue;
          }
          const data = await json(`https://api.npmjs.org/downloads/point/last-month/${encodeURIComponent(name)}`);
          if (!Number.isFinite(data.downloads) || data.downloads < 0) throw new Error("Invalid npm measurement");
          if (values.some(v => v.key === name)) continue;
          values.push({ key: name, value: data.downloads, eventAt: data.end ? `${data.end}T00:00:00Z` : null });
          raw[name] = { downloads: data.downloads, start: data.start, end: data.end, repo: repo.url, registryRepository: registryRepo };
        } catch { errors.push(`npm lookup failed for ${name}`); }
      }
      // Only a complete sample has a meaningful aggregate. Partial individual values remain in raw.
      features.npmMonthlyDownloads = measurement(values.length && !errors.length ?
        values.reduce((sum, v) => sum + Number(v.value), 0) : null, "downloads", "last_month:owned_project_sample");
    } else if (source === "hackernews") {
      const matches = new Map<string, { points: number; url: string }>();
      for (const repo of repos.slice(0, 3)) {
        checked++;
        try {
          const data = await json(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(repo.url)}&tags=story&hitsPerPage=100`);
          if (!Array.isArray(data.hits)) throw new Error("Invalid Hacker News response");
          for (const hit of data.hits) {
            const url = String(hit.url ?? "").replace(/\/$/, "").toLowerCase();
            if (url !== String(repo.url).replace(/\/$/, "").toLowerCase()) continue;
            matches.set(String(hit.objectID), { points: hit.points, url });
          }
        } catch { errors.push("Hacker News search failed"); }
      }
      raw = { matches: Array.from(matches.entries()), scope: repos.slice(0, 3).map(r => r.url) };
      features.hnMatchedStories = measurement(errors.length ? null : matches.size, "stories", "top100_search_results:3_owned_projects");
      features.hnMatchedPoints = measurement(errors.length || Array.from(matches.values()).some(m => !Number.isFinite(m.points)) ? null :
        Array.from(matches.values()).reduce((sum, m) => sum + m.points, 0), "points", "top100_search_results:3_owned_projects");
    } else {
      const domains = Array.from(new Set<string>(repos.flatMap(r => {
        try {
          const url = new URL(r.homepage);
          return /^https?:$/.test(url.protocol) && !/^(localhost|127\.|10\.|192\.168\.)/.test(url.hostname) ? [url.hostname.toLowerCase()] : [];
        } catch { return []; }
      })));
      for (const domain of domains) {
        checked++;
        try {
          if (source === "tranco") {
            const data = await json(`https://tranco-list.eu/api/ranks/domain/${encodeURIComponent(domain)}`);
            if (!Array.isArray(data.ranks)) throw new Error("Invalid Tranco response");
            const rank = data.ranks[0];
            values.push({ key: domain, value: rank?.rank ?? null, eventAt: rank?.date ? `${rank.date}T00:00:00Z` : null });
            raw[domain] = data.ranks.slice(0, 1);
          } else {
            const data = await json(`https://archive.org/wayback/available?url=${encodeURIComponent(domain)}`);
            if (!data.archived_snapshots || typeof data.archived_snapshots !== "object") throw new Error("Invalid Wayback response");
            const closest = data.archived_snapshots.closest;
            if (closest && typeof closest.available !== "boolean") throw new Error("Invalid archive availability");
            values.push({ key: domain, value: closest?.available ?? false });
            raw[domain] = data.archived_snapshots;
          }
        } catch { errors.push(`${source} lookup failed for ${domain}`); }
      }
      if (source === "tranco") {
        const ranks = values.map(v => v.value).filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
        features.trancoBestRank = measurement(!errors.length && ranks.length ? Math.min(...ranks) : null, "rank", "latest_list:owned_domains");
      } else {
        features.waybackAvailable = measurement(!errors.length && values.length ? values.some(v => v.value === true) : null, "boolean", "latest_lookup:owned_domains");
      }
    }
    raw = { ...raw, lookups: values, errors, checked };
    if (!checked) status = "unavailable";
    else if (errors.length) status = Object.values(features).some(f => f.status === "observed") ? "partial" : "failed";
  }
  if (status === "success" && Object.keys(features).length && !Object.values(features).some(f => f.status === "observed")) status = "partial";
  return {
    attempt: { source, identity, status, fetchedAt: new Date().toISOString(), raw, features,
      ...(status !== "success" ? { error: `Incomplete ${source} evidence; inspect raw lookup outcomes` } : {}) },
    patch,
  };
}
