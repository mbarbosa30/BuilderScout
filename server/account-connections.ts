import type { Express, RequestHandler } from "express";
import { createHmac, randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { builders, type Builder } from "@shared/schema";
import { users, emailVerifications, type User } from "@shared/models/auth";
import { canRemoveLogin, isLocalProfileId, validNewPassword, githubCredentialsAllowed, withoutGithubCredentials } from "@shared/account-policy";
import { ownedCredentialPatch, type Source } from "@shared/source-features";
import * as talent from "./services/talent";
import { seedSourceQueue } from "./services/source-refresh";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Connection = { status: "connected" | "unverified" | "disconnected"; identity: string | null; providerId?: string };
type Connections = Record<string, Connection>;
const connections = (builder: Builder): Connections => (builder.settings?.connections ?? {}) as Connections;
export class AccountError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const fail = (status: number, message: string): never => { throw new AccountError(status, message); };

// Stable account-specific public proof; the user ID is never published.
export function githubProof(userId: string) {
  return `BuilderScout:${createHmac("sha256", process.env.SESSION_SECRET || "development-account-proof").update(userId).digest("hex").slice(0, 32)}`;
}

async function lockAccount(tx: Tx, userId: string) {
  const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  if (!user?.builderId || user.role !== "builder") return fail(403, "Builder access required");
  const [builder] = await tx.select().from(builders).where(eq(builders.id, user.builderId)).for("update");
  if (!builder) return fail(404, "Profile not found");
  return { user, builder };
}

function withoutEvidence(builder: Builder, sources: Source[]) {
  const credentials = { ...(builder.credentials ?? {}) };
  const owners = { ...(credentials._sourceOwners as Record<string, { source: Source }> ?? {}) };
  for (const source of sources) {
    // Remove legacy unowned fields as well, but never erase another source's evidence.
    for (const key of Object.keys(ownedCredentialPatch(source, credentials))) {
      if (!owners[key] || owners[key].source === source) { delete credentials[key]; delete owners[key]; }
    }
  }
  credentials._sourceOwners = owners;
  return credentials;
}

async function invalidateSources(builderId?: number, sources: Source[] = []) {
  // Queue failures must be explicit, but do not undo a successfully saved connection.
  try {
    await seedSourceQueue();
    if (builderId && sources.length) await db.execute(sql`
      UPDATE builder_source_state SET next_attempt_at=now()
      WHERE builder_id=${builderId} AND source IN (${sql.join(sources.map(s => sql`${s}`), sql`, `)}) AND identity_key<>''`);
  }
  catch { console.error("[connections] Source invalidation pending; next durable refresh pass will retry"); }
}

export async function linkVerifiedWallet(userId: string, wallet: string): Promise<User> {
  const result = await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"account-wallet:" + wallet}))`);
    const { user, builder } = await lockAccount(tx, userId);
    if (user.walletAddress && user.walletAddress !== wallet) return fail(409, "Disconnect your current wallet before linking another");
    const [otherUser] = await tx.select({ id: users.id }).from(users).where(and(
      eq(users.walletAddress, wallet), sql`${users.id}<>${user.id}`,
    ));
    const [otherBuilder] = await tx.select({ id: builders.id }).from(builders).where(and(
      sql`lower(${builders.mainWallet})=${wallet}`, sql`${builders.id}<>${builder.id}`,
    ));
    if (otherUser || otherBuilder) return fail(409, "This wallet belongs to another account or profile. No accounts were merged.");
    await tx.update(builders).set({
      mainWallet: wallet, walletVerified: true,
      settings: { ...builder.settings, connections: { ...connections(builder), wallet: { status: "connected", identity: wallet } } },
      updatedAt: new Date(),
    }).where(eq(builders.id, builder.id));
    const [updated] = await tx.update(users).set({ walletAddress: wallet, updatedAt: new Date() }).where(eq(users.id, user.id)).returning();
    return { user: updated, builderId: builder.id };
  });
  await invalidateSources(result.builderId, ["base", "talent"]);
  return result.user;
}

/** Profile handles are declarations, not proof. Do not keep old attributed metrics after a change. */
async function updateProfileWithIdentityPolicy(
  userId: string,
  fields: Record<string, unknown>,
  preserveVerifiedGithub: boolean,
) {
  const result = await db.transaction(async tx => {
    const { builder } = await lockAccount(tx, userId);
    const linked = { ...connections(builder) };
    const updates = { ...fields };
    const cleared: Source[] = [];
    const sourcesToRefresh: Source[] = [];
    let suppressIncomingGithub = false;
    for (const [provider, column] of [["github", "githubHandle"], ["x", "twitterHandle"]] as const) {
      if (!(column in fields)) continue;
      const proposed = typeof fields[column] === "string" ? fields[column] as string : "";
      const current = builder[column] || "";
      if (proposed.toLowerCase() === current.toLowerCase()) continue;
      if (provider === "github" && preserveVerifiedGithub && linked.github?.status === "connected") {
        // Talent is a source of enrichment, not authority to replace a proved identity.
        updates.githubHandle = builder.githubHandle;
        suppressIncomingGithub = true;
        continue;
      }
      linked[provider] = { status: proposed ? "unverified" : "disconnected", identity: proposed || null };
      if (provider === "github") suppressIncomingGithub = true;
      cleared.push(provider, ...(provider === "github" ? ["npm", "hackernews", "tranco", "wayback"] as Source[] : []));
      sourcesToRefresh.push(provider, ...(provider === "github" ? ["npm", "hackernews", "tranco", "wayback"] as Source[] : []));
    }
    const nextBuilder = { ...builder, ...updates, settings: { ...builder.settings, connections: linked } } as Builder;
    // Never materialize GitHub metrics from a Talent refresh unless the exact
    // identity is already verified. Keep other providers' fresh credentials.
    const stripGithub = suppressIncomingGithub || !githubCredentialsAllowed(nextBuilder);
    const invalidateGithub = cleared.includes("github");
    if (stripGithub || invalidateGithub) {
      const sourcesToClear = invalidateGithub ? ["github", "npm", "hackernews", "tranco", "wayback"] as Source[] : [];
      const clearExisting = invalidateGithub || !githubCredentialsAllowed(nextBuilder);
      const existing = clearExisting
        ? withoutGithubCredentials(sourcesToClear.length ? withoutEvidence(builder, sourcesToClear) : builder.credentials ?? {})
        : { ...(builder.credentials ?? {}) };
      const incoming = updates.credentials && typeof updates.credentials === "object"
        ? withoutGithubCredentials(updates.credentials as Record<string, unknown>)
        : {};
      const ownersOf = (value: Record<string, unknown>) => Object.fromEntries(
        Object.entries(value._sourceOwners as Record<string, { source: Source }> ?? {})
          .filter(([key, owner]) => !key.startsWith("github") && !sourcesToClear.includes(owner.source)),
      );
      updates.credentials = {
        ...existing,
        ...incoming,
        _sourceOwners: { ...ownersOf(existing), ...ownersOf(incoming) },
      };
    }
    const [updated] = await tx.update(builders).set({
      ...updates,
      settings: { ...builder.settings, connections: linked },
      ...(cleared.some(source => source === "github") ? {
        traction: null, bqiScore: null, computedRadarScore: null, archetype: null, scoredAt: null, scoreCalibrationId: null,
      } : {}),
      updatedAt: new Date(),
    } as Partial<Builder>).where(eq(builders.id, builder.id)).returning();
    return { builder: updated, preservedVerifiedGithub: suppressIncomingGithub && preserveVerifiedGithub, sourcesToRefresh: Array.from(new Set(sourcesToRefresh)) };
  });
  if (result.sourcesToRefresh.length) await invalidateSources(result.builder.id, result.sourcesToRefresh);
  return result;
}

export async function updateDeclaredProfile(userId: string, fields: Record<string, string | null>) {
  return (await updateProfileWithIdentityPolicy(userId, fields, false)).builder;
}

export async function updateTalentRefreshedProfile(userId: string, fields: Record<string, unknown>) {
  return updateProfileWithIdentityPolicy(userId, fields, true);
}

export function connectionSummary(user: User, builder: Builder) {
  const linked = connections(builder);
  const row = (provider: string, identity: string | null, verified: boolean, available: boolean, message: string, refresh = false) => {
    const state = linked[provider];
    const isConnected = verified && state?.status !== "disconnected";
    return { provider, identity, status: isConnected ? "connected" : identity ? "unverified" : available ? "disconnected" : "unavailable",
      message, canConnect: available && !isConnected, canRefresh: available && refresh && isConnected,
      canDisconnect: !!identity && (provider !== "wallet" && provider !== "email" || canRemoveLogin(provider, user)) };
  };
  const realTalent = !isLocalProfileId(builder.talentId);
  return { githubProof: githubProof(user.id), accounts: [
    row("wallet", user.walletAddress, !!user.walletAddress && builder.walletVerified, true,
      "Sign a message to link a login wallet. Required for onchain actions, not membership."),
    row("email", user.email, !!user.emailVerified && !!user.password, true,
      user.emailVerified ? user.password ? "Email login enabled." : "Set a password to enable email login." : "Verify your email to enable a backup login method."),
    row("talent", realTalent ? builder.talentId : null, realTalent, talent.isConfigured() && !!user.walletAddress && builder.walletVerified,
      "Optional enrichment. Connect using your verified wallet; this is not a login requirement.", true),
    row("github", builder.githubHandle, linked.github?.status === "connected", true,
      "Add the account-specific proof below to your public GitHub bio, then verify.", true),
    row("x", builder.twitterHandle, linked.x?.status === "connected", false,
      "Direct ownership verification is unavailable. A self-declared handle is not a verified connection."),
    row("farcaster", typeof builder.credentials?.farcasterHandle === "string" ? builder.credentials.farcasterHandle : null,
      linked.farcaster?.status === "connected", false,
      "Direct ownership verification is unavailable. Existing mappings are not login methods."),
  ] };
}

export function registerConnectionRoutes(app: Express, authenticated: RequestHandler) {
  app.use("/api/builder/connections", (req, res, next) => {
    if (req.method === "GET") return next();
    const origin = req.get("origin");
    if (!req.is("application/json") || (origin && origin !== `${req.protocol}://${req.get("host")}`)) {
      return res.status(403).json({ message: "Use a same-origin JSON request to update account connections" });
    }
    next();
  });
  const limiter = rateLimit({ windowMs: 60000, max: 12, standardHeaders: true, legacyHeaders: false });
  const route = (handler: (req: any, res: any) => Promise<any>): RequestHandler => async (req, res) => {
    try { await handler(req, res); }
    catch (err) {
      const status = err instanceof AccountError ? err.status : (err as any)?.code === "23505" ? 409 : 500;
      res.status(status).json({ message: err instanceof AccountError ? err.message : status === 409 ? "That identity is already linked" : "Account connection could not be updated" });
    }
  };
  app.get("/api/builder/connections", authenticated, route(async (req, res) => {
    const summary = await db.transaction(async tx => {
      const { user, builder } = await lockAccount(tx, req.session.userId);
      return connectionSummary(user, builder);
    });
    res.json(summary);
  }));

  app.post("/api/builder/connections/github", authenticated, limiter, route(async (req, res) => {
    const parsed = z.object({ handle: z.string().trim().regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/) }).safeParse(req.body);
    if (!parsed.success) return fail(400, "Enter a valid GitHub username");
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(parsed.data.handle)}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "BuilderScout" }, signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return fail(response.status === 404 ? 404 : 503, response.status === 404 ? "GitHub account not found" : "GitHub is unavailable; try again later");
    const profile = await response.json();
    if (profile.type !== "User" || !Number.isSafeInteger(profile.id) || typeof profile.login !== "string" ||
        typeof profile.bio !== "string" || !profile.bio.includes(githubProof(req.session.userId))) {
      return fail(400, "Put your exact BuilderScout proof in your public GitHub bio, then verify again");
    }
    const handle = profile.login.toLowerCase();
    const builderId = await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"account-github:" + profile.id}))`);
      const { builder } = await lockAccount(tx, req.session.userId);
      const [other] = await tx.select({ id: builders.id }).from(builders).where(and(sql`${builders.id}<>${builder.id}`,
        sql`(lower(${builders.githubHandle})=${handle} OR ${builders.settings}->'connections'->'github'->>'providerId'=${String(profile.id)})`));
      if (other) return fail(409, "This GitHub identity is associated with another profile. No accounts were merged.");
      await tx.update(builders).set({
        githubHandle: handle,
        ...(builder.githubHandle?.toLowerCase() !== handle ? {
          credentials: withoutGithubCredentials(withoutEvidence(builder, ["github", "npm", "hackernews", "tranco", "wayback"])),
          traction: null, bqiScore: null, computedRadarScore: null, archetype: null, scoredAt: null, scoreCalibrationId: null,
        } : {}),
        settings: { ...builder.settings, connections: { ...connections(builder), github: { status: "connected", identity: handle, providerId: String(profile.id) } } },
        updatedAt: new Date(),
      }).where(eq(builders.id, builder.id));
      return builder.id;
    });
    await invalidateSources(builderId, ["github", "npm", "hackernews", "tranco", "wayback"]);
    res.json({ message: "GitHub ownership verified; source data will refresh in the background." });
  }));

  app.post("/api/builder/connections/talent", authenticated, limiter, route(async (req, res) => {
    if (!talent.isConfigured()) return fail(503, "Talent enrichment is unavailable");
    const [user] = await db.select().from(users).where(eq(users.id, req.session.userId));
    if (!user?.walletAddress) return fail(400, "Link a verified wallet first");
    const profile = await talent.getProfile(user.walletAddress, "wallet").catch(() => null);
    if (!profile) return fail(503, "No Talent profile was returned. Your account still works without Talent; try again later if you have a profile.");
    if (profile.mainWallet?.toLowerCase() !== user.walletAddress.toLowerCase() || isLocalProfileId(profile.id)) return fail(409, "Talent did not confirm this wallet as the profile owner");
    const builderId = await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"account-talent:" + profile.id}))`);
      const { user: current, builder } = await lockAccount(tx, user.id);
      if (current.walletAddress !== user.walletAddress || !builder.walletVerified || builder.mainWallet?.toLowerCase() !== user.walletAddress) return fail(409, "Wallet changed; verify it again");
      const [other] = await tx.select({ id: builders.id }).from(builders).where(and(eq(builders.talentId, profile.id), sql`${builders.id}<>${builder.id}`));
      if (other) return fail(409, "That Talent profile already exists. No profiles or assets were merged.");
      await tx.update(builders).set({
        talentId: profile.id, settings: { ...builder.settings, connections: { ...connections(builder), talent: { status: "connected", identity: profile.id } } }, updatedAt: new Date(),
      }).where(eq(builders.id, builder.id));
      return builder.id;
    });
    await invalidateSources(builderId, ["talent"]);
    res.json({ message: "Talent connected. Enrichment will run in the background." });
  }));

  app.post("/api/builder/connections/email", authenticated, limiter, route(async (req, res) => {
    if (!validNewPassword(req.body.password)) return fail(400, "Use at least 12 characters and at most 72 UTF-8 bytes");
    const password = await bcrypt.hash(req.body.password, 12);
    await db.transaction(async tx => {
      const { user } = await lockAccount(tx, req.session.userId);
      if (!user.emailVerified || !user.email) return fail(400, "Verify your email first");
      if (user.password) {
        if (typeof req.body.currentPassword !== "string" || req.body.currentPassword.length > 1024 ||
            !await bcrypt.compare(req.body.currentPassword, user.password)) return fail(401, "Current password is required");
      } else {
        const [proof] = await tx.select({ id: emailVerifications.id }).from(emailVerifications).where(and(
          eq(emailVerifications.userId, user.id), eq(emailVerifications.email, user.email),
          sql`${emailVerifications.usedAt}>now()-interval '10 minutes'`,
        ));
        if (!proof) return fail(403, "Verify your email again before adding a password");
      }
      await tx.update(users).set({ password, updatedAt: new Date() }).where(eq(users.id, user.id));
    });
    res.json({ message: "Email login enabled" });
  }));

  app.post("/api/builder/connections/:provider/disconnect", authenticated, limiter, route(async (req, res) => {
    const provider = req.params.provider;
    if (!["wallet", "email", "github", "talent", "x", "farcaster"].includes(provider)) return fail(400, "Unknown provider");
    await db.transaction(async tx => {
      const { user, builder } = await lockAccount(tx, req.session.userId);
      if ((provider === "wallet" || provider === "email") && !canRemoveLogin(provider, user)) return fail(409, "Keep at least one usable login method. Verify a backup before disconnecting.");
      const patch: Partial<Builder> = { updatedAt: new Date(), settings: { ...builder.settings,
        connections: { ...connections(builder), [provider]: { status: "disconnected", identity: null } } } };
      if (provider === "wallet") {
        await tx.update(users).set({ walletAddress: null, updatedAt: new Date() }).where(eq(users.id, user.id));
        patch.mainWallet = null; patch.walletVerified = false;
        patch.credentials = withoutEvidence(builder, ["base"]);
      } else if (provider === "email") {
        await tx.update(users).set({ email: null, password: null, emailVerified: false, updatedAt: new Date() }).where(eq(users.id, user.id));
        await tx.update(emailVerifications).set({ usedAt: new Date() }).where(eq(emailVerifications.userId, user.id));
      } else if (provider === "github") {
        patch.githubHandle = null;
        patch.credentials = withoutGithubCredentials(withoutEvidence(builder, ["github", "npm", "hackernews", "tranco", "wayback"]));
        patch.traction = null; patch.bqiScore = null; patch.computedRadarScore = null;
        patch.archetype = null; patch.scoredAt = null; patch.scoreCalibrationId = null;
      } else if (provider === "x") {
        patch.twitterHandle = null; patch.credentials = withoutEvidence(builder, ["x"]);
      } else if (provider === "farcaster") {
        patch.credentials = withoutEvidence(builder, ["farcaster"]);
        delete patch.credentials.farcasterHandle;
      } else {
        patch.talentId = `local_${randomUUID()}`; patch.score = null; patch.rankPosition = null;
        patch.humanCheckmark = false; patch.credentials = withoutEvidence(builder, ["talent"]);
        delete patch.credentials.humanVerificationMethods;
      }
      await tx.update(builders).set(patch).where(eq(builders.id, builder.id));
    });
    await invalidateSources();
    res.json({ message: "Disconnected. Historical evidence and financial records were preserved." });
  }));
}
