CREATE TABLE "fitness_profile_contribution_points" (
	"id" serial PRIMARY KEY NOT NULL,
	"contribution_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"key" varchar(100) NOT NULL,
	"step_id" varchar(100),
	"value" double precision NOT NULL,
	"division" varchar(12),
	"month" date NOT NULL,
	"confidence" varchar(8) NOT NULL,
	"evidence_count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fitness_profile_contributions" (
	"id" serial PRIMARY KEY NOT NULL,
	"contribution_id" uuid NOT NULL,
	"sex" varchar(10) NOT NULL,
	"age_group" varchar(10) NOT NULL,
	"bodyweight_band" varchar(16),
	"model_version" varchar(32) NOT NULL,
	"library_version" varchar(20) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fitness_profile_contributions_contribution_id_unique" UNIQUE("contribution_id")
);
--> statement-breakpoint
CREATE TABLE "fitness_profile_import_sends" (
	"signature_hash" varchar(64) PRIMARY KEY NOT NULL,
	"sender_hash" varchar(64) NOT NULL,
	"counted" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fitness_profile_imports" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"ciphertext" "bytea" NOT NULL,
	"iv" "bytea" NOT NULL,
	"auth_tag" "bytea" NOT NULL,
	"sender_hash" varchar(64) NOT NULL,
	"size_bytes" integer NOT NULL,
	"library_version" varchar(20) NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fitness_profile_contribution_points" ADD CONSTRAINT "fitness_profile_points_contribution_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."fitness_profile_contributions"("contribution_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fitness_profile_contribution_points_contribution_idx" ON "fitness_profile_contribution_points" USING btree ("contribution_id");--> statement-breakpoint
CREATE INDEX "fitness_profile_contribution_points_kind_key_idx" ON "fitness_profile_contribution_points" USING btree ("kind","key");--> statement-breakpoint
CREATE INDEX "fitness_profile_import_sends_sender_created_idx" ON "fitness_profile_import_sends" USING btree ("sender_hash","created_at");--> statement-breakpoint
CREATE INDEX "fitness_profile_import_sends_created_idx" ON "fitness_profile_import_sends" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "fitness_profile_imports_expires_idx" ON "fitness_profile_imports" USING btree ("expires_at");