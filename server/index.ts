import express, { type Request, Response, NextFunction } from "express";
import compression from "compression";
import { registerRoutes } from "./routes";
import { isSeoCrawler, registerSeoRoutes } from "./seo";
import { serveStatic } from "./static";
import { createServer } from "http";
import { setupAuth, registerAuthRoutes } from "./auth";
import { startSnapshotService } from "./services/token-snapshots";
import {
  runProductionDataPipelineCatchup,
  seedComputedScoresIfNeeded,
  startBuilderSnapshotService,
} from "./services/builder-snapshots";
import { startMarketSnapshotService, startDepositVerifier } from "./services/talent-market";
import { startRevenuePolling } from "./services/inference-tracker";
import { startFeeDistributionScheduler } from "./services/fee-distribution";
import { startScoutRewardsScheduler } from "./services/scout-rewards";
import { startWithdrawalWorker } from "./services/withdrawal-worker";
import { startScoutAssetWithdrawalWorker } from "./services/scout-asset-withdrawals";
import { validateOnchainConfigOrThrow } from "./config/onchain";
import { installProcessGuards, markDisabled } from "./services/system-health";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { sql } from "drizzle-orm";
import { db } from "./db";
import path from "path";
import { backfillCorpusFromSnapshots } from "./services/corpus-api";
import { startSourceRefreshService } from "./services/source-refresh";
import { startScorePublicationRecovery } from "./services/score-publication";
import { log } from "./logger";
import { backgroundJobsEnabled, drainJobs } from "./lifecycle";
export { log } from "./logger";

const app = express();
app.use(compression({ threshold: 1024 }));
const httpServer = createServer(app);

app.get("/healthz", async (_req, res) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.status(200).json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
});

const CORS_ORIGINS = (process.env.CORS_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && CORS_ORIGINS.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
  }
  next();
});

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
        if (
          capturedJsonResponse &&
          (process.env.NODE_ENV !== "production" || res.statusCode >= 400)
        ) {
          const serialized = JSON.stringify(capturedJsonResponse);
          logLine += ` :: ${serialized.length > 2000 ? `${serialized.slice(0, 2000)}…` : serialized}`;
      }

      log(logLine);
    }
  });

  next();
});

// Production fast-path: serve index.html for GET / BEFORE session middleware
// so healthchecks always get a quick 200 without waiting on a DB session lookup.
if (process.env.NODE_ENV === "production") {
  const indexHtmlPath = path.resolve(process.cwd(), "dist", "public", "index.html");
  app.get("/", (req, res, next) => {
    if (isSeoCrawler(req)) return next();
    res.sendFile(indexHtmlPath, { maxAge: 0 }, (err) => {
      if (err) {
        if (!res.headersSent) res.status(200).send("OK");
      }
    });
  });
}

(async () => {
  installProcessGuards();

  try {
    validateOnchainConfigOrThrow();
    log("Onchain config validated", "boot");
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    log(`Onchain config invalid: ${msg}`, "boot");
    if (process.env.NODE_ENV === "production") {
      throw err;
    }
  }

  // Pre-mark drivers with missing secrets as disabled (vs idle).
  if (!process.env.X_BEARER_TOKEN) {
    markDisabled("x-follower-refresh", "X_BEARER_TOKEN missing");
    log("X read API disabled (X_BEARER_TOKEN missing) — follower refresh will be skipped", "boot");
  }
  const xWriteMissing = [
    ["X_API_KEY", process.env.X_API_KEY],
    ["X_API_SECRET", process.env.X_API_SECRET],
    ["X_ACCESS_TOKEN", process.env.X_ACCESS_TOKEN],
    ["X_ACCESS_SECRET", process.env.X_ACCESS_SECRET],
  ].filter(([, v]) => !v).map(([k]) => k);
  if (xWriteMissing.length > 0) {
    const reason = `X write API disabled (${xWriteMissing.join(", ")} missing)`;
    markDisabled("x-write", reason);
    log(reason, "boot");
  }
  // FATAL/WARN log + driver disable when fee recipients are missing.
  if (!process.env.FEE_RECIPIENT_A || !process.env.FEE_RECIPIENT_B) {
    const missing = [
      !process.env.FEE_RECIPIENT_A ? "FEE_RECIPIENT_A" : null,
      !process.env.FEE_RECIPIENT_B ? "FEE_RECIPIENT_B" : null,
    ].filter(Boolean).join(", ");
    const sev = process.env.NODE_ENV === "production" ? "FATAL" : "WARN";
    log(`${sev}: ${missing} missing — fee distribution will be DISABLED (no auto or manual runs)`, "boot");
    markDisabled("fee-distribution", `${missing} missing`);
    markDisabled("fee-distribution-scheduler", `${missing} missing`);
  }
  if (!process.env.BANKR_API_KEY) {
    markDisabled("fee-distribution", "BANKR_API_KEY missing");
    log("Bankr-dependent drivers disabled (BANKR_API_KEY missing)", "boot");
  }

  if (process.env.NODE_ENV === "production" && process.env.RUN_MIGRATIONS === "true") {
    try {
      log("Running database migrations...", "migrate");
      await migrate(db, { migrationsFolder: path.join(process.cwd(), "migrations") });
      log("Database migrations complete.", "migrate");
    } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
      log(`Migration warning (non-fatal): ${msg}`, "migrate");
    }
  }

  registerSeoRoutes(app);
  setupAuth(app);
  registerAuthRoutes(app);
  await registerRoutes(httpServer, app);

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  // Let an in-flight payout record its result before the host stops us.
  const shutdown = async (signal: string) => {
    log(`${signal} received, finishing running jobs`, "boot");
    httpServer.close();
    const clean = await drainJobs(2 * 60 * 1000);
    log(clean ? "Shutdown complete" : "Shutdown timed out with jobs still running", "boot");
    process.exit(clean ? 0 : 1);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
      if (!backgroundJobsEnabled()) {
        log("BACKGROUND_JOBS=off: schedulers, payouts and backfills are not running", "boot");
        return;
      }
      startScorePublicationRecovery();
      startSnapshotService();
      startBuilderSnapshotService({ deferInitialRun: process.env.NODE_ENV === "production" });
      startSourceRefreshService();
      seedComputedScoresIfNeeded().catch(err => {
        log(`Score seed error: ${err instanceof Error ? err.message : String(err)}`, "boot");
      });
      startMarketSnapshotService();
      startRevenuePolling();
      startFeeDistributionScheduler();
      startScoutRewardsScheduler();
      import("./services/builder-notifications").then(m => m.startNotificationsScheduler()).catch(err => {
        log(`Failed to start notifications scheduler: ${err instanceof Error ? err.message : String(err)}`, "boot");
      });
      startWithdrawalWorker();
      startScoutAssetWithdrawalWorker();
      startDepositVerifier();

      // Database backfills must not hold up the HTTP listener or deployment
      // healthcheck. Run after the app is accepting requests.
      setTimeout(() => {
        backfillCorpusFromSnapshots()
          .then(backfilled => {
            if (backfilled > 0) {
              log(`Backfilled ${backfilled} builder snapshots into the public corpus ledger`, "corpus");
            }
          })
          .catch(err => {
            log(`Corpus snapshot backfill warning: ${err instanceof Error ? err.message : String(err)}`, "corpus");
          });
      }, process.env.NODE_ENV === "production" ? 30_000 : 0).unref();

      if (process.env.NODE_ENV === "production") {
        setTimeout(() => {
          runProductionDataPipelineCatchup().catch(err => {
            log(`Production data catch-up error: ${err instanceof Error ? err.message : String(err)}`, "boot");
          });
        }, 2 * 60 * 1000);
      }
    },
  );
})();
