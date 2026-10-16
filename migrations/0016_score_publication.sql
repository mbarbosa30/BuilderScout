ALTER TABLE builders ADD COLUMN IF NOT EXISTS score_calibration_id integer;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS score_publication_runs (
  calibration_id integer PRIMARY KEY REFERENCES model_calibration(id),
  started_at timestamp NOT NULL DEFAULT now(),
  completed_at timestamp,
  last_error text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS score_publication_entries (
  calibration_id integer NOT NULL REFERENCES score_publication_runs(calibration_id),
  builder_id integer NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
  bqi_score integer NOT NULL,
  archetype text NOT NULL,
  radar_score integer NOT NULL,
  snapshot jsonb NOT NULL,
  completed_at timestamp,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  CONSTRAINT score_publication_entry_key UNIQUE(calibration_id, builder_id)
);
