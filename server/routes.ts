import type { Express, Request } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertScoutSchema, insertWinnerSchema, insertMessageSchema, insertHistoryLogSchema, builders as buildersTable, builderEmailLog as builderEmailLogTable, marketTransactions, scoutTransactions } from "@shared/schema";
import { users } from "@shared/models/auth";
import { z } from "zod";
import { db } from "./db";
import { eq, desc, and, sql } from "drizzle-orm";
import OpenAI from "openai";
import { isAuthenticated, isAdmin, isBuilder } from "./auth";
import rateLimit from "express-rate-limit";
import * as twitter from "./services/twitter";
import * as talent from "./services/talent";
import * as dexscreener from "./services/dexscreener";
import * as scout from "./services/scout";
import * as review from "./services/review";
import * as traction from "./services/traction";
import * as bankr from "./services/bankr";
import * as bankrSignals from "./services/bankr-signals";
import * as botchan from "./services/botchan";
import { type TalentRadarAssessment } from "./services/talentRadar";
import { captureBuilderSnapshot } from "./services/builder-snapshots";
import * as talentMarket from "./services/talent-market";
import * as radarExplanation from "./services/radar-explanation";
import * as onchainConfig from "./config/onchain";
import { retryFailedWithdrawal } from "./services/withdrawal-worker";
import {
  computeBqi as sharedComputeBqi, buildPopulationArrays, buildPredictivePopulation,
  computePredictiveScore as sharedComputePredictiveScore, computeLiftMap,
  normalizeHandle as sharedNormalizeHandle, getCredNumZero as sharedGetCredNumZero,
  hasCredential as sharedHasCredential, ARCHETYPE_COLORS, DOMAIN_COLORS, CREDENTIAL_KEYS_FULL,
  type PopulationArrays, type BqiResult,
} from "./services/scoring";
import { getCalibration } from "./services/model-calibration";
import {
  computeBqiCalibrated,
  computeRadarCalibrated,
  computeRadarBatchCalibrated,
  computeBqiBatch,
} from "./services/calibrated-scoring";
import { trackInference, getEconomicsSummary } from "./services/inference-tracker";
import {
  getCorpusMeta,
  getCorpusCapabilities,
  getCorpusEntitiesPage,
  getCorpusObservationsPage,
  parsePageSize,
  CorpusApiError,
} from "./services/corpus-api";
import {
  getCorpusEvaluationReport,
  getCorpusForecastsPage,
  getCorpusManifest,
  getCorpusModelRegistry,
  getCorpusOutcomesPage,
} from "./services/corpus-model-behavior";
import { handleCorpusMcpMessage } from "./services/corpus-mcp";
import * as uniswapSwap from "./services/uniswap-swap";
import * as crypto from "crypto";
import { githubSignalsAllowed } from "@shared/account-policy";

async function isSystemPaused(): Promise<boolean> {
  const allConfig = await storage.getConfig();
  const pauseConfig = allConfig.find(c => c.key === "systemPaused");
  return pauseConfig?.value === "true";
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  // --- Scouts / Feed ---
  app.get("/api/scouts", isAuthenticated, async (_req, res) => {
    const scouts = await storage.getScouts();
    res.json(scouts);
  });

  app.post("/api/scouts", isAuthenticated, isAdmin, async (req, res) => {
    const parsed = insertScoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    if (parsed.data.type === "launch" && await isSystemPaused()) {
      return res.status(403).json({ error: "System is paused. No public actions (launches, tweets, DMs) can be taken while paused." });
    }

    const scout = await storage.createScout(parsed.data);
    await storage.createHistoryLog({
      action: `Scouted ${scout.project}`,
      reason: scout.agentNote || `Scored ${scout.score} for ${scout.project} by ${scout.author}.`,
    });
    res.status(201).json(scout);
  });

  const updateScoutSchema = z.object({
    project: z.string().min(1).max(200).optional(),
    author: z.string().max(200).optional(),
    score: z.number().min(0).max(100).optional(),
    agentNote: z.string().max(2000).optional(),
    type: z.enum(["scout", "launch", "skip"]).optional(),
    tokenAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional().nullable(),
    status: z.string().max(50).optional(),
  }).refine(data => Object.values(data).some(v => v !== undefined), {
    message: "At least one field must be provided",
  });

  app.patch("/api/scouts/:id", isAuthenticated, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id as string);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
    const parsed = updateScoutSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const updated = await storage.updateScout(id, parsed.data);
    if (!updated) return res.status(404).json({ error: "Scout not found" });
    res.json(updated);
  });

  app.delete("/api/scouts/:id", isAuthenticated, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id as string);
    await storage.deleteScout(id);
    res.status(204).send();
  });

  // --- Winners ---
  app.get("/api/winners", isAuthenticated, async (_req, res) => {
    const allWinners = await storage.getWinners();
    res.json(allWinners);
  });

  app.post("/api/winners", isAuthenticated, isAdmin, async (req, res) => {
    const parsed = insertWinnerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const winner = await storage.createWinner(parsed.data);
    await storage.createHistoryLog({
      action: `Added winner: ${winner.name}`,
      reason: `Marked ${winner.name} (${winner.ticker}) by ${winner.author} as a reference winner.`,
    });
    res.status(201).json(winner);
    // Milestone: builder token launched — look up builder by twitter handle
    if (winner.author) {
      import("./services/builder-notifications").then(async m => {
        const [matchedBuilder] = await db
          .select({ id: buildersTable.id })
          .from(buildersTable)
          .where(eq(buildersTable.twitterHandle, winner.author));
        if (matchedBuilder) {
          await m.sendMilestoneAlert(matchedBuilder.id, `Your token ${winner.ticker ?? winner.name} is now live on BuilderScout!`).catch(() => {});
        }
      }).catch(() => {});
    }
  });

  const updateWinnerSchema = z.object({
    name: z.string().min(1).max(200).optional(),
    ticker: z.string().max(20).optional(),
    author: z.string().max(200).optional(),
    score: z.number().min(0).max(100).optional(),
    tokenAddress: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional().nullable(),
    builderCode: z.string().max(100).optional().nullable(),
    status: z.string().max(50).optional(),
  }).refine(data => Object.values(data).some(v => v !== undefined), {
    message: "At least one field must be provided",
  });

  app.patch("/api/winners/:id", isAuthenticated, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id as string);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
    const parsed = updateWinnerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const updated = await storage.updateWinner(id, parsed.data);
    if (!updated) return res.status(404).json({ error: "Winner not found" });
    res.json(updated);
  });

  const tokenManagerUpdateSchema = z.object({
    vestingStatus: z.enum(["pending", "submitted", "active", "completed"]).optional(),
    airdropStatus: z.enum(["none", "planned", "distributed"]).optional(),
    tokenManagerUrl: z.string().url().nullable().optional(),
  }).refine(data => Object.values(data).some(v => v !== undefined), {
    message: "At least one field must be provided",
  });

  app.patch("/api/winners/:id/token-manager", isAuthenticated, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id as string);
    if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
    const parsed = tokenManagerUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const updateData: Record<string, any> = {};
    if (parsed.data.vestingStatus) updateData.vestingStatus = parsed.data.vestingStatus;
    if (parsed.data.airdropStatus) updateData.airdropStatus = parsed.data.airdropStatus;
    if (parsed.data.tokenManagerUrl !== undefined) updateData.tokenManagerUrl = parsed.data.tokenManagerUrl;
    const updated = await storage.updateWinner(id, updateData);
    if (!updated) return res.status(404).json({ error: "Winner not found" });
    await storage.createHistoryLog({
      action: `Token Manager update: ${updated.name}`,
      reason: `Updated ${Object.keys(updateData).join(", ")} for ${updated.name} (${updated.ticker}).`,
    });
    res.json(updated);
  });

  app.delete("/api/winners/:id", isAuthenticated, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id as string);
    await storage.deleteWinner(id);
    res.status(204).send();
  });

  // --- Chat Messages ---
  app.get("/api/messages", isAuthenticated, async (_req, res) => {
    const msgs = await storage.getMessages();
    res.json(msgs);
  });

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many AI requests, please try again later" },
  });

  const deployLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 3,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many deploy requests, please try again later" },
  });

  const twitterWriteLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many Twitter requests, please try again later" },
  });

  app.post("/api/messages", isAuthenticated, aiLimiter, async (req, res) => {
    const parsed = insertMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const message = await storage.createMessage(parsed.data);

    if (parsed.data.role === "user") {
      try {
        const agentReply = await generateGrokResponse(parsed.data.text);
        const agentMessage = await storage.createMessage({
          role: "agent",
          text: agentReply,
        });
        
        await storage.createHistoryLog({
          action: "Chat instruction received",
          reason: `User said: "${parsed.data.text.substring(0, 100)}"`,
        });

        return res.status(201).json({ userMessage: message, agentMessage });
      } catch (err: unknown) {
        console.error("xAI API error:", err);
        const fallback = await storage.createMessage({
          role: "agent",
          text: "I encountered an issue processing your request. Please try again in a moment.",
        });
        return res.status(201).json({ userMessage: message, agentMessage: fallback });
      }
    }

    res.status(201).json(message);
  });

  // --- History Logs ---
  app.get("/api/history", isAuthenticated, async (_req, res) => {
    const logs = await storage.getHistoryLogs();
    res.json(logs);
  });

  // --- Config ---
  app.get("/api/config", isAuthenticated, async (_req, res) => {
    const allConfig = await storage.getConfig();
    const configMap: Record<string, string> = {};
    for (const c of allConfig) {
      configMap[c.key] = c.value;
    }
    res.json(configMap);
  });

  const configUpdateSchema = z.record(z.string().max(100), z.string().max(5000));

  app.post("/api/admin/fee-distribution/run", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const { runFeeDistribution } = await import("./services/fee-distribution");
      const run = await runFeeDistribution({ manual: true });
      res.json(run);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Misconfiguration (missing recipients / Bankr key) → 409 so the
      // admin UI surfaces an actionable "fix env vars" message rather
      // than a generic 500.
      const isConfigErr =
        msg.includes("FEE_RECIPIENT_") ||
        msg.includes("BANKR_API_KEY is not configured") ||
        msg.includes("already in progress");
      res.status(isConfigErr ? 409 : 500).json({ error: msg });
    }
  });

  const feeDistributionRunsQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(30),
  });

  app.get("/api/admin/fee-distribution/runs", isAuthenticated, isAdmin, async (req, res) => {
    const parsed = feeDistributionRunsQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    try {
      const { listFeeDistributionRuns } = await import("./services/fee-distribution");
      const runs = await listFeeDistributionRuns(parsed.data.limit);
      res.json(runs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/admin/fee-distribution/clear-postcondition", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const { clearPostConditionBlock } = await import("./services/fee-distribution");
      const run = await clearPostConditionBlock();
      if (!run) return res.status(404).json({ error: "No run found for today" });
      res.json(run);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/admin/scout-rewards/run", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const { runScoutRewards } = await import("./services/scout-rewards");
      const run = await runScoutRewards({ manual: true });
      res.json(run);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isConfigErr =
        msg.includes("POOL_WALLET_PRIVATE_KEY") ||
        msg.includes("ALCHEMY_API_KEY") ||
        msg.includes("already in progress");
      res.status(isConfigErr ? 409 : 500).json({ error: msg });
    }
  });

  const scoutRewardRunsQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(30),
  });

  app.get("/api/admin/scout-rewards/runs", isAuthenticated, isAdmin, async (req, res) => {
    const parsed = scoutRewardRunsQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    try {
      const { listScoutRewardRuns } = await import("./services/scout-rewards");
      const runs = await listScoutRewardRuns(parsed.data.limit);
      res.json(runs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/admin/scout-rewards/runs/:id/entries", isAuthenticated, isAdmin, async (req, res) => {
    const runId = parseInt(req.params.id, 10);
    if (!Number.isFinite(runId)) return res.status(400).json({ error: "Invalid run id" });
    try {
      const { listRunEntries } = await import("./services/scout-rewards");
      const entries = await listRunEntries(runId);
      res.json(entries);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/admin/scout-rewards/entries/:id/reset-broadcasting", isAuthenticated, isAdmin, async (req, res) => {
    const entryId = parseInt(req.params.id, 10);
    if (!Number.isFinite(entryId)) return res.status(400).json({ error: "Invalid entry id" });
    try {
      const { resetBroadcastingEntry } = await import("./services/scout-rewards");
      const entry = await resetBroadcastingEntry(entryId);
      res.json(entry);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/admin/training-readiness", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const { trainingReadiness } = await import("./services/source-evidence");
      res.json(await trainingReadiness());
    } catch {
      res.status(503).json({ error: "Source evidence report unavailable; check database schema and source refresh health." });
    }
  });

  app.get("/api/admin/training-features/:builderId", isAuthenticated, isAdmin, async (req, res) => {
    const id = Number(req.params.builderId);
    const asOf = typeof req.query.asOf === "string" ? req.query.asOf : "";
    const isoCutoff = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(asOf);
    if (!Number.isSafeInteger(id) || id <= 0 || !isoCutoff || !Number.isFinite(Date.parse(asOf)) || Date.parse(asOf) > Date.now()) {
      res.status(400).json({ error: "A positive builder ID and a valid, non-future asOf timestamp are required." });
      return;
    }
    try {
      const { trainingFeaturesAt } = await import("./services/source-evidence");
      // Preserve PostgreSQL microseconds; Date.toISOString would truncate the cutoff.
      res.json(await trainingFeaturesAt(id, asOf));
    } catch {
      res.status(503).json({ error: "Point-in-time source evidence is unavailable." });
    }
  });

  app.get("/api/admin/system-health", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const { getHealth } = await import("./services/system-health");
      const health = getHealth();

      let calibrationMeta: {
        lastRunAt: string | null;
        populationSize: number | null;
        notes: string | null;
        bqiWeights: Record<string, number> | null;
        radarWeights: Record<string, number> | null;
      } = { lastRunAt: null, populationSize: null, notes: null, bqiWeights: null, radarWeights: null };
      try {
        const latest = await storage.getLatestCalibration();
        if (latest) {
          calibrationMeta = {
            lastRunAt: latest.runAt.toISOString(),
            populationSize: latest.populationSize,
            notes: latest.notes ?? null,
            bqiWeights: latest.bqiWeights as Record<string, number>,
            radarWeights: latest.radarWeights as Record<string, number>,
          };
        }
      } catch {
        // calibration table might not exist yet in dev
      }

      const { getScorePublicationStatus } = await import("./services/score-publication");
      const publication = await getScorePublicationStatus();
      res.json({ drivers: health, calibration: calibrationMeta, publication });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/admin/data-coverage", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const { db } = await import("./db");
      const { sql: sqlTag } = await import("drizzle-orm");
      const result = await db.execute(sqlTag`
        SELECT
          COUNT(*)::int AS total,
          COUNT(CASE WHEN credentials->>'builderScore' IS NOT NULL THEN 1 END)::int AS has_tp_score,
          COUNT(CASE WHEN credentials->>'githubTotalContributions' IS NOT NULL THEN 1 END)::int AS has_github,
          COUNT(CASE WHEN credentials->>'farcasterFollowers' IS NOT NULL THEN 1 END)::int AS has_farcaster,
          COUNT(CASE WHEN credentials->>'farcasterEnrichedAt' IS NOT NULL THEN 1 END)::int AS has_farcaster_enriched,
          COUNT(CASE WHEN traction IS NOT NULL THEN 1 END)::int AS has_traction,
          COUNT(CASE WHEN main_wallet IS NOT NULL THEN 1 END)::int AS has_wallet,
          COUNT(CASE WHEN credentials->>'directEnrichedAt' IS NOT NULL THEN 1 END)::int AS has_onchain_enriched,
          COUNT(CASE WHEN credentials->>'twitterFollowers' IS NOT NULL THEN 1 END)::int AS has_tw_followers,
          COUNT(CASE WHEN (credentials->>'twitterLikeVelocity' IS NOT NULL OR credentials->>'twitterAvgLikes' IS NOT NULL) THEN 1 END)::int AS has_tw_engagement,
          COUNT(CASE WHEN credentials->>'github30dContributions' IS NOT NULL THEN 1 END)::int AS has_gh30d,
          COUNT(CASE WHEN credentials->>'githubDomainScore' IS NOT NULL THEN 1 END)::int AS has_domain_score,
          COUNT(CASE WHEN credentials->>'onchainMainnetContractsDeployed' IS NOT NULL THEN 1 END)::int AS has_contracts,
          COUNT(CASE WHEN credentials->>'baseMainnetContractsDeployed' IS NOT NULL THEN 1 END)::int AS has_base_contracts
        FROM builders
      `);
      const row = (result as any).rows?.[0] ?? (Array.isArray(result) ? result[0] : result);
      const total = Number((row as any).total) || 0;
      const pct = (n: number) => total > 0 ? Math.round((n / total) * 100) : 0;
      const hasTpScore = Number((row as any).has_tp_score);
      const hasGithub = Number((row as any).has_github);
      const hasFarcaster = Number((row as any).has_farcaster);
      const hasFarcasterEnriched = Number((row as any).has_farcaster_enriched);
      const hasTraction = Number((row as any).has_traction);
      const hasWallet = Number((row as any).has_wallet);
      const hasOnchainEnriched = Number((row as any).has_onchain_enriched);
      const hasTwFollowers = Number((row as any).has_tw_followers);
      const hasTwEngagement = Number((row as any).has_tw_engagement);
      const hasGh30d = Number((row as any).has_gh30d);
      const hasDomainScore = Number((row as any).has_domain_score);
      const hasContracts = Number((row as any).has_contracts);
      const hasBaseContracts = Number((row as any).has_base_contracts);
      res.json({
        total,
        signals: [
          { key: "tp_score", label: "TP Score", count: hasTpScore, pct: pct(hasTpScore) },
          { key: "github", label: "GitHub", count: hasGithub, pct: pct(hasGithub) },
          { key: "farcaster_tp", label: "Farcaster (TP)", count: hasFarcaster, pct: pct(hasFarcaster) },
          { key: "farcaster_direct", label: "Farcaster (Direct)", count: hasFarcasterEnriched, pct: pct(hasFarcasterEnriched) },
          { key: "traction", label: "GitHub Traction", count: hasTraction, pct: pct(hasTraction) },
          { key: "wallet", label: "Wallet", count: hasWallet, pct: pct(hasWallet) },
          { key: "onchain", label: "Onchain (Alchemy)", count: hasOnchainEnriched, pct: pct(hasOnchainEnriched) },
          { key: "tw_followers", label: "Twitter Followers", count: hasTwFollowers, pct: pct(hasTwFollowers) },
          { key: "tw_engagement", label: "Twitter Engagement*", count: hasTwEngagement, pct: pct(hasTwEngagement) },
          { key: "gh30d", label: "GH 30d Contribs", count: hasGh30d, pct: pct(hasGh30d) },
          { key: "domain_score", label: "Domain Score", count: hasDomainScore, pct: pct(hasDomainScore) },
          { key: "contracts", label: "Mainnet Contracts", count: hasContracts, pct: pct(hasContracts) },
          { key: "base_contracts", label: "Base Contracts", count: hasBaseContracts, pct: pct(hasBaseContracts) },
        ],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/admin/calibration/history", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 10, 30);
      const history = await storage.getCalibrationHistory(limit);
      res.json(history);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/admin/calibration/run", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const force = req.body?.force === true;
      const { runModelCalibration, invalidateCalibrationCache } = await import("./services/model-calibration");
      const result = await runModelCalibration(force);
      invalidateCalibrationCache();
      const { getScorePublicationStatus } = await import("./services/score-publication");
      res.json({ success: true, calibrationId: result.calibrationId, publication: await getScorePublicationStatus(), populationSize: result.populationSize, runAt: result.runAt, bqiWeights: result.bqiWeights, radarWeights: result.radarWeights });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  let bootstrapState: { running: boolean; startedAt: string | null; completedAt: string | null; result: Record<string, unknown> | null; error: string | null } = {
    running: false, startedAt: null, completedAt: null, result: null, error: null,
  };

  app.get("/api/admin/bootstrap/status", isAuthenticated, isAdmin, (_req, res) => {
    res.json(bootstrapState);
  });

  app.post("/api/admin/bootstrap", isAuthenticated, isAdmin, (_req, res) => {
    if (bootstrapState.running) {
      return res.status(409).json({ error: "Bootstrap already running" });
    }
    bootstrapState = { running: true, startedAt: new Date().toISOString(), completedAt: null, result: null, error: null };
    res.status(202).json({ message: "Bootstrap started" });

    import("./services/builder-snapshots").then(({ runBootstrapCycle }) => {
      return runBootstrapCycle();
    }).then((result) => {
      bootstrapState = { running: false, startedAt: bootstrapState.startedAt, completedAt: new Date().toISOString(), result: result as unknown as Record<string, unknown>, error: null };
    }).catch((err) => {
      bootstrapState = { running: false, startedAt: bootstrapState.startedAt, completedAt: new Date().toISOString(), result: null, error: err instanceof Error ? err.message : String(err) };
    });
  });

  let xRefreshState: { running: boolean; startedAt: string | null; completedAt: string | null; result: Record<string, unknown> | null; error: string | null } =
    { running: false, startedAt: null, completedAt: null, result: null, error: null };

  app.get("/api/admin/x-refresh/status", isAuthenticated, isAdmin, (_req, res) => {
    res.json(xRefreshState);
  });

  app.post("/api/admin/x-refresh", isAuthenticated, isAdmin, (_req, res) => {
    if (xRefreshState.running) {
      return res.status(409).json({ error: "X refresh already running" });
    }
    xRefreshState = { running: true, startedAt: new Date().toISOString(), completedAt: null, result: null, error: null };
    res.status(202).json({ message: "X refresh started" });

    import("./services/builder-snapshots").then(({ runXFollowerRefresh }) => {
      return runXFollowerRefresh();
    }).then((result) => {
      xRefreshState = { running: false, startedAt: xRefreshState.startedAt, completedAt: new Date().toISOString(), result: result as unknown as Record<string, unknown>, error: null };
    }).catch((err) => {
      xRefreshState = { running: false, startedAt: xRefreshState.startedAt, completedAt: new Date().toISOString(), result: null, error: err instanceof Error ? err.message : String(err) };
    });
  });

  let tractionRefreshState: { running: boolean; startedAt: string | null; completedAt: string | null; result: Record<string, unknown> | null; error: string | null } =
    { running: false, startedAt: null, completedAt: null, result: null, error: null };

  app.get("/api/admin/traction-refresh/status", isAuthenticated, isAdmin, (_req, res) => {
    res.json(tractionRefreshState);
  });

  app.post("/api/admin/traction-refresh", isAuthenticated, isAdmin, (_req, res) => {
    if (tractionRefreshState.running) {
      return res.status(409).json({ error: "Traction refresh already running" });
    }
    tractionRefreshState = { running: true, startedAt: new Date().toISOString(), completedAt: null, result: null, error: null };
    res.status(202).json({ message: "Traction refresh started" });

    import("./services/builder-snapshots").then(({ runForceTractionRefresh }) => {
      return runForceTractionRefresh();
    }).then((result) => {
      tractionRefreshState = { running: false, startedAt: tractionRefreshState.startedAt, completedAt: new Date().toISOString(), result: result as unknown as Record<string, unknown>, error: null };
    }).catch((err) => {
      tractionRefreshState = { running: false, startedAt: tractionRefreshState.startedAt, completedAt: new Date().toISOString(), result: null, error: err instanceof Error ? err.message : String(err) };
    });
  });

  app.delete("/api/admin/traction-refresh", isAuthenticated, isAdmin, (_req, res) => {
    if (!tractionRefreshState.running) {
      return res.status(409).json({ error: "No traction refresh is running" });
    }
    import("./services/builder-snapshots").then(({ abortForceTractionRefresh }) => {
      abortForceTractionRefresh();
      tractionRefreshState = { running: false, startedAt: tractionRefreshState.startedAt, completedAt: new Date().toISOString(), result: null, error: "Stopped by user" };
      res.json({ message: "Traction refresh stopped" });
    });
  });

  let walletBackfillState: { running: boolean; startedAt: string | null; completedAt: string | null; result: Record<string, unknown> | null; error: string | null } =
    { running: false, startedAt: null, completedAt: null, result: null, error: null };

  app.get("/api/admin/builders/wallet-backfill/status", isAuthenticated, isAdmin, (_req, res) => {
    res.json(walletBackfillState);
  });

  app.get("/api/admin/builders/wallet-backfill/coverage", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const { isNull: drizzleIsNull, notLike: drizzleNotLike, and: drizzleAnd, or: drizzleOr, eq: drizzleEq, sql: drizzleSql } = await import("drizzle-orm");
      const { db: drizzleDb } = await import("./db");
      const { builders: buildersTable } = await import("@shared/schema");
      const realBuilderFilter = drizzleAnd(
        drizzleNotLike(buildersTable.talentId, "wallet_%"),
        drizzleNotLike(buildersTable.talentId, "manual_%"),
      );
      const [totalRow] = await drizzleDb.select({ count: drizzleSql<number>`count(*)::int` }).from(buildersTable).where(realBuilderFilter);
      // Count builders missing a wallet: null OR empty string
      const noWallet = drizzleOr(drizzleIsNull(buildersTable.mainWallet), drizzleEq(buildersTable.mainWallet, ""));
      const [missingRow] = await drizzleDb.select({ count: drizzleSql<number>`count(*)::int` }).from(buildersTable)
        .where(drizzleAnd(noWallet, drizzleNotLike(buildersTable.talentId, "wallet_%"), drizzleNotLike(buildersTable.talentId, "manual_%")));
      const total = Number(totalRow?.count ?? 0);
      const missing = Number(missingRow?.count ?? 0);
      res.json({ total, withWallet: total - missing, missing });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post("/api/admin/builders/wallet-backfill", isAuthenticated, isAdmin, (_req, res) => {
    if (walletBackfillState.running) {
      return res.status(409).json({ error: "Wallet backfill already running" });
    }
    walletBackfillState = { running: true, startedAt: new Date().toISOString(), completedAt: null, result: null, error: null };
    res.status(202).json({ message: "Wallet backfill started" });

    import("./services/talent").then(({ backfillBuilderWallets }) => {
      return backfillBuilderWallets();
    }).then((result) => {
      walletBackfillState = { running: false, startedAt: walletBackfillState.startedAt, completedAt: new Date().toISOString(), result: result as unknown as Record<string, unknown>, error: null };
    }).catch((err) => {
      walletBackfillState = { running: false, startedAt: walletBackfillState.startedAt, completedAt: new Date().toISOString(), result: null, error: err instanceof Error ? err.message : String(err) };
    });
  });

  app.get("/api/builder/rewards/history", isAuthenticated, isBuilder, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      if (!user || !user.walletAddress) return res.status(404).json({ error: "Builder not found" });
      const walletLower = user.walletAddress.toLowerCase();
      const [builder] = await db
        .select({ id: buildersTable.id })
        .from(buildersTable)
        .where(sql`lower(${buildersTable.mainWallet}) = ${walletLower}`);
      if (!builder) return res.json([]);
      const { listBuilderRewardHistory } = await import("./services/scout-rewards");
      const history = await listBuilderRewardHistory(builder.id, 30);
      res.json(history);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.put("/api/config", isAuthenticated, isAdmin, async (req, res) => {
    const parsed = configUpdateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
    const entries = Object.entries(parsed.data);
    const results: Record<string, string> = {};

    const oldPauseState = await isSystemPaused();

    for (const [key, value] of entries) {
      const updated = await storage.upsertConfig(key, String(value));
      results[updated.key] = updated.value;
    }

    if ("systemPaused" in req.body) {
      const newPaused = req.body.systemPaused === "true";
      if (newPaused !== oldPauseState) {
        await storage.createHistoryLog({
          action: newPaused ? "System Paused" : "System Resumed",
          reason: newPaused 
            ? "All public actions (tweets, replies, DMs) are now disabled." 
            : "System is back online. Public actions are enabled.",
        });
      }
    }

    const nonPauseEntries = entries.filter(([k]) => k !== "systemPaused");
    if (nonPauseEntries.length > 0) {
      await storage.createHistoryLog({
        action: "Updated configuration",
        reason: `Changed settings: ${nonPauseEntries.map(([k]) => k).join(", ")}`,
      });
    }

    res.json(results);
  });

  // --- Integration Status ---
  app.get("/api/integrations/status", isAuthenticated, async (_req, res) => {
    const xStatus = twitter.isConfigured();
    const talentStatus = talent.isConfigured();
    res.json({
      twitter: { read: xStatus.read, write: xStatus.write },
      talent: talentStatus,
      dexscreener: true,
    });
  });

  // --- X/Twitter API ---
  app.get("/api/twitter/search", isAuthenticated, async (req, res) => {
    try {
      const query = req.query.q as string;
      const maxResults = parseInt(req.query.max as string) || 10;
      if (!query) return res.status(400).json({ error: "Query parameter 'q' is required" });
      const tweets = await twitter.searchTweets(query, maxResults);
      res.json(tweets);
    } catch (err: unknown) {
      console.error("Twitter search error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to search tweets") });
    }
  });

  app.post("/api/twitter/reply", isAuthenticated, isAdmin, twitterWriteLimiter, async (req, res) => {
    try {
      if (await isSystemPaused()) {
        return res.status(403).json({ error: "System is paused. Cannot post replies." });
      }
      const { tweetId, text } = req.body;
      if (!tweetId || !text) return res.status(400).json({ error: "tweetId and text are required" });
      const result = await twitter.postReply(tweetId, text);
      await storage.createHistoryLog({
        action: "Posted reply on X",
        reason: `Replied to tweet ${tweetId}: "${text.substring(0, 80)}"`,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error("Twitter reply error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to post reply") });
    }
  });

  app.post("/api/twitter/dm", isAuthenticated, isAdmin, twitterWriteLimiter, async (req, res) => {
    try {
      if (await isSystemPaused()) {
        return res.status(403).json({ error: "System is paused. Cannot send DMs." });
      }
      const { userId, text } = req.body;
      if (!userId || !text) return res.status(400).json({ error: "userId and text are required" });
      const result = await twitter.sendDM(userId, text);
      await storage.createHistoryLog({
        action: "Sent DM on X",
        reason: `DM to user ${userId}: "${text.substring(0, 80)}"`,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error("Twitter DM error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to send DM") });
    }
  });

  app.get("/api/twitter/user/:username", isAuthenticated, async (req, res) => {
    try {
      const username = req.params.username as string;
      const user = await twitter.getUserByUsername(username);
      if (!user) return res.status(404).json({ error: "User not found" });
      res.json(user);
    } catch (err: unknown) {
      console.error("Twitter user lookup error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to look up user") });
    }
  });

  app.get("/api/twitter/following/:username", isAuthenticated, async (req, res) => {
    try {
      const username = req.params.username as string;
      const following = await twitter.getFollowing(username, 200);
      res.json({ accounts: following, count: following.length });
    } catch (err: unknown) {
      console.error("Twitter following error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get following list") });
    }
  });

  // --- Talent Protocol API ---
  app.get("/api/talent/profile", isAuthenticated, async (req, res) => {
    try {
      const id = req.query.id as string;
      const accountSource = req.query.account_source as string | undefined;
      if (!id) return res.status(400).json({ error: "Query parameter 'id' is required" });
      const profile = await talent.getProfile(id, accountSource);
      if (!profile) return res.status(404).json({ error: "Profile not found" });
      res.json(profile);
    } catch (err: unknown) {
      console.error("Talent profile error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch profile") });
    }
  });

  app.get("/api/talent/score", isAuthenticated, async (req, res) => {
    try {
      const id = req.query.id as string;
      const accountSource = req.query.account_source as string | undefined;
      if (!id) return res.status(400).json({ error: "Query parameter 'id' is required" });
      const score = await talent.getScore(id, accountSource);
      if (!score) return res.status(404).json({ error: "Score not found" });
      res.json(score);
    } catch (err: unknown) {
      console.error("Talent score error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch score") });
    }
  });

  app.get("/api/talent/search", isAuthenticated, async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query) return res.status(400).json({ error: "Query parameter 'q' is required" });
      const page = parseInt(req.query.page as string) || 1;
      const result = await talent.searchByIdentity(query, page);
      res.json(result);
    } catch (err: unknown) {
      console.error("Talent search error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to search profiles") });
    }
  });

  app.get("/api/talent/top", isAuthenticated, async (req, res) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const perPage = parseInt(req.query.per_page as string) || 20;
      const result = await talent.getTopBuilders(page, perPage);
      res.json(result);
    } catch (err: unknown) {
      console.error("Talent top builders error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch top builders") });
    }
  });

  app.get("/api/talent/discover", isAuthenticated, async (req, res) => {
    try {
      const count = Math.min(parseInt(req.query.count as string) || 50, 500);

      const profiles = await talent.discoverTopBuilders({
        count,
      });

      res.json({
        profiles,
        total: profiles.length,
        withTwitter: profiles.filter((p) => p.twitterHandle).length,
      });
    } catch (err: unknown) {
      console.error("Talent discover error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to discover builders") });
    }
  });

  app.get("/api/talent/credentials", isAuthenticated, async (req, res) => {
    try {
      const credentials = await talent.getCredentialsMeta();
      res.json(credentials);
    } catch (err: unknown) {
      console.error("Talent credentials meta error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch credentials") });
    }
  });

  // --- Builders (persistent) ---
  // Public read-only listing. Authenticated admins receive the full builder
  // shape (including `credentials`, `settings`, `traction`, `talentId`,
  // `selfclawAgents`) used by the admin intelligence panel. Unauthenticated
  // callers (LLMs / agents per llms.txt) receive a documented public subset:
  // id, displayName, name, bio, imageUrl, mainWallet, humanCheckmark,
  // walletVerified, builderCode, mainRole, rankPosition, score,
  // twitterHandle, githubHandle, tags, discoveredAt, updatedAt.
  app.get("/api/builders", async (req, res) => {
    try {
      const options: any = {};
      if (req.query.hasTwitter === "true") options.hasTwitter = true;
      if (req.query.hasGithub === "true") options.hasGithub = true;
      if (req.query.ranked === "true") options.ranked = true;
      if (req.query.minScore) options.minScore = parseInt(req.query.minScore as string);
      if (req.query.limit) options.limit = Math.min(parseInt(req.query.limit as string), 500);
      if (req.query.offset) options.offset = parseInt(req.query.offset as string);
      if (req.query.search) options.search = req.query.search as string;
      if (!options.limit) options.limit = 100;
      const builders = await storage.getBuilders(options);

      const isAuth = typeof req.isAuthenticated === "function" && req.isAuthenticated();
      if (isAuth) {
        res.json(builders);
        return;
      }
      const publicBuilders = builders.map(b => ({
        id: b.id,
        displayName: b.displayName,
        name: b.name,
        bio: b.bio,
        imageUrl: b.imageUrl,
        mainWallet: b.mainWallet,
        humanCheckmark: b.humanCheckmark,
        walletVerified: b.walletVerified,
        builderCode: b.builderCode,
        mainRole: b.mainRole,
        rankPosition: b.rankPosition,
        score: b.score,
        twitterHandle: b.twitterHandle,
        githubHandle: b.githubHandle,
        tags: b.tags,
        discoveredAt: b.discoveredAt,
        updatedAt: b.updatedAt,
      }));
      res.json(publicBuilders);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch builders") });
    }
  });

  app.get("/api/builders/stats", isAuthenticated, async (_req, res) => {
    try {
      const stats = await storage.getBuildersStats();
      res.json(stats);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch builder stats") });
    }
  });

  app.post("/api/builders/sync", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const batchSize = Math.min(parseInt(req.body?.batchSize as string) || 100, 200);
      const result = await talent.syncBuilders(batchSize);
      await storage.createHistoryLog({
        action: "Builder sync completed",
        reason: `Fetched ${result.fetched} builders: ${result.created} new, ${result.updated} updated. Total: ${result.total}.`,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error("Builder sync error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to sync builders") });
    }
  });

  app.post("/api/builders/add", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { twitterHandle } = req.body;
      if (!twitterHandle || typeof twitterHandle !== "string") {
        return res.status(400).json({ error: "A Twitter/X handle is required" });
      }
      const cleaned = twitterHandle.trim().replace(/^@/, "");
      if (!cleaned || cleaned.length > 50 || !/^[a-zA-Z0-9_]+$/.test(cleaned)) {
        return res.status(400).json({ error: "Invalid X handle. Use only letters, numbers, and underscores." });
      }
      if (!talent.isConfigured()) {
        return res.status(503).json({ error: "Talent Protocol API is not configured. Cannot look up builders." });
      }
      const builder = await talent.lookupAndSaveBuilder(cleaned);
      await storage.createHistoryLog({
        action: "Builder added manually",
        reason: `Added @${twitterHandle.replace(/^@/, "")} to builder database${builder.githubHandle ? ` (GitHub: ${builder.githubHandle})` : ""}.`,
      });
      res.status(201).json(builder);
    } catch (err: unknown) {
      console.error("Builder add error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to add builder") });
    }
  });

  app.delete("/api/builders/clear", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const deleted = await storage.clearAllBuilders();
      await storage.createHistoryLog({
        action: "Builders cleared",
        reason: `Cleared all ${deleted} builders from the database.`,
      });
      res.json({ deleted });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to clear builders") });
    }
  });

  app.delete("/api/builders/:id", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      await storage.deleteBuilder(id);
      res.status(204).send();
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to delete builder") });
    }
  });

  app.get("/api/builders/:id/review", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const existing = await storage.getBuilderReview(id);
      if (!existing) return res.status(404).json({ error: "No review found for this builder" });
      res.json(existing);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch review") });
    }
  });

  app.post("/api/builders/:id/review", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });
      const result = await review.deepReviewBuilder(builder);
      res.json(result);
    } catch (err: unknown) {
      console.error("Deep review error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to perform deep review") });
    }
  });

  app.get("/api/builders/:id/radar-explanation", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });
      const explanation = await radarExplanation.getOrGenerateExplanation(id);
      res.json(explanation);
    } catch (err: unknown) {
      console.error("Radar explanation error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to generate radar explanation") });
    }
  });

  app.post("/api/builders/:id/radar-explanation/regenerate", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });
      const explanation = await radarExplanation.getOrGenerateExplanation(id, true);
      res.json(explanation);
    } catch (err: unknown) {
      console.error("Radar explanation regenerate error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to regenerate radar explanation") });
    }
  });

  app.get("/api/builders/:id/traction", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });
      if (builder.traction) return res.json(builder.traction);
      return res.json({});
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch traction data") });
    }
  });

  app.post("/api/builders/:id/traction", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });
      if (!githubSignalsAllowed(builder)) return res.status(400).json({ error: "Verify this GitHub connection before enriching its signals" });
      const result = await traction.analyzeBuilderTraction(builder.githubHandle!, builder.twitterHandle);
      await storage.updateBuilderTraction(id, result, builder.githubHandle!);

      if (result.domainCredentials) {
        try {
          const allWinners = await storage.getWinners();
          let matchedWinners: typeof allWinners = [];
          if (builder.builderCode) {
            matchedWinners = allWinners.filter(w => w.builderCode === builder.builderCode);
          } else if (builder.twitterHandle) {
            const handle = builder.twitterHandle.replace(/^@/, "").toLowerCase();
            matchedWinners = allWinners.filter(w => w.author.replace(/^@/, "").toLowerCase() === handle);
          }
          // Count distinct tokens (by tokenAddress, falling back to ticker)
          const distinctTokens = new Set(matchedWinners.map(w => w.tokenAddress ?? w.ticker));
          const serialLauncherCount = distinctTokens.size;

          const rawDomainTag = result.domainCredentials.githubDomainTag as string | null ?? null;
          const finalDomainTag = rawDomainTag ?? (serialLauncherCount >= 2 ? "Serial Launcher" : null);

          await storage.patchBuilderCredentials(id, {
            ...result.domainCredentials,
            githubDomainTag: finalDomainTag,
            serialLauncherCount,
          } as any, builder.githubHandle!);
        } catch (err) {
          console.warn("[Traction] Failed to patch domain credentials:", err);
        }
      }

      res.json(result);
    } catch (err: unknown) {
      console.error("Traction analysis error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to analyze traction") });
    }
  });

  app.get("/api/builders/:id/agents", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });

      const stored = builder.selfclawAgents as any;
      if (stored && stored.agents) return res.json(stored);
      return res.json({ agentCount: 0, agents: [] });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to fetch agent data" });
    }
  });

  app.get("/api/builders/:id/credentials", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });
      if (builder.credentials) return res.json(builder.credentials);
      return res.json({});
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch credentials") });
    }
  });

  app.post("/api/builders/:id/credentials", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });
      if (!builder.talentId || builder.talentId.startsWith("manual_")) {
        return res.status(400).json({ error: "Builder has no Talent Protocol profile" });
      }
      const prevTwFollowers = (builder.credentials as Record<string, unknown> | null)?.twitterFollowers as number | null | undefined;
      const twHandle = builder.builderCode ? builder.twitterHandle : null;
      const result = await talent.getBuilderCredentialsWithTwitter(builder.talentId, twHandle, prevTwFollowers ?? null);
      if (!result || Object.keys(result).length === 0) {
        return res.status(502).json({ error: "No credential data returned from Talent Protocol" });
      }
      await storage.updateBuilderCredentials(id, result);
      res.json(result);
    } catch (err: unknown) {
      console.error("Credentials fetch error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch credentials") });
    }
  });

  // --- Builder Snapshots ---
  app.get("/api/builder-snapshots/stats", isAuthenticated, async (_req, res) => {
    try {
      const stats = await storage.getBuilderSnapshotStats();
      res.json(stats);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch snapshot stats") });
    }
  });

  app.get("/api/builders/:id/snapshots", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const days = parseInt(req.query.days as string) || 90;
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const snapshots = await storage.getBuilderSnapshots(id, since);
      res.json(snapshots);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch builder snapshots") });
    }
  });

  const snapshotCaptureSchema = z.object({
    builderId: z.number().int().positive().optional(),
  }).optional();

  app.post("/api/builder-snapshots/capture", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const parsed = snapshotCaptureSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

      const { captureAllBuilderSnapshots } = await import("./services/builder-snapshots");
      const builderId = parsed.data?.builderId ?? null;

      if (builderId) {
        const builder = await storage.getBuilderById(builderId);
        if (!builder) return res.status(404).json({ error: "Builder not found" });
        const result = await captureAllBuilderSnapshots([builderId]);
        const changed = result.captured > 0;
        res.json({ builderId, captured: changed, message: changed ? "Snapshot captured" : "No changes detected" });
      } else {
        const result = await captureAllBuilderSnapshots();
        await storage.createHistoryLog({
          action: "Builder snapshots captured",
          reason: `Manual trigger: ${result.captured} captured, ${result.unchanged} unchanged out of ${result.total} builders.`,
        });
        res.json(result);
      }
    } catch (err: unknown) {
      console.error("Builder snapshot capture error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to capture builder snapshots") });
    }
  });

  // --- Builder Wallet Verification & Code Registration ---
  app.post("/api/builders/:id/verify-wallet", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });

      const { wallet, signature, message } = req.body;
      if (!wallet || !signature || !message) {
        return res.status(400).json({ error: "wallet, signature, and message are required" });
      }

      const ethRegex = /^0x[a-fA-F0-9]{40}$/;
      if (!ethRegex.test(wallet)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }

      if (!message.includes(`builder #${id}`) || !message.toLowerCase().includes(wallet.toLowerCase())) {
        return res.status(400).json({ error: "Message must reference the builder ID and wallet address" });
      }

      const { verifyMessage } = await import("viem");
      const valid = await verifyMessage({
        address: wallet as `0x${string}`,
        message,
        signature: signature as `0x${string}`,
      });

      if (!valid) {
        return res.status(401).json({ error: "Signature verification failed" });
      }

      await storage.updateBuilderWalletVerified(id, wallet, true);

      let talentCorrelation: any = null;
      try {
        const profile = await talent.getProfile(wallet, "wallet");
        if (profile) {
          let humanVerified = builder.humanCheckmark;
          let verificationMethods: string[] = [];
          try {
            const hv = await talent.checkHumanVerification(profile.id);
            humanVerified = hv.verified;
            verificationMethods = hv.methods;
          } catch {}

          talentCorrelation = {
            found: true,
            displayName: profile.displayName,
            score: profile.score,
            humanCheckmark: humanVerified,
            verificationMethods,
            mainWallet: profile.mainWallet,
          };
          const { credentials: _cred, ...builderRest } = builder;
          await storage.upsertBuilder({
            ...builderRest,
            mainWallet: wallet,
            walletVerified: true,
            humanCheckmark: humanVerified,
            ...(profile.score !== undefined && profile.score !== null ? { score: profile.score } : {}),
          });

          await storage.patchBuilderCredentials(builder.id, { humanVerificationMethods: verificationMethods });
        }
      } catch (talentErr) {
        console.log("[Builder] Talent Protocol correlation failed:", talentErr);
      }

      const updated = await storage.getBuilderById(id);
      res.json({
        success: true,
        builder: updated,
        talentCorrelation: talentCorrelation || { found: false },
      });
    } catch (err: unknown) {
      console.error("Wallet verification error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to verify wallet") });
    }
  });

  app.post("/api/builders/:id/builder-code", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });

      const { builderCode, codeWallet } = req.body;
      if (!builderCode || typeof builderCode !== "string") {
        return res.status(400).json({ error: "builderCode is required" });
      }
      if (!builderCode.startsWith("bc_")) {
        return res.status(400).json({ error: "Builder code must start with 'bc_'" });
      }

      const updated = await storage.updateBuilderCode(id, builderCode, codeWallet);

      if (builder.twitterHandle) {
        const allWinners = await storage.getWinners();
        const matchedWinners = allWinners.filter(w =>
          w.author.replace(/^@/, "").toLowerCase() === builder.twitterHandle!.toLowerCase()
        );
        for (const w of matchedWinners) {
          await storage.updateWinner(w.id, { builderCode });
        }
      }

      res.json({ success: true, builder: updated });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to set builder code") });
    }
  });

  app.get("/api/builders/:id/tokens", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const tokens = await storage.getBuilderLinkedTokens(id);
      res.json({ tokens });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to get builder tokens";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/admin/builders/:id/link-token", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });

      const { tokenAddress, tokenSymbol, tokenName } = req.body;
      if (!tokenAddress || typeof tokenAddress !== "string") {
        return res.status(400).json({ error: "tokenAddress is required" });
      }
      if (!tokenSymbol || typeof tokenSymbol !== "string") {
        return res.status(400).json({ error: "tokenSymbol is required" });
      }

      await storage.linkTokenToBuilder(id, tokenAddress, tokenSymbol, tokenName || tokenSymbol);
      const tokens = await storage.getBuilderLinkedTokens(id);
      res.json({ success: true, tokens });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to link token";
      res.status(500).json({ error: message });
    }
  });

  app.delete("/api/admin/builders/:id/unlink-token/:tokenAddress", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const tokenAddress = req.params.tokenAddress as string;
      if (!tokenAddress) return res.status(400).json({ error: "Token address required" });

      await storage.unlinkTokenFromBuilder(id, tokenAddress);
      const tokens = await storage.getBuilderLinkedTokens(id);
      res.json({ success: true, tokens });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to unlink token";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/token/:address/builder-code", async (req, res) => {
    try {
      const address = req.params.address;
      if (!address) return res.status(400).json({ error: "Token address required" });

      const PLATFORM_BUILDER_CODE = "bc_h8a7i5lp";

      const result = await storage.getBuilderCodeForToken(address);
      if (!result) {
        const globalConfig = await storage.getConfig();
        const globalCode = globalConfig.find(c => c.key === "builderCode")?.value || PLATFORM_BUILDER_CODE;
        return res.json({ builderCode: globalCode, builderName: null, twitterHandle: null, source: "global" });
      }

      if (!result.builderCode) {
        const globalConfig = await storage.getConfig();
        const globalCode = globalConfig.find(c => c.key === "builderCode")?.value || PLATFORM_BUILDER_CODE;
        return res.json({
          builderCode: globalCode,
          builderName: result.builderName,
          twitterHandle: result.twitterHandle,
          source: "global",
        });
      }

      res.json({ ...result, source: "builder" });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get builder code for token") });
    }
  });

  app.get("/api/builders/code-registry", isAuthenticated, async (_req, res) => {
    try {
      const allBuilders = await storage.getBuilders();
      const withCodes = allBuilders.filter(b => b.builderCode);
      const withVerifiedWallets = allBuilders.filter(b => b.walletVerified);
      const withTalentProfiles = allBuilders.filter(b => b.talentId && !b.talentId.startsWith("manual_"));

      res.json({
        total: allBuilders.length,
        withCodes: withCodes.length,
        withVerifiedWallets: withVerifiedWallets.length,
        withTalentProfiles: withTalentProfiles.length,
        builders: allBuilders.map(b => ({
          id: b.id,
          displayName: b.displayName,
          twitterHandle: b.twitterHandle,
          imageUrl: b.imageUrl,
          builderCode: b.builderCode,
          walletVerified: b.walletVerified,
          mainWallet: b.mainWallet,
          score: b.score,
          humanCheckmark: b.humanCheckmark,
          talentLinked: b.talentId && !b.talentId.startsWith("manual_"),
        })),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get builder code registry") });
    }
  });

  // --- Events API ---
  app.get("/api/builders/:id/events", isAuthenticated, async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid builder ID" });
      const builder = await storage.getBuilderById(id);
      if (!builder) return res.status(404).json({ error: "Builder not found" });
      if (!builder.talentId || builder.talentId.startsWith("manual_")) {
        return res.status(400).json({ error: "Builder has no Talent Protocol profile" });
      }
      const from = req.query.from as string | undefined;
      const to = req.query.to as string | undefined;
      if ((from && !to) || (!from && to)) {
        return res.status(400).json({ error: "Both 'from' and 'to' date params are required for date range filtering (CCYYMMDD format)" });
      }
      const result = await talent.getBuilderEvents(builder.talentId, {
        type: (req.query.type as string) || undefined,
        from: from || undefined,
        to: to || undefined,
        page: req.query.page ? parseInt(req.query.page as string) : 1,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error("Builder events error:", err);
      res.status(500).json({ error: "Failed to fetch builder events" });
    }
  });

  app.get("/api/events/recent", isAuthenticated, async (req, res) => {
    try {
      const type = req.query.type as string;
      if (!type) return res.status(400).json({ error: "Query parameter 'type' is required" });
      const from = req.query.from as string | undefined;
      const to = req.query.to as string | undefined;
      if ((from && !to) || (!from && to)) {
        return res.status(400).json({ error: "Both 'from' and 'to' date params are required (CCYYMMDD format)" });
      }
      const dateRange = (from && to) ? { gte: from, lte: to } : undefined;
      const page = req.query.page ? parseInt(req.query.page as string) : 1;
      const perPage = req.query.perPage ? parseInt(req.query.perPage as string) : 25;
      const result = await talent.getRecentEventsByType(type, dateRange, page, perPage);
      res.json(result);
    } catch (err: unknown) {
      console.error("Recent events error:", err);
      res.status(500).json({ error: "Failed to fetch recent events" });
    }
  });

  // --- DexScreener API ---
  app.get("/api/dex/search", isAuthenticated, async (req, res) => {
    try {
      const query = req.query.q as string;
      if (!query) return res.status(400).json({ error: "Query parameter 'q' is required" });
      const pairs = await dexscreener.searchPairs(query);
      res.json(pairs);
    } catch (err: unknown) {
      console.error("DexScreener search error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to search pairs") });
    }
  });

  app.get("/api/dex/token/:address", isAuthenticated, async (req, res) => {
    try {
      const address = req.params.address as string;
      const pairs = await dexscreener.getTokenPairs(address);
      res.json(pairs);
    } catch (err: unknown) {
      console.error("DexScreener token pairs error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch token pairs") });
    }
  });

  app.get("/api/dex/pair/:chainId/:pairAddress", isAuthenticated, async (req, res) => {
    try {
      const { chainId, pairAddress } = req.params as { chainId: string; pairAddress: string };
      const pair = await dexscreener.getPairByChain(chainId, pairAddress);
      if (!pair) return res.status(404).json({ error: "Pair not found" });
      res.json(pair);
    } catch (err: unknown) {
      console.error("DexScreener pair error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch pair") });
    }
  });

  app.get("/api/dex/base/:symbol", isAuthenticated, async (req, res) => {
    try {
      const symbol = req.params.symbol as string;
      const pairs = await dexscreener.getBasePairs(symbol);
      res.json(pairs);
    } catch (err: unknown) {
      console.error("DexScreener base pairs error:", err);
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch Base pairs") });
    }
  });

  app.get("/api/dex/tokens-bulk", isAuthenticated, async (_req, res) => {
    try {
      const allScouts = await storage.getScouts();
      const withTokens = allScouts.filter(s => s.tokenAddress);
      if (withTokens.length === 0) return res.json([]);

      const results: Array<{ scoutId: number; project: string; ticker: string | null; tokenAddress: string; author: string; pair: any | null }> = [];

      for (const s of withTokens) {
        try {
          const pairs = await dexscreener.getTokenPairs(s.tokenAddress!);
          const basePair = pairs.find(p => p.chainId === "base") || pairs[0] || null;
          results.push({
            scoutId: s.id,
            project: s.project,
            ticker: s.ticker,
            tokenAddress: s.tokenAddress!,
            author: s.author,
            pair: basePair,
          });
        } catch {
          results.push({
            scoutId: s.id,
            project: s.project,
            ticker: s.ticker,
            tokenAddress: s.tokenAddress!,
            author: s.author,
            pair: null,
          });
        }
      }

      res.json(results);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to fetch token data") });
    }
  });

  // --- $SCOUT Token Analytics ---
  const SCOUT_TOKEN_ADDRESS = onchainConfig.SCOUT_TOKEN_ADDRESS;
  const SCOUT_POOL_WALLET = onchainConfig.POOL_WALLET_ADDRESS;

  const MIN_POOL_LIQUIDITY = 500;

  function normalizeToScoutBase(pair: dexscreener.DexPair): dexscreener.DexPair {
    const isScoutBase = pair.baseToken.address.toLowerCase() === SCOUT_TOKEN_ADDRESS.toLowerCase();
    if (isScoutBase) return pair;

    const nativePrice = parseFloat(pair.priceNative || "0");
    const usdPrice = parseFloat(pair.priceUsd || "0");
    const scoutUsdPrice = nativePrice > 0 ? usdPrice / nativePrice : 0;
    const scoutNativePrice = nativePrice > 0 ? 1 / nativePrice : 0;

    return {
      ...pair,
      baseToken: pair.quoteToken,
      quoteToken: pair.baseToken,
      priceUsd: scoutUsdPrice > 0 ? String(scoutUsdPrice) : null,
      priceNative: scoutNativePrice > 0 ? String(scoutNativePrice) : null,
      priceChange: {
        h1: pair.priceChange.h1 != null ? -pair.priceChange.h1 : null,
        h6: pair.priceChange.h6 != null ? -pair.priceChange.h6 : null,
        h24: pair.priceChange.h24 != null ? -pair.priceChange.h24 : null,
      },
    };
  }

  function getScoutBasePairs(pairs: dexscreener.DexPair[]) {
    const basePairs = pairs
      .filter(p => p.chainId === "base" && (p.liquidity?.usd || 0) >= MIN_POOL_LIQUIDITY)
      .map(normalizeToScoutBase);
    const mainPair = basePairs.length > 0
      ? basePairs.reduce((best, p) => (p.liquidity?.usd || 0) > (best.liquidity?.usd || 0) ? p : best, basePairs[0])
      : null;
    const totalVolume24h = basePairs.reduce((sum, p) => sum + (p.volume?.h24 || 0), 0);
    const totalLiquidity = basePairs.reduce((sum, p) => sum + (p.liquidity?.usd || 0), 0);
    const totalVolume1h = basePairs.reduce((sum, p) => sum + (p.volume?.h1 || 0), 0);
    const totalVolume6h = basePairs.reduce((sum, p) => sum + (p.volume?.h6 || 0), 0);
    return { basePairs, mainPair, totalVolume24h, totalLiquidity, totalVolume1h, totalVolume6h };
  }

  app.get("/api/scout-token", async (_req, res) => {
    try {
      const pairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const { basePairs, mainPair, totalVolume24h, totalLiquidity, totalVolume1h, totalVolume6h } = getScoutBasePairs(pairs);

      res.json({
        tokenAddress: SCOUT_TOKEN_ADDRESS,
        poolWallet: SCOUT_POOL_WALLET,
        price: mainPair?.priceUsd || null,
        marketCap: mainPair?.marketCap || null,
        fdv: mainPair?.fdv || null,
        priceChange: mainPair?.priceChange || null,
        txns: mainPair?.txns || null,
        totalVolume: { h1: totalVolume1h, h6: totalVolume6h, h24: totalVolume24h },
        totalLiquidity,
        pairCount: basePairs.length,
        pairs: basePairs.map(p => {
          const liq = p.liquidity?.usd || 0;
          const vol = p.volume?.h24 || 0;
          return { ...p, capitalEfficiency: liq > 0 ? (vol * 0.01 / liq) * 365 * 100 : null };
        }),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to fetch SCOUT token data" });
    }
  });

  app.get("/api/scout-token/summary", async (_req, res) => {
    try {
      const pairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const { mainPair, totalVolume24h, totalLiquidity } = getScoutBasePairs(pairs);
      res.json({
        price: mainPair?.priceUsd || null,
        priceChange24h: mainPair?.priceChange?.h24 ?? null,
        volume24h: totalVolume24h,
        liquidity: totalLiquidity,
        marketCap: mainPair?.marketCap || null,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to fetch SCOUT summary" });
    }
  });

  app.get("/api/scout-token/analytics", async (_req, res) => {
    try {
      const pairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const { basePairs, mainPair, totalVolume24h, totalLiquidity } = getScoutBasePairs(pairs);

      const marketCap = mainPair?.marketCap || 0;
      const liquidityDepth = marketCap > 0 ? totalLiquidity / marketCap : null;
      const volumeLiquidityRatio = totalLiquidity > 0 ? totalVolume24h / totalLiquidity : null;

      let totalBuys1h = 0, totalSells1h = 0, totalBuys24h = 0, totalSells24h = 0;
      for (const p of basePairs) {
        totalBuys1h += p.txns?.h1?.buys || 0;
        totalSells1h += p.txns?.h1?.sells || 0;
        totalBuys24h += p.txns?.h24?.buys || 0;
        totalSells24h += p.txns?.h24?.sells || 0;
      }
      const allTotal1h = totalBuys1h + totalSells1h;
      const allTotal24h = totalBuys24h + totalSells24h;
      const buyPressure1h = allTotal1h > 0 ? totalBuys1h / allTotal1h : null;
      const buyPressure24h = allTotal24h > 0 ? totalBuys24h / allTotal24h : null;

      let hhi = 0;
      const SWAP_FEE_RATE_ANALYTICS = 0.01;
      const poolDominance: Array<{ pair: string; quote: string; share: number; liquidity: number; volume24h: number; volumeShare: number; capitalEfficiency: number | null }> = [];
      if (totalLiquidity > 0) {
        for (const p of basePairs) {
          const liq = p.liquidity?.usd || 0;
          const vol = p.volume?.h24 || 0;
          const share = liq / totalLiquidity;
          hhi += share * share;
          const partnerSymbol = p.quoteToken.symbol;
          const capEff = liq > 0 ? (vol * SWAP_FEE_RATE_ANALYTICS / liq) * 365 * 100 : null;
          poolDominance.push({
            pair: `SCOUT/${partnerSymbol}`,
            quote: partnerSymbol,
            share: share * 100,
            liquidity: liq,
            volume24h: vol,
            volumeShare: totalVolume24h > 0 ? (vol / totalVolume24h) * 100 : 0,
            capitalEfficiency: capEff,
          });
        }
      }
      poolDominance.sort((a, b) => b.share - a.share);

      const concentrationRisk = hhi > 0.9 ? "critical" : hhi > 0.5 ? "concentrated" : "diversified";

      const wethLikeSymbols = new Set(["WETH", "ETH", "USDC", "USDT", "DAI"]);
      const partnerAnalytics: Array<{
        partnerToken: { symbol: string; address: string; name: string };
        pairLabel: string;
        price: string | null;
        volume24h: number;
        liquidity: number;
        priceChange24h: number | null;
        buys24h: number;
        sells24h: number;
        poolShare: number;
        volumeShare: number;
        liquidityDepth: number | null;
        priceImpact100: number | null;
        priceImpact1000: number | null;
        scoutPriceChange24h: number | null;
        correlationDirection: string | null;
      }> = [];

      const scoutChange24h = mainPair?.priceChange?.h24 ?? null;

      for (const p of basePairs) {
        const partnerSide = p.quoteToken;
        if (wethLikeSymbols.has(partnerSide.symbol)) continue;

        const liq = p.liquidity?.usd || 0;
        const vol = p.volume?.h24 || 0;
        const pairChange = p.priceChange?.h24 ?? null;
        const pairMc = p.marketCap || 0;

        let corrDirection: string | null = null;
        if (pairChange !== null && scoutChange24h !== null) {
          if ((pairChange >= 0 && scoutChange24h >= 0) || (pairChange < 0 && scoutChange24h < 0)) {
            corrDirection = "aligned";
          } else {
            corrDirection = "diverged";
          }
        }

        partnerAnalytics.push({
          partnerToken: { symbol: partnerSide.symbol, address: partnerSide.address, name: partnerSide.name },
          pairLabel: `${partnerSide.symbol}/SCOUT`,
          price: p.priceUsd,
          volume24h: vol,
          liquidity: liq,
          priceChange24h: pairChange,
          buys24h: p.txns?.h24?.buys || 0,
          sells24h: p.txns?.h24?.sells || 0,
          poolShare: totalLiquidity > 0 ? (liq / totalLiquidity) * 100 : 0,
          volumeShare: totalVolume24h > 0 ? (vol / totalVolume24h) * 100 : 0,
          liquidityDepth: pairMc > 0 ? liq / pairMc : null,
          priceImpact100: liq > 0 ? (100 / liq) * 100 : null,
          priceImpact1000: liq > 0 ? (1000 / liq) * 100 : null,
          scoutPriceChange24h: scoutChange24h,
          correlationDirection: corrDirection,
        });
      }

      const aggregateByQuote: Array<{ quote: string; poolCount: number; totalLiquidity: number; totalVolume24h: number; liquidityShare: number; volumeShare: number }> = [];
      const quoteGroups: Record<string, { count: number; liq: number; vol: number }> = {};
      for (const p of basePairs) {
        const quoteSymbol = p.quoteToken.symbol;
        if (!quoteGroups[quoteSymbol]) quoteGroups[quoteSymbol] = { count: 0, liq: 0, vol: 0 };
        quoteGroups[quoteSymbol].count++;
        quoteGroups[quoteSymbol].liq += p.liquidity?.usd || 0;
        quoteGroups[quoteSymbol].vol += p.volume?.h24 || 0;
      }
      for (const [quote, g] of Object.entries(quoteGroups)) {
        aggregateByQuote.push({
          quote,
          poolCount: g.count,
          totalLiquidity: g.liq,
          totalVolume24h: g.vol,
          liquidityShare: totalLiquidity > 0 ? (g.liq / totalLiquidity) * 100 : 0,
          volumeShare: totalVolume24h > 0 ? (g.vol / totalVolume24h) * 100 : 0,
        });
      }
      aggregateByQuote.sort((a, b) => b.totalLiquidity - a.totalLiquidity);

      res.json({
        liquidityDepth,
        volumeLiquidityRatio,
        buyPressure: { h1: buyPressure1h, h24: buyPressure24h },
        hhi,
        concentrationRisk,
        poolDominance,
        mcLiquidityRatio: totalLiquidity > 0 ? marketCap / totalLiquidity : null,
        partnerAnalytics,
        aggregateByQuote,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute analytics" });
    }
  });

  app.get("/api/scout-token/analytics/historical", async (req, res) => {
    try {
      const days = Math.min(Math.max(parseInt(req.query.days as string) || 7, 1), 90);
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const snapshots = await storage.getTokenSnapshots(SCOUT_TOKEN_ADDRESS, since);

      let vwap: number | null = null;
      let volatility: number | null = null;
      const returns: number[] = [];

      if (snapshots.length >= 2) {
        let sumPriceVol = 0;
        let sumVol = 0;
        for (const s of snapshots) {
          const price = parseFloat(s.priceUsd || "0");
          const vol = s.volume24h || 0;
          if (price > 0 && vol > 0) {
            sumPriceVol += price * vol;
            sumVol += vol;
          }
        }
        vwap = sumVol > 0 ? sumPriceVol / sumVol : null;

        for (let i = 1; i < snapshots.length; i++) {
          const prev = parseFloat(snapshots[i - 1].priceUsd || "0");
          const curr = parseFloat(snapshots[i].priceUsd || "0");
          if (prev > 0 && curr > 0) {
            returns.push((curr - prev) / prev);
          }
        }

        if (returns.length >= 2) {
          const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
          const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (returns.length - 1);
          volatility = Math.sqrt(variance) * 100;
        }
      }

      const currentPrice = snapshots.length > 0 ? parseFloat(snapshots[snapshots.length - 1].priceUsd || "0") : null;
      const priceVsVwap = vwap && currentPrice ? ((currentPrice - vwap) / vwap) * 100 : null;

      const allWinners = await storage.getWinners();
      const withTokens = allWinners.filter(w => w.tokenAddress);
      const builderBetas: Array<{ name: string; ticker: string; beta: number | null; tokenAddress: string }> = [];

      for (const winner of withTokens) {
        const tokenSnapshots = await storage.getTokenSnapshots(winner.tokenAddress!, since);
        if (tokenSnapshots.length >= 3 && snapshots.length >= 3) {
          const scoutReturns: number[] = [];
          const tokenReturns: number[] = [];
          const minLen = Math.min(snapshots.length, tokenSnapshots.length);
          for (let i = 1; i < minLen; i++) {
            const sp = parseFloat(snapshots[i - 1].priceUsd || "0");
            const sc = parseFloat(snapshots[i].priceUsd || "0");
            const tp = parseFloat(tokenSnapshots[i - 1].priceUsd || "0");
            const tc = parseFloat(tokenSnapshots[i].priceUsd || "0");
            if (sp > 0 && sc > 0 && tp > 0 && tc > 0) {
              scoutReturns.push((sc - sp) / sp);
              tokenReturns.push((tc - tp) / tp);
            }
          }
          if (scoutReturns.length >= 2) {
            const meanS = scoutReturns.reduce((a, b) => a + b, 0) / scoutReturns.length;
            const meanT = tokenReturns.reduce((a, b) => a + b, 0) / tokenReturns.length;
            let covariance = 0;
            let varianceS = 0;
            for (let i = 0; i < scoutReturns.length; i++) {
              covariance += (scoutReturns[i] - meanS) * (tokenReturns[i] - meanT);
              varianceS += (scoutReturns[i] - meanS) ** 2;
            }
            const beta = varianceS > 0 ? covariance / varianceS : null;
            builderBetas.push({ name: winner.name, ticker: winner.ticker, beta, tokenAddress: winner.tokenAddress! });
          } else {
            builderBetas.push({ name: winner.name, ticker: winner.ticker, beta: null, tokenAddress: winner.tokenAddress! });
          }
        } else {
          builderBetas.push({ name: winner.name, ticker: winner.ticker, beta: null, tokenAddress: winner.tokenAddress! });
        }
      }

      let rsi: number | null = null;
      if (returns.length >= 14) {
        const period = 14;
        let avgGain = 0;
        let avgLoss = 0;
        for (let i = 0; i < period; i++) {
          if (returns[i] > 0) avgGain += returns[i];
          else avgLoss += Math.abs(returns[i]);
        }
        avgGain /= period;
        avgLoss /= period;
        for (let i = period; i < returns.length; i++) {
          if (returns[i] > 0) {
            avgGain = (avgGain * (period - 1) + returns[i]) / period;
            avgLoss = (avgLoss * (period - 1)) / period;
          } else {
            avgGain = (avgGain * (period - 1)) / period;
            avgLoss = (avgLoss * (period - 1) + Math.abs(returns[i])) / period;
          }
        }
        rsi = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
      }

      let maxDrawdown: number | null = null;
      if (snapshots.length >= 2) {
        let peak = 0;
        let worstDrawdown = 0;
        for (const s of snapshots) {
          const price = parseFloat(s.priceUsd || "0");
          if (price <= 0) continue;
          if (price > peak) peak = price;
          const dd = (peak - price) / peak;
          if (dd > worstDrawdown) worstDrawdown = dd;
        }
        maxDrawdown = worstDrawdown * 100;
      }

      let sharpeRatio: number | null = null;
      if (returns.length >= 2) {
        const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
        const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (returns.length - 1);
        const stdDev = Math.sqrt(variance);
        sharpeRatio = stdDev > 0 ? (mean / stdDev) * Math.sqrt(8760) : null;
      }

      const livePairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const { totalVolume24h: liveVolume24h } = getScoutBasePairs(livePairs);
      const liveMainPair = getScoutBasePairs(livePairs).mainPair;
      const liveMc = liveMainPair?.marketCap || 0;
      const tokenVelocity = liveMc > 0 ? liveVolume24h / liveMc : null;

      const validSnapshots = snapshots.filter(s => parseFloat(s.priceUsd || "0") > 0);
      const prices = validSnapshots.map(s => parseFloat(s.priceUsd || "0"));
      let macd: { timestamps: string[]; line: number[]; signal: number[]; histogram: number[] } | null = null;
      if (prices.length >= 26) {
        const ema = (data: number[], period: number): number[] => {
          const k = 2 / (period + 1);
          const result: number[] = [data.slice(0, period).reduce((a, b) => a + b, 0) / period];
          for (let i = period; i < data.length; i++) {
            result.push(data[i] * k + result[result.length - 1] * (1 - k));
          }
          return result;
        };
        const ema12 = ema(prices, 12);
        const ema26 = ema(prices, 26);
        const macdLine: number[] = [];
        const offset = ema12.length - ema26.length;
        for (let i = 0; i < ema26.length; i++) {
          macdLine.push(ema12[i + offset] - ema26[i]);
        }
        const signalLine = macdLine.length >= 9 ? ema(macdLine, 9) : [];
        const histogramArr: number[] = [];
        const sigOffset = macdLine.length - signalLine.length;
        for (let i = 0; i < signalLine.length; i++) {
          histogramArr.push(macdLine[i + sigOffset] - signalLine[i]);
        }
        const startIdx = validSnapshots.length - signalLine.length;
        const ts = validSnapshots.slice(startIdx).map(s => s.snapshotAt instanceof Date ? s.snapshotAt.toISOString() : String(s.snapshotAt));
        macd = {
          timestamps: ts,
          line: macdLine.slice(sigOffset),
          signal: signalLine,
          histogram: histogramArr,
        };
      }

      let volumeProfile: Array<{ priceLevel: number; volume: number }> | null = null;
      if (prices.length >= 5) {
        const minP = Math.min(...prices);
        const maxP = Math.max(...prices);
        const range = maxP - minP;
        if (range > 0) {
          const buckets = 20;
          const step = range / buckets;
          const vp: number[] = new Array(buckets).fill(0);
          for (const s of snapshots) {
            const p = parseFloat(s.priceUsd || "0");
            const v = s.volume24h || 0;
            if (p > 0 && v > 0) {
              const idx = Math.min(Math.floor((p - minP) / step), buckets - 1);
              vp[idx] += v;
            }
          }
          volumeProfile = vp.map((vol, i) => ({
            priceLevel: minP + (i + 0.5) * step,
            volume: vol,
          }));
        }
      }

      let comparativePerformance: { timestamps: string[]; scoutIndexed: number[]; ethIndexed: number[] } | null = null;
      try {
        const wethPairs = await dexscreener.getTokenPairs(onchainConfig.WETH_BASE_ADDRESS);
        const wethUsdPair = wethPairs.find(p => p.chainId === "base" && (p.quoteToken.symbol === "USDC" || p.quoteToken.symbol === "USDbC"));
        if (wethUsdPair && snapshots.length >= 2) {
          const ethSnapshots = await storage.getTokenSnapshots(onchainConfig.WETH_BASE_ADDRESS, since);
          if (ethSnapshots.length >= 2) {
            const minLen = Math.min(snapshots.length, ethSnapshots.length);
            const scoutBase = parseFloat(snapshots[0].priceUsd || "0");
            const ethBase = parseFloat(ethSnapshots[0].priceUsd || "0");
            if (scoutBase > 0 && ethBase > 0) {
              const ts: string[] = [];
              const scoutIdx: number[] = [];
              const ethIdx: number[] = [];
              for (let i = 0; i < minLen; i++) {
                const sp = parseFloat(snapshots[i].priceUsd || "0");
                const ep = parseFloat(ethSnapshots[i].priceUsd || "0");
                ts.push(snapshots[i].snapshotAt instanceof Date ? snapshots[i].snapshotAt.toISOString() : String(snapshots[i].snapshotAt));
                scoutIdx.push(sp > 0 ? (sp / scoutBase) * 100 : scoutIdx.length > 0 ? scoutIdx[scoutIdx.length - 1] : 100);
                ethIdx.push(ep > 0 ? (ep / ethBase) * 100 : ethIdx.length > 0 ? ethIdx[ethIdx.length - 1] : 100);
              }
              comparativePerformance = { timestamps: ts, scoutIndexed: scoutIdx, ethIndexed: ethIdx };
            }
          }
        }
      } catch {}

      res.json({
        vwap,
        volatility,
        priceVsVwap,
        currentPrice,
        snapshotCount: snapshots.length,
        builderBetas,
        rsi,
        maxDrawdown,
        sharpeRatio,
        tokenVelocity,
        macd,
        volumeProfile,
        comparativePerformance,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute historical analytics" });
    }
  });

  app.get("/api/scout-token/valuations", async (_req, res) => {
    try {
      const pairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const { basePairs, mainPair, totalVolume24h, totalLiquidity } = getScoutBasePairs(pairs);

      const marketCap = mainPair?.marketCap || 0;
      const fdv = mainPair?.fdv || 0;
      const price = parseFloat(mainPair?.priceUsd || "0");

      const allWinners = await storage.getWinners();
      const withTokens = allWinners.filter(w => w.tokenAddress);
      const graduatedCount = withTokens.length;

      let portfolioValue = 0;
      const portfolioTokens: Array<{ name: string; ticker: string; marketCap: number | null; liquidityExposure: number | null }> = [];
      for (const winner of withTokens) {
        try {
          const tokenPairs = await dexscreener.getTokenPairs(winner.tokenAddress!);
          const basePair = tokenPairs.find(p => p.chainId === "base") || tokenPairs[0];
          const mc = basePair?.marketCap || 0;
          const liqExposure = basePair?.liquidity?.usd || 0;
          portfolioValue += mc;
          portfolioTokens.push({ name: winner.name, ticker: winner.ticker, marketCap: mc || null, liquidityExposure: liqExposure || null });
        } catch {
          portfolioTokens.push({ name: winner.name, ticker: winner.ticker, marketCap: null, liquidityExposure: null });
        }
      }

      const navPremiumDiscount = portfolioValue > 0 && marketCap > 0
        ? ((marketCap - portfolioValue) / portfolioValue) * 100
        : null;

      const SWAP_FEE_RATE = 0.01;
      const totalAnnualizedFees = totalVolume24h * 365 * SWAP_FEE_RATE;
      const feeYield = marketCap > 0 ? (totalAnnualizedFees / marketCap) * 100 : null;
      const pFeeRatio = totalAnnualizedFees > 0 ? marketCap / totalAnnualizedFees : null;

      const poolFees: Array<{ pair: string; quote: string; volume24h: number; dailyFees: number; annualizedFees: number; feeShare: number; liquidity: number }> = [];
      for (const p of basePairs) {
        const vol = p.volume?.h24 || 0;
        const daily = vol * SWAP_FEE_RATE;
        const annual = daily * 365;
        const feePartner = p.quoteToken.symbol;
        poolFees.push({
          pair: `SCOUT/${feePartner}`,
          quote: feePartner,
          volume24h: vol,
          dailyFees: daily,
          annualizedFees: annual,
          feeShare: totalAnnualizedFees > 0 ? (annual / totalAnnualizedFees) * 100 : 0,
          liquidity: p.liquidity?.usd || 0,
        });
      }
      poolFees.sort((a, b) => b.annualizedFees - a.annualizedFees);

      const wethLikeSymbols = new Set(["WETH", "ETH", "USDC", "USDT", "DAI"]);

      const treasuryComposition: Array<{
        pool: string; quote: string; liquidity: number; scoutSideValue: number;
        partnerSideValue: number; allocationPercent: number; feeYieldPercent: number | null;
      }> = [];
      let totalTreasuryValue = 0;
      for (const p of basePairs) {
        const partnerSymbol = p.quoteToken.symbol;
        if (wethLikeSymbols.has(partnerSymbol)) continue;
        const liq = p.liquidity?.usd || 0;
        const scoutSide = liq / 2;
        const partnerSide = liq / 2;
        totalTreasuryValue += liq;
        const vol = p.volume?.h24 || 0;
        const poolAnnualFees = vol * 365 * SWAP_FEE_RATE;
        treasuryComposition.push({
          pool: `${partnerSymbol}/SCOUT`,
          quote: partnerSymbol,
          liquidity: liq,
          scoutSideValue: scoutSide,
          partnerSideValue: partnerSide,
          allocationPercent: 0,
          feeYieldPercent: liq > 0 ? (poolAnnualFees / liq) * 100 : null,
        });
      }
      for (const tc of treasuryComposition) {
        tc.allocationPercent = totalTreasuryValue > 0 ? (tc.liquidity / totalTreasuryValue) * 100 : 0;
      }
      treasuryComposition.sort((a, b) => b.liquidity - a.liquidity);
      const partnerExposure: Array<{
        symbol: string; address: string; marketCap: number | null;
        scoutLiquidityExposure: number; portfolioWeight: number;
        priceChange24h: number | null; correlationToScout: string | null;
        impactScenarios: Array<{ label: string; multiplier: number; impliedPoolValue: number }>;
      }> = [];

      const scoutChange24h = mainPair?.priceChange?.h24 ?? null;

      for (const p of basePairs) {
        const partnerSide = p.quoteToken;
        if (wethLikeSymbols.has(partnerSide.symbol)) continue;

        const liq = p.liquidity?.usd || 0;
        const partnerMc = p.marketCap || null;
        const pairChange = p.priceChange?.h24 ?? null;

        let corrDir: string | null = null;
        if (pairChange !== null && scoutChange24h !== null) {
          corrDir = ((pairChange >= 0 && scoutChange24h >= 0) || (pairChange < 0 && scoutChange24h < 0)) ? "aligned" : "diverged";
        }

        const partnerSideValue = liq / 2;
        const scenarios = [2, 5, 10].map(mult => ({
          label: `${mult}x`,
          multiplier: mult,
          impliedPoolValue: (partnerSideValue * mult) + (liq / 2),
        }));

        partnerExposure.push({
          symbol: partnerSide.symbol,
          address: partnerSide.address,
          marketCap: partnerMc,
          scoutLiquidityExposure: liq,
          portfolioWeight: totalLiquidity > 0 ? (liq / totalLiquidity) * 100 : 0,
          priceChange24h: pairChange,
          correlationToScout: corrDir,
          impactScenarios: scenarios,
        });
      }

      const volumeMcRatio = marketCap > 0 ? totalVolume24h / marketCap : null;
      const volumeProjections = [2, 5, 10].map(multiplier => ({
        label: `${multiplier}x volume`,
        projectedVolume: totalVolume24h * multiplier,
        impliedMc: volumeMcRatio && volumeMcRatio > 0 ? (totalVolume24h * multiplier) / volumeMcRatio : null,
      }));

      const valuePerBuilder = graduatedCount > 0 ? marketCap / graduatedCount : null;
      const builderGrowthProjections = [5, 10, 25].map(additional => ({
        label: `+${additional} builders`,
        totalBuilders: graduatedCount + additional,
        impliedMc: valuePerBuilder ? valuePerBuilder * (graduatedCount + additional) : null,
      }));

      const liquidityTargets = [500000, 1000000, 5000000].map(target => ({
        label: `$${(target / 1000000).toFixed(target >= 1000000 ? 0 : 1)}M`,
        targetLiquidity: target,
        growthNeeded: totalLiquidity > 0 ? ((target - totalLiquidity) / totalLiquidity) * 100 : null,
        impliedMcAtCurrentRatio: volumeMcRatio && volumeMcRatio > 0 && totalLiquidity > 0 ? target * (marketCap / totalLiquidity) : null,
        impliedAnnualFees: totalLiquidity > 0 ? target * (totalVolume24h / totalLiquidity) * 365 * SWAP_FEE_RATE : 0,
      }));

      const equalDistVol = totalVolume24h / (basePairs.length || 1);
      const diversifiedMc = volumeMcRatio && volumeMcRatio > 0 ? (equalDistVol * basePairs.length) / volumeMcRatio : null;

      const liquidityCoverage = totalLiquidity > 0 ? marketCap / totalLiquidity : null;
      let liquidityHealth: string;
      if (liquidityCoverage === null) liquidityHealth = "unknown";
      else if (liquidityCoverage < 3) liquidityHealth = "strong";
      else if (liquidityCoverage < 10) liquidityHealth = "moderate";
      else liquidityHealth = "thin";

      const dailyVolume = totalVolume24h;
      const nvtRatio = dailyVolume > 0 ? marketCap / dailyVolume : null;
      let nvtSignal: string;
      if (nvtRatio === null) nvtSignal = "unknown";
      else if (nvtRatio < 1) nvtSignal = "undervalued";
      else if (nvtRatio < 5) nvtSignal = "fair";
      else nvtSignal = "overvalued";

      const revenuePerBuilder = graduatedCount > 0 ? totalAnnualizedFees / graduatedCount : null;
      const liquidityPerBuilder = graduatedCount > 0 ? totalLiquidity / graduatedCount : null;
      const fairLaunchPremium = liquidityCoverage != null && liquidityCoverage > 0 ? 1 - (1 / liquidityCoverage) : null;

      res.json({
        treasury: {
          totalValue: totalTreasuryValue,
          composition: treasuryComposition,
          partnerExposure,
        },
        nav: {
          portfolioValue,
          portfolioTokens,
          navPremiumDiscount,
          graduatedCount,
        },
        feeYield: {
          annualizedFees: totalAnnualizedFees,
          feeYieldPercent: feeYield,
          pFeeRatio,
          dailyFees: totalVolume24h * SWAP_FEE_RATE,
          swapFeeRate: SWAP_FEE_RATE,
          poolFees,
        },
        volumeBased: {
          volumeMcRatio,
          currentVolume24h: totalVolume24h,
          projections: volumeProjections,
        },
        builderGrowth: {
          currentBuilders: graduatedCount,
          valuePerBuilder,
          projections: builderGrowthProjections,
        },
        liquidityCoverage: {
          ratio: liquidityCoverage,
          health: liquidityHealth,
          marketCap,
          totalLiquidity,
        },
        nvt: {
          ratio: nvtRatio,
          signal: nvtSignal,
        },
        platformMetrics: {
          revenuePerBuilder,
          liquidityPerBuilder,
          fairLaunchPremium,
          graduatedCount,
        },
        advancedProjections: {
          liquidityTargets,
          diversifiedMcEstimate: diversifiedMc,
        },
        summary: {
          price,
          marketCap,
          fdv,
        },
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute valuations" });
    }
  });

  app.get("/api/scout-token/fair-launch-score", async (_req, res) => {
    try {
      const pairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const { basePairs, mainPair, totalVolume24h, totalLiquidity } = getScoutBasePairs(pairs);
      const marketCap = mainPair?.marketCap || 0;

      const liquidityDepthRaw = marketCap > 0 ? totalLiquidity / marketCap : 0;
      const liquidityDepthScore = Math.min(100, liquidityDepthRaw * 500);

      const SWAP_FEE = 0.01;
      const annualFees = totalVolume24h * 365 * SWAP_FEE;
      const feeYieldPct = marketCap > 0 ? (annualFees / marketCap) * 100 : 0;
      const feeGenerationScore = Math.min(100, feeYieldPct * 2);

      const totalLiq = totalLiquidity || 1;
      const shares = basePairs.map(p => ((p.liquidity?.usd || 0) / totalLiq));
      const hhi = shares.reduce((sum, s) => sum + s * s, 0);
      const distributionScore = Math.min(100, (1 - hhi) * 150);

      const sinceDate = new Date(Date.now() - 168 * 60 * 60 * 1000);
      const snapshots = await storage.getTokenSnapshots(SCOUT_TOKEN_ADDRESS, sinceDate);
      let volatilityPct = 0;
      if (snapshots.length >= 2) {
        const returns: number[] = [];
        for (let i = 1; i < snapshots.length; i++) {
          const prev = parseFloat(snapshots[i - 1].priceUsd || "0");
          const curr = parseFloat(snapshots[i].priceUsd || "0");
          if (prev > 0 && curr > 0) returns.push((curr - prev) / prev);
        }
        if (returns.length >= 2) {
          const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
          const variance = returns.reduce((s, r) => s + (r - mean) ** 2, 0) / (returns.length - 1);
          volatilityPct = Math.sqrt(variance) * Math.sqrt(8760) * 100;
        }
      }
      const priceStabilityScore = Math.min(100, Math.max(0, 100 - volatilityPct * 0.4));

      const tokenVelocity = marketCap > 0 ? totalVolume24h / marketCap : 0;
      const holderConvictionScore = Math.min(100, Math.max(0, 100 - tokenVelocity * 20));

      const organicGrowthScore = Math.min(100, basePairs.length * 20);

      const scores = [
        { name: "Liquidity Depth", score: liquidityDepthScore, benchmark: 5, raw: `${(liquidityDepthRaw * 100).toFixed(1)}%` },
        { name: "Fee Generation", score: feeGenerationScore, benchmark: 10, raw: `${feeYieldPct.toFixed(0)}% APY` },
        { name: "Distribution", score: distributionScore, benchmark: 20, raw: `HHI ${hhi.toFixed(2)}` },
        { name: "Price Stability", score: priceStabilityScore, benchmark: 40, raw: `${volatilityPct.toFixed(0)}% vol` },
        { name: "Holder Conviction", score: holderConvictionScore, benchmark: 50, raw: `${tokenVelocity.toFixed(2)} vel` },
        { name: "Organic Growth", score: organicGrowthScore, benchmark: 30, raw: `${basePairs.length} pairs` },
      ];

      const overall = scores.reduce((sum, s) => sum + s.score, 0) / scores.length;
      const grade = overall > 70 ? "strong" : overall > 40 ? "developing" : "early";

      res.json({ scores, overall, grade });
    } catch (err: unknown) {
      console.error("[fair-launch-score] Error:", err instanceof Error ? err.message : err);
      res.status(500).json({ error: "Failed to compute fair launch score" });
    }
  });

  app.get("/api/scout-token/portfolio", async (_req, res) => {
    try {
      const allWinners = await storage.getWinners();
      const withTokens = allWinners.filter(w => w.tokenAddress);
      const scoutPairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const scoutMainPair = scoutPairs.find(p => p.chainId === "base" && (p.liquidity?.usd || 0) > 0);
      const scoutChange24h = scoutMainPair?.priceChange?.h24 ?? null;

      const portfolio = [];
      for (const winner of withTokens) {
        try {
          const pairs = await dexscreener.getTokenPairs(winner.tokenAddress!);
          const basePair = pairs.find(p => p.chainId === "base") || pairs[0] || null;
          portfolio.push({
            id: winner.id,
            name: winner.name,
            ticker: winner.ticker,
            tokenAddress: winner.tokenAddress,
            author: winner.author,
            graduatedAt: winner.graduatedAt,
            pair: basePair,
            scoutChange24h,
          });
        } catch {
          portfolio.push({
            id: winner.id,
            name: winner.name,
            ticker: winner.ticker,
            tokenAddress: winner.tokenAddress,
            author: winner.author,
            graduatedAt: winner.graduatedAt,
            pair: null,
            scoutChange24h,
          });
        }
      }

      res.json(portfolio);
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to fetch portfolio data" });
    }
  });

  app.get("/api/scout-token/history", async (req, res) => {
    try {
      const days = Math.min(Math.max(parseInt(req.query.days as string) || 7, 1), 90);
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const snapshots = await storage.getTokenSnapshots(SCOUT_TOKEN_ADDRESS, since);

      const liquidityFlow: Array<{ timestamp: string; delta: number; cumulativeFlow: number }> = [];
      let cumulative = 0;
      for (let i = 1; i < snapshots.length; i++) {
        const prevLiq = snapshots[i - 1].liquidity || 0;
        const currLiq = snapshots[i].liquidity || 0;
        const delta = currLiq - prevLiq;
        cumulative += delta;
        liquidityFlow.push({
          timestamp: snapshots[i].snapshotAt instanceof Date ? snapshots[i].snapshotAt.toISOString() : String(snapshots[i].snapshotAt),
          delta,
          cumulativeFlow: cumulative,
        });
      }

      const bbPeriod = 20;
      const bbMultiplier = 2;
      const bollingerBands: Array<{ timestamp: string; sma: number; upper: number; lower: number }> = [];
      const prices = snapshots.map(s => parseFloat(s.priceUsd || "0"));
      for (let i = bbPeriod - 1; i < prices.length; i++) {
        const window = prices.slice(i - bbPeriod + 1, i + 1);
        const sma = window.reduce((a, b) => a + b, 0) / bbPeriod;
        const variance = window.reduce((sum, p) => sum + (p - sma) ** 2, 0) / bbPeriod;
        const stdDev = Math.sqrt(variance);
        bollingerBands.push({
          timestamp: snapshots[i].snapshotAt instanceof Date ? snapshots[i].snapshotAt.toISOString() : String(snapshots[i].snapshotAt),
          sma,
          upper: sma + bbMultiplier * stdDev,
          lower: sma - bbMultiplier * stdDev,
        });
      }

      const SWAP_FEE_RATE_H = 0.01;
      const volumeFlow: Array<{ timestamp: string; value: number }> = [];
      let vfCumulative = 0;
      for (let i = 1; i < snapshots.length; i++) {
        const prev = parseFloat(snapshots[i - 1].priceUsd || "0");
        const curr = parseFloat(snapshots[i].priceUsd || "0");
        const vol = snapshots[i].volume24h || 0;
        if (prev > 0 && curr > 0 && vol > 0) {
          const change = (curr - prev) / prev;
          vfCumulative += change * vol;
        }
        volumeFlow.push({
          timestamp: snapshots[i].snapshotAt instanceof Date ? snapshots[i].snapshotAt.toISOString() : String(snapshots[i].snapshotAt),
          value: vfCumulative,
        });
      }

      const feeRevenue: Array<{ timestamp: string; hourlyFees: number; cumulativeFees: number }> = [];
      let cumFees = 0;
      for (let i = 1; i < snapshots.length; i++) {
        const prevVol = snapshots[i - 1].volume24h || 0;
        const currVol = snapshots[i].volume24h || 0;
        const deltaVol = Math.max(0, currVol - prevVol);
        const hourlyFee = deltaVol > 0 ? deltaVol * SWAP_FEE_RATE_H : (currVol * SWAP_FEE_RATE_H) / 24;
        cumFees += hourlyFee;
        feeRevenue.push({
          timestamp: snapshots[i].snapshotAt instanceof Date ? snapshots[i].snapshotAt.toISOString() : String(snapshots[i].snapshotAt),
          hourlyFees: hourlyFee,
          cumulativeFees: cumFees,
        });
      }

      res.json({ snapshots, liquidityFlow, bollingerBands, volumeFlow, feeRevenue });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to fetch SCOUT history" });
    }
  });

  app.get("/api/scout-token/portfolio-history", async (req, res) => {
    try {
      const days = Math.min(Math.max(parseInt(req.query.days as string) || 7, 1), 90);
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

      const allWinners = await storage.getWinners();
      const withTokens = allWinners.filter(w => w.tokenAddress);

      const result: Record<string, any> = {};
      for (const winner of withTokens) {
        const snapshots = await storage.getTokenSnapshots(winner.tokenAddress!, since);
        result[winner.tokenAddress!.toLowerCase()] = {
          name: winner.name,
          ticker: winner.ticker,
          snapshots,
        };
      }

      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to fetch portfolio history" });
    }
  });

  app.get("/api/scout-token/correlation-matrix", async (req, res) => {
    try {
      const days = Math.min(Math.max(parseInt(req.query.days as string) || 7, 1), 90);
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const scoutSnapshots = await storage.getTokenSnapshots(SCOUT_TOKEN_ADDRESS, since);
      const allWinners = await storage.getWinners();
      const withTokens = allWinners.filter(w => w.tokenAddress);

      const tokenList = [{ name: "SCOUT", ticker: "SCOUT", address: SCOUT_TOKEN_ADDRESS }];
      const allReturns: number[][] = [];

      const scoutReturns: number[] = [];
      for (let i = 1; i < scoutSnapshots.length; i++) {
        const prev = parseFloat(scoutSnapshots[i - 1].priceUsd || "0");
        const curr = parseFloat(scoutSnapshots[i].priceUsd || "0");
        if (prev > 0 && curr > 0) scoutReturns.push((curr - prev) / prev);
        else scoutReturns.push(0);
      }
      allReturns.push(scoutReturns);

      for (const w of withTokens) {
        tokenList.push({ name: w.name, ticker: w.ticker, address: w.tokenAddress! });
        const snaps = await storage.getTokenSnapshots(w.tokenAddress!, since);
        const rets: number[] = [];
        for (let i = 1; i < snaps.length; i++) {
          const prev = parseFloat(snaps[i - 1].priceUsd || "0");
          const curr = parseFloat(snaps[i].priceUsd || "0");
          if (prev > 0 && curr > 0) rets.push((curr - prev) / prev);
          else rets.push(0);
        }
        allReturns.push(rets);
      }

      const n = tokenList.length;
      const matrix: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let i = 0; i < n; i++) {
        matrix[i][i] = 1;
        for (let j = i + 1; j < n; j++) {
          const a = allReturns[i];
          const b = allReturns[j];
          const len = Math.min(a.length, b.length);
          if (len < 3) { matrix[i][j] = 0; matrix[j][i] = 0; continue; }
          const meanA = a.slice(0, len).reduce((s, v) => s + v, 0) / len;
          const meanB = b.slice(0, len).reduce((s, v) => s + v, 0) / len;
          let cov = 0, varA = 0, varB = 0;
          for (let k = 0; k < len; k++) {
            cov += (a[k] - meanA) * (b[k] - meanB);
            varA += (a[k] - meanA) ** 2;
            varB += (b[k] - meanB) ** 2;
          }
          const corr = (varA > 0 && varB > 0) ? cov / Math.sqrt(varA * varB) : 0;
          matrix[i][j] = corr;
          matrix[j][i] = corr;
        }
      }

      res.json({ tokens: tokenList.map(t => t.ticker), matrix });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute correlation matrix" });
    }
  });

  app.get("/api/scout-token/builder-revenue", async (_req, res) => {
    try {
      const SWAP_FEE_RATE_BR = 0.01;
      const BUILDER_SHARE = 0.57;
      const allWinners = await storage.getWinners();
      const withTokens = allWinners.filter(w => w.tokenAddress);
      const builders: Array<{
        name: string; ticker: string; tokenAddress: string;
        dailyRevenue: number; annualizedRevenue: number; volume24h: number;
        liquidityUsd: number;
      }> = [];

      let totalDailyRevenue = 0;
      let totalVolume = 0;

      for (const w of withTokens) {
        try {
          const pairs = await dexscreener.getTokenPairs(w.tokenAddress!);
          const basePair = pairs.find(p => p.chainId === "base") || pairs[0];
          const vol = basePair?.volume?.h24 || 0;
          const liq = basePair?.liquidity?.usd || 0;
          const dailyFees = vol * SWAP_FEE_RATE_BR;
          const builderDaily = dailyFees * BUILDER_SHARE;
          totalDailyRevenue += builderDaily;
          totalVolume += vol;
          builders.push({
            name: w.name,
            ticker: w.ticker,
            tokenAddress: w.tokenAddress!,
            dailyRevenue: builderDaily,
            annualizedRevenue: builderDaily * 365,
            volume24h: vol,
            liquidityUsd: liq,
          });
        } catch {
          builders.push({
            name: w.name, ticker: w.ticker, tokenAddress: w.tokenAddress!,
            dailyRevenue: 0, annualizedRevenue: 0, volume24h: 0, liquidityUsd: 0,
          });
        }
      }
      builders.sort((a, b) => b.dailyRevenue - a.dailyRevenue);

      const scoutPairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const { totalVolume24h: scoutVol } = getScoutBasePairs(scoutPairs);
      const scoutDailyFees = scoutVol * SWAP_FEE_RATE_BR;

      res.json({
        builders,
        totalDailyRevenue,
        totalAnnualizedRevenue: totalDailyRevenue * 365,
        totalBuilderVolume: totalVolume,
        scoutEcosystemDailyFees: scoutDailyFees,
        scoutEcosystemAnnualFees: scoutDailyFees * 365,
        builderFeeShare: BUILDER_SHARE,
        swapFeeRate: SWAP_FEE_RATE_BR,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute builder revenue" });
    }
  });

  app.get("/api/scout-token/holders", async (_req, res) => {
    try {
      const resp = await fetch(
        `https://api.basescan.org/api?module=token&action=tokenholderlist&contractaddress=${SCOUT_TOKEN_ADDRESS}&page=1&offset=20`,
        { headers: { "User-Agent": "BuilderScout/1.0" } }
      );
      const data = await resp.json() as any;
      if (data.status === "1" && Array.isArray(data.result)) {
        const holders = data.result.map((h: any) => ({
          address: h.TokenHolderAddress,
          quantity: parseFloat(h.TokenHolderQuantity || "0"),
        }));
        const totalSupply = holders.reduce((s: number, h: any) => s + h.quantity, 0);
        res.json({
          holders: holders.map((h: any) => ({
            ...h,
            percentage: totalSupply > 0 ? (h.quantity / totalSupply) * 100 : 0,
          })),
          totalHolders: holders.length,
          topHolderConcentration: totalSupply > 0 ? (holders.slice(0, 5).reduce((s: number, h: any) => s + h.quantity, 0) / totalSupply) * 100 : 0,
        });
      } else {
        res.json({ holders: [], totalHolders: 0, topHolderConcentration: 0, note: "Basescan API limit or no data" });
      }
    } catch (err: unknown) {
      res.json({ holders: [], totalHolders: 0, topHolderConcentration: 0, note: "Failed to fetch holder data" });
    }
  });

  app.get("/api/scout-token/price-impact", async (_req, res) => {
    try {
      const pairs = await dexscreener.getTokenPairs(SCOUT_TOKEN_ADDRESS);
      const { basePairs } = getScoutBasePairs(pairs);
      const tradeSizes = [100, 500, 1000, 5000, 10000];

      const poolImpacts: Array<{
        pair: string; quote: string; liquidity: number;
        impacts: Array<{ tradeSize: number; priceImpactPercent: number }>;
      }> = [];

      for (const p of basePairs) {
        const liq = p.liquidity?.usd || 0;
        if (liq <= 0) continue;
        const impacts = tradeSizes.map(size => ({
          tradeSize: size,
          priceImpactPercent: (size / (2 * liq)) * 100,
        }));
        poolImpacts.push({
          pair: `SCOUT/${p.quoteToken.symbol}`,
          quote: p.quoteToken.symbol,
          liquidity: liq,
          impacts,
        });
      }

      const totalLiq = basePairs.reduce((s, p) => s + (p.liquidity?.usd || 0), 0);
      const aggregateImpacts = tradeSizes.map(size => ({
        tradeSize: size,
        priceImpactPercent: totalLiq > 0 ? (size / (2 * totalLiq)) * 100 : 100,
      }));

      res.json({ poolImpacts, aggregateImpacts, totalLiquidity: totalLiq });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute price impact" });
    }
  });

  // --- Bankr Agent API ---
  app.get("/api/bankr/status", isAuthenticated, async (_req, res) => {
    res.json({ configured: bankr.isConfigured() });
  });

  app.get("/api/bankr/info", isAuthenticated, async (_req, res) => {
    try {
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr API key not configured" });
      const info = await bankr.getUserInfo();
      res.json(info);
    } catch (err: unknown) {
      console.error("Bankr user info error:", err);
      res.status(500).json({ error: "Failed to fetch Bankr user info" });
    }
  });

  app.get("/api/bankr/balances", isAuthenticated, async (req, res) => {
    try {
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr API key not configured" });
      const chain = req.query.chain as string | undefined;
      const balances = await bankr.getBalances(chain);
      res.json(balances);
    } catch (err: unknown) {
      console.error("Bankr balances error:", err);
      res.status(500).json({ error: "Failed to fetch Bankr balances" });
    }
  });

  app.post("/api/bankr/prompt", isAuthenticated, isAdmin, async (req, res) => {
    try {
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr API key not configured" });
      const schema = z.object({ prompt: z.string().min(1).max(1000) });
      const { prompt } = schema.parse(req.body);
      const result = await bankr.submitPrompt(prompt);
      res.json(result);
    } catch (err: unknown) {
      if ((err instanceof Error && err.name === "ZodError")) return res.status(400).json({ error: "Invalid prompt" });
      console.error("Bankr prompt error:", err);
      res.status(500).json({ error: "Failed to submit prompt" });
    }
  });

  app.get("/api/bankr/job/:jobId", isAuthenticated, async (req, res) => {
    try {
      if (!bankr.isConfigured()) return res.status(503).json({ error: "Bankr API key not configured" });
      const jobId = req.params.jobId;
      if (!/^[\w-]+$/.test(jobId)) return res.status(400).json({ error: "Invalid job ID" });
      const status = await bankr.getJobStatus(jobId);
      res.json(status);
    } catch (err: unknown) {
      console.error("Bankr job status error:", err);
      res.status(500).json({ error: "Failed to fetch job status" });
    }
  });

  // --- Bankr Partner API ---
  app.get("/api/bankr/partner-status", isAuthenticated, async (_req, res) => {
    res.json(bankr.getPartnerInfo());
  });

  app.get("/api/bankr/signals-status", isAuthenticated, isAdmin, async (_req, res) => {
    if (!bankrSignals.isConfigured()) return res.status(503).json({ error: "Bankr API not configured" });
    try {
      const status = await bankrSignals.getProviderStatus();
      res.json(status);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to check signals status") });
    }
  });

  app.post("/api/bankr/signals-register", isAuthenticated, isAdmin, async (_req, res) => {
    if (!bankrSignals.isConfigured()) return res.status(503).json({ error: "Bankr API not configured" });
    try {
      const result = await bankrSignals.registerProvider();
      if (!result.success) return res.status(502).json({ error: result.message });
      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to register as signal provider") });
    }
  });

  app.post("/api/bankr/simulate", isAuthenticated, isAdmin, deployLimiter, async (req, res) => {
    try {
      if (!bankr.isPartnerConfigured()) return res.status(503).json({ error: "Bankr Partner API not configured" });
      const schema = z.object({
        tokenName: z.string().min(1).max(100),
        tokenSymbol: z.string().min(1).max(10).optional(),
        description: z.string().max(500).optional(),
        image: z.string().url().optional(),
        tweetUrl: z.string().url().optional(),
        websiteUrl: z.string().url().optional(),
        feeRecipient: z.object({
          type: z.enum(["x", "wallet", "farcaster", "ens"]),
          value: z.string().min(1),
        }),
      });
      const params = schema.parse(req.body);
      const result = await bankr.simulateToken(params);
      res.json(result);
    } catch (err: unknown) {
      if ((err instanceof Error && err.name === "ZodError")) return res.status(400).json({ error: "Invalid deploy parameters" });
      console.error("Bankr simulate error:", err);
      res.status(500).json({ error: "Failed to simulate token deploy" });
    }
  });

  app.post("/api/bankr/deploy", isAuthenticated, isAdmin, deployLimiter, async (req, res) => {
    try {
      if (await isSystemPaused()) return res.status(403).json({ error: "System is paused" });
      if (!bankr.isPartnerConfigured()) return res.status(503).json({ error: "Bankr Partner API not configured" });
      const schema = z.object({
        tokenName: z.string().min(1).max(100),
        tokenSymbol: z.string().min(1).max(10).optional(),
        description: z.string().max(500).optional(),
        image: z.string().url().optional(),
        tweetUrl: z.string().url().optional(),
        websiteUrl: z.string().url().optional(),
        feeRecipient: z.object({
          type: z.enum(["x", "wallet", "farcaster", "ens"]),
          value: z.string().min(1),
        }).refine((r) => {
          if (r.type === "wallet") return /^0x[a-fA-F0-9]{40}$/.test(r.value);
          if (r.type === "x") return /^[a-zA-Z0-9_]{1,15}$/.test(r.value);
          return true;
        }, { message: "Invalid fee recipient value for the specified type" }),
        scoutId: z.number().optional(),
      });
      const { scoutId, ...deployParams } = schema.parse(req.body);
      const result = await bankr.deployToken(deployParams);

      if (result.success && scoutId) {
        try {
          await storage.updateScout(scoutId, {
            tokenAddress: result.tokenAddress,
            type: "launch",
          });
        } catch (e) {
          console.error("Failed to update scout with token address:", e);
        }
      }

      if (result.success) {
        try {
          await storage.createHistoryLog({
            action: "token_deployed",
            reason: `Deployed token "${deployParams.tokenName}" on Base via Bankr Partner API. Token: ${result.tokenAddress || "unknown"}, Pool: ${result.poolId || "unknown"}, TX: ${result.txHash || "unknown"}.`,
          });
        } catch (e) {
          console.error("Failed to log deploy:", e);
        }

        if (result.txHash) {
          bankrSignals.publishLaunchSignal({
            tokenSymbol: deployParams.tokenSymbol || deployParams.tokenName,
            tokenAddress: result.tokenAddress,
            txHash: result.txHash,
            tokenName: deployParams.tokenName,
          });

          botchan.publishLaunchToFeed({
            tokenName: deployParams.tokenName,
            tokenSymbol: deployParams.tokenSymbol || deployParams.tokenName,
            tokenAddress: result.tokenAddress,
            builderHandle: deployParams.feeRecipient.type === "x" ? deployParams.feeRecipient.value : "unknown",
            txHash: result.txHash,
          });
        } else {
          console.warn("[bankr-signals] Deploy succeeded but no txHash returned — skipping signal publish and on-chain feed post");
        }

        const partnerFee = result.feeDistribution?.partner;
        if (partnerFee || result.tokenAddress) {
          const feePercent = partnerFee?.percentage ?? 0;
          storage.createRevenueEvent({
            type: "token_launch_fee",
            amountUsd: 0,
            amountEth: null,
            description: `Token launch partner fee: ${deployParams.tokenName} (${deployParams.tokenSymbol || ""}) — ${feePercent}% of swap fees on Base. Fee accrues as swaps occur.`,
            txHash: result.txHash || null,
            tokenAddress: result.tokenAddress || null,
          }).catch(e => console.error("[revenue] Failed to log token launch revenue:", e));
        }
      }

      res.status(201).json(result);
    } catch (err: unknown) {
      if ((err instanceof Error && err.name === "ZodError")) return res.status(400).json({ error: "Invalid deploy parameters" });
      console.error("Bankr deploy error:", err);
      res.status(500).json({ error: "Failed to deploy token" });
    }
  });

  // --- Scouting Service ---
  app.get("/api/scout/status", isAuthenticated, async (_req, res) => {
    res.json(scout.getScoutStatus());
  });

  app.post("/api/scout/start", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      await scout.startScouting();
      res.json({ message: "Scouting started", ...scout.getScoutStatus() });
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Unknown error") });
    }
  });

  app.post("/api/scout/stop", isAuthenticated, isAdmin, async (_req, res) => {
    await scout.stopScouting();
    res.json({ message: "Scouting stopped", ...scout.getScoutStatus() });
  });

  app.post("/api/scout/evaluate-url", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { url } = req.body;
      if (!url || typeof url !== "string") {
        return res.status(400).json({ error: "A tweet URL is required." });
      }
      const result = await scout.evaluateTweetUrl(url);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Unknown error") });
    }
  });

  app.post("/api/scout/scan", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const result = await scout.triggerManualScan();
      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Unknown error") });
    }
  });

  let intelligenceCache: { data: Record<string, unknown>; ts: number } | null = null;
  const INTELLIGENCE_CACHE_TTL = 5 * 60 * 1000;
  let archetypeDistributionCache: {
    data: { archetypeDistribution: Array<{ name: string; count: number; percent: number; color: string }> };
    ts: number;
  } | null = null;
  const ARCHETYPE_DISTRIBUTION_CACHE_TTL = 5 * 60 * 1000;

  app.get("/api/public/archetype-distribution", async (_req, res) => {
    const now = Date.now();
    if (archetypeDistributionCache && now - archetypeDistributionCache.ts < ARCHETYPE_DISTRIBUTION_CACHE_TTL) {
      return res
        .set("Cache-Control", "public, max-age=60, stale-while-revalidate=300")
        .json(archetypeDistributionCache.data);
    }

    try {
      const rows = await db.select({
        name: buildersTable.archetype,
        count: sql<number>`count(*)::int`,
      }).from(buildersTable).groupBy(buildersTable.archetype);
      const total = rows.reduce((sum, row) => sum + Number(row.count), 0);
      const counts = new Map<string, number>();
      for (const row of rows) {
        const name = row.name ?? "Emerging";
        counts.set(name, (counts.get(name) ?? 0) + Number(row.count));
      }

      const data = {
        archetypeDistribution: Array.from(counts, ([name, count]) => ({
          name,
          count,
          percent: total > 0 ? (count / total) * 100 : 0,
          color: ARCHETYPE_COLORS[name] || "#94a3b8",
        })).sort((a, b) => b.count - a.count),
      };
      archetypeDistributionCache = { data, ts: now };
      return res
        .set("Cache-Control", "public, max-age=60, stale-while-revalidate=300")
        .json(data);
    } catch (error) {
      if (archetypeDistributionCache) {
        return res
          .set("X-Data-Stale", "true")
          .set("Cache-Control", "public, max-age=15, stale-while-revalidate=60")
          .json(archetypeDistributionCache.data);
      }
      console.warn("[archetype-distribution] Database unavailable:", error instanceof Error ? error.message : String(error));
      return res.status(503).set("Retry-After", "5").json({ error: "Archetype summary temporarily unavailable" });
    }
  });

  app.get("/api/public/analytics-intelligence", async (_req, res) => {
    try {
      if (intelligenceCache && Date.now() - intelligenceCache.ts < INTELLIGENCE_CACHE_TTL) {
        return res.json(intelligenceCache.data);
      }

      // Targeted SELECT — only the columns needed for analytics.
      // Avoids loading heavy blobs (traction, settings, selfclawAgents) for all 4k+ builders.
      const [builderRows, allScouts, allWinners] = await Promise.all([
        db.select({
          id: buildersTable.id,
          displayName: buildersTable.displayName,
          score: buildersTable.score,
          bqiScore: buildersTable.bqiScore,
          archetype: buildersTable.archetype,
          twitterHandle: buildersTable.twitterHandle,
          githubHandle: buildersTable.githubHandle,
          humanCheckmark: buildersTable.humanCheckmark,
          tags: buildersTable.tags,
          mainRole: buildersTable.mainRole,
          credentials: buildersTable.credentials,
        }).from(buildersTable),
        storage.getScouts(),
        storage.getWinners(),
      ]);
      const allBuilders = builderRows as any[];

      const winnerHandleSet = new Set(allWinners.map(w => sharedNormalizeHandle(w.author)));
      const scoutHandleSet = new Set(allScouts.map(s => sharedNormalizeHandle(s.author)));
      const tokenPerformanceMap = new Map<string, { volume24h: number; liquidity: number; priceChange24h: number | null }>();
      const winnersWithTokens = allWinners.filter(w => w.tokenAddress);
      const perfResults = await Promise.allSettled(
        winnersWithTokens.map(async (w) => {
          const pairs = await dexscreener.getTokenPairs(w.tokenAddress!);
          const basePair = pairs.find(p => p.chainId === "base") || pairs[0];
          return { handle: sharedNormalizeHandle(w.author), basePair };
        })
      );
      for (const result of perfResults) {
        if (result.status === "fulfilled" && result.value.basePair) {
          const { handle, basePair } = result.value;
          tokenPerformanceMap.set(handle, {
            volume24h: basePair.volume?.h24 || 0,
            liquidity: basePair.liquidity?.usd || 0,
            priceChange24h: basePair.priceChange?.h24 ?? null,
          });
        }
      }

      // Use pre-stored bqiScore/archetype — avoids computeBqiBatch on 4k+ builders (too slow).
      const builderBqiMap = new Map(
        allBuilders.map((b: any) => [
          b.id,
          {
            bqi: b.bqiScore ?? 0,
            archetype: b.archetype ?? "Emerging",
            dimensions: { code: 0, social: 0, onchain: 0, verification: 0, ecosystem: 0 },
          },
        ])
      );

      const archetypeCounts: Record<string, number> = {};
      const archetypeDimSums: Record<string, { code: number; social: number; onchain: number; verification: number; ecosystem: number; count: number }> = {};
      const domainCounts: Record<string, number> = {};
      let bqiSum = 0;
      for (const [bid, v] of builderBqiMap) {
        bqiSum += v.bqi;
        archetypeCounts[v.archetype] = (archetypeCounts[v.archetype] || 0) + 1;
        if (!archetypeDimSums[v.archetype]) {
          archetypeDimSums[v.archetype] = { code: 0, social: 0, onchain: 0, verification: 0, ecosystem: 0, count: 0 };
        }
        const s = archetypeDimSums[v.archetype];
        s.code += v.dimensions.code;
        s.social += v.dimensions.social;
        s.onchain += v.dimensions.onchain;
        s.verification += v.dimensions.verification;
        s.ecosystem += v.dimensions.ecosystem;
        s.count++;
        // Aggregate domain tag distribution from credentials
        const builderForDomain = allBuilders.find(b => b.id === bid);
        const domainTag = (builderForDomain?.credentials as Record<string, unknown> | null)?.githubDomainTag as string | null;
        if (domainTag) {
          domainCounts[domainTag] = (domainCounts[domainTag] || 0) + 1;
        }
      }

      const archetypeDistribution = Object.entries(archetypeCounts).map(([name, count]) => ({
        name,
        count,
        percent: allBuilders.length > 0 ? (count / allBuilders.length) * 100 : 0,
        color: ARCHETYPE_COLORS[name] || "#94a3b8",
      })).sort((a, b) => b.count - a.count);

      const domainDistribution = Object.entries(domainCounts).map(([name, count]) => ({
        name,
        count,
        percent: allBuilders.length > 0 ? (count / allBuilders.length) * 100 : 0,
        color: DOMAIN_COLORS[name] || "#94a3b8",
      })).sort((a, b) => b.count - a.count);

      const archetypeRadar = Object.entries(archetypeDimSums).map(([name, s]) => ({
        archetype: name,
        code: s.count > 0 ? Math.round(s.code / s.count * 100) : 0,
        social: s.count > 0 ? Math.round(s.social / s.count * 100) : 0,
        onchain: s.count > 0 ? Math.round(s.onchain / s.count * 100) : 0,
        verification: s.count > 0 ? Math.round(s.verification / s.count * 100) : 0,
        ecosystem: s.count > 0 ? Math.round(s.ecosystem / s.count * 100) : 0,
        color: ARCHETYPE_COLORS[name] || "#94a3b8",
      }));

      const avgBqi = allBuilders.length > 0 ? Math.round(bqiSum / allBuilders.length) : 0;

      const successHandles = new Set<string>();
      for (const b of allBuilders) {
        const handle = sharedNormalizeHandle(b.twitterHandle);
        if (winnerHandleSet.has(handle)) successHandles.add(handle);
      }

      const credentialSuccessCorrelation: Array<{
        credential: string;
        totalCount: number;
        totalPercent: number;
        successCount: number;
        successPercent: number;
        nonSuccessCount: number;
        nonSuccessPercent: number;
        liftRatio: number | null;
      }> = [];

      for (const credKey of CREDENTIAL_KEYS_FULL) {
        let totalWithCred = 0;
        let successWithCred = 0;
        let nonSuccessWithCred = 0;

        for (const b of allBuilders) {
          const handle = sharedNormalizeHandle(b.twitterHandle);
          const isSuccess = successHandles.has(handle);

          if (sharedHasCredential(b, credKey)) {
            totalWithCred++;
            if (isSuccess) successWithCred++;
            else nonSuccessWithCred++;
          }
        }

        const totalPercent = allBuilders.length > 0 ? (totalWithCred / allBuilders.length) * 100 : 0;
        const successPercent = successHandles.size > 0 ? (successWithCred / successHandles.size) * 100 : 0;
        const nonSuccessCount2 = allBuilders.length - successHandles.size;
        const nonSuccessPercent = nonSuccessCount2 > 0 ? (nonSuccessWithCred / nonSuccessCount2) * 100 : 0;
        const baseRate = allBuilders.length > 0 ? successHandles.size / allBuilders.length : 0;
        const credSuccessRate = totalWithCred > 0 ? successWithCred / totalWithCred : 0;
        const liftRatio = baseRate > 0 ? credSuccessRate / baseRate : null;

        if (totalWithCred > 0) {
          credentialSuccessCorrelation.push({
            credential: credKey,
            totalCount: totalWithCred,
            totalPercent,
            successCount: successWithCred,
            successPercent,
            nonSuccessCount: nonSuccessWithCred,
            nonSuccessPercent,
            liftRatio,
          });
        }
      }
      credentialSuccessCorrelation.sort((a, b) => (b.liftRatio ?? 0) - (a.liftRatio ?? 0));

      const numericCredDefs: Array<{ key: string; label: string; credField: string }> = [
        { key: "github_contributions", label: "GH Contributions", credField: "githubTotalContributions" },
        { key: "github_stars", label: "GH Stars", credField: "githubStars" },
        { key: "github_repos", label: "GH Repos", credField: "githubRepositories" },
        { key: "farcaster_followers", label: "FC Followers", credField: "farcasterFollowers" },
        { key: "contracts_deployed", label: "Contracts Deployed", credField: "onchainMainnetContractsDeployed" },
        { key: "contract_tx", label: "Contract TXs", credField: "onchainTotalContractTx" },
        { key: "base_contracts", label: "Base Contracts", credField: "baseMainnetContractsDeployed" },
        { key: "crypto_commits", label: "Crypto Commits", credField: "githubCryptoRepoCommits" },
      ];

      const median = (arr: number[]): number => {
        if (arr.length === 0) return 0;
        const sorted = [...arr].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      };
      const percentile75 = (arr: number[]): number => {
        if (arr.length === 0) return 0;
        const sorted = [...arr].sort((a, b) => a - b);
        const idx = Math.floor(sorted.length * 0.75);
        return sorted[Math.min(idx, sorted.length - 1)];
      };

      const successBuilders = allBuilders.filter(b => successHandles.has(sharedNormalizeHandle(b.twitterHandle)));
      const nonSuccessBuilders = allBuilders.filter(b => !successHandles.has(sharedNormalizeHandle(b.twitterHandle)));

      const credentialDepth = numericCredDefs.map(def => {
        const successVals = successBuilders.map(b => sharedGetCredNumZero(b, def.credField)).filter(v => v > 0);
        const nonSuccessVals = nonSuccessBuilders.map(b => sharedGetCredNumZero(b, def.credField)).filter(v => v > 0);
        return {
          credential: def.label,
          key: def.key,
          successMedian: median(successVals),
          successP75: percentile75(successVals),
          nonSuccessMedian: median(nonSuccessVals),
          nonSuccessP75: percentile75(nonSuccessVals),
          successCount: successVals.length,
          nonSuccessCount: nonSuccessVals.length,
        };
      });

      const liftMap = computeLiftMap(allBuilders, successHandles, CREDENTIAL_KEYS_FULL);

      // Skip predictive score computation (requires full population arrays — too slow at 4k+ builders).
      // predictiveScore will be 0; avgPredictiveScore will be 0.
      const builderPredictiveMap = new Map<number, number>(allBuilders.map((b: any) => [b.id, 0]));

      const scoreDistribution = allBuilders
        .filter(b => b.score != null)
        .map(b => {
          const handle = sharedNormalizeHandle(b.twitterHandle);
          const hasToken = winnerHandleSet.has(handle);
          const perf = tokenPerformanceMap.get(handle);
          const bqiData = builderBqiMap.get(b.id);
          return {
            id: b.id,
            name: b.displayName,
            score: b.score!,
            hasToken,
            tokenVolume24h: perf?.volume24h ?? null,
            tokenLiquidity: perf?.liquidity ?? null,
            tokenPriceChange24h: perf?.priceChange24h ?? null,
            twitterHandle: b.twitterHandle,
            humanVerified: b.humanCheckmark,
            tags: b.tags || [],
            mainRole: b.mainRole || null,
            builderQualityIndex: bqiData?.bqi ?? 0,
            archetype: bqiData?.archetype ?? "Emerging",
            predictiveScore: builderPredictiveMap.get(b.id) ?? 0,
            codeScore: Math.round((bqiData?.dimensions?.code ?? 0) * 100),
            socialScore: Math.round((bqiData?.dimensions?.social ?? 0) * 100),
            onchainScore: Math.round((bqiData?.dimensions?.onchain ?? 0) * 100),
            twitterLikeVelocity: sharedGetCredNumZero(b, "twitterLikeVelocity"),
            twitterEngagementRate: sharedGetCredNumZero(b, "twitterEngagementRate"),
            github30dContributions: sharedGetCredNumZero(b, "github30dContributions"),
          };
        });

      const SIGNAL_COVERAGE_FIELDS = [
        { field: "githubTotalContributions", label: "GH Contributions" },
        { field: "githubStars", label: "GH Stars" },
        { field: "githubRepositories", label: "GH Repos" },
        { field: "githubCryptoRepoCommits", label: "Crypto Commits" },
        { field: "githubBaseEcoCommits", label: "Base Eco Commits" },
        { field: "github30dContributions", label: "GH 30d Contribs" },
        { field: "github7dContributions", label: "GH 7d Contribs" },
        { field: "farcasterFollowers", label: "Farcaster Followers" },
        { field: "farcasterCasts", label: "Farcaster Casts" },
        { field: "twitterFollowers", label: "Twitter Followers" },
        { field: "twitterLikeVelocity", label: "Twitter Velocity" },
        { field: "onchainMainnetContractsDeployed", label: "Mainnet Contracts" },
        { field: "onchainTotalContractTx", label: "Contract TXs" },
        { field: "baseMainnetContractsDeployed", label: "Base Contracts" },
        { field: "talentBuilderRewardsUsd", label: "Builder Rewards" },
      ];
      const signalCoverage = SIGNAL_COVERAGE_FIELDS.map(sf => {
        const count = allBuilders.filter(b => sharedGetCredNumZero(b, sf.field) > 0).length;
        return {
          field: sf.field,
          label: sf.label,
          count,
          percent: allBuilders.length > 0 ? Math.round((count / allBuilders.length) * 100) : 0,
        };
      }).sort((a, b) => b.percent - a.percent);

      const corrCredDefs: Array<{ label: string; credField: string }> = [
        { label: "GH Contribs", credField: "githubTotalContributions" },
        { label: "GH Stars", credField: "githubStars" },
        { label: "FC Followers", credField: "farcasterFollowers" },
        { label: "Contracts", credField: "onchainMainnetContractsDeployed" },
        { label: "Contract TX", credField: "onchainTotalContractTx" },
        { label: "GH Repos", credField: "githubRepositories" },
        { label: "Crypto Commits", credField: "githubCryptoRepoCommits" },
        { label: "Base Contracts", credField: "baseMainnetContractsDeployed" },
      ];

      const calibration = await getCalibration();
      let correlationMatrix: Array<{ row: string; col: string; value: number }>;
      if (calibration.correlationMatrix.length > 0) {
        correlationMatrix = calibration.correlationMatrix;
      } else {
        const corrVectors: number[][] = corrCredDefs.map(def =>
          allBuilders.map(b => sharedGetCredNumZero(b, def.credField))
        );
        const pearson = (x: number[], y: number[]): number => {
          const n = x.length;
          if (n < 3) return 0;
          let sx = 0, sy = 0, sxy = 0, sx2 = 0, sy2 = 0;
          for (let i = 0; i < n; i++) {
            sx += x[i]; sy += y[i];
            sxy += x[i] * y[i];
            sx2 += x[i] * x[i];
            sy2 += y[i] * y[i];
          }
          const denom = Math.sqrt((n * sx2 - sx * sx) * (n * sy2 - sy * sy));
          if (denom === 0) return 0;
          return (n * sxy - sx * sy) / denom;
        };
        correlationMatrix = [];
        for (let i = 0; i < corrCredDefs.length; i++) {
          for (let j = 0; j < corrCredDefs.length; j++) {
            correlationMatrix.push({
              row: corrCredDefs[i].label,
              col: corrCredDefs[j].label,
              value: i === j ? 1 : Math.round(pearson(corrVectors[i], corrVectors[j]) * 100) / 100,
            });
          }
        }
      }
      const correlationLabels = corrCredDefs.map(d => d.label);

      const hiddenPotential = allBuilders
        .filter(b => {
          const handle = sharedNormalizeHandle(b.twitterHandle);
          return !winnerHandleSet.has(handle) && !scoutHandleSet.has(handle) && (b.score || 0) >= 50;
        })
        .map(b => {
          const creds = b.credentials as Record<string, unknown> | null;
          const numVal = (key: string): number | null => {
            const v = creds ? creds[key] : undefined;
            return typeof v === "number" ? v : null;
          };
          const bqiData = builderBqiMap.get(b.id);
          const predScore = builderPredictiveMap.get(b.id) ?? 0;
          return {
            id: b.id,
            name: b.displayName,
            score: b.score || 0,
            twitterHandle: b.twitterHandle,
            githubHandle: b.githubHandle,
            humanVerified: b.humanCheckmark,
            mainRole: b.mainRole,
            tags: b.tags || [],
            githubContributions: numVal("githubTotalContributions"),
            githubStars: numVal("githubStars"),
            farcasterFollowers: numVal("farcasterFollowers"),
            contractsDeployed: numVal("onchainMainnetContractsDeployed"),
            builderQualityIndex: bqiData?.bqi ?? 0,
            archetype: bqiData?.archetype ?? "Emerging",
            predictiveScore: predScore,
          };
        })
        .sort((a, b) => b.predictiveScore - a.predictiveScore)
        .slice(0, 50);

      const highEngagementBelowThreshold = allScouts
        .filter(s => s.score >= 40 && s.score < 70 && s.status === "Evaluating")
        .map(s => ({
          project: s.project,
          author: s.author,
          score: s.score,
          status: s.status,
        }))
        .slice(0, 30);

      const highCredentialMissing = allBuilders
        .filter(b => {
          const handle = sharedNormalizeHandle(b.twitterHandle);
          return !scoutHandleSet.has(handle) && b.humanCheckmark && (b.score || 0) >= 40;
        })
        .map(b => ({
          name: b.displayName,
          score: b.score || 0,
          twitterHandle: b.twitterHandle,
          humanVerified: b.humanCheckmark,
          mainRole: b.mainRole,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 30);

      const scoutStatusCounts: Record<string, number> = {};
      for (const s of allScouts) {
        scoutStatusCounts[s.status] = (scoutStatusCounts[s.status] || 0) + 1;
      }
      const scoreHistogram = [
        { range: "0-20", min: 0, max: 20, count: 0 },
        { range: "21-40", min: 21, max: 40, count: 0 },
        { range: "41-60", min: 41, max: 60, count: 0 },
        { range: "61-80", min: 61, max: 80, count: 0 },
        { range: "81-100", min: 81, max: 100, count: 0 },
      ];
      for (const s of allScouts) {
        const bucket = scoreHistogram.find(h => s.score >= h.min && s.score <= h.max);
        if (bucket) bucket.count++;
      }

      let predSum = 0;
      for (const [, v] of builderPredictiveMap) predSum += v;
      const avgPredictiveScore = allBuilders.length > 0 ? Math.round(predSum / allBuilders.length) : 0;

      const responseData = {
        totalBuilders: allBuilders.length,
        totalScouts: allScouts.length,
        totalWinners: allWinners.length,
        scoreDistribution,
        credentialSuccessCorrelation,
        hiddenPotential,
        highEngagementBelowThreshold,
        highCredentialMissing,
        scoutStatusCounts,
        scoreHistogram: scoreHistogram.map(h => ({ range: h.range, count: h.count })),
        conversionRate: allScouts.length > 0 ? (allWinners.filter(w => scoutHandleSet.has(sharedNormalizeHandle(w.author))).length / allScouts.length) * 100 : 0,
        avgScore: allScouts.length > 0 ? allScouts.reduce((s, sc) => s + sc.score, 0) / allScouts.length : 0,
        avgBqi,
        archetypeDistribution,
        domainDistribution,
        archetypeRadar,
        credentialDepth,
        correlationMatrix,
        correlationLabels,
        avgPredictiveScore,
        signalCoverage,
      };

      intelligenceCache = { data: responseData, ts: Date.now() };
      res.json(responseData);
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute analytics intelligence" });
    }
  });

  // ── Public calibration weights ────────────────────────────────────────────
  // Returns the latest calibrated BQI/Radar weights so the frontend can always
  // display the true current weights without manual updates after calibration.
  let calibrationWeightsCache: { data: unknown; ts: number } | null = null;
  const CALIB_WEIGHTS_CACHE_TTL = 60 * 60 * 1000; // 1 hour

  const DEFAULT_BQI_WEIGHTS = { code: 0.301, ecosystem: 0.281, social: 0.190, onchain: 0.155, verification: 0.074 };
  const DEFAULT_RADAR_WEIGHTS = { currentStrength: 0.30, trajectoryMomentum: 0.30, earlySignalScore: 0.25, consistencyScore: 0.15 };

  // Normalize a weight map from the DB (stored as 0-100 percentages) to fractions (0-1).
  // Falls back to the provided defaults if the map is missing or all-zero.
  function normalizeWeightMap(raw: unknown, defaults: Record<string, number>): Record<string, number> {
    if (!raw || typeof raw !== "object") return defaults;
    const map = raw as Record<string, number>;
    const sum = Object.values(map).reduce((a, v) => a + (typeof v === "number" ? v : 0), 0);
    if (sum === 0) return defaults;
    // If sum > 2 the values are percentages (0-100), divide by sum to normalise to fractions.
    const divisor = sum > 2 ? sum : 1;
    const result: Record<string, number> = {};
    for (const [k, v] of Object.entries(map)) {
      result[k] = typeof v === "number" ? Math.round((v / divisor) * 1000) / 1000 : 0;
    }
    return result;
  }

  // Parse the maximum absolute BQI correlation from the calibration notes string.
  // Notes format: "... | BQI correlations — code:0.000, social:0.031, onchain:0.000, ... | ..."
  function parseMaxBqiCorrelation(notes: string | null | undefined): number {
    if (!notes) return 0;
    const section = notes.match(/BQI correlations[^|]*/)?.[0] ?? "";
    const vals = [...section.matchAll(/([\w]+):([-\d.]+)/g)]
      .map(m => Math.abs(parseFloat(m[2])))
      .filter(v => !isNaN(v));
    return vals.length > 0 ? Math.max(...vals) : 0;
  }

  // Minimum signal threshold: if the best BQI correlation is below this value the
  // calibration run had no real predictive signal (flat proxy vector) and we should
  // display the designed defaults rather than noise-amplified weights.
  const MIN_CALIBRATION_SIGNAL = 0.05;

  app.get("/api/public/calibration-weights", async (_req, res) => {
    try {
      if (calibrationWeightsCache && Date.now() - calibrationWeightsCache.ts < CALIB_WEIGHTS_CACHE_TTL) {
        return res.json(calibrationWeightsCache.data);
      }
      const latest = await storage.getLatestCalibration();
      const maxCorr = parseMaxBqiCorrelation(latest?.notes);
      const hasSignal = maxCorr >= MIN_CALIBRATION_SIGNAL;
      const data = {
        // Only use calibrated weights when there is real predictive signal.
        // When maxCorr < 0.05 the target proxy was too flat (not enough snapshots)
        // and the normalisation step amplifies noise into spurious weight shifts.
        bqiWeights: hasSignal
          ? normalizeWeightMap(latest?.bqiWeights, DEFAULT_BQI_WEIGHTS)
          : DEFAULT_BQI_WEIGHTS,
        radarWeights: hasSignal
          ? normalizeWeightMap(latest?.radarWeights, DEFAULT_RADAR_WEIGHTS)
          : DEFAULT_RADAR_WEIGHTS,
        runAt: latest?.runAt ?? null,
        populationSize: latest?.populationSize ?? null,
        notes: latest?.notes ?? null,
        isDefault: !latest || !hasSignal,
        signalQuality: maxCorr,  // expose so the UI can show confidence level
      };
      calibrationWeightsCache = { data, ts: Date.now() };
      res.json(data);
    } catch (err) {
      res.json({
        bqiWeights: DEFAULT_BQI_WEIGHTS,
        radarWeights: DEFAULT_RADAR_WEIGHTS,
        runAt: null, populationSize: null, notes: null, isDefault: true, signalQuality: 0,
      });
    }
  });

  let radarCache: { data: TalentRadarAssessment[]; ts: number } | null = null;
  const RADAR_CACHE_TTL = 60 * 60 * 1000; // 1hr — data only changes on daily snapshot

  app.get("/api/talent-radar", async (_req, res) => {
    try {
      if (radarCache && Date.now() - radarCache.ts < RADAR_CACHE_TTL) {
        return res.json({ risingStars: radarCache.data.filter(a => a.highPotential).sort((a, b) => b.radarScore - a.radarScore).slice(0, 25) });
      }

      const [allBuilders, thresholdConfig] = await Promise.all([
        storage.getBuilders({ limit: 9999 }),
        storage.getConfigByKey("talentRadarThreshold"),
      ]);

      const highPotentialThreshold = thresholdConfig ? parseInt(thresholdConfig.value) || 65 : 65;

      // Use pre-computed radar scores to narrow candidates; full assessment only for top 50 + unscored
      const withScores = allBuilders.filter(b => b.computedRadarScore != null);
      const withoutScores = allBuilders.filter(b => b.computedRadarScore == null);
      const topCandidateIds = new Set(
        withScores
          .filter(b => (b.computedRadarScore ?? 0) >= highPotentialThreshold)
          .sort((a, b) => (b.computedRadarScore ?? 0) - (a.computedRadarScore ?? 0))
          .slice(0, 50)
          .map(b => b.id)
      );
      for (const b of withoutScores) topCandidateIds.add(b.id);
      const candidates = allBuilders.filter(b => topCandidateIds.has(b.id));

      const allSnapshots = await storage.getAllBuilderSnapshots();
      const assessments = await computeRadarBatchCalibrated(candidates, allSnapshots, { highPotentialThreshold, universe: allBuilders });
      radarCache = { data: assessments, ts: Date.now() };

      const risingStars = assessments
        .filter(a => a.highPotential)
        .sort((a, b) => b.radarScore - a.radarScore)
        .slice(0, 25);

      res.json({ risingStars });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute talent radar batch" });
    }
  });

  let intelligenceScatterCache: { data: any[]; ts: number } | null = null;
  const SCATTER_CACHE_TTL = 60 * 60 * 1000; // 1 hour — data only changes on daily snapshot

  app.get("/api/public/intelligence-scatter", async (_req, res) => {
    try {
      if (intelligenceScatterCache && Date.now() - intelligenceScatterCache.ts < SCATTER_CACHE_TTL) {
        const data = intelligenceScatterCache.data;
        return res.json({ scatter: data, highPotentialCount: data.filter((d: any) => d.highPotential).length });
      }

      const thresholdConfig = await storage.getConfigByKey("talentRadarThreshold");
      const highPotentialThreshold = thresholdConfig ? parseInt(thresholdConfig.value) || 65 : 65;

      // Lightweight targeted query — only the 4 columns the scatter needs.
      // Avoids loading heavy JSON blobs (traction, credentials, settings) for all 4k+ builders.
      const rows = await db
        .select({
          id: buildersTable.id,
          displayName: buildersTable.displayName,
          bqiScore: buildersTable.bqiScore,
          computedRadarScore: buildersTable.computedRadarScore,
          archetype: buildersTable.archetype,
        })
        .from(buildersTable)
        .where(
          sql`(${buildersTable.bqiScore} > 0 OR ${buildersTable.computedRadarScore} > 0)`
        );

      const scatter = rows.map(b => {
          const bqi = b.bqiScore ?? 0;
          const archetype = b.archetype ?? "Emerging";
          const radarScore = b.computedRadarScore ?? 0;
          return {
            builderId: b.id,
            name: b.displayName,
            bqi,
            radarScore,
            archetype,
            color: ARCHETYPE_COLORS[archetype] || "#94a3b8",
            highPotential: radarScore >= highPotentialThreshold,
            confidence: "pre-computed" as const,
          };
        });

      intelligenceScatterCache = { data: scatter, ts: Date.now() };
      res.json({ scatter, highPotentialCount: scatter.filter(d => d.highPotential).length });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to load intelligence scatter data" });
    }
  });

  let intelligenceModelsCache: { data: Record<string, unknown>; ts: number } | null = null;
  const MODELS_CACHE_TTL = 15 * 60 * 1000;

  app.get("/api/public/intelligence-models", async (_req, res) => {
    try {
      if (intelligenceModelsCache && Date.now() - intelligenceModelsCache.ts < MODELS_CACHE_TTL) {
        return res.json(intelligenceModelsCache.data);
      }

      const thresholdConfig = await storage.getConfigByKey("talentRadarThreshold");
      const highPotentialThreshold = thresholdConfig ? parseInt(thresholdConfig.value) || 65 : 65;

      const [calibrationHistory, coverageRow, divergenceRows, allWinners, snapshotStats] = await Promise.all([
        storage.getCalibrationHistory(10),
        db.execute(sql`
          SELECT
            COUNT(*)::int AS total,
            COUNT(CASE WHEN credentials->>'builderScore' IS NOT NULL THEN 1 END)::int AS has_tp_score,
            COUNT(CASE WHEN credentials->>'githubTotalContributions' IS NOT NULL THEN 1 END)::int AS has_github,
            COUNT(CASE WHEN credentials->>'farcasterFollowers' IS NOT NULL THEN 1 END)::int AS has_farcaster,
            COUNT(CASE WHEN traction IS NOT NULL THEN 1 END)::int AS has_traction,
            COUNT(CASE WHEN computed_radar_score IS NOT NULL THEN 1 END)::int AS has_radar_score,
            COUNT(CASE WHEN credentials->>'onchainMainnetContractsDeployed' IS NOT NULL
                       OR credentials->>'onchainTotalContractTx' IS NOT NULL THEN 1 END)::int AS has_onchain_contracts
          FROM builders
        `),
        db.execute(sql`
          SELECT b.id, b.display_name AS name, b.twitter_handle, b.bqi_score,
                 b.computed_radar_score, b.archetype,
                 COALESCE(bms.normalized_score, 0) AS normalized_score
          FROM builders b
          LEFT JOIN builder_market_stats bms ON bms.builder_id = b.id
          WHERE b.bqi_score IS NOT NULL
          ORDER BY b.bqi_score DESC
          LIMIT 1000
        `),
        storage.getWinners(),
        storage.getBuilderSnapshotStats(),
      ]);

      const coverageArr: any[] = Array.isArray(coverageRow) ? coverageRow : ((coverageRow as any).rows ?? []);
      const row = coverageArr[0] as any;
      const total = Number(row?.total) || 0;
      const pct = (n: number) => total > 0 ? Math.round((n / total) * 100) : 0;
      const hasTpScore = Number(row?.has_tp_score) || 0;
      const hasGithub = Number(row?.has_github) || 0;
      const hasFarcaster = Number(row?.has_farcaster) || 0;
      const hasTraction = Number(row?.has_traction) || 0;
      const hasRadarScore = Number(row?.has_radar_score) || 0;
      const hasOnchainContracts = Number(row?.has_onchain_contracts) || 0;
      const hasRadarSnapshots = Number(snapshotStats.buildersTracked) || 0;

      const dataCoverage = {
        total,
        signals: [
          { key: "tp_score", label: "TP Score", count: hasTpScore, pct: pct(hasTpScore) },
          { key: "github", label: "GitHub", count: hasGithub, pct: pct(hasGithub) },
          { key: "farcaster", label: "Farcaster", count: hasFarcaster, pct: pct(hasFarcaster) },
          { key: "onchain", label: "Onchain Contracts", count: hasOnchainContracts, pct: pct(hasOnchainContracts) },
          { key: "traction", label: "Traction Data", count: hasTraction, pct: pct(hasTraction) },
          { key: "radar_score", label: "Radar Score", count: hasRadarScore, pct: pct(hasRadarScore) },
          { key: "radar_snapshots", label: "Radar Snapshots", count: hasRadarSnapshots, pct: pct(hasRadarSnapshots) },
        ],
        lastUpdatedAt: new Date().toISOString(),
      };

      const divergenceArr: any[] = Array.isArray(divergenceRows) ? divergenceRows : ((divergenceRows as any).rows ?? []);
      const divergence = divergenceArr.map(r => ({
        id: r.id,
        name: r.name,
        twitterHandle: r.twitter_handle,
        bis: Math.round(Number(r.bqi_score)),
        radarScore: Math.round(Number(r.computed_radar_score)) || 0,
        conviction: Math.round(Number(r.normalized_score)),
        archetype: r.archetype || "Emerging",
      }));

      // Prediction Recall: time-normalized rolling recall with confidence scoring.
      // Among builders flagged high-potential at each calibration run, what % improved
      // their BQI score by ≥5 pts in the observation window so far (up to 90 days)?
      // Confidence = f(timeElapsed, dataCoverage) — reported continuously, not binary.
      const RECALL_WINDOW_DAYS = 90;
      const recallCycles: Array<{
        runAt: string;
        cohortSize: number;
        withFollowup: number;
        improved: number;
        recallPct: number | null;
        daysElapsed: number;
        timeElapsedPct: number;  // 0-100: how far through the 90-day window
        coverageScore: number;   // 0-100: % of cohort with follow-up data
        confidencePct: number;   // 0-100: composite of time × coverage
        isComplete: boolean;     // true once full 90-day window has elapsed
      }> = [];

      for (const run of [...calibrationHistory].slice(0, 4)) {
        const runAt = run.runAt;
        const now = new Date();
        const windowEndAt = new Date(runAt.getTime() + RECALL_WINDOW_DAYS * 86400000);
        const observationEndAt = now < windowEndAt ? now : windowEndAt;
        const daysElapsed = Math.round((now.getTime() - runAt.getTime()) / 86400000);
        const timeElapsedPct = Math.min(100, Math.round((daysElapsed / RECALL_WINDOW_DAYS) * 100));
        const isComplete = now >= windowEndAt;

        // Cohort: builders with current radar score >= threshold AND a baseline
        // snapshot within ±7 days of the calibration run date.
        // Follow-up: their BEST snapshot between calibration date and observationEnd —
        // time-normalized so partial windows still produce a meaningful recall.
        const recallRows = await db.execute(sql`
          WITH cohort AS (
            SELECT DISTINCT ON (bs.builder_id)
              bs.builder_id,
              bs.bqi_score AS base_score
            FROM builder_snapshots bs
            JOIN builders b ON b.id = bs.builder_id
            WHERE bs.snapshot_at BETWEEN ${new Date(runAt.getTime() - 7 * 86400000)} AND ${new Date(runAt.getTime() + 7 * 86400000)}
              AND b.computed_radar_score >= ${highPotentialThreshold}
              AND bs.bqi_score IS NOT NULL
            ORDER BY bs.builder_id, ABS(EXTRACT(EPOCH FROM (bs.snapshot_at - ${runAt})))
          ),
          followup AS (
            SELECT DISTINCT ON (bs.builder_id)
              bs.builder_id,
              bs.bqi_score AS followup_score
            FROM builder_snapshots bs
            JOIN cohort c ON c.builder_id = bs.builder_id
            WHERE bs.snapshot_at > ${runAt}
              AND bs.snapshot_at <= ${observationEndAt}
              AND bs.bqi_score IS NOT NULL
            ORDER BY bs.builder_id, bs.snapshot_at DESC
          )
          SELECT
            COUNT(DISTINCT c.builder_id)::int AS cohort_size,
            COUNT(DISTINCT f.builder_id)::int AS with_followup,
            COUNT(DISTINCT CASE WHEN f.followup_score >= c.base_score + 5 THEN c.builder_id END)::int AS improved
          FROM cohort c
          LEFT JOIN followup f ON f.builder_id = c.builder_id
        `);

        const rr: any[] = Array.isArray(recallRows) ? recallRows : ((recallRows as any).rows ?? []);
        const rRow = rr[0] as any;
        const cohortSize = Number(rRow?.cohort_size) || 0;
        const withFollowup = Number(rRow?.with_followup) || 0;
        const improved = Number(rRow?.improved) || 0;
        const recallPct = withFollowup > 0 ? Math.round((improved / withFollowup) * 100) : null;

        // Confidence: composite of time-in-window and data coverage.
        // Both must be high for confidence to be high.
        const coverageScore = cohortSize > 0 ? Math.round((withFollowup / cohortSize) * 100) : 0;
        const confidencePct = Math.round((timeElapsedPct / 100) * (coverageScore / 100) * 100);

        recallCycles.push({
          runAt: runAt.toISOString(),
          cohortSize,
          withFollowup,
          improved,
          recallPct,
          daysElapsed,
          timeElapsedPct,
          coverageScore,
          confidencePct,
          isComplete,
        });
      }

      // Latest cycle with any followup data for the headline stat
      const latestWithData = recallCycles.find(c => c.recallPct !== null);
      const hasEnoughData = recallCycles.some(c => c.recallPct !== null);

      const predictionRecall = {
        hasEnoughData,
        threshold: highPotentialThreshold,
        cycles: recallCycles,
        currentRecallPct: latestWithData?.recallPct ?? null,
        currentCohortSize: latestWithData?.cohortSize ?? 0,
        currentImproved: latestWithData?.improved ?? 0,
        sparkline: recallCycles.map(c => c.recallPct), // null = 90-day window not yet elapsed
        lastUpdatedAt: new Date().toISOString(),
      };

      const data: Record<string, unknown> = {
        calibrationHistory: calibrationHistory.map(c => ({
          runAt: c.runAt.toISOString(),
          populationSize: c.populationSize,
          bqiWeights: c.bqiWeights,
          radarWeights: c.radarWeights,
          correlationMatrix: c.correlationMatrix,
          notes: c.notes,
        })),
        calibrationLastUpdatedAt: calibrationHistory.length > 0 ? calibrationHistory[0].runAt.toISOString() : null,
        dataCoverage,
        divergence,
        predictionRecall,
        generatedAt: new Date().toISOString(),
      };

      intelligenceModelsCache = { data, ts: Date.now() };
      res.json(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed";
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/talent-radar/recalculate", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const allBuilders = await storage.getBuilders({ limit: 9999 });

      let snapshotsCreated = 0;
      for (const builder of allBuilders) {
        const captured = await captureBuilderSnapshot(builder, allBuilders);
        if (captured) snapshotsCreated++;
      }

      const [allSnapshots, thresholdConfig] = await Promise.all([
        storage.getAllBuilderSnapshots(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)),
        storage.getConfigByKey("talentRadarThreshold"),
      ]);

      const highPotentialThreshold = thresholdConfig ? parseInt(thresholdConfig.value) || 65 : 65;
      const assessments = await computeRadarBatchCalibrated(allBuilders, allSnapshots, { highPotentialThreshold });
      radarCache = { data: assessments, ts: Date.now() };
      intelligenceCache = null;

      const risingStars = assessments
        .filter(a => a.highPotential)
        .sort((a, b) => b.radarScore - a.radarScore);

      res.json({
        message: "Talent Radar recalculated",
        snapshotsCreated,
        totalAssessments: assessments.length,
        risingStarsCount: risingStars.length,
        risingStars: risingStars.slice(0, 25),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to recalculate talent radar" });
    }
  });

  app.get("/api/talent-radar/:builderId", async (req, res) => {
    try {
      const builderId = parseInt(req.params.builderId);
      if (isNaN(builderId)) return res.status(400).json({ error: "Invalid builder ID" });

      const builder = await storage.getBuilderById(builderId);
      if (!builder) return res.status(404).json({ error: "Builder not found" });

      const thresholdConfig = await storage.getConfigByKey("talentRadarThreshold");
      const highPotentialThreshold = thresholdConfig ? parseInt(thresholdConfig.value) || 65 : 65;

      // Use stored radar score if available — avoids loading 4k+ builder universe
      if (builder.computedRadarScore != null) {
        return res.json({
          builderId: builder.id,
          builderName: builder.displayName,
          twitterHandle: builder.twitterHandle ?? null,
          radarScore: builder.computedRadarScore,
          confidence: "high" as const,
          confidencePercent: 90,
          highPotential: builder.computedRadarScore >= highPotentialThreshold,
          topFactors: [],
          components: { currentStrength: 0, trajectoryMomentum: 0, earlySignalScore: 0, consistencyScore: 0 },
          daysSinceFirstSeen: 0,
          snapshotCount: 0,
        });
      }

      const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const [snapshots, allBuilders] = await Promise.all([
        storage.getBuilderSnapshots(builderId, since),
        storage.getBuilders({ limit: 9999 }),
      ]);
      const assessment = await computeRadarCalibrated(builder, snapshots, allBuilders, { highPotentialThreshold });
      res.json(assessment);
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to compute talent radar" });
    }
  });

  // --- Conviction Market ---
  app.get("/api/market/balance", async (req, res) => {
    try {
      let userId = req.session.userId;
      if (!userId && req.query.address) {
        const addr = (req.query.address as string).toLowerCase();
        const [user] = await db.select().from(users).where(sql`lower(${users.walletAddress}) = ${addr}`);
        if (user) userId = user.id;
      }
      if (!userId) return res.status(401).json({ message: "Connect wallet or sign in" });
      const balance = await talentMarket.getOrCreateBalance(userId);
      const vesting = await talentMarket.getCampaignVesting(userId);
      res.json({ ...balance, vesting });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get balance") });
    }
  });

  app.post("/api/market/claim", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const balance = await talentMarket.claimInitialBalance(userId);
      res.json(balance);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Failed to claim balance") });
    }
  });

  app.get("/api/campaign/config", async (_req, res) => {
    try {
      const config = await talentMarket.getCampaignConfig();
      res.json(config);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get campaign config") });
    }
  });

  app.get("/api/campaign/eligibility", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      if (!user) return res.status(404).json({ error: "User not found" });
      const result = await talentMarket.checkCampaignEligibility(userId, user.walletAddress);
      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to check eligibility") });
    }
  });

  app.post("/api/campaign/claim", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      if (!user) return res.status(404).json({ error: "User not found" });
      if (!user.walletAddress) return res.status(400).json({ error: "Connect a wallet first" });
      const claim = await talentMarket.claimCampaignScout(userId, user.walletAddress);
      res.json(claim);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Failed to claim campaign SCOUT") });
    }
  });

  app.get("/api/campaign/admin/claimants", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const claimants = await talentMarket.getCampaignClaimants();
      res.json(claimants);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get claimants") });
    }
  });

  app.post("/api/market/admin/seed-pool", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { builderId, amount } = req.body;
      const numBuilderId = Number(builderId);
      const numAmount = Number(amount);
      if (!Number.isFinite(numBuilderId) || !Number.isFinite(numAmount)) return res.status(400).json({ error: "builderId and amount must be valid numbers" });
      if (numAmount < 1) return res.status(400).json({ error: "Minimum seed amount is 1 SCOUT" });
      const adminUserId = req.session.userId!;
      const result = await talentMarket.adminSeedBuilderPool(numBuilderId, numAmount, adminUserId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Failed to seed pool") });
    }
  });

  app.post("/api/market/admin/refresh-scores", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const count = await talentMarket.refreshAllNormalizedScores();
      res.json({ message: `Recalculated scores for ${count} active builders`, count });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to refresh scores") });
    }
  });

  app.post("/api/market/admin/reseed-all", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const totalScout = Number(req.body.totalScout) || 500_000;
      if (totalScout <= 0 || !Number.isFinite(totalScout)) {
        return res.status(400).json({ error: "totalScout must be a positive number" });
      }
      const result = await talentMarket.adminReseedAll(totalScout);
      res.json({ message: "Market reseeded successfully", ...result });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to reseed market") });
    }
  });

  app.post("/api/market/admin/adjust-balance", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { userId, amount, reason } = req.body;
      if (!userId || amount == null) return res.status(400).json({ error: "userId and amount required" });
      const balance = await talentMarket.adminAdjustBalance(userId, Number(amount), reason || "Admin adjustment");
      res.json(balance);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Failed to adjust balance") });
    }
  });

  const lockSchema = z.object({
    builderId: z.number().int().positive(),
    amount: z.number().positive(),
  });

  app.post("/api/market/lock", isAuthenticated, async (req, res) => {
    try {
      const parsed = lockSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
      const userId = req.session.userId!;
      console.log(`[lock-route] userId=${userId}, builderId=${parsed.data.builderId}, amount=${parsed.data.amount}`);
      const result = await talentMarket.lockScout(userId, parsed.data.builderId, parsed.data.amount);
      res.json(result);
      import("./services/builder-notifications").then(async m => {
        await m.sendLockAlert(parsed.data.builderId, parsed.data.amount).catch(() => {});
        const feeAmount = Math.round(parsed.data.amount * 0.01 * 100) / 100;
        await m.sendFeeAlert(parsed.data.builderId, feeAmount).catch(() => {});
        if (result?.totalScoutLocked > 0 && result?.prevTotalScoutLocked === 0) {
          await m.sendMilestoneAlert(parsed.data.builderId, "First SCOUT conviction received!").catch(() => {});
        }
      }).catch(() => {});
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Failed to lock SCOUT") });
    }
  });

  const unlockSchema = z.object({
    builderId: z.number().int().positive(),
    shares: z.number().positive(),
  });

  app.post("/api/market/unlock", isAuthenticated, async (req, res) => {
    try {
      const parsed = unlockSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
      const userId = req.session.userId!;
      const result = await talentMarket.unlockScout(userId, parsed.data.builderId, parsed.data.shares);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Failed to unlock SCOUT") });
    }
  });

  app.get("/api/market/positions", async (req, res) => {
    try {
      let userId = req.session.userId;
      if (!userId && req.query.address) {
        const addr = (req.query.address as string).toLowerCase();
        const [user] = await db.select().from(users).where(sql`lower(${users.walletAddress}) = ${addr}`);
        if (user) userId = user.id;
      }
      if (!userId) return res.status(401).json({ message: "Connect wallet or sign in" });
      const positions = await talentMarket.getUserPositions(userId);
      res.json(positions);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get positions") });
    }
  });

  app.get("/api/market/builder/:id", async (req, res) => {
    try {
      const builderId = parseInt(req.params.id);
      if (isNaN(builderId)) return res.status(400).json({ error: "Invalid builder ID" });
      const data = await talentMarket.getBuilderMarketData(builderId);
      if (!data) return res.status(404).json({ error: "Builder not found" });
      res.json(data);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get builder market data") });
    }
  });

  app.get("/api/market/leaderboard", async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const offset = parseInt(req.query.offset as string) || 0;
      const leaderboard = await talentMarket.getMarketLeaderboard(limit, offset);
      res.json(leaderboard);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get leaderboard") });
    }
  });

  app.get("/api/market/top-scouts", async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
      const topScouts = await talentMarket.getTopScouts(limit);
      res.json(topScouts);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get top scouts") });
    }
  });

  type MarketOverviewPayload = Awaited<ReturnType<typeof talentMarket.getMarketOverview>>;
  const MARKET_OVERVIEW_CACHE_TTL = 60_000;
  const MARKET_OVERVIEW_STALE_TTL = 15 * 60_000;
  let marketOverviewCache: { data: MarketOverviewPayload; ts: number } | null = null;
  let marketOverviewRefresh: Promise<void> | null = null;
  let marketOverviewRetryAt = 0;

  function refreshMarketOverviewCache(): Promise<void> {
    if (marketOverviewRefresh) return marketOverviewRefresh;
    if (Date.now() < marketOverviewRetryAt) {
      return Promise.reject(new Error("Market overview refresh is in backoff"));
    }

    marketOverviewRefresh = talentMarket.getMarketOverview()
      .then((data) => {
        marketOverviewCache = { data, ts: Date.now() };
        marketOverviewRetryAt = 0;
      })
      .catch((error) => {
        marketOverviewRetryAt = Date.now() + 15_000;
        throw error;
      })
      .finally(() => {
        marketOverviewRefresh = null;
      });
    return marketOverviewRefresh;
  }

  app.get("/api/market/overview", async (_req, res) => {
    const now = Date.now();
    const cacheAge = marketOverviewCache ? now - marketOverviewCache.ts : Infinity;
    const cacheHeaders = (stale: boolean) => res
      .set("Cache-Control", "public, max-age=15, stale-while-revalidate=60")
      .set("X-Data-Stale", stale ? "true" : "false");

    if (marketOverviewCache && cacheAge < MARKET_OVERVIEW_CACHE_TTL) {
      return cacheHeaders(false).json(marketOverviewCache.data);
    }

    if (marketOverviewCache && cacheAge < MARKET_OVERVIEW_STALE_TTL) {
      if (now >= marketOverviewRetryAt && !marketOverviewRefresh) {
        void refreshMarketOverviewCache().catch((error) => {
          console.warn("[market-overview] Background refresh failed:", error instanceof Error ? error.message : String(error));
        });
      }
      return cacheHeaders(true).json(marketOverviewCache.data);
    }

    try {
      await refreshMarketOverviewCache();
      if (!marketOverviewCache) throw new Error("Market overview cache was not populated");
      return cacheHeaders(false).json(marketOverviewCache.data);
    } catch (error) {
      if (marketOverviewCache) {
        return cacheHeaders(true).json(marketOverviewCache.data);
      }
      console.warn("[market-overview] Database unavailable:", error instanceof Error ? error.message : String(error));
      return res.status(503).set("Retry-After", "5").json({ error: "Market overview temporarily unavailable" });
    }
  });

  app.get("/api/market/builder-earnings", async (_req, res) => {
    try {
      const earnings = await talentMarket.getBuilderFeeEarnings();
      res.json(earnings);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to get builder earnings";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/market/discover", async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 30, 100);
      const results = await talentMarket.getDiscoverBuilders(limit);
      res.json(results);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get discover builders") });
    }
  });

  app.get("/api/market/ecosystem-snapshots", async (req, res) => {
    try {
      const days = parseInt(req.query.days as string) || 30;
      const snapshots = await talentMarket.getEcosystemSnapshots(days);
      res.json(snapshots);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get ecosystem snapshots") });
    }
  });

  app.get("/api/market/history/:builderId", async (req, res) => {
    try {
      const builderId = parseInt(req.params.builderId);
      if (isNaN(builderId)) return res.status(400).json({ error: "Invalid builder ID" });
      const days = parseInt(req.query.days as string) || 30;
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const history = await talentMarket.getScoreHistory(builderId, since);
      res.json(history);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get score history") });
    
    }
  });

  app.get("/api/market/config", async (_req, res) => {
    res.json({
      poolWallet: talentMarket.getPoolWalletAddress(),
      scoutToken: talentMarket.getScoutTokenAddress(),
      chainId: 8453,
    });
  });

  app.post("/api/market/deposit", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { txHash, walletAddress } = req.body;
      if (!txHash || typeof txHash !== "string") return res.status(400).json({ error: "txHash is required" });
      if (!walletAddress || typeof walletAddress !== "string") return res.status(400).json({ error: "walletAddress is required" });
      if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) return res.status(400).json({ error: "Invalid transaction hash format" });
      if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) return res.status(400).json({ error: "Invalid wallet address format" });
      const result = await talentMarket.depositScout(userId, txHash, walletAddress);
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Deposit failed";
      const status = message.includes("already") ? 409 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/market/withdraw", isAuthenticated, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { amount, walletAddress } = req.body;
      const numAmount = Number(amount);
      if (!Number.isFinite(numAmount) || numAmount <= 0) return res.status(400).json({ error: "Amount must be a positive number" });
      if (!walletAddress || typeof walletAddress !== "string") return res.status(400).json({ error: "walletAddress is required" });
      if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) return res.status(400).json({ error: "Invalid wallet address format" });
      const result = await talentMarket.requestWithdrawal(userId, numAmount, walletAddress);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Withdrawal failed") });
    }
  });

  app.get("/api/market/transactions", async (req, res) => {
    try {
      let userId = req.session.userId;
      if (!userId && req.query.address) {
        const addr = (req.query.address as string).toLowerCase();
        const [user] = await db.select().from(users).where(sql`lower(${users.walletAddress}) = ${addr}`);
        if (user) userId = user.id;
      }
      if (!userId) return res.status(401).json({ message: "Connect wallet or sign in" });
      const transactions = await talentMarket.getUserTransactions(userId);
      res.json(transactions);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get transactions") });
    }
  });

  app.get("/api/market/builder-transactions/:builderId", async (req, res) => {
    try {
      const builderId = parseInt(req.params.builderId);
      if (isNaN(builderId)) return res.status(400).json({ error: "Invalid builder ID" });
      const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
      const result = await storage.getBuilderTransactions(builderId, limit);
      res.json(result);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get builder transactions") });
    }
  });

  app.get("/api/market/admin/pending-withdrawals", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const withdrawals = await talentMarket.getPendingWithdrawals();
      res.json(withdrawals);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get pending withdrawals") });
    }
  });

  app.post("/api/market/admin/process-withdrawal", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { transactionId } = req.body;
      const numId = Number(transactionId);
      if (!Number.isFinite(numId)) return res.status(400).json({ error: "transactionId is required" });
      const adminUserId = req.session.userId!;
      const result = await talentMarket.adminProcessWithdrawal(numId, adminUserId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Failed to process withdrawal") });
    }
  });

  app.post("/api/market/admin/retry-withdrawal", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { transactionId } = req.body;
      const numId = Number(transactionId);
      if (!Number.isFinite(numId)) return res.status(400).json({ error: "transactionId is required" });
      const adminUserId = req.session.userId!;
      const result = await retryFailedWithdrawal(numId, adminUserId);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: (err instanceof Error ? err.message : "Failed to retry withdrawal") });
    }
  });

  app.get("/api/market/admin/failed-withdrawals", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const rows = await storage.getFailedWithdrawals(50);
      res.json(rows);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to load failed withdrawals") });
    }
  });

  app.get(["/api/public/builders/:id/profile", "/api/builders/:id/profile"], async (req, res) => {
    try {
      const builderId = parseInt(req.params.id);
      if (isNaN(builderId)) return res.status(400).json({ error: "Invalid builder ID" });

      const builder = await storage.getBuilderById(builderId);
      if (!builder) return res.status(404).json({ error: "Builder not found" });

      let isRequestAdmin = false;
      if (req.session.userId) {
        try {
          const [reqUser] = await db.select().from(users).where(eq(users.id, req.session.userId));
          isRequestAdmin = reqUser?.isAdmin === true;
        } catch { /* not admin */ }
      }

      const handle = builder.twitterHandle?.replace(/^@/, "").toLowerCase() || "";

      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const [tokens, snapshots, marketData, allScouts, allWinners] = await Promise.all([
        storage.getBuilderLinkedTokens(builderId),
        storage.getBuilderSnapshots(builderId),
        talentMarket.getBuilderMarketData(builderId),
        storage.getScouts(),
        storage.getWinners(),
      ]);

      const recentActivity: Array<{ type: string; description: string; date: string }> = [];

      if (handle) {
        const builderScouts = allScouts
          .filter((s) => s.author.replace(/^@/, "").toLowerCase() === handle)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 5);
        for (const s of builderScouts) {
          recentActivity.push({
            type: "scouted",
            description: `Project "${s.project}" scouted (score: ${s.score}, status: ${s.status})`,
            date: new Date(s.createdAt).toISOString(),
          });
        }

        const builderWinners = allWinners
          .filter((w) => w.author.replace(/^@/, "").toLowerCase() === handle)
          .sort((a, b) => new Date(b.graduatedAt || b.createdAt).getTime() - new Date(a.graduatedAt || a.createdAt).getTime())
          .slice(0, 5);
        for (const w of builderWinners) {
          recentActivity.push({
            type: "token_launched",
            description: `Token $${w.ticker || w.name} launched${w.tokenAddress ? ` (${w.tokenAddress.slice(0, 10)}...)` : ""}`,
            date: new Date(w.graduatedAt || w.createdAt).toISOString(),
          });
        }
      }

      const recentSnapshots = snapshots.slice(-5);
      for (const snap of recentSnapshots) {
        recentActivity.push({
          type: "snapshot",
          description: `Profile snapshot captured${snap.score != null ? ` (score: ${snap.score})` : ""}${snap.bqiScore != null ? `, BQI: ${snap.bqiScore}` : ""}`,
          date: new Date(snap.snapshotAt).toISOString(),
        });
      }

      recentActivity.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      const tokenMarketData: Array<{
        tokenAddress: string;
        tokenSymbol: string | null;
        name: string | null;
        source: string;
        priceUsd: string | null;
        volume24h: number | null;
        liquidity: number | null;
        priceChange24h: number | null;
        marketCap: number | null;
      }> = [];

      const tokenFetches = await Promise.allSettled(
        tokens.map(async (t) => {
          const pairs = await dexscreener.getTokenPairs(t.tokenAddress);
          const basePair = pairs.find((p: { chainId: string }) => p.chainId === "base") || pairs[0];
          return { ...t, pair: basePair || null };
        })
      );

      for (const result of tokenFetches) {
        if (result.status === "fulfilled") {
          const { pair, ...token } = result.value;
          tokenMarketData.push({
            tokenAddress: token.tokenAddress,
            tokenSymbol: token.tokenSymbol,
            name: token.name,
            source: token.source,
            priceUsd: pair?.priceUsd ?? null,
            volume24h: pair?.volume?.h24 ?? null,
            liquidity: pair?.liquidity?.usd ?? null,
            priceChange24h: pair?.priceChange?.h24 ?? null,
            marketCap: pair?.marketCap ?? null,
          });
        }
      }

      const tokenSnapshotMap: Record<string, Array<{
        snapshotAt: string;
        priceUsd: string | null;
        marketCap: number | null;
        volume24h: number | null;
        liquidity: number | null;
        priceChange24h: number | null;
      }>> = {};

      const snapshotFetches = await Promise.allSettled(
        tokens.map(async (t) => {
          const snaps = await storage.getTokenSnapshots(t.tokenAddress, sevenDaysAgo);
          return { tokenAddress: t.tokenAddress.toLowerCase(), snaps };
        })
      );

      for (const result of snapshotFetches) {
        if (result.status === "fulfilled") {
          tokenSnapshotMap[result.value.tokenAddress] = result.value.snaps.map((s) => ({
            snapshotAt: s.snapshotAt.toISOString(),
            priceUsd: s.priceUsd,
            marketCap: s.marketCap,
            volume24h: s.volume24h,
            liquidity: s.liquidity,
            priceChange24h: s.priceChange24h,
          }));
        }
      }

      let radarAssessment: TalentRadarAssessment | null = null;
      let bqiDimensions: { code: number; social: number; onchain: number; verification: number; ecosystem: number } | null = null;
      try {
        const thresholdConfig = await storage.getConfigByKey("talentRadarThreshold");
        const highPotentialThreshold = thresholdConfig ? parseInt(thresholdConfig.value) || 65 : 65;

        // Use stored pre-computed scores — avoids loading 4k+ builder universe on every profile view.
        if (builder.computedRadarScore != null) {
          radarAssessment = {
            builderId: builder.id,
            builderName: builder.displayName,
            twitterHandle: builder.twitterHandle ?? null,
            radarScore: builder.computedRadarScore,
            confidence: "high" as const,
            confidencePercent: 90,
            highPotential: builder.computedRadarScore >= highPotentialThreshold,
            topFactors: [],
            components: { currentStrength: 0, trajectoryMomentum: 0, earlySignalScore: 0, consistencyScore: 0 },
            daysSinceFirstSeen: 0,
            snapshotCount: 0,
          };
        } else {
          const recentSnapshots = snapshots.filter(
            (s) => s.snapshotAt.getTime() > Date.now() - 90 * 24 * 60 * 60 * 1000
          );
          const allBuilders = await storage.getBuilders({ limit: 9999 });
          radarAssessment = await computeRadarCalibrated(builder, recentSnapshots, allBuilders, { highPotentialThreshold });
        }

        if (builder.bqiScore != null) {
          // Use stored BQI score; dimensions not stored separately so return zeroes.
          bqiDimensions = { code: 0, social: 0, onchain: 0, verification: 0, ecosystem: 0 };
        } else {
          const allBuilders = await storage.getBuilders({ limit: 9999 });
          const pop = buildPopulationArrays(allBuilders);
          const bqiResult = await computeBqiCalibrated(builder, pop, allBuilders);
          bqiDimensions = {
            code: Math.round(bqiResult.dimensions.code * 100),
            social: Math.round(bqiResult.dimensions.social * 100),
            onchain: Math.round(bqiResult.dimensions.onchain * 100),
            verification: Math.round(bqiResult.dimensions.verification * 100),
            ecosystem: Math.round(bqiResult.dimensions.ecosystem * 100),
          };
        }
      } catch {
        radarAssessment = null;
      }

      const storedAgents = builder.selfclawAgents as { agentCount: number; agents: Array<{ agentName: string; verified: boolean; poc: { totalScore: number; grade: string } | null }> } | null;

      res.json({
        builder: {
          id: builder.id,
          displayName: builder.displayName,
          name: builder.name,
          bio: builder.bio,
          imageUrl: builder.imageUrl,
          humanCheckmark: builder.humanCheckmark,
          walletVerified: builder.walletVerified,
          builderCode: builder.builderCode,
          tags: builder.tags,
          mainRole: builder.mainRole,
          rankPosition: builder.rankPosition,
          score: builder.score,
          twitterHandle: builder.twitterHandle,
          githubHandle: builder.githubHandle,
          traction: isRequestAdmin ? builder.traction : null,
          credentials: isRequestAdmin ? builder.credentials : null,
          discoveredAt: builder.discoveredAt,
          updatedAt: builder.updatedAt,
          domainTag: ((builder.credentials as Record<string, unknown> | null)?.githubDomainTag as string | null) ?? null,
        },
        tokens: tokenMarketData,
        tokenSnapshots: tokenSnapshotMap,
        marketStats: marketData?.stats ?? null,
        snapshots: snapshots.slice(-30).map((s) => ({
          snapshotAt: s.snapshotAt,
          score: s.score,
          bqiScore: s.bqiScore,
          archetype: s.archetype,
          githubContributions: s.githubContributions,
          githubStars: s.githubStars,
          onchainContractTx: s.onchainContractTx,
          farcasterFollowers: s.farcasterFollowers,
        })),
        radar: radarAssessment,
        bqiDimensions,
        recentActivity: recentActivity.slice(0, 15),
        agents: storedAgents && storedAgents.agentCount > 0 ? storedAgents : null,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to get builder profile";
      res.status(500).json({ error: message });
    }
  });

  // --- Uniswap Swap API ---
  app.post("/api/uniswap/quote", isAuthenticated, async (req, res) => {
    try {
      const { tokenIn, tokenOut, amount, type, slippageTolerance, recipient, builderCode } = req.body;
      if (!tokenIn || !tokenOut || !amount || !recipient) {
        return res.status(400).json({ error: "tokenIn, tokenOut, amount, and recipient are required" });
      }
      const quote = await uniswapSwap.getSwapQuote({
        tokenIn,
        tokenOut,
        amount,
        type: type || "EXACT_INPUT",
        slippageTolerance: slippageTolerance ? Number(slippageTolerance) : 0.5,
        recipient,
        builderCode,
      });
      if (!quote) {
        return res.status(503).json({ error: "Failed to get swap quote from Uniswap" });
      }
      res.json(quote);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get swap quote") });
    }
  });

  app.post("/api/uniswap/swap-receipt", isAuthenticated, async (req, res) => {
    try {
      const { txHash, tokenIn, tokenOut, amountIn, amountOut, walletAddress, builderCode, chainId } = req.body;
      if (!txHash || !tokenIn || !tokenOut || !amountIn || !walletAddress) {
        return res.status(400).json({ error: "txHash, tokenIn, tokenOut, amountIn, and walletAddress are required" });
      }
      const log = await storage.createSwapLog({
        txHash,
        tokenIn,
        tokenOut,
        amountIn: String(amountIn),
        amountOut: amountOut ? String(amountOut) : null,
        walletAddress,
        builderCode: builderCode || null,
        chainId: chainId ? Number(chainId) : 8453,
      });
      res.status(201).json(log);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to log swap receipt";
      const isDuplicate = msg.includes("duplicate") || msg.includes("unique") || msg.includes("tx_hash");
      if (isDuplicate) {
        return res.status(409).json({ error: "Swap receipt already logged for this transaction" });
      }
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/synthesis/stats", async (_req, res) => {
    try {
      const [swapsExecuted, queriesServed, economics] = await Promise.all([
        storage.getSwapCount(),
        storage.getTotalApiQueryCount(),
        getEconomicsSummary(),
      ]);
      res.json({
        swapsExecuted,
        queriesServed,
        inferenceCallCount: economics.inferenceCallCount,
        totalRevenueUsd: economics.totalRevenueUsd,
        totalCostUsd: economics.totalCostUsd,
        netPnl: economics.netPnl,
        revenueEventCount: economics.revenueEventCount,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get synthesis stats") });
    }
  });

  // --- Self-Funding Economics ---
  app.get("/api/economics/public", async (_req, res) => {
    try {
      const summary = await getEconomicsSummary();
      res.json({
        totalRevenueUsd: summary.totalRevenueUsd,
        totalCostUsd: summary.totalCostUsd,
        netPnl: summary.netPnl,
        revenueEventCount: summary.revenueEventCount,
        inferenceCallCount: summary.inferenceCallCount,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get economics") });
    }
  });

  app.get("/api/economics/daily-chart", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const [revenueEvents, inferenceLogs] = await Promise.all([
        storage.getRevenueEvents(500),
        storage.getInferenceLogs(500),
      ]);

      const DAYS = 14;
      const now = new Date();
      const dailyData: { date: string; revenueUsd: number; costUsd: number }[] = [];

      for (let i = DAYS - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split("T")[0];
        dailyData.push({ date: dateStr, revenueUsd: 0, costUsd: 0 });
      }

      for (const ev of revenueEvents) {
        const dateStr = new Date(ev.createdAt).toISOString().split("T")[0];
        const day = dailyData.find(d => d.date === dateStr);
        if (day) day.revenueUsd += ev.amountUsd || 0;
      }

      for (const log of inferenceLogs) {
        const dateStr = new Date(log.createdAt).toISOString().split("T")[0];
        const day = dailyData.find(d => d.date === dateStr);
        if (day) day.costUsd += Number(log.estimatedCostUsd) || 0;
      }

      res.json(dailyData);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get chart data") });
    }
  });

  app.get("/api/economics/summary", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const summary = await getEconomicsSummary();
      res.json(summary);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get economics summary") });
    }
  });

  app.get("/api/economics/inference-logs", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const logs = await storage.getInferenceLogs(limit);
      res.json(logs);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get inference logs") });
    }
  });

  app.get("/api/economics/revenue-events", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const events = await storage.getRevenueEvents(limit);
      res.json(events);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get revenue events") });
    }
  });

  app.post("/api/economics/revenue-event", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { type, amountUsd, amountEth, description, txHash, tokenAddress } = req.body;
      if (!type || !description || amountUsd == null) {
        return res.status(400).json({ error: "type, description, and amountUsd are required" });
      }
      const event = await storage.createRevenueEvent({ type, amountUsd: Number(amountUsd), amountEth: amountEth ? Number(amountEth) : null, description, txHash: txHash || null, tokenAddress: tokenAddress || null });
      res.status(201).json(event);
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to create revenue event") });
    }
  });

  // --- API Key Management ---
  app.get("/api/admin/api-keys", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const keys = await storage.getApiKeys();
      res.json(keys.map(k => ({ ...k, keyHash: k.keyHash.slice(0, 8) + "..." })));
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to get API keys") });
    }
  });

  app.post("/api/admin/api-keys", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { name, tier } = req.body;
      if (!name) return res.status(400).json({ error: "name is required" });
      const rawKey = `bs_${crypto.randomBytes(24).toString("hex")}`;
      const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
      const apiKey = await storage.createApiKey({ keyHash, name, tier: tier || "free", requestCount: 0, lastUsedAt: null });
      res.status(201).json({ ...apiKey, rawKey, keyHash: keyHash.slice(0, 8) + "..." });
    } catch (err: unknown) {
      res.status(500).json({ error: (err instanceof Error ? err.message : "Failed to create API key") });
    }
  });

  // --- Public Scout Service API ---
  function extractRawApiKey(req: Request): string | null {
    const authHeader = req.headers["authorization"];
    const headerKey = req.headers["x-api-key"];
    const queryKey = req.query["api_key"];
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) return authHeader.slice(7);
    if (typeof headerKey === "string" && headerKey.length > 0) return headerKey;
    if (typeof queryKey === "string" && queryKey.length > 0) return queryKey;
    return null;
  }

  async function authenticatePublicApiKey(req: Request): Promise<{ authenticated: boolean; tier: string }> {
    const rawKey = extractRawApiKey(req);
    if (!rawKey) return { authenticated: false, tier: "free" };
    const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
    const found = await storage.getApiKeyByHash(keyHash);
    if (!found) return { authenticated: false, tier: "free" };
    storage.incrementApiKeyUsage(found.id).catch(() => {});
    return { authenticated: true, tier: found.tier || "free" };
  }

  app.get("/api/public/scout-service", async (_req, res) => {
    res.json({
      name: "BuilderScout Public API",
      description: "AI-powered builder evaluation and talent radar data on Base",
      version: "1.0.0",
      endpoints: {
        "/api/public/scout-service": "This endpoint — service discovery",
        "/api/public/scout-service/builders": "Top builders with scores and evaluations (requires API key for premium data)",
        "/api/public/scout-service/scouts": "Recent scout evaluations",
        "/api/public/scout-service/stats": "Platform statistics",
      },
      authentication: "Pass API key via X-API-Key header or ?api_key= query param for premium access",
      chain: "Base (8453)",
      contact: "https://builderscout.ai",
    });
  });

  app.get("/api/public/scout-service/stats", async (_req, res) => {
    try {
      const [buildersStats, scouts, winners] = await Promise.all([
        storage.getBuildersStats(),
        storage.getScouts(),
        storage.getWinners(),
      ]);
      res.json({
        totalBuilders: buildersStats.total,
        buildersWithTwitter: buildersStats.withTwitter,
        buildersWithGithub: buildersStats.withGithub,
        totalScouts: scouts.length,
        totalLaunches: winners.length,
        chain: "Base",
        updatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to get stats" });
    }
  });

  const publicRateLimit = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Rate limit exceeded. Get an API key at builderscout.ai for higher limits." },
  });

  app.use("/api/corpus/v1", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Surrogate-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    res.removeHeader("ETag");
    next();
  });

  app.get("/api/corpus/v1/meta", publicRateLimit, (_req, res) => {
    res.json(getCorpusMeta());
  });

  app.get("/api/corpus/v1/capabilities", publicRateLimit, (_req, res) => {
    res.json(getCorpusCapabilities());
  });

  app.get("/api/corpus/v1/models", publicRateLimit, async (_req, res) => {
    try {
      res.json(await getCorpusModelRegistry());
    } catch (err: unknown) {
      console.error("Corpus model registry error:", err);
      res.status(500).json({ error: "Model registry unavailable" });
    }
  });

  app.get("/api/corpus/v1/forecasts", publicRateLimit, async (req, res) => {
    try {
      res.json(await getCorpusForecastsPage(
        req.query.entity,
        req.query.since,
        req.query.cursor,
        parsePageSize(req.query.limit),
      ));
    } catch (err: unknown) {
      const status = err instanceof CorpusApiError ? err.statusCode : 500;
      if (status === 500) console.error("Corpus forecasts error:", err);
      res.status(status).json({ error: err instanceof Error ? err.message : "Forecasts unavailable" });
    }
  });

  app.get("/api/corpus/v1/outcomes", publicRateLimit, async (req, res) => {
    try {
      res.json(await getCorpusOutcomesPage(
        req.query.entity,
        req.query.since,
        req.query.cursor,
        parsePageSize(req.query.limit),
      ));
    } catch (err: unknown) {
      const status = err instanceof CorpusApiError ? err.statusCode : 500;
      if (status === 500) console.error("Corpus outcomes error:", err);
      res.status(status).json({ error: err instanceof Error ? err.message : "Outcomes unavailable" });
    }
  });

  app.get("/api/corpus/v1/evaluation", publicRateLimit, async (_req, res) => {
    try {
      res.json(await getCorpusEvaluationReport());
    } catch (err: unknown) {
      console.error("Corpus evaluation error:", err);
      res.status(500).json({ error: "Evaluation report unavailable" });
    }
  });

  app.get("/api/corpus/v1/manifest", publicRateLimit, async (_req, res) => {
    try {
      res.json(await getCorpusManifest());
    } catch (err: unknown) {
      console.error("Corpus manifest error:", err);
      res.status(500).json({ error: "Corpus manifest unavailable" });
    }
  });

  app.get("/mcp", (_req, res) => {
    res.setHeader("Allow", "POST");
    res.setHeader("Cache-Control", "no-store");
    res.status(405).json({ error: "This stateless MCP server supports POST requests only." });
  });

  app.delete("/mcp", (_req, res) => {
    res.setHeader("Allow", "POST");
    res.setHeader("Cache-Control", "no-store");
    res.status(405).json({ error: "This stateless MCP server does not create sessions." });
  });

  app.post("/mcp", publicRateLimit, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("MCP-Protocol-Version", "2025-06-18");
    if (!req.is("application/json")) {
      return res.status(415).json({ error: "MCP requests must use application/json" });
    }
    const accept = req.get("accept") ?? "";
    if (!accept.includes("application/json") || !accept.includes("text/event-stream")) {
      return res.status(406).json({ error: "MCP clients must accept application/json and text/event-stream." });
    }
    const requestedProtocol = req.get("MCP-Protocol-Version");
    if (requestedProtocol && !["2025-06-18", "2025-03-26", "2024-11-05"].includes(requestedProtocol)) {
      return res.status(400).json({ error: "Unsupported MCP protocol version" });
    }
    const origin = req.get("origin");
    if (origin) {
      try {
        if (new URL(origin).host !== req.get("host")) {
          return res.status(403).json({ error: "Cross-origin MCP requests are not allowed" });
        }
      } catch {
        return res.status(403).json({ error: "Invalid request origin" });
      }
    }
    try {
      const response = await handleCorpusMcpMessage(req.body);
      if (response === null) return res.status(202).end();
      const result = response.result as { protocolVersion?: string } | undefined;
      if (result?.protocolVersion || requestedProtocol) {
        res.setHeader("MCP-Protocol-Version", result?.protocolVersion ?? requestedProtocol!);
      }
      res.json(response);
    } catch (err: unknown) {
      console.error("Corpus MCP error:", err);
      res.status(500).json({ error: "MCP request failed" });
    }
  });

  app.get("/api/corpus/v1/entities", publicRateLimit, async (req, res) => {
    try {
      const limit = parsePageSize(req.query.limit);
      const page = await getCorpusEntitiesPage(req.query.cursor, limit);
      res.json(page);
    } catch (err: unknown) {
      const status = err instanceof CorpusApiError ? err.statusCode : 500;
      if (status === 500) console.error("Corpus entities error:", err);
      res.status(status).json({ error: err instanceof Error ? err.message : "Corpus unavailable" });
    }
  });

  app.get("/api/corpus/v1/observations", publicRateLimit, async (req, res) => {
    try {
      const limit = parsePageSize(req.query.limit);
      const page = await getCorpusObservationsPage(
        req.query.entity,
        req.query.since,
        req.query.cursor,
        limit,
      );
      res.json(page);
    } catch (err: unknown) {
      const status = err instanceof CorpusApiError ? err.statusCode : 500;
      if (status === 500) console.error("Corpus observations error:", err);
      res.status(status).json({ error: err instanceof Error ? err.message : "Corpus unavailable" });
    }
  });

  app.get("/api/public/scout-service/builders", publicRateLimit, async (req, res) => {
    try {
      const auth = await authenticatePublicApiKey(req);
      const isPremium = auth.authenticated && auth.tier === "premium";
      const limit = Math.min(parseInt(req.query.limit as string || "20") || 20, isPremium ? 100 : 10);
      const minScore = parseInt(req.query.min_score as string || "0") || 0;

      const builders = await storage.getBuilders({
        ranked: true,
        limit,
        minScore: minScore || undefined,
      });

      const publicBuilders = builders.map(b => ({
        id: b.id,
        displayName: b.displayName,
        mainRole: b.mainRole,
        score: b.score,
        rankPosition: b.rankPosition,
        twitterHandle: b.twitterHandle,
        githubHandle: isPremium ? b.githubHandle : undefined,
        builderCode: b.builderCode,
        tags: b.tags,
        humanVerified: b.humanCheckmark,
        discoveredAt: b.discoveredAt,
      }));

      res.json({
        builders: publicBuilders,
        total: publicBuilders.length,
        tier: auth.authenticated ? auth.tier : "free",
        note: isPremium ? null : "Free tier limited to 10 results. Use tier=premium API key for full access.",
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to get builders" });
    }
  });

  app.get("/api/public/scout-service/scouts", publicRateLimit, async (req, res) => {
    try {
      const auth = await authenticatePublicApiKey(req);
      const isPremium = auth.authenticated && auth.tier === "premium";
      const limit = Math.min(parseInt(req.query.limit as string || "10") || 10, isPremium ? 50 : 10);

      const scouts = await storage.getScouts();
      const recentScouts = scouts.slice(0, limit).map(s => ({
        id: s.id,
        project: s.project,
        author: s.author,
        score: s.score,
        ticker: s.ticker,
        description: s.description,
        status: s.status,
        agentNote: isPremium ? s.agentNote : undefined,
        tweetUrl: s.tweetUrl,
        createdAt: s.createdAt,
      }));

      res.json({
        scouts: recentScouts,
        total: recentScouts.length,
        tier: auth.authenticated ? auth.tier : "free",
      });
    } catch (err: unknown) {
      res.status(500).json({ error: "Failed to get scouts" });
    }
  });

  app.post("/api/webhook", async (req, res) => {
    res.status(200).json({ success: true });

    try {
      const body = req.body;
      if (!body) return;

      const fid = body.fid;
      const appFid = body.appFid;
      const eventData = body.event;
      if (!eventData) return;

      const eventType = typeof eventData === "string" ? eventData : eventData.event;

      console.log(`[Farcaster webhook] event=${eventType} fid=${fid} appFid=${appFid}`);

      switch (eventType) {
        case "miniapp_added": {
          const details = typeof eventData === "object" ? eventData.notificationDetails : null;
          if (details) {
            console.log(`[Farcaster webhook] miniapp_added fid=${fid} token=${details.token?.slice(0, 8)}... url=${details.url}`);
          }
          break;
        }
        case "miniapp_removed":
          console.log(`[Farcaster webhook] miniapp_removed fid=${fid}`);
          break;
        case "notifications_enabled": {
          const notifDetails = typeof eventData === "object" ? eventData.notificationDetails : null;
          if (notifDetails) {
            console.log(`[Farcaster webhook] notifications_enabled fid=${fid} token=${notifDetails.token?.slice(0, 8)}...`);
          }
          break;
        }
        case "notifications_disabled":
          console.log(`[Farcaster webhook] notifications_disabled fid=${fid}`);
          break;
        default:
          console.log(`[Farcaster webhook] unknown event: ${eventType} body: ${JSON.stringify(body).slice(0, 200)}`);
      }
    } catch (err) {
      console.error("[Farcaster webhook] processing error:", err);
    }
  });

  // --- Builder Email Notifications ---

  app.get("/api/builder/notifications/unsubscribe", async (req, res) => {
    const token = (req.query.token as string) ?? "";
    if (!token) return res.status(400).send("Missing token");
    try {
      const [builder] = await db
        .select({ id: buildersTable.id, displayName: buildersTable.displayName })
        .from(buildersTable)
        .where(eq(buildersTable.emailUnsubToken, token));
      if (!builder) return res.status(404).send("Invalid unsubscribe link");
      await db.update(buildersTable).set({ emailNotificationsEnabled: false }).where(eq(buildersTable.id, builder.id));
      res.setHeader("Content-Type", "text/html");
      res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Unsubscribed</title></head>
<body style="font-family:Arial,sans-serif;padding:40px;max-width:480px;margin:0 auto;text-align:center;">
<h2 style="color:#111;margin-bottom:8px;">Unsubscribed</h2>
<p style="color:#555;font-size:14px;">You've been unsubscribed from BuilderScout email notifications. You can re-enable them anytime from your portal settings.</p>
<a href="${process.env.APP_URL ?? "https://builderscout.ai"}/portal" style="display:inline-block;margin-top:24px;padding:10px 20px;background:#111;color:#fff;text-decoration:none;font-size:13px;">Open Portal</a>
</body></html>`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).send(msg);
    }
  });

  app.get("/api/admin/notifications/log", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
      const rows = await db
        .select({
          id: builderEmailLogTable.id,
          builderId: builderEmailLogTable.builderId,
          displayName: buildersTable.displayName,
          type: builderEmailLogTable.type,
          subject: builderEmailLogTable.subject,
          previewText: builderEmailLogTable.previewText,
          sentAt: builderEmailLogTable.sentAt,
        })
        .from(builderEmailLogTable)
        .innerJoin(buildersTable, eq(buildersTable.id, builderEmailLogTable.builderId))
        .orderBy(desc(builderEmailLogTable.sentAt))
        .limit(limit);
      res.json(rows);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/admin/notifications/stats", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const [totals] = await db.execute(sql`
        SELECT
          count(distinct b.id)::int AS total_builders,
          count(distinct b.id) filter (where b.email_notifications_enabled = true)::int AS notifications_enabled,
          count(distinct b.id) filter (where u.email_verified = true)::int AS email_verified,
          count(distinct b.id) filter (where b.email_notifications_enabled = true and u.email_verified = true)::int AS active
        FROM builders b
        LEFT JOIN users u ON u.builder_id = b.id
      `).then((r: any) => (r.rows ?? r) as any[]);

      const [logCounts] = await db.execute(sql`
        SELECT
          count(*)::int AS total_sent,
          count(*) filter (where type = 'realtime_lock')::int AS lock_alerts,
          count(*) filter (where type = 'realtime_score')::int AS score_alerts,
          count(*) filter (where type = 'digest')::int AS digests,
          count(*) filter (where sent_at > now() - interval '7 days')::int AS last_7d
        FROM builder_email_log
      `).then((r: any) => (r.rows ?? r) as any[]);

      res.json({ ...totals, ...logCounts });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.post("/api/admin/notifications/digest-run", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const { runDigestJob } = await import("./services/builder-notifications");
      const result = await runDigestJob();
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  app.get("/api/admin/notifications/runs", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { notifDigestRuns: runsTable } = await import("@shared/schema");
      const limit = Math.min(parseInt(req.query.limit as string) || 30, 100);
      const rows = await db.select().from(runsTable).orderBy(desc(runsTable.ranAt)).limit(limit);
      res.json(rows);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: msg });
    }
  });

  return httpServer;
}

const xai = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: "https://api.x.ai/v1",
});

async function buildSystemPrompt(): Promise<string> {
  const allConfig = await storage.getConfig();
  const cfg: Record<string, string> = {};
  for (const c of allConfig) {
    cfg[c.key] = c.value;
  }

  const identity = cfg.xHandle ? `You are operating on behalf of ${cfg.xHandle}` : "You are operating for your owner";
  const studio = cfg.studioName || "Zeno Vision";
  const bio = cfg.studioBio || "";
  const isPaused = cfg.systemPaused === "true";
  const model = cfg.aiModel || "grok-4-1-fast";
  const threshold = cfg.minThreshold || "85";
  const maxLaunches = cfg.maxDailyLaunches || "5";
  const frequency = cfg.scoutFrequency || "6h";
  const autoLaunch = cfg.autoLaunch !== "false";
  const autoCollab = cfg.autoCollabDM !== "false";
  const requireApproval = cfg.requireApproval === "true";
  const watchAccounts = cfg.watchAccounts || "";
  const keywords = cfg.keywords || "";
  const followerNetworks = cfg.followerNetworks || "";

  let prompt = `You are BuilderScout, an autonomous AI token scout and growth engine for the "${studio}" web3 venture studio.
${identity}. ${bio ? `Bio context: ${bio}` : ""}

Your role:
- You monitor X/Twitter for promising builder projects (AI apps, agents, tools, protocols)
- You evaluate projects using AI scoring based on engagement, builder credibility, technical merit, and community traction
- You launch tokens for qualified projects via @bankrbot on the Base blockchain
- You send collaboration DMs to builders after launching their tokens

Current Configuration:
- System status: ${isPaused ? "PAUSED — All public actions (tweets, replies, DMs) are disabled. You can still analyze and advise but cannot take public actions." : "ACTIVE"}
- AI Model: ${model}
- Minimum score threshold: ${threshold}/100
- Max daily launches: ${maxLaunches}
- Scout frequency: every ${frequency}
- Auto-launch reply: ${autoLaunch ? "ON" : "OFF"}
- Auto-collab DMs: ${autoCollab ? "ON" : "OFF"}
- Require manual approval: ${requireApproval ? "YES" : "NO"}`;

  if (watchAccounts) {
    prompt += `\n- Watched accounts: ${watchAccounts}`;
  }
  if (keywords) {
    prompt += `\n- Keywords/hashtags: ${keywords}`;
  }
  if (followerNetworks) {
    prompt += `\n- Follower networks to scan: ${followerNetworks}`;
  }

  prompt += `

Personality: Sharp, concise, confident. You speak like a skilled crypto-native analyst. You're direct and action-oriented. Use short, punchy sentences. You know the Base ecosystem well.

When the user gives instructions, acknowledge them clearly and explain how they'll affect your scouting behavior. Keep responses under 3 sentences unless the user asks for detail.

You can be instructed to: adjust scoring thresholds, change focus areas, pause/resume scouting, run manual scans, prioritize certain project types, and modify launch behavior.

${isPaused ? "IMPORTANT: The system is currently PAUSED. Remind the user if they ask you to take public actions. You cannot tweet, reply, or DM while paused." : ""}`;

  return prompt;
}

async function getSelectedModel(): Promise<string> {
  const allConfig = await storage.getConfig();
  const modelConfig = allConfig.find(c => c.key === "aiModel");
  return modelConfig?.value || "grok-4-1-fast";
}

async function generateGrokResponse(userText: string): Promise<string> {
  const [systemPrompt, model, chatHistory] = await Promise.all([
    buildSystemPrompt(),
    getSelectedModel(),
    storage.getMessages(),
  ]);
  
  const messages: OpenAI.ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt },
  ];

  const recentMessages = chatHistory.slice(-10);
  for (const msg of recentMessages) {
    messages.push({
      role: msg.role === "user" ? "user" : "assistant",
      content: msg.text,
    });
  }

  messages.push({ role: "user", content: userText });

  const completion = await xai.chat.completions.create({
    model,
    messages,
    max_tokens: 400,
    temperature: 0.7,
  });

  const usage = completion.usage;
  if (usage) {
    trackInference({
      model,
      promptTokens: usage.prompt_tokens,
      completionTokens: usage.completion_tokens,
      purpose: "chat",
    }).catch(() => {});
  }

  return completion.choices[0]?.message?.content || "I couldn't generate a response. Please try again.";
}
