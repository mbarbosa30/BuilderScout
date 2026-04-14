import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { setupAuth, registerAuthRoutes } from "./auth";
import { startSnapshotService } from "./services/token-snapshots";
import { startBuilderSnapshotService } from "./services/builder-snapshots";
import { refreshAllNormalizedScores, startMarketSnapshotService } from "./services/talent-market";
import { startRevenuePolling } from "./services/inference-tracker";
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

  // One-time fix: Ruben Dinis builder code (id=1085) — wrong wallet was used
  try {
    const { builders } = await import("@shared/schema");
    const { eq } = await import("drizzle-orm");
    const [ruben] = await db.select({ id: builders.id, builderCode: builders.builderCode }).from(builders).where(eq(builders.id, 1085));
    if (ruben && ruben.builderCode === "bc_bdcbd0c0") {
      await db.update(builders).set({
        builderCode: "bc_c8b74c37",
        codeWallet: "0xc8b74c37bd25e6ca8cb6ddf2e01058c45d341182",
        updatedAt: new Date(),
      }).where(eq(builders.id, 1085));
      log("Fixed Ruben Dinis builder code: bc_bdcbd0c0 → bc_c8b74c37", "data-fix");
    }
  } catch (e) {
    log(`Data fix skipped: ${e instanceof Error ? e.message : e}`, "data-fix");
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
      refreshAllNormalizedScores().then(count => {
        log(`Market scores recalculated for ${count} builders (blended conviction + reputation)`, "market");
      }).catch(err => {
        log(`Failed to recalculate market scores: ${err instanceof Error ? err.message : String(err)}`, "market");
      });
    },
  );
})();
