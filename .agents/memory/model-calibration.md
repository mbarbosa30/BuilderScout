---
name: Model calibration system
description: Weekly Pearson-correlation job that derives BQI/Radar weights from population data and stores them in model_calibration table.
---

# Model Calibration System

## What it does
Instead of hard-coded BQI dimension weights (code 30, social 25, onchain 30, etc.), a weekly job computes Pearson correlations between each dimension's percentile score and a "sustained activity proxy" across all builders, then normalizes those correlations into the new weights.

## Architecture
- `shared/schema.ts` — `modelCalibration` pgTable with columns: id, run_at, population_size, bqi_weights (jsonb), radar_weights (jsonb), correlation_matrix (jsonb), notes
- `server/services/model-calibration.ts` — `runModelCalibration()` computes correlations + writes record; `getCalibration()` returns latest (cached 1h); `invalidateCalibrationCache()` clears cache
- `server/services/scoring.ts` — `computeBqi(builder, pop, weights?)` accepts optional `BqiWeights`; `DEFAULT_BQI_WEIGHTS` constant exported
- `server/services/talentRadar.ts` — `computeTalentRadar/Batch` accepts optional `RadarWeights` in config; `DEFAULT_RADAR_WEIGHTS` exported
- `server/storage.ts` — `createCalibrationRun`, `getLatestCalibration`, `getCalibrationHistory` on both IStorage interface and DatabaseStorage
- `server/services/builder-snapshots.ts` — calibration runs after nightly snapshot cycle via `runWithTracking("model-calibration", ...)`

## Key design decisions
- **Falls back to hard-coded defaults** when no calibration record exists yet (first week)
- **7-day staleness threshold** — calibration skips if last run is < 7 days ago
- **Minimum weight floors** — 3pp for BQI dimensions, 5pp for Radar components, to prevent any dimension collapsing to zero
- **Sustained activity proxy** = normalized snapshot count (last 90 days) * 0.5 + growth score (fraction of metrics that improved) * 0.5
- **Correlation matrix** is stored in the calibration record and served from DB by the analytics-intelligence route (avoids recomputing on every request)

## Admin endpoints
- `GET /api/admin/calibration/history?limit=N` — calibration run history
- `POST /api/admin/calibration/run` — manual trigger, bypasses staleness check (but runModelCalibration itself still checks staleness — force needs code edit)

**Why:** The model-calibration manual trigger via POST does NOT bypass the staleness check inside `runModelCalibration()`. If you need to force a re-run, you'd need to temporarily lower `CALIBRATION_STALE_DAYS` or delete the latest record from the table.

## DB migration
Table was created via direct SQL (drizzle-kit push is interactive and blocks on unrelated constraint prompts). Re-run if deploying fresh:
```sql
CREATE TABLE IF NOT EXISTS model_calibration (
  id SERIAL PRIMARY KEY,
  run_at TIMESTAMP DEFAULT NOW() NOT NULL,
  population_size INTEGER NOT NULL,
  bqi_weights JSONB NOT NULL,
  radar_weights JSONB NOT NULL,
  correlation_matrix JSONB NOT NULL,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_model_calibration_run_at ON model_calibration (run_at);
```
