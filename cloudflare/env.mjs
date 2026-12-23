// Settings the app reads. Secrets are Worker secrets; public values live in
// wrangler.jsonc under "vars". Names only: never put a value in this file.

/** Can move funds or post publicly. Withheld from the app until APP_MODE=live. */
export const LIVE_ONLY = [
  "POOL_WALLET_PRIVATE_KEY",
  "SCOUT_SOLANA_POOL_PRIVATE_KEY",
  "BANKR_API_KEY",
  "BANKR_PARTNER_KEY",
  "X_API_KEY",
  "X_API_SECRET",
  "X_ACCESS_TOKEN",
  "X_ACCESS_SECRET",
];

export const REQUIRED = ["DATABASE_URL", "SESSION_SECRET", "ALCHEMY_API_KEY"];

export const FORWARDED = [
  ...REQUIRED,
  "CORPUS_CURSOR_SECRET", "APP_URL", "PUBLIC_SITE_ORIGIN", "CORS_ORIGINS",
  "SCOUT_TOKEN_ADDRESS", "SCOUT_POOL_WALLET", "SCOUT_BASE_V2_POOL_WALLET",
  "SCOUT_CELO_POOL_WALLET", "SCOUT_SOLANA_POOL_WALLET", "SCOUT_BASE_RPC_URL",
  "SCOUT_CELO_RPC_URL", "SCOUT_SOLANA_RPC_URL", "POSM_ADDRESS", "WETH_BASE_ADDRESS",
  "FEE_WALLET", "FEE_RECIPIENT_A", "FEE_RECIPIENT_B", "XAI_API_KEY", "X_BEARER_TOKEN",
  "TALENT_API_KEY", "GITHUB_TOKEN", "RESEND_API_KEY", "UNISWAP_API_KEY",
  "BANKR_DEPLOY_WALLET", "BANKR_FEE_WALLET", "BANKR_FEE_SPLIT", "ADMIN_WALLETS",
  "ADMIN_SEED_EMAIL", "ADMIN_SEED_PASSWORD", "BUILDER_SNAPSHOT_INTERVAL_HOURS",
  "TRACTION_BATCH_SIZE", "SCORE_REFRESH_BATCH_SIZE", "FARCASTER_BATCH_SIZE",
  "ONCHAIN_BATCH_SIZE", "DOMAIN_ENRICH_BATCH", "DEPOSIT_MIN_CONFIRMATIONS",
  "WITHDRAWAL_WORKER_INTERVAL_MS", "SCOUT_REWARDS_AUTO", "SCOUT_REWARDS_DAILY_CAP",
  "SCOUT_REWARDS_DUST_THRESHOLD", "SCOUT_REWARDS_HOUR_UTC", "FEE_DIST_HOUR_UTC",
  "FEE_DIST_DUST_SCOUT", "FEE_DIST_DUST_WETH", "NOTIF_DIGEST_HOUR_UTC",
  "NOTIF_FEE_THRESHOLD", "NOTIF_LOCK_THRESHOLD", "NOTIF_SCORE_DELTA",
  "CORPUS_TRAINING_LICENSE", "TALENT_DEBUG_SYNC",
  ...LIVE_ONLY,
];

export const isLive = (env) => env.APP_MODE === "live";

export const missingRequired = (env) => REQUIRED.filter((key) => !env[key]);

/** Environment for the app process. Anything but an explicit "live" is a preview. */
export function containerEnv(env) {
  const live = isLive(env);
  const out = {
    NODE_ENV: "production",
    PORT: "5000",
    RUN_MIGRATIONS: "false",
    BACKGROUND_JOBS: live ? "on" : "off",
  };
  for (const key of FORWARDED) {
    if (!live && LIVE_ONLY.includes(key)) continue;
    if (typeof env[key] === "string" && env[key] !== "") out[key] = env[key];
  }
  return out;
}
