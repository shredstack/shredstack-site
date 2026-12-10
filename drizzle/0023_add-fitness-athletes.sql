CREATE TABLE "fitness_athlete_evidence" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"athlete_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"key" varchar(100) NOT NULL,
	"step_id" varchar(100),
	"value" double precision NOT NULL,
	"unit" varchar(12),
	"reps" integer,
	"division" varchar(12),
	"month" date NOT NULL,
	"confidence" varchar(8),
	"provenance" varchar(12) NOT NULL,
	"quality" varchar(16),
	"flags" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fitness_athlete_sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"athlete_id" uuid NOT NULL,
	"kind" varchar(16) NOT NULL,
	"generator" varchar(64),
	"schema_version" varchar(8),
	"model_version" varchar(32) NOT NULL,
	"library_version" varchar(20) NOT NULL,
	"window_start" date,
	"window_end" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fitness_athletes" (
	"athlete_id" uuid PRIMARY KEY NOT NULL,
	"sex" varchar(10),
	"age_group" varchar(10),
	"age" integer,
	"bodyweight_lb" real,
	"units" varchar(2) DEFAULT 'lb' NOT NULL,
	"persona" varchar(12),
	"training_days" integer,
	"training_age" varchar(12),
	"consent_version" varchar(64) NOT NULL,
	"consented_at" timestamp with time zone NOT NULL,
	"user_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fitness_athlete_evidence" ADD CONSTRAINT "fitness_athlete_evidence_source_fk" FOREIGN KEY ("source_id") REFERENCES "public"."fitness_athlete_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fitness_athlete_sources" ADD CONSTRAINT "fitness_athlete_sources_athlete_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."fitness_athletes"("athlete_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fitness_athletes" ADD CONSTRAINT "fitness_athletes_user_id_crossfit_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."crossfit_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fitness_athlete_evidence_kind_key_idx" ON "fitness_athlete_evidence" USING btree ("kind","key");--> statement-breakpoint
CREATE INDEX "fitness_athlete_evidence_athlete_idx" ON "fitness_athlete_evidence" USING btree ("athlete_id");--> statement-breakpoint
CREATE INDEX "fitness_athlete_evidence_source_idx" ON "fitness_athlete_evidence" USING btree ("source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fitness_athlete_sources_athlete_kind_idx" ON "fitness_athlete_sources" USING btree ("athlete_id","kind");