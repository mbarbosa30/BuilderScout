ALTER TABLE builders ADD COLUMN IF NOT EXISTS email_notifications_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE builders ADD COLUMN IF NOT EXISTS email_unsub_token text;

CREATE TABLE IF NOT EXISTS builder_email_log (
  id serial PRIMARY KEY,
  builder_id integer NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
  type text NOT NULL,
  subject text NOT NULL,
  preview_text text,
  sent_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_builder_email_log_builder_sent ON builder_email_log(builder_id, sent_at);
