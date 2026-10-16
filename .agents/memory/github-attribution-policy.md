---
name: GitHub attribution policy
description: Ownership checks must cover legacy enrichment, late writes, and scoring, not only the evidence queue.
---

Require verified, exact-handle GitHub connections for local/member-declared identities across all enrichment paths. Existing imported provider attribution remains eligible unless the member overrides or disconnects it.

**Why:** Checking the source-evidence queue alone left a legacy domain-enrichment path able to award another account's GitHub scoring signals.

**How to apply:** Gate snapshot, traction, direct refresh, persistence, and scoring reads together. Clear attributed traction and derived score caches when identity changes; reject late writes for the prior identity. Do not rewrite immutable historical observations.
