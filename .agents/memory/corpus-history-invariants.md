---
name: Corpus history invariants
description: Why public training feeds need independent immutable storage and precision-preserving cursors.
---

Published training observations must live in an append-only ledger that is independent of mutable or cascade-deletable application records. Corrections add a higher revision for the same entity and observation time.

**Why:** A feed backed directly by ordinary application snapshots can silently lose historical truth when a parent record is deleted. PostgreSQL microsecond timestamps also cannot safely round-trip through JavaScript `Date`, which truncates to milliseconds and can make keyset pages repeat or skip rows.

**How to apply:** For corpus or audit feeds, store timezone-aware observation and availability timestamps in a no-cascade ledger, preserve exact database precision in responses and cursors, and bind signed cursors to all filtering and ordering inputs.