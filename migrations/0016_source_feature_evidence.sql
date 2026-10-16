CREATE TABLE IF NOT EXISTS builder_source_observations (
  id serial PRIMARY KEY, builder_id integer NOT NULL, source text NOT NULL,
  status text NOT NULL, identity jsonb NOT NULL, raw jsonb NOT NULL, features jsonb NOT NULL,
  fetched_at timestamptz NOT NULL, available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  version text NOT NULL, error text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS source_observation_history_idx
  ON builder_source_observations (builder_id, source, available_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS builder_source_state (
  builder_id integer NOT NULL, source text NOT NULL, identity_key text NOT NULL,
  status text NOT NULL DEFAULT 'pending', last_attempt_at timestamptz, last_success_at timestamptz,
  observation_id integer, success_observation_id integer,
  next_attempt_at timestamptz NOT NULL DEFAULT now(), lease_token text, lease_until timestamptz,
  failures integer NOT NULL DEFAULT 0, error text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS builder_source_state_key ON builder_source_state(builder_id, source);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS source_state_due_idx ON builder_source_state(source, next_attempt_at);
