ALTER TABLE "builder_projects" ADD COLUMN "fetched_title" text;--> statement-breakpoint
ALTER TABLE "builder_projects" ADD COLUMN "fetched_description" text;--> statement-breakpoint
ALTER TABLE "builder_projects" ADD COLUMN "fetched_tech_stack" text[];--> statement-breakpoint
ALTER TABLE "builder_projects" ADD COLUMN "fetched_stars" integer;--> statement-breakpoint
ALTER TABLE "builder_projects" ADD COLUMN "og_image" text;--> statement-breakpoint
ALTER TABLE "builder_projects" ADD COLUMN "last_fetched_at" timestamp;
