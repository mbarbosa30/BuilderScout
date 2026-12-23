# BuilderScout on Cloudflare

| Part | Where |
| --- | --- |
| Entry point, TLS, asset cache | Worker `builderscout` (`cloudflare/worker.mjs`) |
| App: Express, React build, schedulers | One Cloudflare Container (`Dockerfile`) |
| Database | Neon PostgreSQL |
| Secrets | Cloudflare Worker secrets |

**Why not D1.** The payout and balance code depends on PostgreSQL row locks,
advisory locks and multi-step transactions, which D1 does not have. Neon is
PostgreSQL, so that code and the data move unchanged.

**Why one container.** Withdrawals, deposits, rewards and scoring run inside the
app process. Two copies could pay twice, so a single Durable Object owns the only
container, and it stops the old copy before starting a new one.

## Preview and live

`APP_MODE` in `wrangler.jsonc` decides what the app may do:

| | `preview` (default) | `live` |
| --- | --- | --- |
| Pages, API, sign-in | yes | yes |
| Schedulers and payouts | off | on |
| Wallet, Bankr and X posting keys | withheld | available |
| Search engines | `noindex` | normal |
| When idle | sleeps after 10 minutes | kept awake by cron |

Do not send real deposits to a preview: the tokens would reach the real treasury,
but the credit would be erased by the final copy.

## Moving from Replit

1. **Neon.** Create a project (PostgreSQL 16 or newer, Frankfurt). Copy the direct address,
   with "Connection pooling" off.
2. **Worker.** Cloudflare > Workers & Pages > Create > import this repository. Name
   `builderscout`, no build command, deploy command `npx wrangler deploy`.
   It answers "Not configured yet" until step 4.
3. **Rehearse the data.** In the Replit Shell:
   `node scripts/move-to-cloudflare.mjs data`
   It asks for the production address (Replit > Database > Production > Settings)
   and the Neon address. It reads one frozen moment, loads it all or nothing, then
   compares the content of every table. Replit is only read.
4. **Copy the secrets.** `node scripts/move-to-cloudflare.mjs secrets`
   It checks that both wallet keys open the configured wallets before sending.
5. **Try the preview** on the `workers.dev` address.

### Cutover

1. Shut down the Replit deployment.
2. `node scripts/move-to-cloudflare.mjs data --final`. It refuses while the old site
   answers or its database is in use, and if Neon holds newer ledger records.
3. In `wrangler.jsonc` set `APP_MODE` to `live`, uncomment `routes`, and push.
4. Check `/healthz`, then System > Settings in the dashboard for scheduler health.

**Going back:** before step 3, restart the Replit deployment. After step 3 Neon has
newer balances, so copy them back before restarting Replit. Never run both live.

## Notes

- Never run `drizzle-kit push` on the copied database. Production deliberately has no
  foreign key on `scout_balances.user_id`; `shared/schema.ts` still declares one.
- Neon must not scale to zero under a live app: jobs query it every 20 seconds.
- `builderscout-mini/` is separate. It calls the API at `NEXT_PUBLIC_API_URL`, so it
  needs no change if that is `https://builderscout.ai`.
