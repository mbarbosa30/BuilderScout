CREATE TABLE IF NOT EXISTS "fee_distribution_runs" (
        "id" serial PRIMARY KEY NOT NULL,
        "run_date" text NOT NULL,
        "status" text DEFAULT 'pending' NOT NULL,
        "claim_job_id" text,
        "claim_response" text,
        "claim_tx_hash" text,
        "claim_tx_hashes" text[],
        "scout_claimed" real,
        "weth_claimed" real,
        "scout_balance" real,
        "weth_balance" real,
        "scout_to_a" real,
        "weth_to_a" real,
        "scout_to_b" real,
        "weth_to_b" real,
        "scout_skipped_dust" boolean DEFAULT false NOT NULL,
        "weth_skipped_dust" boolean DEFAULT false NOT NULL,
        "transfer_a_job_id" text,
        "transfer_a_tx_hash" text,
        "transfer_a_tx_hashes" text[],
        "transfer_a_response" text,
        "transfer_b_job_id" text,
        "transfer_b_tx_hash" text,
        "transfer_b_tx_hashes" text[],
        "transfer_b_response" text,
        "error" text,
        "started_at" timestamp DEFAULT now() NOT NULL,
        "completed_at" timestamp
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_fee_distribution_runs_date" ON "fee_distribution_runs" USING btree ("run_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_fee_distribution_runs_started" ON "fee_distribution_runs" USING btree ("started_at");
