CREATE TABLE IF NOT EXISTS "inference_logs" (
        "id" serial PRIMARY KEY NOT NULL,
        "model" text NOT NULL,
        "prompt_tokens" integer NOT NULL DEFAULT 0,
        "completion_tokens" integer NOT NULL DEFAULT 0,
        "total_tokens" integer NOT NULL DEFAULT 0,
        "estimated_cost_usd" real NOT NULL DEFAULT 0,
        "purpose" text NOT NULL DEFAULT 'general',
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "revenue_events" (
        "id" serial PRIMARY KEY NOT NULL,
        "type" text NOT NULL,
        "amount_usd" real NOT NULL DEFAULT 0,
        "amount_eth" real,
        "description" text NOT NULL,
        "tx_hash" text,
        "token_address" text,
        "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_keys" (
        "id" serial PRIMARY KEY NOT NULL,
        "key_hash" text NOT NULL,
        "name" text NOT NULL,
        "tier" text NOT NULL DEFAULT 'free',
        "request_count" integer NOT NULL DEFAULT 0,
        "last_used_at" timestamp,
        "created_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "api_keys_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inference_logs_created" ON "inference_logs" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_revenue_events_created" ON "revenue_events" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_api_keys_hash" ON "api_keys" USING btree ("key_hash");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "swap_logs" (
        "id" serial PRIMARY KEY NOT NULL,
        "tx_hash" text NOT NULL,
        "token_in" text NOT NULL,
        "token_out" text NOT NULL,
        "amount_in" text NOT NULL,
        "amount_out" text,
        "wallet_address" text NOT NULL,
        "builder_code" text,
        "chain_id" integer NOT NULL DEFAULT 8453,
        "created_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "swap_logs_tx_hash_unique" UNIQUE("tx_hash")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_swap_logs_created" ON "swap_logs" USING btree ("created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_swap_logs_tx_hash_unique" ON "swap_logs" USING btree ("tx_hash");
