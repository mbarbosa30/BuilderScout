---
name: Corpus history invariants
description: Why public training feeds need independent immutable storage and precision-preserving cursors.
---

Published training observations must live in an append-only ledger that is independent of mutable or cascade-deletable application records. Corrections add a higher revision for the same entity and observation time.

**Why:** A feed backed directly by ordinary application snapshots can silently lose historical truth when a parent record is deleted. PostgreSQL microsecond timestamps also cannot safely round-trip through JavaScript `Date`, which truncates to milliseconds and can make keyset pages repeat or skip rows.

**How to apply:** For corpus or audit feeds, store timezone-aware observation and availability timestamps in a no-cascade ledger, preserve exact database precision in responses and cursors, and bind signed cursors to all filtering and ordering inputs.

In this Replit deployment, publishing can bring the ledger table schema to production without replaying a historical data-population statement. Keep an idempotent application-level backfill from existing snapshots for the first production rollout; future snapshot writes should continue mirroring into the ledger.

**Why:** Production had thousands of existing snapshots but an empty corpus ledger after the table was published, causing a valid API contract to return zero entities.

**How to apply:** Run the backfill before registering routes, use a conflict-safe insert keyed by source snapshot, and treat failure as visible operational debt rather than silently claiming corpus readiness.