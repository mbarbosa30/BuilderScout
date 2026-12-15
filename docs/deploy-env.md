# BuilderScout deployment environment

Use this list when moving off Replit (Fly.io preferred scaffold in `fly.toml`, or Railway/Render/Cloudflare Containers). **Never commit secret values.**

Production today still runs on Replit with `DATABASE_URL` pointing at Replit Postgres. Staging on a new host must use a **separate** Postgres until cutover is approved.

## Required for a working production process

| Variable | Notes |
|----------|--------|
| `DATABASE_URL` | PostgreSQL connection string (not D1/SQLite) |
| `SESSION_SECRET` | Must stay stable across deploys or sessions reset |
| `ALCHEMY_API_KEY` | Required in production (onchain validation) |
| `SCOUT_TOKEN_ADDRESS` | Onchain config |
| `SCOUT_POOL_WALLET` | Onchain config |
| `POSM_ADDRESS` | Onchain config |
| `WETH_BASE_ADDRESS` | Onchain config |
| `FEE_WALLET` | Onchain config |
| `PORT` | Fly image uses `8080` (matches `fly.toml` `internal_port`) |
| `NODE_ENV` | `production` |

## Strongly recommended (features break or disable without them)

| Variable | Notes |
|----------|--------|
| `POOL_WALLET_PRIVATE_KEY` | Withdrawals / onchain sends |
| `SCOUT_SOLANA_POOL_PRIVATE_KEY` | Solana withdrawals if used |
| `BANKR_API_KEY` / `BANKR_PARTNER_KEY` | Bankr agent + launches |
| `BANKR_DEPLOY_WALLET` / `BANKR_FEE_WALLET` / `BANKR_FEE_SPLIT` | Partner economics |
| `FEE_RECIPIENT_A` / `FEE_RECIPIENT_B` | Daily fee distribution (disabled if missing) |
| `XAI_API_KEY` | Scouting / reviews / chat |
| `TALENT_API_KEY` | Talent Protocol sync |
| `RESEND_API_KEY` | Email OTP / notifications |
| `X_BEARER_TOKEN` | X/Twitter read |
| `X_API_KEY` / `X_API_SECRET` / `X_ACCESS_TOKEN` / `X_ACCESS_SECRET` | X write |
| `GITHUB_TOKEN` | Higher GitHub rate limits |
| `UNISWAP_API_KEY` | Swap quotes |
| `APP_URL` / `PUBLIC_SITE_ORIGIN` | Prefer `https://builderscout.ai` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `ADMIN_WALLETS` | Comma-separated admin wallet addresses |
| `CORPUS_CURSOR_SECRET` | Falls back to `SESSION_SECRET` if unset |

## Optional tunables

`BUILDER_SNAPSHOT_INTERVAL_HOURS`, `TRACTION_BATCH_SIZE`, `SCORE_REFRESH_BATCH_SIZE`, `FARCASTER_BATCH_SIZE`, `ONCHAIN_BATCH_SIZE`, `DOMAIN_ENRICH_BATCH`, `DEPOSIT_MIN_CONFIRMATIONS`, `WITHDRAWAL_WORKER_INTERVAL_MS`, `SCOUT_REWARDS_*`, `FEE_DIST_*`, `NOTIF_*`, `CORPUS_TRAINING_LICENSE`, `TALENT_DEBUG_SYNC`, `RUN_MIGRATIONS` (`true` only for controlled migrate jobs — default off in Cloudflare container scaffold), `ADMIN_SEED_EMAIL` / `ADMIN_SEED_PASSWORD` (bootstrap only).

## Host notes

- **Fly (`fly.toml`)**: always-on (`min_machines_running = 1`, `auto_stop_machines = off`) so in-process schedulers keep running. Health check: `GET /healthz`.
- **Cloudflare Containers (`wrangler.jsonc`)**: scaffold only; inactivity sleep is not full production parity. Prefer Fly for cutover.
- **D1**: not compatible with this Postgres/Drizzle app — do not point `DATABASE_URL` at D1.
