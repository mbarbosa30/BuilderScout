CREATE TABLE "advisor_messages" (
        "id" serial PRIMARY KEY NOT NULL,
        "builder_id" integer NOT NULL,
        "role" text NOT NULL,
        "text" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "builder_market_stats" (
        "id" serial PRIMARY KEY NOT NULL,
        "builder_id" integer NOT NULL,
        "total_scout_locked" real DEFAULT 0 NOT NULL,
        "total_shares" real DEFAULT 0 NOT NULL,
        "share_price" real DEFAULT 1 NOT NULL,
        "normalized_score" real DEFAULT 0 NOT NULL,
        "backers_count" integer DEFAULT 0 NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "builder_market_stats_builder_id_unique" UNIQUE("builder_id")
);
--> statement-breakpoint
CREATE TABLE "builder_notifications" (
        "id" serial PRIMARY KEY NOT NULL,
        "builder_id" integer NOT NULL,
        "type" text NOT NULL,
        "message" text NOT NULL,
        "related_post_id" integer,
        "read" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "builder_posts" (
        "id" serial PRIMARY KEY NOT NULL,
        "builder_id" integer NOT NULL,
        "content" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "builder_projects" (
        "id" serial PRIMARY KEY NOT NULL,
        "builder_id" integer NOT NULL,
        "name" text NOT NULL,
        "description" text,
        "token_address" text,
        "token_symbol" text,
        "status" text DEFAULT 'draft' NOT NULL,
        "source" text DEFAULT 'manual' NOT NULL,
        "website_url" text,
        "github_url" text,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "builder_reviews" (
        "id" serial PRIMARY KEY NOT NULL,
        "builder_id" integer NOT NULL,
        "review_text" text NOT NULL,
        "overall_score" integer NOT NULL,
        "twitter_score" integer,
        "github_score" integer,
        "builder_profile_score" integer,
        "reviewed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "builder_snapshots" (
        "id" serial PRIMARY KEY NOT NULL,
        "builder_id" integer NOT NULL,
        "talent_id" text NOT NULL,
        "display_name" text NOT NULL,
        "score" integer,
        "rank_position" integer,
        "human_checkmark" boolean DEFAULT false NOT NULL,
        "github_contributions" integer,
        "github_stars" integer,
        "github_repos" integer,
        "github_crypto_commits" integer,
        "onchain_contract_tx" integer,
        "onchain_contracts_deployed" integer,
        "onchain_active_contracts" integer,
        "farcaster_followers" integer,
        "farcaster_casts" integer,
        "bqi_score" integer,
        "archetype" text,
        "traction_level" text,
        "credentials_hash" text NOT NULL,
        "snapshot_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "builders" (
        "id" serial PRIMARY KEY NOT NULL,
        "talent_id" text NOT NULL,
        "display_name" text NOT NULL,
        "name" text,
        "bio" text,
        "image_url" text,
        "main_wallet" text,
        "human_checkmark" boolean DEFAULT false NOT NULL,
        "wallet_verified" boolean DEFAULT false NOT NULL,
        "builder_code" text,
        "code_wallet" text,
        "tags" text[] DEFAULT '{}'::text[] NOT NULL,
        "main_role" text,
        "rank_position" integer,
        "score" integer,
        "twitter_handle" text,
        "github_handle" text,
        "traction" jsonb,
        "credentials" jsonb,
        "settings" jsonb,
        "selfclaw_agents" jsonb,
        "discovered_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "builders_talent_id_unique" UNIQUE("talent_id")
);
--> statement-breakpoint
CREATE TABLE "config" (
        "id" serial PRIMARY KEY NOT NULL,
        "key" text NOT NULL,
        "value" text NOT NULL,
        CONSTRAINT "config_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "history_logs" (
        "id" serial PRIMARY KEY NOT NULL,
        "action" text NOT NULL,
        "reason" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "market_positions" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" varchar NOT NULL,
        "builder_id" integer NOT NULL,
        "shares" real DEFAULT 0 NOT NULL,
        "total_scout_locked" real DEFAULT 0 NOT NULL,
        "avg_entry_price" real DEFAULT 1 NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "market_score_history" (
        "id" serial PRIMARY KEY NOT NULL,
        "builder_id" integer NOT NULL,
        "normalized_score" real NOT NULL,
        "share_price" real NOT NULL,
        "total_scout_locked" real NOT NULL,
        "backers_count" integer DEFAULT 0 NOT NULL,
        "recorded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "market_transactions" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" varchar NOT NULL,
        "builder_id" integer NOT NULL,
        "type" text NOT NULL,
        "scout_amount" real NOT NULL,
        "shares" real NOT NULL,
        "price_per_share" real NOT NULL,
        "builder_fee" real DEFAULT 0 NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
        "id" serial PRIMARY KEY NOT NULL,
        "role" text NOT NULL,
        "text" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "post_comments" (
        "id" serial PRIMARY KEY NOT NULL,
        "post_id" integer NOT NULL,
        "builder_id" integer NOT NULL,
        "content" text NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "post_likes" (
        "id" serial PRIMARY KEY NOT NULL,
        "post_id" integer NOT NULL,
        "builder_id" integer NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scout_balances" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" varchar NOT NULL,
        "balance" real DEFAULT 0 NOT NULL,
        "total_deposited" real DEFAULT 0 NOT NULL,
        "total_withdrawn" real DEFAULT 0 NOT NULL,
        "last_claimed_at" timestamp,
        "updated_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "scout_balances_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "scouts" (
        "id" serial PRIMARY KEY NOT NULL,
        "type" text DEFAULT 'scout' NOT NULL,
        "author" text NOT NULL,
        "project" text NOT NULL,
        "ticker" text,
        "token_address" text,
        "score" integer DEFAULT 0 NOT NULL,
        "status" text DEFAULT 'Evaluating' NOT NULL,
        "volume" text,
        "description" text NOT NULL,
        "agent_note" text,
        "tweet_url" text,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "token_snapshots" (
        "id" serial PRIMARY KEY NOT NULL,
        "token_address" text NOT NULL,
        "symbol" text,
        "price_usd" text,
        "market_cap" real,
        "volume_24h" real,
        "liquidity" real,
        "price_change_24h" real,
        "snapshot_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "winners" (
        "id" serial PRIMARY KEY NOT NULL,
        "name" text NOT NULL,
        "author" text NOT NULL,
        "ticker" text NOT NULL,
        "tags" text[] DEFAULT '{}'::text[] NOT NULL,
        "is_reference" boolean DEFAULT false NOT NULL,
        "token_address" text,
        "volume_at_graduation" text,
        "vesting_status" text DEFAULT 'pending' NOT NULL,
        "airdrop_status" text DEFAULT 'none' NOT NULL,
        "token_manager_url" text,
        "builder_code" text,
        "graduated_at" timestamp,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
        "sid" varchar PRIMARY KEY NOT NULL,
        "sess" jsonb NOT NULL,
        "expire" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
        "id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "email" varchar,
        "password" varchar,
        "first_name" varchar,
        "last_name" varchar,
        "wallet_address" varchar,
        "role" varchar DEFAULT 'admin' NOT NULL,
        "builder_id" integer,
        "is_admin" boolean DEFAULT false NOT NULL,
        "created_at" timestamp DEFAULT now(),
        "updated_at" timestamp DEFAULT now(),
        CONSTRAINT "users_email_unique" UNIQUE("email"),
        CONSTRAINT "users_wallet_address_unique" UNIQUE("wallet_address")
);
--> statement-breakpoint
CREATE INDEX "idx_advisor_messages_builder" ON "advisor_messages" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "idx_builder_market_stats_builder" ON "builder_market_stats" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "idx_builder_market_stats_score" ON "builder_market_stats" USING btree ("normalized_score");--> statement-breakpoint
CREATE INDEX "idx_builder_notifications_builder_read" ON "builder_notifications" USING btree ("builder_id","read");--> statement-breakpoint
CREATE INDEX "idx_builder_posts_builder" ON "builder_posts" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "idx_builder_projects_builder" ON "builder_projects" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "idx_builder_projects_token" ON "builder_projects" USING btree ("token_address");--> statement-breakpoint
CREATE INDEX "idx_builder_reviews_builder" ON "builder_reviews" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "idx_builder_snapshots_builder_at" ON "builder_snapshots" USING btree ("builder_id","snapshot_at");--> statement-breakpoint
CREATE INDEX "idx_builder_snapshots_talent_at" ON "builder_snapshots" USING btree ("talent_id","snapshot_at");--> statement-breakpoint
CREATE INDEX "idx_builders_twitter" ON "builders" USING btree ("twitter_handle");--> statement-breakpoint
CREATE INDEX "idx_builders_wallet" ON "builders" USING btree ("main_wallet");--> statement-breakpoint
CREATE INDEX "idx_builders_score" ON "builders" USING btree ("score");--> statement-breakpoint
CREATE UNIQUE INDEX "market_positions_user_builder" ON "market_positions" USING btree ("user_id","builder_id");--> statement-breakpoint
CREATE INDEX "idx_market_positions_user" ON "market_positions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_market_positions_builder" ON "market_positions" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "idx_market_score_history_builder_at" ON "market_score_history" USING btree ("builder_id","recorded_at");--> statement-breakpoint
CREATE INDEX "idx_market_transactions_user" ON "market_transactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_market_transactions_builder" ON "market_transactions" USING btree ("builder_id");--> statement-breakpoint
CREATE INDEX "idx_post_comments_post" ON "post_comments" USING btree ("post_id");--> statement-breakpoint
CREATE UNIQUE INDEX "post_likes_unique" ON "post_likes" USING btree ("post_id","builder_id");--> statement-breakpoint
CREATE INDEX "idx_scout_balances_user" ON "scout_balances" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_scouts_tweet_url" ON "scouts" USING btree ("tweet_url");--> statement-breakpoint
CREATE INDEX "idx_token_snapshots_token_at" ON "token_snapshots" USING btree ("token_address","snapshot_at");--> statement-breakpoint
CREATE INDEX "idx_winners_token" ON "winners" USING btree ("token_address");--> statement-breakpoint
CREATE INDEX "idx_winners_author" ON "winners" USING btree ("author");--> statement-breakpoint
CREATE INDEX "IDX_session_expire" ON "sessions" USING btree ("expire");