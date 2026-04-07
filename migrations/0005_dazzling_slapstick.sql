CREATE TABLE "api_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"key_hash" text NOT NULL,
	"name" text NOT NULL,
	"tier" text DEFAULT 'free' NOT NULL,
	"request_count" integer DEFAULT 0 NOT NULL,
	"last_used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "api_keys_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
CREATE TABLE "inference_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"model" text NOT NULL,
	"prompt_tokens" integer DEFAULT 0 NOT NULL,
	"completion_tokens" integer DEFAULT 0 NOT NULL,
	"total_tokens" integer DEFAULT 0 NOT NULL,
	"estimated_cost_usd" real DEFAULT 0 NOT NULL,
	"purpose" text DEFAULT 'general' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "revenue_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"amount_usd" real DEFAULT 0 NOT NULL,
	"amount_eth" real,
	"description" text NOT NULL,
	"tx_hash" text,
	"token_address" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "swap_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"tx_hash" text NOT NULL,
	"token_in" text NOT NULL,
	"token_out" text NOT NULL,
	"amount_in" text NOT NULL,
	"amount_out" text,
	"wallet_address" text NOT NULL,
	"builder_code" text,
	"chain_id" integer DEFAULT 8453 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "swap_logs_tx_hash_unique" UNIQUE("tx_hash")
);
--> statement-breakpoint
CREATE INDEX "idx_api_keys_hash" ON "api_keys" USING btree ("key_hash");--> statement-breakpoint
CREATE INDEX "idx_inference_logs_created" ON "inference_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_revenue_events_created" ON "revenue_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_swap_logs_created" ON "swap_logs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_swap_logs_tx_hash_unique" ON "swap_logs" USING btree ("tx_hash");