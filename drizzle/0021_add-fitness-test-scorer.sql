CREATE TABLE "fitness_test_daily_counts" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" date NOT NULL,
	"event" varchar(40) NOT NULL,
	"count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fitness_test_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(100) NOT NULL,
	"name" varchar(255) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fitness_test_events_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "fitness_test_results" (
	"id" serial PRIMARY KEY NOT NULL,
	"submission_id" integer NOT NULL,
	"test_id" integer NOT NULL,
	"variant_key" varchar(100) NOT NULL,
	"raw" jsonb NOT NULL,
	"score" double precision NOT NULL,
	"score_unit" varchar(10) NOT NULL,
	"components" jsonb NOT NULL,
	"flagged" boolean DEFAULT false NOT NULL,
	"flag_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fitness_test_submissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_id" integer NOT NULL,
	"user_id" integer,
	"anon_id" varchar(64),
	"sex" varchar(10) NOT NULL,
	"age" integer,
	"age_group" varchar(10) NOT NULL,
	"bodyweight_lb" real,
	"contribute" boolean DEFAULT false NOT NULL,
	"source" varchar(100) DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fitness_test_results" ADD CONSTRAINT "fitness_test_results_submission_id_fitness_test_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."fitness_test_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fitness_test_submissions" ADD CONSTRAINT "fitness_test_submissions_event_id_fitness_test_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."fitness_test_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fitness_test_submissions" ADD CONSTRAINT "fitness_test_submissions_user_id_crossfit_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."crossfit_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fitness_test_daily_counts_day_event_idx" ON "fitness_test_daily_counts" USING btree ("day","event");--> statement-breakpoint
CREATE UNIQUE INDEX "fitness_test_results_submission_test_idx" ON "fitness_test_results" USING btree ("submission_id","test_id");--> statement-breakpoint
CREATE INDEX "fitness_test_results_test_variant_idx" ON "fitness_test_results" USING btree ("test_id","variant_key");--> statement-breakpoint
CREATE UNIQUE INDEX "fitness_test_submissions_event_user_idx" ON "fitness_test_submissions" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fitness_test_submissions_event_anon_idx" ON "fitness_test_submissions" USING btree ("event_id","anon_id");