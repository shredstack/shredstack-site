CREATE TABLE "fitness_community_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"table_id" varchar(64) NOT NULL,
	"version" varchar(20) NOT NULL,
	"built" date NOT NULL,
	"athletes" integer NOT NULL,
	"rows" integer NOT NULL,
	"sha256" varchar(64),
	"body" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "fitness_community_snapshots_table_version_idx" ON "fitness_community_snapshots" USING btree ("table_id","version");