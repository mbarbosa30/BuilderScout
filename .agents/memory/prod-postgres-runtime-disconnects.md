---
name: Production PostgreSQL disconnects
description: Recognize database-server restarts and connection-authentication delays as separate production failure classes.
---

Treat PostgreSQL error `57P01` (“terminating connection due to administrator command”) as a database-side termination, not evidence of a bad application query. Authentication timeouts are a separate connection-establishment failure. Retrying safe reads can soften brief interruptions, but neither class is fixed by frontend work or a successful build.

**Why:** Production logs on 2026-11-12 showed both administrator-initiated connection termination and long-running requests that failed while waiting on PostgreSQL.

**How to apply:** Check deployment-scoped runtime logs and endpoint latency after publishing. Endpoint metrics can lag by up to 30 minutes, so an empty post-build interval does not confirm recovery. Keep retries bounded and limited to idempotent reads; report persistent database availability separately from app startup or bundle performance.
