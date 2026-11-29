ALTER TABLE "blog_posts" ADD COLUMN "description" varchar(320);--> statement-breakpoint
ALTER TABLE "blog_posts" ADD COLUMN "seo_title" varchar(200);--> statement-breakpoint
ALTER TABLE "blog_posts" ADD COLUMN "og_image" text;--> statement-breakpoint
ALTER TABLE "blog_posts" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "blog_posts" ADD COLUMN "faq" jsonb;--> statement-breakpoint
ALTER TABLE "blog_posts" ADD COLUMN "video_url" text;