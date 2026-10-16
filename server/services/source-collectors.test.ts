import { afterEach, describe, expect, it, vi } from "vitest";
import type { Builder } from "@shared/schema";

const mocks = vi.hoisted(() => ({ github: vi.fn(), execute: vi.fn() }));
vi.mock("./github", () => ({ githubFetch: mocks.github }));
vi.mock("./talent", () => ({ getBuilderCredentials: vi.fn() }));
vi.mock("../db", () => ({ db: { execute: mocks.execute } }));
import { collectSource } from "./source-collectors";

const builder = {
  id: 1, talentId: "t", githubHandle: "builder", credentials: { farcasterHandle: "builder" },
} as unknown as Builder;
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("strict provider collector contracts", () => {
  it("rejects guessed Farcaster identities and does not make up missing cast counts", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ result: { user: { username: "builder", followerCount: 0 } } }),
    }));
    const result = await collectSource(builder, "farcaster");
    expect(result.attempt.features.farcasterFollowers).toMatchObject({ value: 0, status: "observed" });
    expect(result.attempt.features.farcasterCasts).toMatchObject({ value: null, status: "missing" });
    await expect(collectSource({ ...builder, credentials: null, twitterHandle: "builder" }, "farcaster")).rejects.toMatchObject({ status: "unavailable" });
  });
  it("rejects mismatched usernames and HTTP failures instead of treating them as zero", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ result: { user: { username: "other", followerCount: 10 } } }),
    }));
    await expect(collectSource(builder, "farcaster")).rejects.toMatchObject({ status: "identity_mismatch" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    await expect(collectSource(builder, "farcaster")).rejects.toMatchObject({ status: "failed" });
  });
  it("keeps GitHub sample stars semantically separate from a global star count", async () => {
    mocks.github.mockImplementation(async path => path.includes("/repos?") ? [
      { owner: { login: "builder" }, name: "repo", full_name: "builder/repo", stargazers_count: 3, forks_count: 1, html_url: "https://github.com/builder/repo" },
    ] : { login: "builder", public_repos: 12, followers: 0 });
    const result = await collectSource(builder, "github");
    expect(result.attempt.features.githubSampledStars).toMatchObject({ value: 3, window: "20_most_recent_owned_nonfork_repos" });
    expect(result.patch.githubStars).toBeUndefined();
    expect(result.patch.githubRepositories).toBe(12);
  });
  it("accepts npm zero only after matching the package registry back to an owned repository", async () => {
    mocks.execute.mockResolvedValue({ rows: [{ raw: { repositories: [{ name: "repo", url: "https://github.com/builder/repo" }] } }] });
    mocks.github.mockResolvedValue({ content: Buffer.from('{"name":"test-package"}').toString("base64") });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async url => ({
      ok: true, json: async () => String(url).includes("registry.npmjs") ?
        { repository: { url: "git+https://github.com/builder/repo.git" } } :
        { downloads: 0, start: "2026-09-15", end: "2026-10-14" },
    })));
    const valid = await collectSource(builder, "npm");
    expect(valid.attempt.features.npmMonthlyDownloads).toMatchObject({ value: 0, status: "observed" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ repository: { url: "https://github.com/someone/else" } }),
    }));
    const mismatch = await collectSource(builder, "npm");
    expect(mismatch.attempt.status).toBe("failed");
    expect(mismatch.attempt.features.npmMonthlyDownloads.value).toBeNull();
  });
});
