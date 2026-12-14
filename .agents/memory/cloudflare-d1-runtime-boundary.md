---
name: Cloudflare D1 runtime boundary
description: Architecture constraint when moving BuilderScout's PostgreSQL-backed app to Cloudflare D1.
---

D1 is accessed through a Cloudflare Worker binding, not as a PostgreSQL-compatible network endpoint. The current Express Node Container cannot use a D1 binding directly, and changing `DATABASE_URL` cannot make it work.

**Why:** Cloudflare D1 is SQLite-backed and exposed through Worker APIs; the existing app relies on PostgreSQL schema types, raw SQL, and interactive transaction behavior.

**How to apply:** Design the Worker/runtime boundary and transaction model before changing storage. Preserve the Replit PostgreSQL database and production traffic until a D1 migration is reconciled and the user explicitly approves cutover.
