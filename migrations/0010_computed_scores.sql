ALTER TABLE "builders" ADD COLUMN IF NOT EXISTS "bqi_score" integer;
ALTER TABLE "builders" ADD COLUMN IF NOT EXISTS "archetype" text;
ALTER TABLE "builders" ADD COLUMN IF NOT EXISTS "computed_radar_score" integer;
ALTER TABLE "builders" ADD COLUMN IF NOT EXISTS "scored_at" timestamp;

CREATE INDEX IF NOT EXISTS "idx_builders_bqi_score" ON "builders" ("bqi_score");
