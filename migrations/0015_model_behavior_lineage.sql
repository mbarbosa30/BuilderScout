ALTER TABLE "builder_snapshots"
  ADD COLUMN IF NOT EXISTS "model_version" text,
  ADD COLUMN IF NOT EXISTS "calibration_run_id" integer;
--> statement-breakpoint
ALTER TABLE "corpus_builder_observations"
  ADD COLUMN IF NOT EXISTS "model_version" text,
  ADD COLUMN IF NOT EXISTS "calibration_run_id" integer;
--> statement-breakpoint
UPDATE "corpus_builder_observations" AS observation
SET
  "model_version" = snapshot."model_version",
  "calibration_run_id" = snapshot."calibration_run_id"
FROM "builder_snapshots" AS snapshot
WHERE observation."source_snapshot_id" = snapshot."id"
  AND (observation."model_version" IS DISTINCT FROM snapshot."model_version"
    OR observation."calibration_run_id" IS DISTINCT FROM snapshot."calibration_run_id");
