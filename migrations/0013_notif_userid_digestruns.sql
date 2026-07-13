ALTER TABLE builder_email_log ADD COLUMN IF NOT EXISTS user_id text REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_builder_email_log_user_sent ON builder_email_log(user_id, sent_at);

CREATE TABLE IF NOT EXISTS notif_digest_runs (
  id serial PRIMARY KEY,
  ran_at timestamp NOT NULL DEFAULT now(),
  sent integer NOT NULL DEFAULT 0,
  skipped integer NOT NULL DEFAULT 0
);
