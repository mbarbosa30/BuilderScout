---
name: SCOUT trade timeout safety
description: Handle uncertain lock and unlock responses safely when PostgreSQL transactions outlive HTTP requests.
---

Do not treat an HTTP timeout as cancellation of a SCOUT lock or unlock. PostgreSQL work can continue and commit after the user receives an error, so network or transient database failures must be treated as an unknown outcome until balances and positions are reconciled. Avoid automatic retries of these non-idempotent trades.

**Why:** Production logs showed a 503 sent while a lock transaction continued, then a second response attempt after the transaction committed.

**How to apply:** Keep generic response timers off financial mutations, refresh balance and position state on ambiguous failures, and preserve transaction formulas when optimizing market-wide recalculation work.
