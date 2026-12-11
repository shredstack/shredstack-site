CREATE TABLE "fitness_athlete_health" (
	"athlete_id" uuid PRIMARY KEY NOT NULL,
	"health_consent_version" varchar(64) NOT NULL,
	"consented_at" timestamp with time zone NOT NULL,
	"model_opt_in" boolean DEFAULT false NOT NULL,
	"answers" jsonb NOT NULL,
	"answers_version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fitness_athlete_health" ADD CONSTRAINT "fitness_athlete_health_athlete_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."fitness_athletes"("athlete_id") ON DELETE cascade ON UPDATE no action;