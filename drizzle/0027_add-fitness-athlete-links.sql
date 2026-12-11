ALTER TABLE "fitness_athletes" ADD COLUMN "link_consent_version" varchar(64);--> statement-breakpoint
ALTER TABLE "fitness_athletes" ADD COLUMN "linked_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "fitness_athletes_user_idx" ON "fitness_athletes" USING btree ("user_id");