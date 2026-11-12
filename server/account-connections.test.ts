import express from "express";
import { createServer, type Server } from "http";
import { randomUUID } from "crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { setupAuth, registerAuthRoutes } from "./auth";
import { db } from "./db";
import { builders, builderSourceState, builderSourceObservations } from "@shared/schema";
import { users, emailVerifications } from "@shared/models/auth";
import { isLocalProfileId, validNewPassword, canRemoveLogin } from "@shared/account-policy";
import { githubProof } from "./account-connections";
import { storage } from "./storage";
import { enrichMissingDomainScores } from "./services/builder-snapshots";
import * as traction from "./services/traction";
import { getCredNumZero, computeBqi, buildPopulationArrays } from "./services/scoring";
import { githubSignalsAllowed } from "@shared/account-policy";
import { sourceIdentity } from "./services/source-evidence";
import * as talent from "./services/talent";
import * as selfclaw from "./services/selfclaw";
import bcrypt from "bcryptjs";

describe("optional-platform membership", () => {
  let server: Server, origin: string;
  const createdUsers: string[] = [], createdBuilders: number[] = [], sessionIds: string[] = [];
  const prefix = randomUUID().slice(0, 8);
  const realFetch = globalThis.fetch;
  let githubProfile: Record<string, unknown> = {};
  const talentLookup = vi.spyOn(talent, "getProfile").mockRejectedValue(new Error("Talent offline"));
  beforeAll(async () => {
    if (process.env.NODE_ENV === "production") throw new Error("Development tests only");
    const app = express();
    app.use(express.json());
    setupAuth(app);
    registerAuthRoutes(app);
    server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as any).port}`;
    vi.stubGlobal("fetch", async (input: any, init: any) => {
      if (String(input).startsWith("https://api.github.com/users/")) return new Response(JSON.stringify(githubProfile), { status: 200 });
      return realFetch(input, init);
    });
  });
  afterAll(async () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    await new Promise<void>(resolve => server.close(() => resolve()));
    if (createdBuilders.length) {
      await db.delete(builderSourceState).where(inArray(builderSourceState.builderId, createdBuilders));
      await db.delete(builderSourceObservations).where(inArray(builderSourceObservations.builderId, createdBuilders));
    }
    if (createdUsers.length) {
      await db.delete(emailVerifications).where(inArray(emailVerifications.userId, createdUsers));
      await db.delete(users).where(inArray(users.id, createdUsers));
    }
    if (createdBuilders.length) await db.delete(builders).where(inArray(builders.id, createdBuilders));
    for (const id of sessionIds) await db.execute(sql`DELETE FROM sessions WHERE sid=${id}`);
  });
  let ip = 30;
  function client() {
    let cookie = "";
    const clientIp = `127.0.0.${++ip}`;
    return async (path: string, body?: unknown, headers: Record<string, string> = {}, method?: string) => {
      const response = await fetch(`${origin}${path}`, {
        method: method || (body === undefined ? "GET" : "POST"),
        headers: { "Content-Type": "application/json", "X-Forwarded-For": clientIp, ...(cookie ? { Cookie: cookie } : {}), ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) {
        cookie = setCookie.split(";")[0];
        const signed = decodeURIComponent(cookie.split("=").slice(1).join("="));
        if (signed.startsWith("s:")) sessionIds.push(signed.slice(2).split(".")[0]);
      }
      return { status: response.status, data: await response.json() };
    };
  }
  const password = "a-long-test-password-123";
  async function member(api: ReturnType<typeof client>, suffix: string) {
    const result = await api("/api/auth/register", {
      email: `${prefix}-${suffix}@example.invalid`, password, firstName: "Test builder", role: "admin", isAdmin: true,
    });
    if (result.status === 201) { createdUsers.push(result.data.id); createdBuilders.push(result.data.builderId); }
    expect(result.status).toBe(201);
    return result.data;
  }
  async function signWallet(api: ReturnType<typeof client>, account: ReturnType<typeof privateKeyToAccount>, link = false) {
    const challenge = await api(`/api/auth/nonce?walletAddress=${account.address}${link ? "&intent=link" : ""}`);
    expect(challenge.status).toBe(200);
    const signature = await account.signMessage({ message: challenge.data.message });
    return { body: { walletAddress: account.address, signature, domain: new URL(origin).host, ...(link ? { intent: "link" } : {}) } };
  }
  it("keeps local IDs out of provider lookups and validates usable backup logins", () => {
    expect(isLocalProfileId("local_abc")).toBe(true);
    expect(isLocalProfileId("wallet_0x123")).toBe(true);
    expect(isLocalProfileId("real-provider-id")).toBe(false);
    expect(validNewPassword("short")).toBe(false);
    expect(validNewPassword("🦊".repeat(19))).toBe(false);
    expect(canRemoveLogin("wallet", { walletAddress: "0x1", email: "x", password: "hash", emailVerified: false })).toBe(false);
  });
  it("opens public non-admin email membership and allows login during a Talent outage", async () => {
    const api = client(), user = await member(api, "email");
    expect(user.role).toBe("builder");
    expect(user.isAdmin).toBe(false);
    expect(user.emailVerified).toBe(false);
    expect(user.builder.displayName).toBe("Test builder");
    expect((await api("/api/builder/connections")).status).toBe(200);
    const loggedIn = await client()("/api/auth/login", { email: user.email.toUpperCase(), password });
    expect(loggedIn.data.id).toBe(user.id);
    expect(loggedIn.status).toBe(200);
    expect(talentLookup).not.toHaveBeenCalled();
    expect((await api("/api/builder/connections/email/disconnect", {})).status).toBe(409);
    expect((await api("/api/auth/register", { email: user.email.toUpperCase(), password })).status).toBe(409);
  });
  it("signs up with a wallet without Talent, consumes signatures once, and protects the last login", async () => {
    const api = client(), account = privateKeyToAccount(generatePrivateKey());
    const { body } = await signWallet(api, account);
    const response = await api("/api/auth/wallet", body);
    expect(response.status).toBe(201);
    createdUsers.push(response.data.id); createdBuilders.push(response.data.builderId);
    expect(response.data.isAdmin).toBe(false);
    expect(response.data.needsOnboarding).toBe(true);
    expect(talentLookup).not.toHaveBeenCalled();
    expect((await api("/api/builder/onboarding/dismiss", {})).status).toBe(200);
    expect((await api("/api/auth/user")).data.needsOnboarding).toBe(false);
    expect((await api("/api/auth/wallet", body)).status).toBe(400);
    expect((await api("/api/builder/connections/wallet/disconnect", {})).status).toBe(409);
    const returning = client(), signed = await signWallet(returning, account);
    const login = await returning("/api/auth/wallet", signed.body);
    expect(login.status).toBe(200);
    expect(login.data.id).toBe(response.data.id);
    expect(login.data.needsOnboarding).toBe(false);
  });
  it("explicitly links a wallet without switching app accounts and prevents conflicts", async () => {
    const api = client(), user = await member(api, "link");
    const account = privateKeyToAccount(generatePrivateKey());
    const signed = await signWallet(api, account, true);
    const result = await api("/api/auth/wallet", signed.body);
    expect(result.status).toBe(200);
    expect(result.data.id).toBe(user.id);
    const fresh = client(), login = await signWallet(fresh, account);
    expect((await fresh("/api/auth/wallet", login.body)).data.id).toBe(user.id);
    const other = client(), otherUser = await member(other, "conflict"), conflict = await signWallet(other, account, true);
    expect((await other("/api/auth/wallet", conflict.body)).status).toBe(409);
    expect((await other("/api/auth/user")).data.id).toBe(otherUser.id);
    // A login challenge cannot be submitted as a link challenge.
    const wrongIntent = await signWallet(other, privateKeyToAccount(generatePrivateKey()));
    expect((await other("/api/auth/wallet", { ...wrongIntent.body, intent: "link" })).status).toBe(400);
    expect((await api("/api/builder/connections/wallet/disconnect", {})).status).toBe(409); // email not verified yet
    await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
    expect((await api("/api/builder/connections/wallet/disconnect", {})).status).toBe(200);
    const [unchanged] = await db.select().from(users).where(eq(users.id, user.id));
    expect(unchanged.builderId).toBe(user.builderId);
  });
  it("requires public GitHub proof, rejects conflicting claims, and invalidates disconnected identities", async () => {
    const api = client(), user = await member(api, "github");
    const handle = `proof-${prefix}`;
    githubProfile = { type: "User", id: 987654321, login: handle, bio: "unproven" };
    expect((await api("/api/builder/connections/github", { handle })).status).toBe(400);
    githubProfile.bio = githubProof(user.id);
    expect((await api("/api/builder/connections/github", { handle })).status).toBe(200);
    const [linked] = await db.select().from(builders).where(eq(builders.id, user.builderId));
    expect(sourceIdentity(linked, "github").key).toBe(handle);
    expect(sourceIdentity(linked, "talent").key).toBe("");
    const other = client(), otherUser = await member(other, "github-other");
    githubProfile.bio = githubProof(otherUser.id);
    expect((await other("/api/builder/connections/github", { handle })).status).toBe(409);
    expect((await api("/api/builder/connections/github", { handle: "../secret" })).status).toBe(400);
    expect((await api("/api/builder/connections/github/disconnect", {})).status).toBe(200);
    const [disconnected] = await db.select().from(builders).where(eq(builders.id, user.builderId));
    expect(sourceIdentity(disconnected, "github").key).toBe("");
    const state = await db.select().from(builderSourceState).where(and(eq(builderSourceState.builderId, user.builderId), eq(builderSourceState.source, "github")));
    expect(state[0].identityKey).toBe("");
  });
  it("does not turn manually entered handles into linked training evidence", async () => {
    const [builder] = await db.select().from(builders).where(eq(builders.id, createdBuilders[0]));
    const declared = { ...builder, githubHandle: "claimed", settings: { connections: { github: { status: "unverified" } } } };
    expect(sourceIdentity(declared, "github").key).toBe("");
    expect(sourceIdentity(declared, "npm").key).toBe("");
  });
  it("verifies email before adding a wallet account's backup password and preserves its profile", async () => {
    const api = client(), wallet = privateKeyToAccount(generatePrivateKey());
    const signed = await signWallet(api, wallet);
    const response = await api("/api/auth/wallet", signed.body);
    expect(response.status).toBe(201);
    const user = response.data;
    createdUsers.push(user.id); createdBuilders.push(user.builderId);
    expect((await api("/api/builder/connections/email", { password })).status).toBe(400);
    await db.insert(emailVerifications).values({
      userId: user.id, email: `${prefix}-backup@example.invalid`, code: "451863", expiresAt: new Date(Date.now() + 60000),
    });
    expect((await api("/api/auth/verify-email", { code: "000000" })).status).toBe(400);
    expect((await api("/api/auth/verify-email", { code: "451863" })).status).toBe(200);
    expect((await api("/api/auth/verify-email", { code: "451863" })).status).toBe(400);
    expect((await api("/api/builder/connections/email", { password })).status).toBe(200);
    expect((await api("/api/builder/connections/email", { password: "a-new-strong-password" })).status).toBe(401);
    expect((await api("/api/builder/connections/wallet/disconnect", {})).status).toBe(200);
    const returning = await client()("/api/auth/login", { email: `${prefix}-backup@example.invalid`, password });
    expect(returning.data.id).toBe(user.id);
    expect(returning.data.builderId).toBe(user.builderId);
    expect((await api("/api/builder/connections/github/disconnect", {}, { Origin: "https://unrelated.example" })).status).toBe(403);
  });
  it("retains existing admin access without granting it to public signups", async () => {
    const [admin] = await db.insert(users).values({
      email: `${prefix}-admin@example.invalid`, password: await bcrypt.hash("old123", 12), role: "admin", isAdmin: true,
    }).returning();
    createdUsers.push(admin.id);
    const api = client(), response = await api("/api/auth/login", { email: admin.email, password: "old123" });
    expect(response.status).toBe(200);
    expect(response.data.isAdmin).toBe(true);
    expect((await api("/api/builder/connections")).status).toBe(403);
  });
  it("connects optional Talent only on request, handles outages, and never merges a conflicting profile", async () => {
    const api = client(), user = await member(api, "talent");
    const wallet = privateKeyToAccount(generatePrivateKey());
    const signed = await signWallet(api, wallet, true);
    expect((await api("/api/auth/wallet", signed.body)).status).toBe(200);
    vi.spyOn(talent, "isConfigured").mockReturnValue(true);
    expect((await api("/api/builder/connections/talent", {})).status).toBe(503);
    expect((await api("/api/auth/user")).data.id).toBe(user.id);
    talentLookup.mockResolvedValue({ id: `${prefix}-external-talent`, mainWallet: wallet.address } as any);
    expect((await api("/api/builder/connections/talent", {})).status).toBe(200);
    let [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
    expect(builder.talentId).toBe(`${prefix}-external-talent`);
    expect((await api("/api/builder/connections/talent/disconnect", {})).status).toBe(200);
    [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
    expect(isLocalProfileId(builder.talentId)).toBe(true);
    const [other] = await db.insert(builders).values({ talentId: `${prefix}-conflict-talent`, displayName: "Existing imported profile" }).returning();
    createdBuilders.push(other.id);
    talentLookup.mockResolvedValue({ id: other.talentId, mainWallet: wallet.address } as any);
    expect((await api("/api/builder/connections/talent", {})).status).toBe(409);
    expect((await api("/api/auth/user")).data.builderId).toBe(user.builderId);
  });
  it("blocks self-declared handles through legacy snapshot enrichment and scoring, including late writes", async () => {
    const api = client(), user = await member(api, "legacy-github");
    const handle = `legacy-${prefix}`;
    githubProfile = { type: "User", id: 987654323, login: handle, bio: githubProof(user.id) };
    expect((await api("/api/builder/connections/github", { handle })).status).toBe(200);
    await db.update(builders).set({
      credentials: { githubDomainScore: 99, githubAiTopicScore: 99, githubDomainTag: "AI Builder", twitterFollowers: 21 },
      traction: { githubHandle: handle, totalStars: 10000 }, bqiScore: 99,
    }).where(eq(builders.id, user.builderId));
    expect((await api("/api/builder/profile", { githubHandle: "octocat" }, {}, "PATCH")).status).toBe(200);
    const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
    expect(builder.traction).toBeNull();
    expect(builder.bqiScore).toBeNull();
    expect(builder.credentials?.githubDomainScore).toBeUndefined();
    expect(builder.credentials?.githubAiTopicScore).toBeUndefined();
    expect(builder.credentials?.twitterFollowers).toBe(21);
    const analyze = vi.spyOn(traction, "analyzeBuilderTraction");
    await enrichMissingDomainScores([builder]);
    expect(analyze).not.toHaveBeenCalled();
    expect(githubSignalsAllowed({ ...builder, talentId: "imported-profile", settings: null })).toBe(true);
    // Simulate old asynchronous jobs completing after the handle was changed.
    await storage.updateBuilderTraction(builder.id, { githubHandle: handle, totalStars: 9999 }, handle);
    await storage.patchBuilderCredentials(builder.id, { githubDomainScore: 100 }, handle);
    await storage.patchBuilderCredentials(builder.id, { githubDomainScore: 100 }); // legacy writer without identity hint
    const [after] = await db.select().from(builders).where(eq(builders.id, user.builderId));
    expect(after.traction).toBeNull();
    expect(after.credentials?.githubDomainScore).toBeUndefined();
    const poisoned = { ...after, credentials: { ...after.credentials, githubDomainScore: 100, githubTotalContributions: 5000 } };
    expect(getCredNumZero(poisoned, "githubDomainScore")).toBe(0);
    const population = buildPopulationArrays([poisoned]);
    expect(computeBqi(poisoned, population).bqi).toBe(computeBqi(after, population).bqi);
    analyze.mockRestore();
  });
  it("keeps Talent refresh from reattributing stale GitHub evidence or overriding verified GitHub", async () => {
    const api = client(), user = await member(api, "talent-github-refresh");
    const wallet = privateKeyToAccount(generatePrivateKey());
    const walletProof = await signWallet(api, wallet, true);
    expect((await api("/api/auth/wallet", walletProof.body)).status).toBe(200);
    const talentId = `${prefix}-refresh-talent`;
    talentLookup.mockResolvedValue({ id: talentId, mainWallet: wallet.address } as any);
    expect((await api("/api/builder/connections/talent", {})).status).toBe(200);
    const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
    await db.update(builders).set({
      githubHandle: "old-imported-handle",
      credentials: {
        githubDomainScore: 71, githubAiTopicScore: 67, twitterFollowers: 12, talentBuilderRewardsUsd: 8,
        _sourceOwners: { githubDomainScore: { source: "github" }, twitterFollowers: { source: "x" } },
      },
      traction: { githubHandle: "old-imported-handle", totalStars: 7000 }, bqiScore: 72,
    }).where(eq(builders.id, builder.id));
    const socials = vi.spyOn(talent, "getSocials").mockResolvedValue([{ source: "github", name: "new-talent-handle" }] as any);
    vi.spyOn(talent, "getScore").mockResolvedValue(null);
    vi.spyOn(talent, "getBuilderCredentialsWithTwitter").mockResolvedValue({
      githubDomainScore: 99, githubAiTopicScore: 98, twitterFollowers: 25, talentBuilderRewardsUsd: 11,
    } as any);
    vi.spyOn(talent, "checkHumanVerification").mockResolvedValue({ verified: false, methods: [] } as any);
    vi.spyOn(selfclaw, "lookupByWallet").mockResolvedValue(null);
    const firstRefresh = await api("/api/builder/refresh-profile", {});
    expect(firstRefresh.status).toBe(200);
    let [refreshed] = await db.select().from(builders).where(eq(builders.id, builder.id));
    expect(refreshed.githubHandle).toBe("new-talent-handle");
    expect(refreshed.settings?.connections?.github?.status).toBe("unverified");
    expect(refreshed.traction).toBeNull();
    expect(refreshed.bqiScore).toBeNull();
    expect(refreshed.credentials?.githubDomainScore).toBeUndefined();
    expect(refreshed.credentials?.githubAiTopicScore).toBeUndefined();
    expect(refreshed.credentials?.twitterFollowers).toBe(25);
    expect(refreshed.credentials?.talentBuilderRewardsUsd).toBe(11);

    githubProfile = { type: "User", id: 987654329, login: "new-talent-handle", bio: githubProof(user.id) };
    expect((await api("/api/builder/connections/github", { handle: "new-talent-handle" })).status).toBe(200);
    await db.update(builders).set({
      credentials: { ...(refreshed.credentials ?? {}), githubDomainScore: 44, githubAiTopicScore: 33 },
      traction: { githubHandle: "new-talent-handle", totalStars: 4400 }, bqiScore: 49,
    }).where(eq(builders.id, builder.id));
    socials.mockResolvedValue([{ source: "github", name: "different-talent-handle" }] as any);
    vi.mocked(talent.getBuilderCredentialsWithTwitter).mockResolvedValue({
      githubDomainScore: 999, githubAiTopicScore: 998, twitterFollowers: 28, talentBuilderRewardsUsd: 12,
    } as any);
    const secondRefresh = await api("/api/builder/refresh-profile", {});
    expect(secondRefresh.status).toBe(200);
    [refreshed] = await db.select().from(builders).where(eq(builders.id, builder.id));
    expect(refreshed.githubHandle).toBe("new-talent-handle");
    expect(refreshed.settings?.connections?.github?.status).toBe("connected");
    expect(refreshed.credentials?.githubDomainScore).toBe(44);
    expect(refreshed.credentials?.githubAiTopicScore).toBe(33);
    expect(refreshed.traction?.totalStars).toBe(4400);
    expect(refreshed.bqiScore).toBe(49);
  });
});
