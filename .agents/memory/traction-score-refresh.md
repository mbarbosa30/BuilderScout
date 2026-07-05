---
name: Traction + Score Refresh Wiring
description: Why traction was NULL for all builders and how the fix works
---

## Rule
Traction and Talent Protocol score refresh must be wired as background sub-drivers in the 24h snapshot cycle. They were originally admin-only manual API endpoints with no scheduler.

## Why
- `updateBuilderTraction` was called only from `POST /api/builders/:id/traction` (admin route)
- Talent Protocol credential refresh only called from `POST /api/builders/:id/credentials` (admin route)  
- Result: `builders.traction = NULL` for all 3,787 builders, scores 19+ days stale

## How to apply
`server/services/builder-snapshots.ts` now has two sub-drivers wired into `captureAllBuilderSnapshots`:
- `refreshScoresBatch`: TALENT_API_KEY required, 25/day, 3-day stale window, 1.5s delay
- `refreshTractionBatch`: no key needed (GitHub public), 10/day, 7-day stale window, 4s delay (GitHub 60req/hr unauthenticated limit)
- Both appear as tracked sub-drivers in System Health widget
- Batch sizes: `TRACTION_BATCH_SIZE` / `SCORE_REFRESH_BATCH_SIZE` env vars

**Why:** Adding GITHUB_TOKEN env var would raise limit to 5000/hr and allow larger traction batches.
