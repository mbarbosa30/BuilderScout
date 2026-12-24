# BuilderScout on Cloudflare

| Part | Where |
| --- | --- |
| Entry point, TLS, asset cache | Worker `builderscout` (`cloudflare/worker.mjs`) |
| App: Express, React build, schedulers | One Cloudflare Container (`Dockerfile`) |
| Database | PlanetScale PostgreSQL, created and billed in the Cloudflare dashboard |
| Secrets | Cloudflare Worker secrets |

**Why not D1.** The payout and balance code depends on PostgreSQL row locks,
advisory locks and multi-step transactions, which D1 does not have. With
PostgreSQL that code and the data move unchanged. Any PostgreSQL 16+ host works; Neon is
the alternative.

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

1. **Database.** Cloudflare > Storage & databases > Hyperdrive > Create PlanetScale database.
   Choose Postgres, a European region and PS-10 single node. Copy the direct address
   (port 5432, not 6432). The app connects directly; Hyperdrive itself is for Workers.
2. **Worker.** Cloudflare > Workers & Pages > Create > import this repository. Name
   `builderscout`, no build command, deploy command `npx wrangler deploy`.
   It answers "Not configured yet" until step 4.
3. **Rehearse the data.** In the Replit Shell:
   `node scripts/move-to-cloudflare.mjs data`
   It asks for the production address (Replit > Database > Production > Settings)
   and the new one. It reads one frozen moment, loads it all or nothing, then
   compares the content of every table. Replit is only read.
4. **Copy the secrets.** `node scripts/move-to-cloudflare.mjs secrets`
   It reports whether both wallet keys open the configured wallets. Resolve any mismatch before going live.
5. **Try the preview** on the `workers.dev` address.

### Cutover

1. Shut down the Replit deployment.
2. `node scripts/move-to-cloudflare.mjs data --final`. It refuses while the old site
   answers or its database is in use, and if the new database holds newer ledger records.
3. In `wrangler.jsonc` set `APP_MODE` to `live`, uncomment `routes`, and push.
4. Check `/healthz`, then System > Settings in the dashboard for scheduler health.

**Going back:** before step 3, restart the Replit deployment. After step 3 the new database has
newer balances, so copy them back before restarting Replit. Never run both live.

## Notes

- Never run `drizzle-kit push` on the copied database. Production deliberately has no
  foreign key on `scout_balances.user_id`; `shared/schema.ts` still declares one.
- Jobs query the database every 20 seconds, so a host that bills by active time is always on.
- `builderscout-mini/` is separate. It calls the API at `NEXT_PUBLIC_API_URL`, so it
  needs no change if that is `https://builderscout.ai`.
