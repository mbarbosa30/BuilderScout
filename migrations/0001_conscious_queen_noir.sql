CREATE TABLE "radar_explanations" (
	"id" serial PRIMARY KEY NOT NULL,
	"builder_id" integer NOT NULL,
	"input_hash" text NOT NULL,
	"summary" text NOT NULL,
	"full_explanation" text NOT NULL,
	"generated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "market_transactions" ADD COLUMN "builder_fee" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "market_transactions" ADD COLUMN "burn_amount" real DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_radar_explanations_builder" ON "radar_explanations" USING btree ("builder_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_radar_explanations_builder_hash" ON "radar_explanations" USING btree ("builder_id","input_hash");