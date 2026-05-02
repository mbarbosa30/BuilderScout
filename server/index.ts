import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { setupAuth, registerAuthRoutes } from "./auth";
import { startSnapshotService } from "./services/token-snapshots";
import { startBuilderSnapshotService } from "./services/builder-snapshots";
import { refreshAllNormalizedScores, startMarketSnapshotService, startDepositVerifier } from "./services/talent-market";
import { startRevenuePolling } from "./services/inference-tracker";
import { startFeeDistributionScheduler } from "./services/fee-distribution";
import { startWithdrawalWorker } from "./services/withdrawal-worker";
import { validateOnchainConfigOrThrow } from "./config/onchain";
import { installProcessGuards, markDisabled } from "./services/system-health";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "./db";
import path from "path";

const app = express();
const httpServer = createServer(app);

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

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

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
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  // Install process-wide guards before anything else so a stray
  // unhandled rejection from boot code cannot kill the server.
  installProcessGuards();

  try {
    validateOnchainConfigOrThrow();
    log("Onchain config validated", "boot");
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    log(`Onchain config invalid: ${msg}`, "boot");
    if (process.env.NODE_ENV === "production") {
      // Fail loud in prod: missing FEE_RECIPIENT_A/B or other required
      // onchain config means we cannot safely run fee distribution.
      throw err;
    }
  }

  // Pre-mark drivers whose required secrets are missing so the System
  // Health widget shows them as "disabled" rather than "idle" before
  // the schedulers themselves get a chance to mark them.
  if (!process.env.X_BEARER_TOKEN) {
    markDisabled("x-follower-refresh", "X_BEARER_TOKEN missing");
    log("X read API disabled (X_BEARER_TOKEN missing) — follower refresh will be skipped", "boot");
  }
  // X write/user-context API requires the full OAuth1 quartet. We
  // disable the writer driver if any of the four are missing — better
  // to be visibly disabled than to run and 100% fail every cycle.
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
  // Explicit boot-time fatal-severity log when fee recipients are
  // missing. The fee scheduler also self-disables, but logging here
  // ensures the misconfiguration is visible at startup with the
  // other config diagnostics — operators see one clear "FATAL" line
  // rather than having to scroll past unrelated startup noise.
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
    markDisabled("bankr-re-enrich", "BANKR_API_KEY missing");
    markDisabled("inference-tracker", "BANKR_API_KEY missing");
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
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
      startSnapshotService();
      startBuilderSnapshotService();
      startMarketSnapshotService();
      startRevenuePolling();
      startFeeDistributionScheduler();
      startWithdrawalWorker();
      startDepositVerifier();
      refreshAllNormalizedScores().then(count => {
        log(`Market scores recalculated for ${count} builders (blended conviction + reputation)`, "market");
      }).catch(err => {
        log(`Failed to recalculate market scores: ${err instanceof Error ? err.message : String(err)}`, "market");
      });
    },
  );
})();
