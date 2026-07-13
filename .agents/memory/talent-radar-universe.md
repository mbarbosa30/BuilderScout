---
name: Talent radar universe bug
description: computeRadarBatchCalibrated needs allBuilders (full population) as percentile-rank universe, not just the candidate subset; plus all-time snapshots not 90-day window
---

## The rule
When calling `computeRadarBatchCalibrated(candidates, snapshots, config)` for a subset of builders, always pass `universe: allBuilders` in config so percentile ranks are computed against the full 351-builder population.

Also: fetch snapshots with `getAllBuilderSnapshots()` (no date arg) — not a 90-day cutoff — so historical snapshots from builders first seen >90 days ago are included.

## Why
Two compounding bugs caused the talent-radar API to return 0 rising stars when 7 existed in the DB:

1. **90-day snapshot cutoff**: The 7 high-potential builders were first seen in March 2026 (~118 days ago). Their 4-7 snapshots mostly pre-date the 90-day window (cutoff = April 14). Live recomputation sees near-zero snapshots → trajectoryMomentum ≈ 0 → radar score drops far below 65.

2. **Wrong percentile universe**: `computeTalentRadarBatch` uses `allBuilders` for `percentileRank()`. When only 7 candidates are passed, a builder with 68 contracts ranks ~50th percentile among 7 elite builders — not ~98th percentile among 351. `currentStrength` collapses, score < 65.

## How to apply
- `computeTalentRadarBatch` / `computeRadarBatchCalibrated` now accept `config.universe?: Builder[]`
- The `universe` param (when set) overrides `builders` as the percentile-rank population inside `computeTalentRadar`
- Talent-radar route passes `{ highPotentialThreshold, universe: allBuilders }`
- `computeAndPersistAllScores` daily job also switched to all-time snapshots for consistency
- The scatter endpoint's null-builder live-compute path similarly uses all-time snapshots
