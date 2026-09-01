CREATE TABLE IF NOT EXISTS "corpus_builder_observations" (
  "id" serial PRIMARY KEY NOT NULL,
  "builder_id" integer NOT NULL,
  "observed_at" timestamp with time zone NOT NULL,
  "available_at" timestamp with time zone NOT NULL,
  "revision" integer NOT NULL,
  "values" jsonb NOT NULL,
  "source_snapshot_id" integer NOT NULL,
  CONSTRAINT "corpus_builder_observations_source_snapshot_id_unique" UNIQUE("source_snapshot_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "corpus_builder_observations_entity_time_revision"
  ON "corpus_builder_observations" USING btree ("builder_id", "observed_at", "revision");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "corpus_builder_observations_entity_time"
  ON "corpus_builder_observations" USING btree ("builder_id", "observed_at", "id");
--> statement-breakpoint
INSERT INTO "corpus_builder_observations" (
  "builder_id",
  "observed_at",
  "available_at",
  "revision",
  "values",
  "source_snapshot_id"
)
SELECT
  ranked.builder_id,
  ranked.snapshot_at AT TIME ZONE 'UTC',
  ranked.snapshot_at AT TIME ZONE 'UTC',
  ranked.revision,
  jsonb_build_object(
    'obs.builder_score', ranked.score,
    'obs.github_contributions', ranked.github_contributions,
    'obs.github_stars', ranked.github_stars,
    'obs.github_repositories', ranked.github_repos,
    'obs.farcaster_followers', ranked.farcaster_followers,
    'model.bqi_score', ranked.bqi_score
  ),
  ranked.id
FROM (
  SELECT
    source.*,
    ROW_NUMBER() OVER (
      PARTITION BY source.builder_id, source.snapshot_at
      ORDER BY source.id
    )::integer AS revision
  FROM "builder_snapshots" source
) ranked
ON CONFLICT ("source_snapshot_id") DO NOTHING;