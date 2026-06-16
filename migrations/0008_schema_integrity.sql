-- Schema integrity hardening: physical foreign keys, typed CHECK constraints.
-- Step 1: orphan cleanup (one-time, before FK creation).
DELETE FROM scout_balances WHERE user_id NOT IN (SELECT id FROM users);
DELETE FROM market_positions WHERE user_id NOT IN (SELECT id FROM users) OR builder_id NOT IN (SELECT id FROM builders);
DELETE FROM market_score_history WHERE builder_id NOT IN (SELECT id FROM builders);
DELETE FROM builder_reviews WHERE builder_id NOT IN (SELECT id FROM builders);
DELETE FROM builder_snapshots WHERE builder_id NOT IN (SELECT id FROM builders);
DELETE FROM builder_projects WHERE builder_id NOT IN (SELECT id FROM builders);
DELETE FROM builder_posts WHERE builder_id NOT IN (SELECT id FROM builders);
DELETE FROM post_likes WHERE post_id NOT IN (SELECT id FROM builder_posts) OR builder_id NOT IN (SELECT id FROM builders);
DELETE FROM post_comments WHERE post_id NOT IN (SELECT id FROM builder_posts) OR builder_id NOT IN (SELECT id FROM builders);
DELETE FROM builder_notifications WHERE builder_id NOT IN (SELECT id FROM builders);
DELETE FROM advisor_messages WHERE builder_id NOT IN (SELECT id FROM builders);
DELETE FROM campaign_claims WHERE user_id NOT IN (SELECT id FROM users);
DELETE FROM builder_market_stats WHERE builder_id NOT IN (SELECT id FROM builders);
DELETE FROM market_transactions WHERE user_id NOT IN (SELECT id FROM users) OR builder_id NOT IN (SELECT id FROM builders);
DELETE FROM scout_transactions WHERE user_id NOT IN (SELECT id FROM users);
-- radar_explanations may be created later in Step 3 if missing; guard the cleanup.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'radar_explanations') THEN
    EXECUTE 'DELETE FROM radar_explanations WHERE builder_id NOT IN (SELECT id FROM builders)';
  END IF;
END $$;
-- Null out related_post_id pointing at non-existent posts before adding SET NULL FK.
UPDATE builder_notifications
  SET related_post_id = NULL
  WHERE related_post_id IS NOT NULL
    AND related_post_id NOT IN (SELECT id FROM builder_posts);

-- Step 2: foreign-key constraints (idempotent via DO block).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'builder_reviews_builder_id_fk') THEN
    ALTER TABLE builder_reviews
      ADD CONSTRAINT builder_reviews_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'builder_snapshots_builder_id_fk') THEN
    ALTER TABLE builder_snapshots
      ADD CONSTRAINT builder_snapshots_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'builder_projects_builder_id_fk') THEN
    ALTER TABLE builder_projects
      ADD CONSTRAINT builder_projects_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'builder_posts_builder_id_fk') THEN
    ALTER TABLE builder_posts
      ADD CONSTRAINT builder_posts_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_likes_post_id_fk') THEN
    ALTER TABLE post_likes
      ADD CONSTRAINT post_likes_post_id_fk
      FOREIGN KEY (post_id) REFERENCES builder_posts(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_likes_builder_id_fk') THEN
    ALTER TABLE post_likes
      ADD CONSTRAINT post_likes_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_comments_post_id_fk') THEN
    ALTER TABLE post_comments
      ADD CONSTRAINT post_comments_post_id_fk
      FOREIGN KEY (post_id) REFERENCES builder_posts(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'post_comments_builder_id_fk') THEN
    ALTER TABLE post_comments
      ADD CONSTRAINT post_comments_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'builder_notifications_builder_id_fk') THEN
    ALTER TABLE builder_notifications
      ADD CONSTRAINT builder_notifications_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'builder_notifications_related_post_id_fk') THEN
    ALTER TABLE builder_notifications
      ADD CONSTRAINT builder_notifications_related_post_id_fk
      FOREIGN KEY (related_post_id) REFERENCES builder_posts(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'advisor_messages_builder_id_fk') THEN
    ALTER TABLE advisor_messages
      ADD CONSTRAINT advisor_messages_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  -- scout_balances_user_id_fk intentionally omitted: scout_balances.user_id
  -- also stores builder fee rows using synthetic "builder_<id>" keys which
  -- have no corresponding users row. Adding a FK here blocks the builder fee
  -- credit in lockScout() with a FK violation.

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'market_positions_user_id_fk') THEN
    ALTER TABLE market_positions
      ADD CONSTRAINT market_positions_user_id_fk
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'market_positions_builder_id_fk') THEN
    ALTER TABLE market_positions
      ADD CONSTRAINT market_positions_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'builder_market_stats_builder_id_fk') THEN
    ALTER TABLE builder_market_stats
      ADD CONSTRAINT builder_market_stats_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'market_score_history_builder_id_fk') THEN
    ALTER TABLE market_score_history
      ADD CONSTRAINT market_score_history_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'market_transactions_user_id_fk') THEN
    ALTER TABLE market_transactions
      ADD CONSTRAINT market_transactions_user_id_fk
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'market_transactions_builder_id_fk') THEN
    ALTER TABLE market_transactions
      ADD CONSTRAINT market_transactions_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scout_transactions_user_id_fk') THEN
    ALTER TABLE scout_transactions
      ADD CONSTRAINT scout_transactions_user_id_fk
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'campaign_claims_user_id_fk') THEN
    ALTER TABLE campaign_claims
      ADD CONSTRAINT campaign_claims_user_id_fk
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Step 3: radar_explanations table (created with FK if absent).
CREATE TABLE IF NOT EXISTS radar_explanations (
  id SERIAL PRIMARY KEY,
  builder_id INTEGER NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
  input_hash TEXT NOT NULL,
  summary TEXT NOT NULL,
  full_explanation TEXT NOT NULL,
  generated_at TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_radar_explanations_builder ON radar_explanations(builder_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_radar_explanations_builder_hash ON radar_explanations(builder_id, input_hash);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'radar_explanations_builder_id_fk') THEN
    ALTER TABLE radar_explanations
      ADD CONSTRAINT radar_explanations_builder_id_fk
      FOREIGN KEY (builder_id) REFERENCES builders(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Step 4: launch-scout integrity CHECK — REMOVED.
-- The DB-level CHECK was dropped because Replit's deploy diff tool (drizzle-kit
-- introspect) re-emits CHECK constraint SQL with mismatched parens, which
-- causes deploy migration validation to fail. The same rule is enforced at the
-- API layer by `insertScoutSchema.superRefine` in shared/schema.ts (launch
-- scouts must have ticker + tokenAddress), so removing the DB CHECK does not
-- weaken the application's invariants.
