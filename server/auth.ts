import session from "express-session";
import connectPg from "connect-pg-simple";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import type { Express, RequestHandler } from "express";
import { db } from "./db";
import { users, emailVerifications, type User } from "@shared/models/auth";
import { builders, builderPosts, postLikes, postComments, builderProjects, builderNotifications, tokenSnapshots, winners, scouts } from "@shared/schema";
import { storage } from "./storage";
import { eq, count, desc, sql, and, or, gte, asc, isNotNull, isNull } from "drizzle-orm";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import * as bankr from "./services/bankr";
import * as review from "./services/review";
import * as poolPositions from "./services/pool-positions";
import { fetchProjectMetadata } from "./services/url-metadata";
import {
  computeBqi, buildPopulationArrays, buildPredictivePopulation,
  computePredictiveScore, computeLiftMap, percentileRank,
  getCredNumZero, normalizeHandle,
} from "./services/scoring";

const projectStatusEnum = z.enum(["draft", "launched", "live"]);
const normalizeOptionalUrl = z.preprocess((v) => {
  if (typeof v !== "string" || v.trim() === "") return undefined;
  const trimmed = v.trim();
  if (!/^https?:\/\//i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}, z.string().url().max(500).optional());
const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  websiteUrl: normalizeOptionalUrl,
  githubUrl: normalizeOptionalUrl,
  tokenAddress: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional().nullable()),
  tokenSymbol: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().max(10).optional().nullable()),
});
const updateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(1000).optional().nullable(),
  tokenAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional().nullable(),
  tokenSymbol: z.string().max(10).optional().nullable(),
  status: projectStatusEnum.optional(),
  websiteUrl: z.string().url().max(500).optional().nullable().or(z.literal("")),
  githubUrl: z.string().url().max(500).optional().nullable().or(z.literal("")),
}).partial();
const updateSettingsSchema = z.object({
  profileVisibility: z.enum(["public", "private"]).optional(),
  feedNotifications: z.boolean().optional(),
  displayScore: z.boolean().optional(),
  bankrConfirmed: z.boolean().optional(),
});
import { verifyMessage, createPublicClient, http } from "viem";
import { base } from "viem/chains";
import * as talent from "./services/talent";

declare module "express-session" {
  interface SessionData {
    userId: string;
    walletNonce: string;
    walletNonceTimestamp: number;
  }
}

function safeUser(user: User) {
  const { password: _, ...safe } = user;
  return safe;
}

function builderNeedsOnboarding(builder: { displayName: string; mainWallet?: string | null; twitterHandle?: string | null; githubHandle?: string | null }): boolean {
  const wallet = builder.mainWallet || "";
  const truncatedPattern = /^0x[a-f0-9]{4}\.\.\.[a-f0-9]{4}$/i;
  const shortHexPattern = /^0x[a-f0-9]{6,10}$/i;
  const displayNameIsWalletDerived = truncatedPattern.test(builder.displayName) || shortHexPattern.test(builder.displayName) || builder.displayName.toLowerCase() === wallet.toLowerCase();
  const hasProperName = !displayNameIsWalletDerived && builder.displayName.length > 0;
  const hasSocialHandle = !!(builder.twitterHandle?.trim() || builder.githubHandle?.trim());
  return !hasProperName || !hasSocialHandle;
}

async function safeUserWithBuilder(user: User) {
  const safe = safeUser(user);
  if (user.builderId) {
    const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
    if (builder) {
      return {
        ...safe,
        needsOnboarding: builderNeedsOnboarding(builder),
        builder: {
          id: builder.id,
          displayName: builder.displayName,
          name: builder.name,
          bio: builder.bio,
          imageUrl: builder.imageUrl,
          score: builder.score,
          rankPosition: builder.rankPosition,
          humanCheckmark: builder.humanCheckmark,
          twitterHandle: builder.twitterHandle,
          githubHandle: builder.githubHandle,
          builderCode: builder.builderCode,
          codeWallet: builder.codeWallet,
          tags: builder.tags,
          mainRole: builder.mainRole,
          walletVerified: builder.walletVerified,
        },
      };
    }
  }
  return safe;
}

async function generateBuilderCode(wallet: string): Promise<string> {
  const base = `bc_${wallet.slice(2, 10).toLowerCase()}`;
  const [existing] = await db.select().from(builders).where(eq(builders.builderCode, base));
  if (!existing) return base;
  for (let i = 1; i < 100; i++) {
    const candidate = `${base}${i}`;
    const [dup] = await db.select().from(builders).where(eq(builders.builderCode, candidate));
    if (!dup) return candidate;
  }
  return `bc_${crypto.randomBytes(6).toString("hex")}`;
}

export function setupAuth(app: Express) {
  app.set("trust proxy", 1);

  const sessionTtl = 7 * 24 * 60 * 60 * 1000;
  const PgStore = connectPg(session);
  const sessionStore = new PgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: false,
    ttl: sessionTtl,
    tableName: "sessions",
  });

  let sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("[auth] FATAL: SESSION_SECRET is not set. Sessions cannot persist across restarts in production. Set SESSION_SECRET as an environment secret.");
    }
    sessionSecret = require("crypto").randomBytes(32).toString("hex");
  }
  app.use(
    session({
      secret: sessionSecret,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: sessionTtl,
      },
    })
  );
}

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests, please try again later" },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many AI requests, please try again later" },
});

export function registerAuthRoutes(app: Express) {
  app.get("/api/auth/registration-open", async (_req, res) => {
    try {
      const [result] = await db.select({ value: count() }).from(users);
      res.json({ open: result.value === 0 });
    } catch (error) {
      res.status(500).json({ message: "Failed to check registration status" });
    }
  });

  app.post("/api/auth/register", authLimiter, async (req, res) => {
    try {
      const { email, password, firstName, lastName } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
      }

      if (password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }

      const [userCount] = await db.select({ value: count() }).from(users);
      const isFirstUser = userCount.value === 0;

      if (!isFirstUser) {
        return res.status(403).json({ message: "Registration is closed. Contact an admin to get access." });
      }

      const [existing] = await db.select().from(users).where(eq(users.email, email));
      if (existing) {
        return res.status(409).json({ message: "An account with this email already exists" });
      }

      const hashedPassword = await bcrypt.hash(password, 12);

      const [user] = await db
        .insert(users)
        .values({
          email,
          password: hashedPassword,
          firstName: firstName || null,
          lastName: lastName || null,
          isAdmin: true,
          role: "admin",
        })
        .returning();

      req.session.userId = user.id;
      res.status(201).json(safeUser(user));
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ message: "Failed to create account" });
    }
  });

  app.post("/api/auth/login", authLimiter, async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
      }

      const [user] = await db.select().from(users).where(eq(users.email, email));
      if (!user || !user.password) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      const valid = await bcrypt.compare(password, user.password);
      if (!valid) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      const loginResponse = await safeUserWithBuilder(user);
      const oldSession = req.session;
      req.session.regenerate((err) => {
        if (err) {
          console.error("Session regeneration error:", err);
          return res.status(500).json({ message: "Failed to log in" });
        }
        req.session.userId = user.id;
        res.json(loginResponse);
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ message: "Failed to log in" });
    }
  });

  app.get("/api/auth/nonce", authLimiter, (req, res) => {
    const nonce = crypto.randomBytes(16).toString("hex");
    req.session.walletNonce = nonce;
    req.session.walletNonceTimestamp = Date.now();
    res.json({ nonce });
  });

  app.post("/api/auth/wallet", authLimiter, async (req, res) => {
    try {
      const { walletAddress, signature, domain } = req.body;

      if (!walletAddress || !signature) {
        return res.status(400).json({ message: "Wallet address and signature are required" });
      }

      const nonce = req.session.walletNonce;
      const nonceTimestamp = req.session.walletNonceTimestamp;
      if (!nonce) {
        return res.status(400).json({ message: "No nonce found. Request a nonce first." });
      }

      const NONCE_TTL_MS = 5 * 60 * 1000;
      if (!nonceTimestamp || Date.now() - nonceTimestamp > NONCE_TTL_MS) {
        delete req.session.walletNonce;
        delete req.session.walletNonceTimestamp;
        return res.status(400).json({ message: "Nonce expired. Request a new one." });
      }

      const serverHost = req.get("host") || "";
      const requestDomain = domain || serverHost;
      if (domain && domain !== serverHost) {
        return res.status(400).json({ message: "Domain mismatch" });
      }
      const protocol = req.secure || req.get("x-forwarded-proto") === "https" ? "https" : "http";
      const origin = `${protocol}://${requestDomain}`;
      const message = `BuilderScout wants you to sign in with your Ethereum account:\n${walletAddress}\n\nSign in to BuilderScout\n\nURI: ${origin}\nVersion: 1\nChain ID: 8453\nNonce: ${nonce}`;

      let valid = false;
      try {
        valid = await verifyMessage({
          address: walletAddress as `0x${string}`,
          message,
          signature: signature as `0x${string}`,
        });
      } catch (ecdsaError) {
        console.log(`[auth] ECDSA verification failed for ${walletAddress}, trying EIP-1271 smart wallet verification`);
        try {
          const alchemyKey = process.env.ALCHEMY_API_KEY;
          const rpcUrl = alchemyKey
            ? `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`
            : "https://mainnet.base.org";
          const publicClient = createPublicClient({
            chain: base,
            transport: http(rpcUrl),
          });
          valid = await publicClient.verifyMessage({
            address: walletAddress as `0x${string}`,
            message,
            signature: signature as `0x${string}`,
          });
        } catch (eip1271Error) {
          console.error(`[auth] Both ECDSA and EIP-1271 verification failed for ${walletAddress}:`, (eip1271Error as Error).message);
          return res.status(401).json({ message: "Invalid signature" });
        }
      }

      if (!valid) {
        console.log(`[auth] ECDSA returned valid=false for ${walletAddress}, trying EIP-1271 smart wallet verification`);
        try {
          const alchemyKey = process.env.ALCHEMY_API_KEY;
          const rpcUrl = alchemyKey
            ? `https://base-mainnet.g.alchemy.com/v2/${alchemyKey}`
            : "https://mainnet.base.org";
          const client = createPublicClient({
            chain: base,
            transport: http(rpcUrl),
          });
          valid = await client.verifyMessage({
            address: walletAddress as `0x${string}`,
            message,
            signature: signature as `0x${string}`,
          });
        } catch (eip1271Error) {
          console.error(`[auth] EIP-1271 fallback also failed for ${walletAddress}:`, (eip1271Error as Error).message);
        }
        if (!valid) {
          console.error(`[auth] All signature verification methods failed for ${walletAddress}`);
          return res.status(401).json({ message: "Invalid signature" });
        }
      }

      delete req.session.walletNonce;
      delete req.session.walletNonceTimestamp;

      const normalizedWallet = walletAddress.toLowerCase();

      const [existingUser] = await db
        .select()
        .from(users)
        .where(eq(users.walletAddress, normalizedWallet));

      if (existingUser) {
        if (existingUser.builderId) {
          const [bldr] = await db.select().from(builders).where(eq(builders.id, existingUser.builderId));
          if (bldr && !bldr.builderCode && bldr.talentId && !bldr.talentId.startsWith("wallet_")) {
            const code = await generateBuilderCode(normalizedWallet);
            await db.update(builders).set({ builderCode: code, codeWallet: normalizedWallet, updatedAt: new Date() }).where(eq(builders.id, bldr.id));
          }
        }
        const responseData = await safeUserWithBuilder(existingUser);
        return new Promise<void>((resolve, reject) => {
          req.session.regenerate((err) => {
            if (err) { console.error("Session regeneration error:", err); reject(err); return; }
            req.session.userId = existingUser.id;
            res.json(responseData);
            resolve();
          });
        });
      }

      let builder = await db
        .select()
        .from(builders)
        .where(eq(builders.mainWallet, normalizedWallet))
        .then((rows) => rows[0]);

      if (!builder) {
        let talentProfile = null;
        try {
          talentProfile = await talent.getProfile(normalizedWallet, "wallet");
        } catch (e) {
          console.error("Talent lookup failed:", e);
        }

        if (talentProfile) {
          const existingByTalent = await db
            .select()
            .from(builders)
            .where(eq(builders.talentId, talentProfile.id))
            .then((rows) => rows[0]);

          if (existingByTalent) {
            console.log(`[auth] Wallet ${normalizedWallet} matched existing builder #${existingByTalent.id} (${existingByTalent.displayName}) via talentId ${talentProfile.id}`);
            const refreshUpdates: Record<string, any> = {};
            if (!existingByTalent.walletVerified) refreshUpdates.walletVerified = true;
            if (!existingByTalent.mainWallet) refreshUpdates.mainWallet = normalizedWallet;

            try {
              const scoreData = await talent.getScore(talentProfile.id, undefined, "builder_score");
              if (scoreData?.points != null) refreshUpdates.score = scoreData.points;
            } catch {}
            try {
              const socials = await talent.getSocials(talentProfile.id);
              const tw = socials.find((s: any) => s.source === "twitter" || s.source === "x")?.name || null;
              const gh = socials.find((s: any) => s.source === "github")?.name || null;
              if (tw && !existingByTalent.twitterHandle) refreshUpdates.twitterHandle = tw;
              if (gh && !existingByTalent.githubHandle) refreshUpdates.githubHandle = gh;
            } catch {}
            let freshCreds = (existingByTalent.credentials as Record<string, unknown>) || {};
            try {
              const effectiveTwitterHandle = existingByTalent.builderCode
                ? (refreshUpdates.twitterHandle ?? existingByTalent.twitterHandle)
                : null;
              const creds = await talent.getBuilderCredentialsWithTwitter(talentProfile.id, effectiveTwitterHandle);
              if (creds) freshCreds = { ...freshCreds, ...creds };
            } catch {}
            try {
              const hv = await talent.checkHumanVerification(talentProfile.id);
              refreshUpdates.humanCheckmark = hv.verified;
              freshCreds = { ...freshCreds, humanVerificationMethods: hv.methods };
            } catch {}
            refreshUpdates.credentials = freshCreds;
            try {
              const selfclaw = await import("./services/selfclaw");
              const scData = await selfclaw.lookupByWallet(normalizedWallet);
              if (scData) refreshUpdates.selfclawAgents = { agentCount: scData.agentCount, agents: scData.agents };
            } catch {}

            if (Object.keys(refreshUpdates).length > 0) {
              const [updated] = await db.update(builders).set(refreshUpdates).where(eq(builders.id, existingByTalent.id)).returning();
              builder = updated;
            } else {
              builder = existingByTalent;
            }
          } else {
          let score: number | null = null;
          try {
            const scoreData = await talent.getScore(talentProfile.id, undefined, "builder_score");
            score = scoreData?.points ?? null;
          } catch {}

          let socials: any[] = [];
          try {
            socials = await talent.getSocials(talentProfile.id);
          } catch {}

          const twitterHandle = socials.find(
            (s: any) => s.source === "twitter" || s.source === "x"
          )?.name || null;
          const githubHandle = socials.find(
            (s: any) => s.source === "github"
          )?.name || null;

          let credentials: any = null;
          try {
            credentials = await talent.getBuilderCredentials(talentProfile.id);
          } catch {}

          let humanVerified = false;
          let verificationMethods: string[] = [];
          try {
            const hv = await talent.checkHumanVerification(talentProfile.id);
            humanVerified = hv.verified;
            verificationMethods = hv.methods;
          } catch {}

          let selfclawAgents: any = null;
          try {
            const selfclaw = await import("./services/selfclaw");
            const scData = await selfclaw.lookupByWallet(normalizedWallet);
            if (scData) {
              selfclawAgents = { agentCount: scData.agentCount, agents: scData.agents };
            }
          } catch {}

          const autoCode = await generateBuilderCode(normalizedWallet);
          const [newBuilder] = await db
            .insert(builders)
            .values({
              talentId: talentProfile.id,
              displayName: talentProfile.displayName || talentProfile.name || normalizedWallet.slice(0, 10),
              name: talentProfile.name,
              bio: talentProfile.bio,
              imageUrl: talentProfile.imageUrl,
              mainWallet: normalizedWallet,
              humanCheckmark: humanVerified,
              walletVerified: true,
              builderCode: autoCode,
              codeWallet: normalizedWallet,
              tags: talentProfile.tags || [],
              mainRole: talentProfile.mainRole,
              rankPosition: talentProfile.rankPosition,
              score: score,
              twitterHandle,
              githubHandle,
              credentials: credentials ? { ...credentials, humanVerificationMethods: verificationMethods } : { humanVerificationMethods: verificationMethods },
              selfclawAgents,
            })
            .returning();
          builder = newBuilder;
          }
        } else {
          const tempId = `wallet_${normalizedWallet}`;
          const [newBuilder] = await db
            .insert(builders)
            .values({
              talentId: tempId,
              displayName: `${normalizedWallet.slice(0, 6)}...${normalizedWallet.slice(-4)}`,
              mainWallet: normalizedWallet,
              walletVerified: true,
            })
            .returning();
          builder = newBuilder;
        }
      } else {
        const updates: Record<string, any> = {};
        if (!builder.walletVerified) {
          updates.walletVerified = true;
        }
        if (!builder.builderCode && builder.talentId && !builder.talentId.startsWith("wallet_")) {
          updates.builderCode = await generateBuilderCode(normalizedWallet);
          updates.codeWallet = normalizedWallet;
        }
        if (Object.keys(updates).length > 0) {
          updates.updatedAt = new Date();
          await db.update(builders).set(updates).where(eq(builders.id, builder.id));
        }
      }

      const [newUser] = await db
        .insert(users)
        .values({
          walletAddress: normalizedWallet,
          role: "builder",
          builderId: builder.id,
          isAdmin: false,
        })
        .returning();

      const newUserResponse = await safeUserWithBuilder(newUser);
      return new Promise<void>((resolve, reject) => {
        req.session.regenerate((err) => {
          if (err) { console.error("Session regeneration error:", err); reject(err); return; }
          req.session.userId = newUser.id;
          res.status(201).json(newUserResponse);
          resolve();
        });
      });
    } catch (error: any) {
      console.error("Wallet auth error:", error);
      if (error?.code === "23505") {
        const normalizedWallet = req.body.walletAddress?.toLowerCase();
        if (normalizedWallet) {
          const [existingUser] = await db
            .select()
            .from(users)
            .where(eq(users.walletAddress, normalizedWallet));
          if (existingUser) {
            const fallbackResponse = await safeUserWithBuilder(existingUser);
            return new Promise<void>((resolve, reject) => {
              req.session.regenerate((err) => {
                if (err) { console.error("Session regeneration error:", err); reject(err); return; }
                req.session.userId = existingUser.id;
                res.json(fallbackResponse);
                resolve();
              });
            });
          }
        }
      }
      res.status(500).json({ message: "Failed to authenticate with wallet" });
    }
  });

  app.get("/api/auth/user", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId));
      if (!user) {
        req.session.destroy(() => {});
        return res.status(401).json({ message: "User not found" });
      }

      const safe = safeUser(user);

      if (user.builderId) {
        const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
        if (builder) {
          return res.json({
            ...safe,
            needsOnboarding: builderNeedsOnboarding(builder),
            builder: {
              id: builder.id,
              displayName: builder.displayName,
              name: builder.name,
              bio: builder.bio,
              imageUrl: builder.imageUrl,
              score: builder.score,
              rankPosition: builder.rankPosition,
              humanCheckmark: builder.humanCheckmark,
              twitterHandle: builder.twitterHandle,
              githubHandle: builder.githubHandle,
              builderCode: builder.builderCode,
              codeWallet: builder.codeWallet,
              tags: builder.tags,
              mainRole: builder.mainRole,
              walletVerified: builder.walletVerified,
            },
          });
        }
      }

      res.json(safe);
    } catch (error) {
      console.error("Get user error:", error);
      res.status(500).json({ message: "Failed to get user" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ message: "Failed to log out" });
      }
      res.clearCookie("connect.sid");
      res.json({ message: "Logged out" });
    });
  });

  const emailVerifyLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 3,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests, please wait before requesting another code" },
  });

  app.post("/api/auth/send-verification", emailVerifyLimiter, async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    try {
      const { email } = req.body;
      if (!email || typeof email !== "string") {
        return res.status(400).json({ message: "Email is required" });
      }
      const emailStr = email.trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(emailStr)) {
        return res.status(400).json({ message: "Invalid email format" });
      }

      const userId = req.session.userId;

      const [existingWithEmail] = await db.select().from(users)
        .where(and(eq(users.email, emailStr), sql`${users.id} != ${userId}`));
      if (existingWithEmail) {
        return res.status(409).json({ message: "This email is already used by another account" });
      }

      const [recentCode] = await db.select().from(emailVerifications)
        .where(and(
          eq(emailVerifications.userId, userId),
          gte(emailVerifications.createdAt, new Date(Date.now() - 60 * 1000)),
        ));
      if (recentCode) {
        return res.status(429).json({ message: "Please wait 60 seconds before requesting another code" });
      }

      await db.update(emailVerifications)
        .set({ usedAt: new Date() })
        .where(and(
          eq(emailVerifications.userId, userId),
          isNull(emailVerifications.usedAt),
        ));

      const { randomInt } = await import("crypto");
      const code = String(randomInt(100000, 1000000));
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await db.insert(emailVerifications).values({
        userId,
        email: emailStr,
        code,
        expiresAt,
      });

      const { sendVerificationEmail } = await import("./services/email");
      await sendVerificationEmail(emailStr, code);

      res.json({ message: "Verification code sent", email: emailStr });
    } catch (error) {
      console.error("[email-verify] Error sending code:", error);
      res.status(500).json({ message: "Failed to send verification email" });
    }
  });

  const verifyAttempts = new Map<string, { count: number; resetAt: number }>();
  app.post("/api/auth/verify-email", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    try {
      const { code } = req.body;
      if (!code || typeof code !== "string") {
        return res.status(400).json({ message: "A 6-digit code is required" });
      }
      const trimmedCode = code.trim();
      if (trimmedCode.length !== 6 || !/^\d{6}$/.test(trimmedCode)) {
        return res.status(400).json({ message: "A 6-digit code is required" });
      }

      const userId = req.session.userId;

      const now = Date.now();
      const attempt = verifyAttempts.get(userId);
      if (attempt && now < attempt.resetAt && attempt.count >= 5) {
        return res.status(429).json({ message: "Too many attempts. Please request a new code." });
      }
      if (!attempt || now >= attempt.resetAt) {
        verifyAttempts.set(userId, { count: 1, resetAt: now + 10 * 60 * 1000 });
      } else {
        attempt.count++;
      }

      const [verification] = await db.select().from(emailVerifications)
        .where(and(
          eq(emailVerifications.userId, userId),
          eq(emailVerifications.code, trimmedCode),
          isNull(emailVerifications.usedAt),
          gte(emailVerifications.expiresAt, new Date()),
        ))
        .orderBy(desc(emailVerifications.createdAt))
        .limit(1);

      if (!verification) {
        const [anyForUser] = await db.select().from(emailVerifications)
          .where(eq(emailVerifications.userId, userId))
          .orderBy(desc(emailVerifications.createdAt))
          .limit(1);
        if (!anyForUser) {
          console.error(`[email-verify] No verification records found for userId=${userId}`);
        } else {
          const reasons: string[] = [];
          if (anyForUser.code !== trimmedCode) reasons.push("code mismatch");
          if (anyForUser.usedAt) reasons.push(`already used at ${anyForUser.usedAt.toISOString()}`);
          if (anyForUser.expiresAt < new Date()) reasons.push(`expired at ${anyForUser.expiresAt.toISOString()}`);
          console.error(`[email-verify] Verification failed for userId=${userId}: ${reasons.join(", ") || "unknown reason"}`);
        }
        return res.status(400).json({ message: "Invalid or expired code" });
      }

      await db.update(emailVerifications)
        .set({ usedAt: new Date() })
        .where(eq(emailVerifications.id, verification.id));

      await db.update(users)
        .set({
          email: verification.email,
          emailVerified: true,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));

      verifyAttempts.delete(userId);
      res.json({ message: "Email verified successfully", email: verification.email });
    } catch (error) {
      console.error("[email-verify] Error verifying code:", error);
      res.status(500).json({ message: "Failed to verify email" });
    }
  });

  app.post("/api/auth/clear-email-verified", async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    try {
      await db.update(users)
        .set({ emailVerified: false, updatedAt: new Date() })
        .where(eq(users.id, req.session.userId));
      res.json({ message: "Email verification cleared" });
    } catch (error) {
      res.status(500).json({ message: "Failed to clear verification" });
    }
  });

  let publicStatsCache: { data: any; expiresAt: number } | null = null;
  app.get("/api/public/stats", async (_req, res) => {
    try {
      if (publicStatsCache && Date.now() < publicStatsCache.expiresAt) {
        return res.json(publicStatsCache.data);
      }

      const [buildersCount] = await db.select({ count: count() }).from(builders);
      const [codesCount] = await db.select({ count: count() }).from(builders).where(isNotNull(builders.builderCode));
      const [tokensCount] = await db.select({ count: count() }).from(builderProjects).where(isNotNull(builderProjects.tokenAddress));

      const allBuildersAgents = await db.select({ selfclawAgents: builders.selfclawAgents }).from(builders);
      let verifiedAgents = 0;
      for (const b of allBuildersAgents) {
        const agents = (b.selfclawAgents as any)?.agents || [];
        verifiedAgents += agents.filter((a: any) => a.verified).length;
      }

      const data = {
        buildersTracked: buildersCount.count,
        builderCodes: codesCount.count,
        tokensLaunched: tokensCount.count,
        verifiedAgents,
      };
      publicStatsCache = { data, expiresAt: Date.now() + 5 * 60 * 1000 };
      res.json(data);
    } catch (error) {
      console.error("Public stats error:", error);
      res.status(500).json({ message: "Failed to get stats" });
    }
  });

  app.get("/api/public/pool-positions", async (_req, res) => {
    try {
      const result = await poolPositions.getPoolPositions();
      res.json(result);
    } catch (error) {
      console.error("Pool positions error:", error);
      res.status(500).json({ message: "Failed to get pool positions" });
    }
  });

  app.get("/api/admin/users", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const allUsers = await db.select().from(users);
      res.json(allUsers.map(safeUser));
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch users" });
    }
  });

  app.post("/api/admin/users", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { email, password, firstName, lastName, isAdmin: makeAdmin } = req.body;

      if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
      }

      if (password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
      }

      const [existing] = await db.select().from(users).where(eq(users.email, email));
      if (existing) {
        return res.status(409).json({ message: "An account with this email already exists" });
      }

      const hashedPassword = await bcrypt.hash(password, 12);

      const [user] = await db
        .insert(users)
        .values({
          email,
          password: hashedPassword,
          firstName: firstName || null,
          lastName: lastName || null,
          isAdmin: makeAdmin === true,
          role: "admin",
        })
        .returning();

      res.status(201).json(safeUser(user));
    } catch (error) {
      console.error("Admin create user error:", error);
      res.status(500).json({ message: "Failed to create user" });
    }
  });

  app.patch("/api/admin/users/:id", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const userId = req.params.id as string;
      const { isAdmin: makeAdmin } = req.body;

      if (typeof makeAdmin !== "boolean") {
        return res.status(400).json({ message: "isAdmin must be a boolean" });
      }

      const [user] = await db
        .update(users)
        .set({ isAdmin: makeAdmin, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();

      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json(safeUser(user));
    } catch (error) {
      res.status(500).json({ message: "Failed to update user" });
    }
  });

  app.delete("/api/admin/users/:id", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const userId = req.params.id as string;
      const currentUserId = req.session.userId;

      if (userId === currentUserId) {
        return res.status(400).json({ message: "You cannot delete your own account" });
      }

      const [deleted] = await db.delete(users).where(eq(users.id, userId)).returning();
      if (!deleted) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json({ message: "User deleted" });
    } catch (error) {
      res.status(500).json({ message: "Failed to delete user" });
    }
  });

  app.post("/api/admin/enrich-tokens", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const unknowns = await db.select().from(builderProjects).where(
        or(
          eq(builderProjects.name, "Unknown Token"),
          isNull(builderProjects.tokenSymbol)
        )
      );

      if (unknowns.length === 0) {
        return res.json({ message: "No tokens need enrichment", updated: 0, results: [] });
      }

      const results: Array<{ id: number; address: string; oldName: string; newName: string | null; newSymbol: string | null; updated: boolean }> = [];

      for (const proj of unknowns) {
        if (!proj.tokenAddress) continue;
        const meta = await bankr.getErc20Metadata(proj.tokenAddress);
        const updates: Record<string, string> = {};
        if (meta.name && (proj.name === "Unknown Token" || !proj.name)) updates.name = meta.name;
        if (meta.symbol && !proj.tokenSymbol) updates.tokenSymbol = meta.symbol;

        const didUpdate = Object.keys(updates).length > 0;
        if (didUpdate) {
          await db.update(builderProjects)
            .set(updates)
            .where(eq(builderProjects.id, proj.id));
        }

        results.push({
          id: proj.id,
          address: proj.tokenAddress,
          oldName: proj.name,
          newName: meta.name,
          newSymbol: meta.symbol,
          updated: didUpdate,
        });
      }

      const updated = results.filter(r => r.updated).length;
      res.json({ message: `Enriched ${updated}/${results.length} tokens`, updated, results });
    } catch (error) {
      console.error("Enrich tokens error:", error);
      res.status(500).json({ message: "Failed to enrich tokens" });
    }
  });

  registerBuilderRoutes(app);
}

function registerBuilderRoutes(app: Express) {
  app.get("/api/builder/profile", async (req, res) => {
    try {
      let user;
      if (req.session.userId) {
        [user] = await db.select().from(users).where(eq(users.id, req.session.userId));
      } else if (req.query.address) {
        const addr = (req.query.address as string).toLowerCase();
        [user] = await db.select().from(users).where(sql`lower(${users.walletAddress}) = ${addr}`);
      }
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) {
        return res.status(404).json({ message: "Builder profile not found" });
      }

      res.json(builder);
    } catch (error) {
      console.error("Get builder profile error:", error);
      res.status(500).json({ message: "Failed to get builder profile" });
    }
  });

  app.get("/api/builder/status", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) {
        return res.status(404).json({ message: "Builder not found" });
      }

      const allBuilders = await db.select().from(builders);
      const pop = buildPopulationArrays(allBuilders);
      const bqiResult = computeBqi(builder, pop);

      const credPercentiles: Record<string, number> = {
        contributions: Math.round(percentileRank(pop.ghContribs, getCredNumZero(builder, "githubTotalContributions")) * 100),
        stars: Math.round(percentileRank(pop.ghStars, getCredNumZero(builder, "githubStars")) * 100),
        repos: Math.round(percentileRank(pop.ghRepos, getCredNumZero(builder, "githubRepositories")) * 100),
        cryptoCommits: Math.round(percentileRank(pop.ghCrypto, getCredNumZero(builder, "githubCryptoRepoCommits")) * 100),
        contractTx: Math.round(percentileRank(pop.contractTx, getCredNumZero(builder, "onchainTotalContractTx")) * 100),
        contractsDeployed: Math.round(percentileRank(pop.contracts, getCredNumZero(builder, "onchainMainnetContractsDeployed")) * 100),
        followers: Math.round(percentileRank(pop.fcFollowers, getCredNumZero(builder, "farcasterFollowers")) * 100),
        twitterFollowers: Math.round(percentileRank(pop.twFollowers, getCredNumZero(builder, "twitterFollowers")) * 100),
      };

      const successHandles = new Set<string>();
      for (const b of allBuilders) {
        if ((b.score ?? 0) >= 50 && b.twitterHandle) {
          successHandles.add(normalizeHandle(b.twitterHandle));
        }
      }
      const liftMap = computeLiftMap(allBuilders, successHandles);
      const predPop = buildPredictivePopulation(pop);
      const predictiveScore = computePredictiveScore(builder, predPop, liftMap);

      res.json({
        percentiles: credPercentiles,
        bqiDimensions: {
          code: Math.round(bqiResult.dimensions.code * 100),
          social: Math.round(bqiResult.dimensions.social * 100),
          onchain: Math.round(bqiResult.dimensions.onchain * 100),
          verification: Math.round(bqiResult.dimensions.verification * 100),
          ecosystem: Math.round(bqiResult.dimensions.ecosystem * 100),
        },
        bqiScore: bqiResult.bqi,
        archetype: bqiResult.archetype,
        predictiveScore,
        totalBuilders: allBuilders.length,
        rankPosition: builder.rankPosition,
      });
    } catch (error) {
      console.error("Get builder status error:", error);
      res.status(500).json({ message: "Failed to get builder status" });
    }
  });

  app.get("/api/builder/feed", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const currentBuilderId = user.builderId;

      const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
      const offset = parseInt(req.query.offset as string) || 0;

      const posts = await db
        .select({
          id: builderPosts.id,
          content: builderPosts.content,
          createdAt: builderPosts.createdAt,
          builderId: builderPosts.builderId,
          authorName: builders.displayName,
          authorImage: builders.imageUrl,
          authorScore: builders.score,
          authorHandle: builders.twitterHandle,
          likeCount: sql<number>`(SELECT COUNT(*) FROM post_likes WHERE post_id = ${builderPosts.id})::int`,
          commentCount: sql<number>`(SELECT COUNT(*) FROM post_comments WHERE post_id = ${builderPosts.id})::int`,
          liked: sql<boolean>`EXISTS(SELECT 1 FROM post_likes WHERE post_id = ${builderPosts.id} AND builder_id = ${currentBuilderId})`,
        })
        .from(builderPosts)
        .leftJoin(builders, eq(builderPosts.builderId, builders.id))
        .orderBy(desc(builderPosts.createdAt))
        .limit(limit)
        .offset(offset);

      res.json(posts);
    } catch (error) {
      console.error("Get builder feed error:", error);
      res.status(500).json({ message: "Failed to get builder feed" });
    }
  });

  app.post("/api/builder/feed", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const { content } = req.body;
      if (!content || typeof content !== "string" || content.trim().length === 0) {
        return res.status(400).json({ message: "Post content is required" });
      }
      if (content.length > 1000) {
        return res.status(400).json({ message: "Post content must be under 1000 characters" });
      }

      const [post] = await db
        .insert(builderPosts)
        .values({ builderId: user.builderId, content: content.trim() })
        .returning();

      res.status(201).json(post);
    } catch (error) {
      console.error("Create post error:", error);
      res.status(500).json({ message: "Failed to create post" });
    }
  });

  app.post("/api/builder/feed/:postId/like", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const postId = parseInt(req.params.postId);
      if (isNaN(postId)) return res.status(400).json({ message: "Invalid post ID" });

      const [existing] = await db
        .select()
        .from(postLikes)
        .where(and(eq(postLikes.postId, postId), eq(postLikes.builderId, user.builderId)));

      if (existing) {
        await db.delete(postLikes).where(eq(postLikes.id, existing.id));
        res.json({ liked: false });
      } else {
        await db.insert(postLikes).values({ postId, builderId: user.builderId });

        const [post] = await db.select().from(builderPosts).where(eq(builderPosts.id, postId));
        if (post && post.builderId !== user.builderId) {
          const [liker] = await db.select().from(builders).where(eq(builders.id, user.builderId));
          await db.insert(builderNotifications).values({
            builderId: post.builderId,
            type: "like",
            message: `${liker?.displayName || "Someone"} liked your post`,
            relatedPostId: postId,
          });
        }

        res.json({ liked: true });
      }
    } catch (error) {
      console.error("Toggle like error:", error);
      res.status(500).json({ message: "Failed to toggle like" });
    }
  });

  app.get("/api/builder/feed/:postId/comments", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const postId = parseInt(req.params.postId);
      if (isNaN(postId)) return res.status(400).json({ message: "Invalid post ID" });

      const comments = await db
        .select({
          id: postComments.id,
          content: postComments.content,
          createdAt: postComments.createdAt,
          builderId: postComments.builderId,
          authorName: builders.displayName,
          authorImage: builders.imageUrl,
        })
        .from(postComments)
        .leftJoin(builders, eq(postComments.builderId, builders.id))
        .where(eq(postComments.postId, postId))
        .orderBy(postComments.createdAt);

      res.json(comments);
    } catch (error) {
      console.error("Get comments error:", error);
      res.status(500).json({ message: "Failed to get comments" });
    }
  });

  app.post("/api/builder/feed/:postId/comments", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const postId = parseInt(req.params.postId);
      if (isNaN(postId)) return res.status(400).json({ message: "Invalid post ID" });

      const { content } = req.body;
      if (!content || typeof content !== "string" || content.trim().length === 0) {
        return res.status(400).json({ message: "Comment content is required" });
      }
      if (content.length > 500) {
        return res.status(400).json({ message: "Comment must be under 500 characters" });
      }

      const [comment] = await db
        .insert(postComments)
        .values({ postId, builderId: user.builderId, content: content.trim() })
        .returning();

      const [post] = await db.select().from(builderPosts).where(eq(builderPosts.id, postId));
      if (post && post.builderId !== user.builderId) {
        const [commenter] = await db.select().from(builders).where(eq(builders.id, user.builderId));
        await db.insert(builderNotifications).values({
          builderId: post.builderId,
          type: "comment",
          message: `${commenter?.displayName || "Someone"} commented on your post`,
          relatedPostId: postId,
        });
      }

      res.status(201).json(comment);
    } catch (error) {
      console.error("Create comment error:", error);
      res.status(500).json({ message: "Failed to create comment" });
    }
  });

  app.get("/api/builder/token", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) {
        return res.status(404).json({ message: "Builder not found" });
      }

      const { winners } = await import("@shared/schema");
      const [winner] = await db
        .select()
        .from(winners)
        .where(eq(winners.author, builder.twitterHandle || builder.displayName));

      if (!winner || !winner.tokenAddress) {
        return res.json(null);
      }

      try {
        const dexRes = await fetch(
          `https://api.dexscreener.com/latest/dex/tokens/${winner.tokenAddress}`,
          { headers: { "User-Agent": "BuilderScout/1.0" } }
        );
        if (dexRes.ok) {
          const dexData = await dexRes.json() as any;
          const pair = dexData?.pairs?.[0];
          if (pair) {
            return res.json({
              tokenAddress: winner.tokenAddress,
              name: winner.name,
              ticker: winner.ticker,
              priceUsd: pair.priceUsd,
              volume24h: pair.volume?.h24,
              liquidity: pair.liquidity?.usd,
              priceChange24h: pair.priceChange?.h24,
              marketCap: pair.marketCap,
              url: pair.url,
            });
          }
        }
      } catch {}

      res.json({
        tokenAddress: winner.tokenAddress,
        name: winner.name,
        ticker: winner.ticker,
      });
    } catch (error) {
      console.error("Get builder token error:", error);
      res.status(500).json({ message: "Failed to get builder token" });
    }
  });

  const profileUpdateSchema = z.object({
    displayName: z.string().min(1).max(100).transform(s => s.trim()).optional(),
    bio: z.string().max(500).transform(s => s.trim()).optional(),
    twitterHandle: z.string().max(50).transform(s => s.trim().replace(/^@/, "")).optional(),
    githubHandle: z.string().max(50).transform(s => s.trim().replace(/^@/, "")).optional(),
  }).refine(data => Object.values(data).some(v => v !== undefined), {
    message: "At least one field must be provided",
  });

  app.patch("/api/builder/profile", isAuthenticated, isBuilder, async (req, res) => {
    try {
      const parsed = profileUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors[0]?.message || "Invalid input" });
      }

      const userId = req.session.userId!;
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      if (!user?.builderId) {
        return res.status(404).json({ error: "Builder profile not found" });
      }

      if (!user.emailVerified) {
        return res.status(403).json({ error: "Please verify your email before updating your profile." });
      }

      const updates: Record<string, string | null> = {};
      if (parsed.data.displayName !== undefined) {
        if (!parsed.data.displayName) return res.status(400).json({ error: "Display name cannot be empty" });
        updates.displayName = parsed.data.displayName;
      }
      if (parsed.data.bio !== undefined) updates.bio = parsed.data.bio || null;
      if (parsed.data.twitterHandle !== undefined) updates.twitterHandle = parsed.data.twitterHandle || null;
      if (parsed.data.githubHandle !== undefined) updates.githubHandle = parsed.data.githubHandle || null;

      await db.update(builders).set(updates).where(eq(builders.id, user.builderId));
      const [updated] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      res.json(updated);
    } catch (err: unknown) {
      console.error("Profile update error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to update profile") });
    }
  });

  app.post("/api/builder/refresh-profile", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) {
        return res.status(404).json({ message: "Builder not found" });
      }

      const walletForLookup = builder.mainWallet || user.walletAddress;
      if (!walletForLookup) {
        return res.status(400).json({ message: "No wallet address available for lookup" });
      }

      if (!builder.mainWallet && user.walletAddress) {
        await db.update(builders).set({ mainWallet: user.walletAddress }).where(eq(builders.id, builder.id));
      }

      const warnings: string[] = [];

      const talentProfile = await talent.getProfile(walletForLookup, "wallet");

      let score: number | null = builder.score;
      let twitterHandle = builder.twitterHandle;
      let githubHandle = builder.githubHandle;
      let credentials = builder.credentials;
      const updateFields: Record<string, any> = {};

      if (talentProfile) {
        try {
          const scoreData = await talent.getScore(talentProfile.id, undefined, "builder_score");
          score = scoreData?.points ?? builder.score;
        } catch {}

        let socials: any[] = [];
        try {
          socials = await talent.getSocials(talentProfile.id);
        } catch {}

        twitterHandle = socials.find(
          (s: any) => s.source === "twitter" || s.source === "x"
        )?.name || builder.twitterHandle;
        githubHandle = socials.find(
          (s: any) => s.source === "github"
        )?.name || builder.githubHandle;

        try {
          const twHandle = builder.builderCode ? twitterHandle : null;
          const prevTwFollowers = (builder.credentials as Record<string, unknown> | null)?.twitterFollowers as number | null | undefined;
          credentials = await talent.getBuilderCredentialsWithTwitter(talentProfile.id, twHandle, prevTwFollowers ?? null);
        } catch {}

        updateFields.talentId = talentProfile.id;
        updateFields.displayName = talentProfile.displayName || talentProfile.name || builder.displayName;
        updateFields.name = talentProfile.name || builder.name;
        updateFields.bio = talentProfile.bio || builder.bio;
        updateFields.imageUrl = talentProfile.imageUrl || builder.imageUrl;
        try {
          const hv = await talent.checkHumanVerification(talentProfile.id);
          updateFields.humanCheckmark = hv.verified;
          const existingCreds = (builder.credentials as Record<string, unknown>) || {};
          const mergedCreds = credentials ? { ...existingCreds, ...credentials, humanVerificationMethods: hv.methods } : { ...existingCreds, humanVerificationMethods: hv.methods };
          updateFields.credentials = mergedCreds;
        } catch {
          updateFields.humanCheckmark = builder.humanCheckmark;
        }
        updateFields.tags = talentProfile.tags || builder.tags;
        updateFields.mainRole = talentProfile.mainRole || builder.mainRole;
        updateFields.rankPosition = talentProfile.rankPosition ?? builder.rankPosition;
      } else {
        warnings.push("Could not reach Talent Protocol — kept existing profile data");
      }

      let selfclawAgents = builder.selfclawAgents;
      try {
        const selfclaw = await import("./services/selfclaw");
        const scData = await selfclaw.lookupByWallet(walletForLookup);
        if (scData) {
          selfclawAgents = { agentCount: scData.agentCount, agents: scData.agents };
        }
      } catch {}

      let builderCode = builder.builderCode;
      let codeWallet = builder.codeWallet;
      if (!builderCode && walletForLookup) {
        builderCode = await generateBuilderCode(walletForLookup);
        codeWallet = walletForLookup;
      }

      const finalCredentials = updateFields.credentials
        ? updateFields.credentials
        : credentials
          ? { ...(builder.credentials as Record<string, unknown> || {}), ...credentials }
          : builder.credentials;
      delete updateFields.credentials;

      const [updated] = await db
        .update(builders)
        .set({
          ...updateFields,
          score,
          twitterHandle,
          githubHandle,
          credentials: finalCredentials,
          selfclawAgents,
          builderCode,
          codeWallet,
          updatedAt: new Date(),
        })
        .where(eq(builders.id, builder.id))
        .returning();

      if (warnings.length > 0) {
        res.json({ ...updated, _warnings: warnings });
      } else {
        res.json(updated);
      }
    } catch (error) {
      console.error("Refresh builder profile error:", error);
      res.status(500).json({ message: "Failed to refresh profile" });
    }
  });

  app.get("/api/builder/projects", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const projects = await db
        .select()
        .from(builderProjects)
        .where(eq(builderProjects.builderId, user.builderId))
        .orderBy(desc(builderProjects.createdAt));
      res.json(projects);
    } catch (error) {
      console.error("Get projects error:", error);
      res.status(500).json({ message: "Failed to get projects" });
    }
  });

  app.post("/api/builder/projects", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const parsed = createProjectSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid input" });
      }
      const { name, description, websiteUrl, githubUrl, tokenAddress, tokenSymbol } = parsed.data;
      const wsUrl = (websiteUrl && websiteUrl.trim()) || null;
      const ghUrl = (githubUrl && githubUrl.trim()) || null;
      const [project] = await db
        .insert(builderProjects)
        .values({
          builderId: user.builderId,
          name: name.trim(),
          description: description?.trim() || null,
          websiteUrl: wsUrl,
          githubUrl: ghUrl,
          tokenAddress: tokenAddress?.trim() || null,
          tokenSymbol: tokenSymbol?.trim() || null,
        })
        .returning();
      res.status(201).json(project);

      if (wsUrl || ghUrl) {
        fetchProjectMetadata(wsUrl, ghUrl).then(async (meta) => {
          try {
            const metaUpdates: Record<string, any> = {
              lastFetchedAt: new Date(),
              updatedAt: new Date(),
              fetchedTitle: meta.fetchedTitle,
              fetchedDescription: meta.fetchedDescription,
              fetchedTechStack: meta.fetchedTechStack,
              fetchedStars: meta.fetchedStars,
              ogImage: meta.ogImage,
            };
            if (!project.description && meta.fetchedDescription) {
              metaUpdates.description = meta.fetchedDescription;
            }
            await db.update(builderProjects).set(metaUpdates).where(eq(builderProjects.id, project.id));
          } catch (e) {
            console.error("[url-metadata] Background save error:", e);
          }
        }).catch(e => console.error("[url-metadata] Background fetch error:", e));
      }
    } catch (error) {
      console.error("Create project error:", error);
      res.status(500).json({ message: "Failed to create project" });
    }
  });

  app.patch("/api/builder/projects/:id", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) return res.status(400).json({ message: "Invalid project ID" });

      const [existing] = await db.select().from(builderProjects).where(eq(builderProjects.id, projectId));
      if (!existing || existing.builderId !== user.builderId) {
        return res.status(404).json({ message: "Project not found" });
      }

      const parsed = updateProjectSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid input" });
      }

      const updates: Record<string, any> = { updatedAt: new Date() };
      const d = parsed.data;
      if (d.name !== undefined) updates.name = d.name.trim();
      if (d.description !== undefined) updates.description = d.description?.trim() || null;
      if (d.tokenAddress !== undefined) updates.tokenAddress = d.tokenAddress?.trim() || null;
      if (d.tokenSymbol !== undefined) updates.tokenSymbol = d.tokenSymbol?.trim() || null;
      if (d.status !== undefined) updates.status = d.status;
      if (d.websiteUrl !== undefined) updates.websiteUrl = (d.websiteUrl && d.websiteUrl.trim()) || null;
      if (d.githubUrl !== undefined) updates.githubUrl = (d.githubUrl && d.githubUrl.trim()) || null;

      const urlChanged = (d.websiteUrl !== undefined && d.websiteUrl !== existing.websiteUrl) ||
                         (d.githubUrl !== undefined && d.githubUrl !== existing.githubUrl);

      const [updated] = await db.update(builderProjects).set(updates).where(eq(builderProjects.id, projectId)).returning();
      res.json(updated);

      if (urlChanged) {
        const wsUrl = updated.websiteUrl || null;
        const ghUrl = updated.githubUrl || null;
        if (wsUrl || ghUrl) {
          fetchProjectMetadata(wsUrl, ghUrl).then(async (meta) => {
            try {
              const metaUpdates: Record<string, any> = {
                lastFetchedAt: new Date(),
                updatedAt: new Date(),
                fetchedTitle: meta.fetchedTitle,
                fetchedDescription: meta.fetchedDescription,
                fetchedTechStack: meta.fetchedTechStack,
                fetchedStars: meta.fetchedStars,
                ogImage: meta.ogImage,
              };
              await db.update(builderProjects).set(metaUpdates).where(eq(builderProjects.id, projectId));
            } catch (e) {
              console.error("[url-metadata] Background save error:", e);
            }
          }).catch(e => console.error("[url-metadata] Background fetch error:", e));
        }
      }
    } catch (error) {
      console.error("Update project error:", error);
      res.status(500).json({ message: "Failed to update project" });
    }
  });

  app.delete("/api/builder/projects/:id", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) return res.status(400).json({ message: "Invalid project ID" });

      const [existing] = await db.select().from(builderProjects).where(eq(builderProjects.id, projectId));
      if (!existing || existing.builderId !== user.builderId) {
        return res.status(404).json({ message: "Project not found" });
      }

      await db.delete(builderProjects).where(eq(builderProjects.id, projectId));
      res.json({ message: "Project deleted" });
    } catch (error) {
      console.error("Delete project error:", error);
      res.status(500).json({ message: "Failed to delete project" });
    }
  });

  app.post("/api/builder/projects/:id/refresh-metadata", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) return res.status(400).json({ message: "Invalid project ID" });

      const [existing] = await db.select().from(builderProjects).where(eq(builderProjects.id, projectId));
      if (!existing || existing.builderId !== user.builderId) {
        return res.status(404).json({ message: "Project not found" });
      }

      const wsUrl = existing.websiteUrl || null;
      const ghUrl = existing.githubUrl || null;
      if (!wsUrl && !ghUrl) {
        return res.status(400).json({ message: "No URL to fetch metadata from" });
      }

      const meta = await fetchProjectMetadata(wsUrl, ghUrl);
      const updates: Record<string, any> = { lastFetchedAt: new Date(), updatedAt: new Date() };
      updates.fetchedTitle = meta.fetchedTitle;
      updates.fetchedDescription = meta.fetchedDescription;
      updates.fetchedTechStack = meta.fetchedTechStack;
      updates.fetchedStars = meta.fetchedStars;
      updates.ogImage = meta.ogImage;

      const [updated] = await db.update(builderProjects).set(updates).where(eq(builderProjects.id, projectId)).returning();
      res.json(updated);
    } catch (error) {
      console.error("Refresh metadata error:", error);
      res.status(500).json({ message: "Failed to refresh metadata" });
    }
  });

  app.post("/api/builder/projects/:id/simulate", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr Partner API not configured" });

      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) return res.status(400).json({ message: "Invalid project ID" });

      const [project] = await db.select().from(builderProjects).where(eq(builderProjects.id, projectId));
      if (!project || project.builderId !== user.builderId) {
        return res.status(404).json({ message: "Project not found" });
      }

      const symbol = req.body.tokenSymbol || project.name.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 6);

      const platformFeeWallet = process.env.BANKR_FEE_WALLET || process.env.SCOUT_POOL_WALLET || "0x3fe8269bb22ea3901dfe4db18b241a87807f95d2";
      const result = await bankr.simulateToken({
        tokenName: project.name,
        tokenSymbol: symbol,
        description: project.description || `${project.name} — launched via BuilderScout`,
        websiteUrl: project.websiteUrl || undefined,
        feeRecipient: { type: "wallet" as const, value: platformFeeWallet },
      });
      res.json(result);
    } catch (error: unknown) {
      console.error("Simulate token error:", error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Simulation failed" });
    }
  });

  const launchingProjects = new Set<number>();

  app.post("/api/builder/projects/:id/launch", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr Partner API not configured" });

      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) return res.status(400).json({ message: "Invalid project ID" });

      if (launchingProjects.has(projectId)) {
        return res.status(409).json({ message: "Token launch already in progress for this project" });
      }

      const [project] = await db.select().from(builderProjects).where(eq(builderProjects.id, projectId));
      if (!project || project.builderId !== user.builderId) {
        return res.status(404).json({ message: "Project not found" });
      }
      if (project.tokenAddress) {
        return res.status(400).json({ message: "Project already has a token" });
      }

      launchingProjects.add(projectId);

      const symbol = req.body.tokenSymbol || project.name.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 6);

      const platformFeeWallet = process.env.BANKR_FEE_WALLET || process.env.SCOUT_POOL_WALLET || "0x3fe8269bb22ea3901dfe4db18b241a87807f95d2";
      const result = await bankr.deployToken({
        tokenName: project.name,
        tokenSymbol: symbol,
        description: project.description || `${project.name} — launched via BuilderScout`,
        websiteUrl: project.websiteUrl || undefined,
        feeRecipient: { type: "wallet" as const, value: platformFeeWallet },
      });

      if (result.tokenAddress) {
        try {
          await db.update(builderProjects).set({
            tokenAddress: result.tokenAddress,
            tokenSymbol: symbol,
            status: "launched",
            updatedAt: new Date(),
          }).where(eq(builderProjects.id, projectId));
        } catch (dbErr) {
          console.error("CRITICAL: Token deployed but DB update failed. Token:", result.tokenAddress, "Project:", projectId, dbErr);
          return res.status(201).json({
            ...result,
            warning: "Token was deployed successfully but failed to save to database. Please contact support with your token address: " + result.tokenAddress,
          });
        }
      }

      res.status(201).json(result);
    } catch (error: unknown) {
      console.error("Launch token error:", error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Launch failed" });
    } finally {
      const projectId = parseInt(req.params.id);
      if (!isNaN(projectId)) launchingProjects.delete(projectId);
    }
  });

  app.get("/api/builder/review", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const existing = await storage.getBuilderReview(user.builderId);
      if (!existing) return res.status(404).json({ error: "No review found" });
      res.json(existing);
    } catch (error: any) {
      console.error("Get builder review error:", error);
      res.status(500).json({ error: "Failed to fetch review" });
    }
  });

  app.post("/api/builder/review", isAuthenticated, aiLimiter, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const existing = await storage.getBuilderReview(user.builderId);
      if (existing) {
        const daysSince = (Date.now() - new Date(existing.reviewedAt).getTime()) / (1000 * 60 * 60 * 24);
        if (daysSince < 7) {
          const nextAvailable = new Date(new Date(existing.reviewedAt).getTime() + 7 * 24 * 60 * 60 * 1000);
          return res.status(429).json({
            error: "Review limit reached",
            message: "You can request one review per week",
            nextAvailableAt: nextAvailable.toISOString(),
            daysRemaining: Math.ceil(7 - daysSince),
          });
        }
      }

      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) return res.status(404).json({ error: "Builder profile not found" });

      const result = await review.deepReviewBuilder(builder);
      res.json(result);
    } catch (error: any) {
      console.error("Builder self-review error:", error);
      const msg = error.message?.includes("XAI_API_KEY") ? "AI service is not configured" : "Failed to perform review";
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/builder/ai-guidance/history", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const messages = await storage.getAdvisorMessages(user.builderId);
      res.json(messages);
    } catch (error) {
      console.error("Advisor history error:", error);
      res.status(500).json({ message: "Failed to load conversation history" });
    }
  });

  app.post("/api/builder/ai-guidance", isAuthenticated, aiLimiter, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const { question } = req.body;
      if (!question || typeof question !== "string" || question.trim().length === 0) {
        return res.status(400).json({ message: "Question is required" });
      }
      if (question.trim().length > 500) {
        return res.status(400).json({ message: "Question must be under 500 characters" });
      }

      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) return res.status(404).json({ message: "Builder not found" });

      const projects = await db.select().from(builderProjects).where(eq(builderProjects.builderId, user.builderId));

      const apiKey = process.env.XAI_API_KEY;
      if (!apiKey) return res.status(503).json({ message: "AI service not configured" });

      const { default: OpenAI } = await import("openai");
      const client = new OpenAI({ apiKey, baseURL: "https://api.x.ai/v1" });

      const credentialsSummary = builder.credentials
        ? Object.entries(builder.credentials as Record<string, any>)
            .filter(([_, v]) => v != null && v !== 0 && v !== "")
            .map(([k, v]) => `  ${k.replace(/_/g, " ")}: ${v}`)
            .join("\n")
        : "none";

      const systemPrompt = `You are a builder advisor for BuilderScout, a platform that discovers and supports web3 builders.
Given this builder's profile, provide actionable, concise guidance. Be specific and practical.

Builder Profile:
- Name: ${builder.displayName}
- Bio: ${builder.bio || "not set"}
- Score: ${builder.score ?? "not scored yet"}
- Rank: ${builder.rankPosition ? `#${builder.rankPosition}` : "unranked"}
- Human Verified: ${builder.humanCheckmark ? "yes" : "no"}
- Talent ID: ${builder.talentId.startsWith("wallet_") ? "No Talent Protocol profile" : builder.talentId}
- Twitter: ${builder.twitterHandle ? `@${builder.twitterHandle}` : "not linked"}
- GitHub: ${builder.githubHandle || "not linked"}
- Builder Code: ${builder.builderCode || "none"}
- Projects: ${projects.length > 0 ? projects.map(p => `${p.name} (${p.status}${p.tokenAddress ? `, token: ${p.tokenAddress}` : ""})`).join(", ") : "none yet"}
- Credentials:
${credentialsSummary}

Keep responses under 300 words. Focus on actionable next steps.`;

      await storage.addAdvisorMessage({ builderId: user.builderId, role: "user", text: question.trim() });

      const history = await storage.getAdvisorMessages(user.builderId);
      const recentHistory = history.slice(-20);

      const llmMessages: { role: "system" | "user" | "assistant"; content: string }[] = [
        { role: "system", content: systemPrompt },
        ...recentHistory.map(m => ({
          role: m.role as "user" | "assistant",
          content: m.text,
        })),
      ];

      const completion = await client.chat.completions.create({
        model: "grok-3-mini-fast",
        messages: llmMessages,
        max_tokens: 500,
      });

      if (completion.usage) {
        const { trackInference } = await import("./services/inference-tracker");
        trackInference({
          model: "grok-3-mini-fast",
          promptTokens: completion.usage.prompt_tokens,
          completionTokens: completion.usage.completion_tokens,
          totalTokens: completion.usage.total_tokens,
          purpose: "advisor-chat",
        }).catch(() => {});
      }

      const answer = completion.choices?.[0]?.message?.content || "I couldn't generate a response. Please try again.";

      await storage.addAdvisorMessage({ builderId: user.builderId, role: "assistant", text: answer });

      res.json({ answer });
    } catch (error) {
      console.error("AI guidance error:", error);
      res.status(500).json({ message: "Failed to get AI guidance" });
    }
  });

  app.get("/api/builder/agents", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) return res.json({ agentCount: 0, agents: [] });

      const stored = builder.selfclawAgents as any;
      if (stored && stored.agents) return res.json(stored);
      return res.json({ agentCount: 0, agents: [] });
    } catch (error) {
      console.error("SelfClaw agent lookup error:", error);
      res.status(500).json({ message: "Failed to fetch agent data" });
    }
  });

  app.get("/api/builder/settings", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) return res.status(404).json({ message: "Builder not found" });

      const defaults = { profileVisibility: "public", feedNotifications: true, displayScore: true, bankrConfirmed: false };
      const settings = { ...defaults, ...(builder.settings as Record<string, any> || {}) };
      res.json(settings);
    } catch (error) {
      console.error("Get settings error:", error);
      res.status(500).json({ message: "Failed to get settings" });
    }
  });

  app.patch("/api/builder/settings", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }
      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) return res.status(404).json({ message: "Builder not found" });

      const parsed = updateSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.errors[0]?.message || "Invalid input" });
      }

      const currentSettings = (builder.settings as Record<string, any>) || {};
      const newSettings = { ...currentSettings, ...parsed.data };
      await db.update(builders).set({ settings: newSettings, updatedAt: new Date() }).where(eq(builders.id, user.builderId));
      res.json(newSettings);
    } catch (error) {
      console.error("Update settings error:", error);
      res.status(500).json({ message: "Failed to update settings" });
    }
  });

  app.patch("/api/builder/builder-code", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const { wallet } = req.body;
      if (!wallet || typeof wallet !== "string" || !/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
        return res.status(400).json({ message: "Valid wallet address required (0x + 40 hex characters)" });
      }

      const normalizedWallet = wallet.toLowerCase();

      const [builder] = await db.select({ builderCode: builders.builderCode }).from(builders).where(eq(builders.id, user.builderId));
      const oldCode = builder?.builderCode;

      const newCode = await generateBuilderCode(normalizedWallet);

      await db.update(builders).set({
        builderCode: newCode,
        codeWallet: normalizedWallet,
        updatedAt: new Date(),
      }).where(eq(builders.id, user.builderId));

      if (oldCode) {
        await db.update(winners).set({
          builderCode: newCode,
        }).where(eq(winners.builderCode, oldCode));
      }

      res.json({ builderCode: newCode, codeWallet: normalizedWallet });
    } catch (error) {
      console.error("Update builder code error:", error);
      res.status(500).json({ message: "Failed to update builder code" });
    }
  });

  const SWAP_FEE_RATE = 0.01;
  const BUILDER_SHARE = 0.57;

  app.get("/api/builder/fee-earnings", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const projects = await db.select().from(builderProjects)
        .where(and(eq(builderProjects.builderId, user.builderId), isNotNull(builderProjects.tokenAddress)));

      const tokens: { symbol: string; address: string; volume24h: number; estimatedFees: number }[] = [];
      let totalEstimatedFees = 0;
      let dailyFees = 0;

      for (const project of projects) {
        if (!project.tokenAddress) continue;
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const snapshots = await db.select().from(tokenSnapshots)
          .where(and(
            eq(tokenSnapshots.tokenAddress, project.tokenAddress.toLowerCase()),
            gte(tokenSnapshots.snapshotAt, since)
          ))
          .orderBy(desc(tokenSnapshots.snapshotAt));

        const latestVolume = snapshots[0]?.volume24h ?? 0;
        const dailyFee = latestVolume * SWAP_FEE_RATE * BUILDER_SHARE;
        dailyFees += dailyFee;

        let totalVolume = 0;
        for (const snap of snapshots) {
          totalVolume += (snap.volume24h ?? 0) / 24;
        }
        const totalFee = totalVolume * SWAP_FEE_RATE * BUILDER_SHARE;
        totalEstimatedFees += totalFee;

        tokens.push({
          symbol: project.tokenSymbol || "TOKEN",
          address: project.tokenAddress,
          volume24h: latestVolume,
          estimatedFees: totalFee,
        });
      }

      res.json({ totalEstimatedFees, dailyFees, tokens });
    } catch (error) {
      console.error("Fee earnings error:", error);
      res.status(500).json({ message: "Failed to calculate fee earnings" });
    }
  });

  app.get("/api/builder/fee-history", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const projects = await db.select().from(builderProjects)
        .where(and(eq(builderProjects.builderId, user.builderId), isNotNull(builderProjects.tokenAddress)));

      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const dailyMap = new Map<string, { totalVolume: number; estimatedFees: number }>();
      const perToken: Array<{
        address: string;
        symbol: string;
        daily: Array<{ date: string; volume: number; fees: number; price: number }>;
      }> = [];

      let total30d = 0;
      let total7d = 0;
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      for (const project of projects) {
        if (!project.tokenAddress) continue;
        const snapshots = await db.select().from(tokenSnapshots)
          .where(and(
            eq(tokenSnapshots.tokenAddress, project.tokenAddress.toLowerCase()),
            gte(tokenSnapshots.snapshotAt, since)
          ))
          .orderBy(asc(tokenSnapshots.snapshotAt));

        const tokenDailyMap = new Map<string, { volume: number; fees: number; price: number; count: number }>();

        for (const snap of snapshots) {
          const dateKey = snap.snapshotAt.toISOString().split("T")[0];
          const hourlyVolume = (snap.volume24h ?? 0) / 24;
          const hourlyFees = hourlyVolume * SWAP_FEE_RATE * BUILDER_SHARE;
          const price = parseFloat(snap.priceUsd || "0");

          const existing = tokenDailyMap.get(dateKey) || { volume: 0, fees: 0, price: 0, count: 0 };
          existing.volume += hourlyVolume;
          existing.fees += hourlyFees;
          existing.price += price;
          existing.count += 1;
          tokenDailyMap.set(dateKey, existing);

          const agg = dailyMap.get(dateKey) || { totalVolume: 0, estimatedFees: 0 };
          agg.totalVolume += hourlyVolume;
          agg.estimatedFees += hourlyFees;
          dailyMap.set(dateKey, agg);
        }

        const tokenDaily = Array.from(tokenDailyMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, d]) => ({
            date,
            volume: Math.round(d.volume * 100) / 100,
            fees: Math.round(d.fees * 100) / 100,
            price: d.count > 0 ? d.price / d.count : 0,
          }));

        let tokenTotal = 0;
        for (const d of tokenDaily) {
          tokenTotal += d.fees;
          if (new Date(d.date) >= sevenDaysAgo) total7d += d.fees;
        }
        total30d += tokenTotal;

        perToken.push({
          address: project.tokenAddress,
          symbol: project.tokenSymbol || "TOKEN",
          daily: tokenDaily,
        });
      }

      const daily = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, d]) => ({
          date,
          totalVolume: Math.round(d.totalVolume * 100) / 100,
          estimatedFees: Math.round(d.estimatedFees * 100) / 100,
        }));

      const last7Days = daily.filter(d => new Date(d.date) >= sevenDaysAgo);
      const dailyAvg7d = last7Days.length > 0
        ? last7Days.reduce((sum, d) => sum + d.estimatedFees, 0) / last7Days.length
        : 0;
      const projected30d = dailyAvg7d * 30;

      res.json({
        daily,
        perToken,
        summary: {
          total30d: Math.round(total30d * 100) / 100,
          total7d: Math.round(total7d * 100) / 100,
          dailyAvg: Math.round(dailyAvg7d * 100) / 100,
          projected30d: Math.round(projected30d * 100) / 100,
        },
      });
    } catch (error) {
      console.error("Fee history error:", error);
      res.status(500).json({ message: "Failed to calculate fee history" });
    }
  });

  app.get("/api/builder/pipeline-status", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) return res.status(404).json({ message: "Builder not found" });

      const projects = await db.select().from(builderProjects)
        .where(eq(builderProjects.builderId, user.builderId));

      const hasLaunched = projects.some(p => p.status === "launched" || p.status === "live" || p.tokenAddress);

      let hasGraduated = false;
      if (hasLaunched) {
        const tokenAddresses = projects.filter(p => p.tokenAddress).map(p => p.tokenAddress!.toLowerCase());
        if (tokenAddresses.length > 0) {
          const allWinners = await db.select().from(winners);
          hasGraduated = allWinners.some(w => w.tokenAddress && tokenAddresses.includes(w.tokenAddress.toLowerCase()));
        }
      }

      res.json({
        joined: true,
        verified: builder.walletVerified,
        scored: builder.score != null && builder.score > 0,
        launched: hasLaunched,
        graduated: hasGraduated,
      });
    } catch (error) {
      console.error("Pipeline status error:", error);
      res.status(500).json({ message: "Failed to get pipeline status" });
    }
  });

  app.get("/api/builder/leaderboard", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder") {
        return res.status(403).json({ message: "Builder access required" });
      }

      const allBuilders = await db.select({
        id: builders.id,
        displayName: builders.displayName,
        imageUrl: builders.imageUrl,
        score: builders.score,
        rankPosition: builders.rankPosition,
        humanCheckmark: builders.humanCheckmark,
        walletVerified: builders.walletVerified,
        mainRole: builders.mainRole,
        tags: builders.tags,
        twitterHandle: builders.twitterHandle,
        settings: builders.settings,
        selfclawAgents: builders.selfclawAgents,
      }).from(builders);

      const publicBuilders = allBuilders.filter(b => {
        const s = (b.settings as Record<string, any>) || {};
        return s.profileVisibility !== "private";
      });

      const builderIds = publicBuilders.map(b => b.id);

      let projectCounts: Record<number, { tokenCount: number }> = {};
      let tokenVolumes: Record<number, number> = {};
      if (builderIds.length > 0) {
        const projectRows = await db.select({
          builderId: builderProjects.builderId,
          cnt: count(),
        }).from(builderProjects)
          .where(and(
            sql`${builderProjects.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`,
            isNotNull(builderProjects.tokenAddress)
          ))
          .groupBy(builderProjects.builderId);
        for (const r of projectRows) projectCounts[r.builderId] = { tokenCount: r.cnt };

        const allTokenProjects = await db.select({
          builderId: builderProjects.builderId,
          tokenAddress: builderProjects.tokenAddress,
        }).from(builderProjects)
          .where(and(
            sql`${builderProjects.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`,
            isNotNull(builderProjects.tokenAddress)
          ));

        const tokenAddrs = allTokenProjects.filter(p => p.tokenAddress).map(p => p.tokenAddress!.toLowerCase());
        if (tokenAddrs.length > 0) {
          const addrToBuilder = new Map(allTokenProjects.map(p => [p.tokenAddress!.toLowerCase(), p.builderId]));

          const latestSnapshots = await db.execute(sql`
            SELECT DISTINCT ON (LOWER(token_address))
              token_address, volume_24h
            FROM token_snapshots
            WHERE LOWER(token_address) IN (${sql.join(tokenAddrs.map(a => sql`${a}`), sql`, `)})
            ORDER BY LOWER(token_address), snapshot_at DESC
          `);

          for (const snap of latestSnapshots.rows as any[]) {
            const addr = (snap.token_address as string).toLowerCase();
            const bid = addrToBuilder.get(addr);
            if (bid) {
              tokenVolumes[bid] = (tokenVolumes[bid] || 0) + (Number(snap.volume_24h) || 0);
            }
          }
        }
      }

      let postCounts: Record<number, number> = {};
      let likesReceived: Record<number, number> = {};
      let commentsReceived: Record<number, number> = {};
      if (builderIds.length > 0) {
        const postRows = await db.select({
          builderId: builderPosts.builderId,
          cnt: count(),
        }).from(builderPosts)
          .where(sql`${builderPosts.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`)
          .groupBy(builderPosts.builderId);
        for (const r of postRows) postCounts[r.builderId] = r.cnt;

        const likeRows = await db.execute(sql`
          SELECT bp.builder_id, COUNT(pl.id)::int as cnt
          FROM builder_posts bp
          JOIN post_likes pl ON pl.post_id = bp.id
          WHERE bp.builder_id IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})
          GROUP BY bp.builder_id
        `);
        for (const r of likeRows.rows as any[]) likesReceived[r.builder_id] = r.cnt;

        const commentRows = await db.execute(sql`
          SELECT bp.builder_id, COUNT(pc.id)::int as cnt
          FROM builder_posts bp
          JOIN post_comments pc ON pc.post_id = bp.id
          WHERE bp.builder_id IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})
          GROUP BY bp.builder_id
        `);
        for (const r of commentRows.rows as any[]) commentsReceived[r.builder_id] = r.cnt;
      }

      const maxPosts = Math.max(1, ...Object.values(postCounts));
      const maxLikes = Math.max(1, ...Object.values(likesReceived));
      const maxComments = Math.max(1, ...Object.values(commentsReceived));

      const scoredBuilders = publicBuilders.map(({ settings, selfclawAgents, ...rest }) => {
        const scAgents = (selfclawAgents as any)?.agents || [];
        const agentCount = (selfclawAgents as any)?.agentCount || scAgents.length || 0;
        const verifiedAgents = scAgents.filter((a: any) => a.verified);
        const bestPocScore = verifiedAgents.length > 0
          ? Math.max(...verifiedAgents.map((a: any) => a.poc?.totalScore || 0))
          : 0;
        const avgPocScore = verifiedAgents.length > 0
          ? verifiedAgents.reduce((sum: number, a: any) => sum + (a.poc?.totalScore || 0), 0) / verifiedAgents.length
          : 0;
        const bestPocGrade = verifiedAgents.length > 0
          ? verifiedAgents.reduce((best: string, a: any) => {
              const grades = ["S", "A", "B", "C", "D", "F"];
              const g = a.poc?.grade || "F";
              return grades.indexOf(g) < grades.indexOf(best) ? g : best;
            }, "F")
          : null;

        const tokenCount = projectCounts[rest.id]?.tokenCount || 0;
        const totalVolume24h = tokenVolumes[rest.id] || 0;
        const posts = postCounts[rest.id] || 0;
        const likes = likesReceived[rest.id] || 0;
        const comments = commentsReceived[rest.id] || 0;

        const rank = rest.rankPosition;
        const talentRaw = rank && rank > 0 ? Math.max(0, 100 - Math.log10(rank) * 25) : 0;
        const talentComponent = Math.min(100, talentRaw) * 0.40;

        const agentRaw = Math.min(100, (bestPocScore / 50) * 100);
        const agentComponent = agentRaw * 0.20;

        const trustComponent = (rest.humanCheckmark ? 6 : 0) + (rest.walletVerified ? 4 : 0);

        const volNorm = totalVolume24h > 0 ? Math.min(1, Math.log10(totalVolume24h + 1) / 5) : 0;
        const tokenCountNorm = Math.min(tokenCount, 5) / 5;
        const tokenRaw = (volNorm * 0.7 + tokenCountNorm * 0.3) * 100;
        const tokenComponent = tokenRaw * 0.20;

        const socialRaw = (
          (posts / maxPosts) * 0.4 +
          (likes / maxLikes) * 0.3 +
          (comments / maxComments) * 0.3
        ) * 100;
        const socialComponent = Math.min(100, socialRaw) * 0.10;

        const compositeScore = Math.round((talentComponent + agentComponent + trustComponent + tokenComponent + socialComponent) * 10) / 10;

        return {
          ...rest,
          compositeScore,
          talentScore: rest.score || 0,
          agentCount,
          avgPocScore: Math.round(avgPocScore * 10) / 10,
          bestPocGrade,
          tokenCount,
          totalVolume24h: Math.round(totalVolume24h),
          socialPosts: posts,
          scoreBreakdown: {
            talent: Math.round(talentComponent * 10) / 10,
            agents: Math.round(agentComponent * 10) / 10,
            trust: trustComponent,
            token: Math.round(tokenComponent * 10) / 10,
            social: Math.round(socialComponent * 10) / 10,
          },
        };
      });

      scoredBuilders.sort((a, b) => b.compositeScore - a.compositeScore);
      const topBuilders = scoredBuilders.slice(0, 50);

      const allAgents: any[] = [];
      for (const b of publicBuilders) {
        const scAgents = (b.selfclawAgents as any)?.agents || [];
        for (const agent of scAgents) {
          if (agent.verified) {
            allAgents.push({
              agentName: agent.agentName,
              builderDisplayName: b.displayName,
              builderId: b.id,
              pocTotalScore: agent.poc?.totalScore || 0,
              pocGrade: agent.poc?.grade || "—",
              pocRank: agent.poc?.rank || null,
              pocBreakdown: agent.poc?.breakdown || {},
              verified: agent.verified,
            });
          }
        }
      }
      allAgents.sort((a, b) => b.pocTotalScore - a.pocTotalScore);
      const topAgents = allAgents.slice(0, 10);

      let topTokens: any[] = [];
      if (builderIds.length > 0) {
        const publicProjects = await db.select({
          builderId: builderProjects.builderId,
          name: builderProjects.name,
          tokenAddress: builderProjects.tokenAddress,
          tokenSymbol: builderProjects.tokenSymbol,
          status: builderProjects.status,
        }).from(builderProjects)
          .where(and(
            sql`${builderProjects.builderId} IN (${sql.join(builderIds.map(id => sql`${id}`), sql`, `)})`,
            isNotNull(builderProjects.tokenAddress)
          ));

        const tokensWithAddrs = publicProjects.filter(p => p.tokenAddress);
        if (tokensWithAddrs.length > 0) {
          const addrs = tokensWithAddrs.map(p => p.tokenAddress!.toLowerCase());
          const projMap = new Map(tokensWithAddrs.map(p => [p.tokenAddress!.toLowerCase(), p]));
          const builderMap = new Map(publicBuilders.map(b => [b.id, b]));

          const latestSnaps = await db.execute(sql`
            SELECT DISTINCT ON (LOWER(token_address))
              token_address, symbol, price_usd, volume_24h, liquidity, price_change_24h, snapshot_at
            FROM token_snapshots
            WHERE LOWER(token_address) IN (${sql.join(addrs.map(a => sql`${a}`), sql`, `)})
            ORDER BY LOWER(token_address), snapshot_at DESC
          `);

          for (const snap of latestSnaps.rows as any[]) {
            const addr = snap.token_address.toLowerCase();
            const proj = projMap.get(addr);
            const bldr = proj ? builderMap.get(proj.builderId) : null;
            topTokens.push({
              tokenAddress: snap.token_address,
              symbol: snap.symbol || proj?.tokenSymbol || "???",
              name: proj?.name || snap.symbol || "Unknown",
              builderDisplayName: bldr?.displayName || "Unknown",
              builderId: proj?.builderId || 0,
              priceUsd: snap.price_usd,
              volume24h: Number(snap.volume_24h) || 0,
              liquidity: Number(snap.liquidity) || 0,
              priceChange24h: Number(snap.price_change_24h) || 0,
              status: proj?.status || "live",
            });
          }
          topTokens.sort((a, b) => b.volume24h - a.volume24h);
          topTokens = topTokens.slice(0, 10);
        }
      }

      res.json({ builders: topBuilders, agents: topAgents, tokens: topTokens });
    } catch (error) {
      console.error("Leaderboard error:", error);
      res.status(500).json({ message: "Failed to get leaderboard" });
    }
  });

  app.get("/api/builder/token-history", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const projects = await db.select().from(builderProjects)
        .where(and(eq(builderProjects.builderId, user.builderId), isNotNull(builderProjects.tokenAddress)));

      const tokenAddress = projects[0]?.tokenAddress;
      if (!tokenAddress) {
        return res.json([]);
      }

      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const snapshots = await db.select({
        timestamp: tokenSnapshots.snapshotAt,
        priceUsd: tokenSnapshots.priceUsd,
        volume24h: tokenSnapshots.volume24h,
        liquidity: tokenSnapshots.liquidity,
      }).from(tokenSnapshots)
        .where(and(
          eq(tokenSnapshots.tokenAddress, tokenAddress.toLowerCase()),
          gte(tokenSnapshots.snapshotAt, since)
        ))
        .orderBy(asc(tokenSnapshots.snapshotAt));

      res.json(snapshots);
    } catch (error) {
      console.error("Token history error:", error);
      res.status(500).json({ message: "Failed to get token history" });
    }
  });

  app.get("/api/builder/notifications", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const notifications = await db.select().from(builderNotifications)
        .where(eq(builderNotifications.builderId, user.builderId))
        .orderBy(desc(builderNotifications.createdAt))
        .limit(50);

      const [unreadResult] = await db.select({ count: count() }).from(builderNotifications)
        .where(and(eq(builderNotifications.builderId, user.builderId), eq(builderNotifications.read, false)));

      res.json({ notifications, unreadCount: unreadResult?.count || 0 });
    } catch (error) {
      console.error("Get notifications error:", error);
      res.status(500).json({ message: "Failed to get notifications" });
    }
  });

  app.patch("/api/builder/notifications/read", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      await db.update(builderNotifications)
        .set({ read: true })
        .where(and(eq(builderNotifications.builderId, user.builderId), eq(builderNotifications.read, false)));

      res.json({ success: true });
    } catch (error) {
      console.error("Mark notifications read error:", error);
      res.status(500).json({ message: "Failed to mark notifications as read" });
    }
  });

  app.get("/api/builder/analytics", isAuthenticated, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user || user.role !== "builder" || !user.builderId) {
        return res.status(403).json({ message: "Builder access required" });
      }

      const [postsResult] = await db.select({ count: count() }).from(builderPosts)
        .where(eq(builderPosts.builderId, user.builderId));

      const myPostIds = await db.select({ id: builderPosts.id }).from(builderPosts)
        .where(eq(builderPosts.builderId, user.builderId));
      const postIds = myPostIds.map(p => p.id);

      let totalLikes = 0;
      let totalComments = 0;
      if (postIds.length > 0) {
        const [likesResult] = await db.select({ count: count() }).from(postLikes)
          .where(sql`${postLikes.postId} IN (${sql.join(postIds.map(id => sql`${id}`), sql`, `)})`);
        totalLikes = likesResult?.count || 0;

        const [commentsResult] = await db.select({ count: count() }).from(postComments)
          .where(sql`${postComments.postId} IN (${sql.join(postIds.map(id => sql`${id}`), sql`, `)})`);
        totalComments = commentsResult?.count || 0;
      }

      const [projectsResult] = await db.select({ count: count() }).from(builderProjects)
        .where(eq(builderProjects.builderId, user.builderId));

      res.json({
        totalPosts: postsResult?.count || 0,
        totalLikes,
        totalComments,
        totalProjects: projectsResult?.count || 0,
      });
    } catch (error) {
      console.error("Analytics error:", error);
      res.status(500).json({ message: "Failed to get analytics" });
    }
  });

  app.get("/api/builder/bankr/status", isAuthenticated, isBuilder, async (req, res) => {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user?.builderId) return res.status(404).json({ error: "Builder not found" });
      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder) return res.status(404).json({ error: "Builder not found" });

      const xHandle = builder.twitterHandle || null;
      const wallet = builder.mainWallet || null;
      const builderCode = builder.builderCode || null;
      const apiConfigured = bankr.isConfigured();

      const tokenMap = new Map<string, { name: string; tokenAddress: string; tokenSymbol: string | null; status: string; source: string }>();

      const builderProjs = await db.select().from(builderProjects).where(eq(builderProjects.builderId, user.builderId));
      for (const p of builderProjs) {
        if (p.tokenAddress) {
          tokenMap.set(p.tokenAddress.toLowerCase(), {
            name: p.name,
            tokenAddress: p.tokenAddress,
            tokenSymbol: p.tokenSymbol,
            status: p.status,
            source: "project",
          });
        }
      }

      if (xHandle) {
        const cleanHandle = xHandle.replace(/^@/, "");
        const handleVariants = [`@${cleanHandle}`, cleanHandle];
        const scoutEntries = await db.select().from(scouts).where(
          and(isNotNull(scouts.tokenAddress), or(...handleVariants.map(h => eq(scouts.author, h))))
        );
        for (const s of scoutEntries) {
          if (s.tokenAddress && !tokenMap.has(s.tokenAddress.toLowerCase())) {
            tokenMap.set(s.tokenAddress.toLowerCase(), {
              name: s.project,
              tokenAddress: s.tokenAddress,
              tokenSymbol: s.ticker || null,
              status: s.status,
              source: "scout",
            });
          }
        }

        const winnerEntries = await db.select().from(winners).where(
          and(
            isNotNull(winners.tokenAddress),
            or(
              ...handleVariants.map(h => eq(winners.author, h)),
              ...(builderCode ? [eq(winners.builderCode, builderCode)] : [])
            )
          )
        );
        for (const w of winnerEntries) {
          if (w.tokenAddress && !tokenMap.has(w.tokenAddress.toLowerCase())) {
            tokenMap.set(w.tokenAddress.toLowerCase(), {
              name: w.name,
              tokenAddress: w.tokenAddress,
              tokenSymbol: w.ticker || null,
              status: "graduated",
              source: "winner",
            });
          }
        }

      }

      const launchedTokens = Array.from(tokenMap.values());

      res.json({
        configured: apiConfigured,
        xHandle,
        wallet,
        builderCode,
        launchedTokens,
        hasXHandle: !!xHandle,
        hasWallet: !!wallet,
      });
    } catch (err: any) {
      console.error("Builder bankr status error:", err);
      res.status(500).json({ error: "Failed to fetch Bankr status" });
    }
  });

  app.post("/api/builder/bankr/sync-tokens", isAuthenticated, isBuilder, async (req, res) => {
    try {
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr API key not configured" });
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user?.builderId) return res.status(404).json({ error: "Builder not found" });
      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder?.twitterHandle) return res.status(400).json({ error: "Link your X handle via Talent Protocol first." });

      const bankrTokens = await bankr.getTokensByHandle(builder.twitterHandle);
      let newCount = 0;

      for (const bt of bankrTokens) {
        if (!bt.tokenAddress) continue;
        const cleanName = bt.name || "Unknown Token";
        const cleanSymbol = bt.tokenSymbol?.replace(/^\$/, "") || null;
        const existing = await db.select().from(builderProjects).where(
          and(
            eq(builderProjects.builderId, user.builderId),
            eq(builderProjects.tokenAddress, bt.tokenAddress)
          )
        );
        if (existing.length === 0) {
          await db.insert(builderProjects).values({
            builderId: user.builderId,
            name: cleanName,
            tokenAddress: bt.tokenAddress,
            tokenSymbol: cleanSymbol,
            status: "live",
            source: "bankr",
          });
          newCount++;
        } else if (existing[0].name === "Unknown Token" && cleanName !== "Unknown Token") {
          await db.update(builderProjects)
            .set({ name: cleanName, tokenSymbol: cleanSymbol || existing[0].tokenSymbol })
            .where(eq(builderProjects.id, existing[0].id));
        }
      }

      res.json({
        found: bankrTokens.length,
        newTokens: newCount,
        tokens: bankrTokens,
      });
    } catch (err: any) {
      console.error("Builder bankr sync-tokens error:", err);
      res.status(500).json({ error: "Failed to sync tokens from Bankr" });
    }
  });

  app.post("/api/builder/bankr/prompt", isAuthenticated, isBuilder, async (req, res) => {
    try {
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr API key not configured" });
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user?.builderId) return res.status(404).json({ error: "Builder not found" });
      const [builder] = await db.select().from(builders).where(eq(builders.id, user.builderId));
      if (!builder?.twitterHandle) return res.status(400).json({ error: "Link your X handle via Talent Protocol first to use Bankr agent commands." });

      const schema = z.object({ prompt: z.string().min(1).max(1000) });
      const { prompt } = schema.parse(req.body);

      const handle = builder.twitterHandle;
      const rewritten = prompt
        .replace(/\bmy\b/gi, `@${handle}'s`)
        .replace(/\b[Ii]\b(?!\w)/g, `@${handle}`)
        .replace(/\bme\b/gi, `@${handle}`)
        .replace(/\bmine\b/gi, `@${handle}'s`);
      const context = `This is about @${handle} on X. Look up everything by their X handle @${handle}, NOT by wallet address. `;
      const contextualizedPrompt = context + rewritten;

      const result = await bankr.submitPrompt(contextualizedPrompt);
      res.json(result);
    } catch (err: any) {
      if (err.name === "ZodError") return res.status(400).json({ error: "Invalid prompt" });
      console.error("Builder bankr prompt error:", err);
      res.status(500).json({ error: "Failed to submit prompt" });
    }
  });

  app.get("/api/builder/bankr/job/:jobId", isAuthenticated, isBuilder, async (req, res) => {
    try {
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr API key not configured" });
      const jobId = req.params.jobId;
      if (!/^[\w-]+$/.test(jobId)) return res.status(400).json({ error: "Invalid job ID" });
      const status = await bankr.getJobStatus(jobId);
      res.json(status);
    } catch (err: any) {
      console.error("Builder bankr job status error:", err);
      res.status(500).json({ error: "Failed to fetch job status" });
    }
  });
}

export const isAuthenticated: RequestHandler = (req, res, next) => {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  next();
};

export const isAdmin: RequestHandler = async (req, res, next) => {
  try {
    const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
    if (!user?.isAdmin) {
      return res.status(403).json({ message: "Admin access required" });
    }
    next();
  } catch {
    res.status(500).json({ message: "Failed to verify admin status" });
  }
};

export const isBuilder: RequestHandler = async (req, res, next) => {
  try {
    const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
    if (!user || user.role !== "builder") {
      return res.status(403).json({ message: "Builder access required" });
    }
    next();
  } catch {
    res.status(500).json({ message: "Failed to verify builder status" });
  }
};
