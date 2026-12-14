import { DurableObject } from "cloudflare:workers";

const PORT = 5000;
const READY_PATH = "/healthz";
const READY_ATTEMPTS = 60;
const READY_DELAY_MS = 500;
const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000;

// Only values needed by the application are forwarded into its container.
// Configure sensitive values as Cloudflare Worker secrets, not in this file.
const CONTAINER_ENV_KEYS = [
  "DATABASE_URL",
  "SESSION_SECRET",
  "CORPUS_CURSOR_SECRET",
  "APP_URL",
  "PUBLIC_SITE_ORIGIN",
  "CORS_ORIGINS",
  "SCOUT_TOKEN_ADDRESS",
  "SCOUT_POOL_WALLET",
  "SCOUT_BASE_V2_POOL_WALLET",
  "SCOUT_CELO_POOL_WALLET",
  "SCOUT_SOLANA_POOL_WALLET",
  "SCOUT_BASE_RPC_URL",
  "SCOUT_CELO_RPC_URL",
  "SCOUT_SOLANA_RPC_URL",
  "POSM_ADDRESS",
  "WETH_BASE_ADDRESS",
  "FEE_WALLET",
  "FEE_RECIPIENT_A",
  "FEE_RECIPIENT_B",
  "POOL_WALLET_PRIVATE_KEY",
  "SCOUT_SOLANA_POOL_PRIVATE_KEY",
  "ALCHEMY_API_KEY",
  "XAI_API_KEY",
  "X_BEARER_TOKEN",
  "X_API_KEY",
  "X_API_SECRET",
  "X_ACCESS_TOKEN",
  "X_ACCESS_SECRET",
  "TALENT_API_KEY",
  "GITHUB_TOKEN",
  "RESEND_API_KEY",
  "UNISWAP_API_KEY",
  "BANKR_API_KEY",
  "BANKR_PARTNER_KEY",
  "BANKR_DEPLOY_WALLET",
  "BANKR_FEE_WALLET",
  "BANKR_FEE_SPLIT",
  "ADMIN_WALLETS",
  "ADMIN_SEED_EMAIL",
  "ADMIN_SEED_PASSWORD",
  "BUILDER_SNAPSHOT_INTERVAL_HOURS",
  "TRACTION_BATCH_SIZE",
  "SCORE_REFRESH_BATCH_SIZE",
  "FARCASTER_BATCH_SIZE",
  "ONCHAIN_BATCH_SIZE",
  "DOMAIN_ENRICH_BATCH",
  "DEPOSIT_MIN_CONFIRMATIONS",
  "WITHDRAWAL_WORKER_INTERVAL_MS",
  "SCOUT_REWARDS_AUTO",
  "SCOUT_REWARDS_DAILY_CAP",
  "SCOUT_REWARDS_DUST_THRESHOLD",
  "SCOUT_REWARDS_HOUR_UTC",
  "FEE_DIST_HOUR_UTC",
  "FEE_DIST_DUST_SCOUT",
  "FEE_DIST_DUST_WETH",
  "NOTIF_DIGEST_HOUR_UTC",
  "NOTIF_FEE_THRESHOLD",
  "NOTIF_LOCK_THRESHOLD",
  "NOTIF_SCORE_DELTA",
  "CORPUS_TRAINING_LICENSE",
  "TALENT_DEBUG_SYNC",
];

function makeContainerEnvironment(env) {
  const forwarded = {
    NODE_ENV: "production",
    PORT: String(PORT),
    // Migrations must be applied as a separately controlled step, never at
    // container startup or on every Worker deployment.
    RUN_MIGRATIONS: "false",
  };

  for (const key of CONTAINER_ENV_KEYS) {
    const value = env[key];
    if (typeof value === "string" && value.length > 0) {
      forwarded[key] = value;
    }
  }

  return forwarded;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class BuilderScoutContainer extends DurableObject {
  async fetch(request) {
    const container = this.ctx.container;
    if (!container) {
      return new Response("Container binding is unavailable", { status: 503 });
    }

    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: "standard-1",
        enableInternet: true,
        env: makeContainerEnvironment(this.env),
      });
    }

    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    const port = container.getTcpPort(PORT);

    let ready = false;
    for (let attempt = 0; attempt < READY_ATTEMPTS; attempt += 1) {
      try {
        const response = await port.fetch(`http://container${READY_PATH}`);
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {
        // The container may still be starting. Do not expose startup details.
      }
      await delay(READY_DELAY_MS);
    }

    if (!ready) {
      return new Response("Application is not ready", { status: 503 });
    }

    const target = new URL(request.url);
    target.protocol = "http:";
    target.host = "container";
    return port.fetch(new Request(target, request));
  }
}

export default {
  async fetch(request, env) {
    const id = env.BUILDER_SCOUT.idFromName("builderscout-api");
    return env.BUILDER_SCOUT.get(id).fetch(request);
  },
};
