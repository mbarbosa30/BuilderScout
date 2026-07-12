-- Model calibration table: stores weekly Pearson-derived BQI and Radar weights.
-- Created idempotently so existing environments (where the table was bootstrapped
-- via direct SQL) are unaffected, while fresh deploys get the table automatically.
CREATE TABLE IF NOT EXISTS model_calibration (
  id SERIAL PRIMARY KEY,
  run_at TIMESTAMP NOT NULL DEFAULT NOW(),
  population_size INTEGER NOT NULL DEFAULT 0,
  bqi_weights JSONB,
  radar_weights JSONB,
  correlation_matrix JSONB,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_model_calibration_run_at ON model_calibration(run_at DESC);
