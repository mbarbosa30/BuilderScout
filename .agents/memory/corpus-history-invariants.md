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

The public corpus targets a seven-day full-roster heartbeat while retaining event-driven snapshots between heartbeats. BQI is a prospective 30-day forecast against the subsequently observed builder score, but readiness remains `not_ready` until enough horizons mature and outcomes are verified.

**Why:** Change-only snapshots produced sparse, irregular histories, and an undated contemporaneous model output could not form forecast-to-outcome episodes.

**How to apply:** Preserve weekly unchanged-value observations, publish the forecast horizon and target explicitly, and never promote readiness merely because row volume increased.

Zeno forecast discovery requires the public channel identity and emitted value key to agree on a canonical `forecast.*` name; describing a `model.*` output as a forecast is not sufficient.

**Why:** Zeno repeatedly classified the source as observed-only even when `model.bqi_score` carried a forecast class and P30D metadata.

**How to apply:** Emit `forecast.bqi_score` in both metadata and observations, include explicit forecast type/horizon/target fields, and prevent stale metadata caching.

On autoscale publishes, calibration must not race the roster refresh. A production catch-up now checks seven-day coverage across the entire builder roster, runs ingestion and snapshot capture first, then force-trains BQI and Radar.

**Why:** The previous independent timers produced a successful calibration timestamp before the same startup’s refreshed observations existed; checking only the newest snapshot also hid stale builders.

**How to apply:** Keep the catch-up single-flight across instances, base freshness on full-roster coverage rather than the global newest row, and verify both corpus and calibration timestamps after publish.

The full-roster heartbeat must be persisted before any network enrichment, with shared batch scoring rather than per-builder calibration loads.

**Why:** Slow enrichment and repeated scoring work left only a tiny prefix of the roster covered before an autoscale instance stopped.

**How to apply:** Capture the current roster first, log batch progress, and run provider refreshes only after the immutable heartbeat is safe.

Provider-derived channels that are provably duplicated across distinct metrics must be quarantined for internal model inputs and public serialization without mutating published ledger vintages.

**Why:** Historical GitHub contribution counts were copied into stars and repository fields, making those channels look independent when they were not.

**How to apply:** Preserve the immutable source row, retain only the plausible metric, and emit null for contaminated sibling channels in both scoring/training accessors and public responses.