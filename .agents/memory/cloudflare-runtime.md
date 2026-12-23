---
name: Cloudflare runtime
description: How BuilderScout runs on Cloudflare, and the rules that keep payouts safe during the move.
---

Target: one Cloudflare Container behind the `builderscout` Worker, with PostgreSQL (PlanetScale, billed through Cloudflare). D1 was rejected: the ledger code needs row locks, advisory locks and interactive transactions.

**Why:** withdrawal, reward and fee workers run in the Express process and share one wallet nonce counter. Two running copies can pay twice.

**How to apply:** keep `max_instances` at 1 and a single Durable Object name. `APP_MODE` must stay `preview` until the Replit deployment is stopped and `scripts/move-to-cloudflare.mjs data --final` has passed. Add any new setting to `cloudflare/env.mjs`, and to `LIVE_ONLY` if it can move funds or post publicly. Start new background jobs after the `backgroundJobsEnabled()` check in `server/index.ts`.
