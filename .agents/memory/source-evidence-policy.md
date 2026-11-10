---
name: Source evidence policy
description: Independence, identity confidence, and honest limits for multi-source training evidence.
---

An aggregator and the underlying platform do not provide independent corroboration. Coverage should distinguish independent measured families from the number of collectors or populated metrics.

**Why:** Multiple copies of the same GitHub/social evidence made source breadth look stronger than it was.

**How to apply:** Keep aggregate evidence usable with provenance, but do not count it again as an independent measured family.

Wallet ownership and website ownership must not be inferred merely from a stored wallet or repository homepage. Package adoption needs a registry-to-owned-repository association, not just a package name in a manifest.

**Why:** A builder can list another project's website or package, and an unverified wallet is not sufficient attribution for a training example.

**How to apply:** Preserve such observations as evidence with explicit confidence; exclude unverified associations from training eligibility rather than inventing verification.

Data-pipeline readiness is not model readiness. New provenance begins when evidence is actually collected and persisted; legacy mutable profile timestamps cannot establish historical availability.

**Why:** Successful fetching, trustworthy temporal features, and prospective predictive validity are separate requirements.

**How to apply:** Keep readiness blockers explicit. Do not backfill invented source clocks or claim predictive improvement from richer ingestion. Background timers also cannot guarantee refresh cadence while an autoscale instance is asleep.

BQI must omit missing metrics, shrink partially observed dimension scores toward a neutral midpoint by feature coverage, and require at least half of a dimension's feature weight before assigning that dimension an archetype. Show evidence coverage separately; it is not confidence.

**Why:** Reweighting a single available signal to a full dimension score over-rewards sparse profiles, while filling missing values with zero unfairly penalizes them.

**How to apply:** Keep score computation, archetype eligibility, and profile coverage displays aligned. Never present missing evidence as low performance or as a success probability.
