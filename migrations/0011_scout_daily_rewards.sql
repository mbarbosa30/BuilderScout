CREATE TABLE IF NOT EXISTS "scout_daily_rewards" (
        "id" serial PRIMARY KEY NOT NULL,
        "run_date" text NOT NULL,
        "status" text DEFAULT 'pending' NOT NULL,
        "total_builders" integer,
        "total_scout_allocated" real,
        "total_scout_sent" real,
        "capped_at" real,
        "error" text,
        "started_at" timestamp DEFAULT now() NOT NULL,
        "completed_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_scout_daily_rewards_date" ON "scout_daily_rewards" USING btree ("run_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_scout_daily_rewards_started" ON "scout_daily_rewards" USING btree ("started_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scout_daily_reward_entries" (
        "id" serial PRIMARY KEY NOT NULL,
        "reward_id" integer NOT NULL REFERENCES "scout_daily_rewards"("id") ON DELETE CASCADE,
        "builder_id" integer NOT NULL,
        "wallet_address" text NOT NULL,
        "bqi_score" real NOT NULL,
        "scout_amount" real NOT NULL,
        "tx_hash" text,
        "status" text DEFAULT 'pending' NOT NULL,
        "error" text,
        "processed_at" timestamp
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_scout_daily_reward_entries_reward" ON "scout_daily_reward_entries" USING btree ("reward_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_scout_daily_reward_entries_builder" ON "scout_daily_reward_entries" USING btree ("builder_id");
