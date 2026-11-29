import { and, desc, eq, sql } from "drizzle-orm";
import type { BlogPost } from "@/db/schema";

/**
 * Published-post queries shared by /blog, the homepage, the sitemap, RSS and llms.txt.
 * The DB module is imported lazily so a missing or unreachable database (CI builds use a dummy
 * URL) degrades to "no posts" instead of failing the page.
 */
const QUERY_TIMEOUT_MS = 8000;

/** Rejects after `ms` so an unreachable database (e.g. CI's dummy URL) can't stall a build. */
function withTimeout<T>(promise: Promise<T>, ms = QUERY_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`database query timed out after ${ms}ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export async function getPublishedPosts(limit?: number): Promise<BlogPost[]> {
  try {
    const { db, blogPosts } = await import("@/db");
    const query = db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.published, true))
      .orderBy(desc(sql`coalesce(${blogPosts.publishedAt}, ${blogPosts.createdAt})`));
    return await withTimeout(limit ? query.limit(limit) : query);
  } catch (error) {
    console.error("Failed to load published posts:", error instanceof Error ? error.message : error);
    return [];
  }
}

export async function getPublishedPost(slug: string): Promise<BlogPost | null> {
  try {
    const { db, blogPosts } = await import("@/db");
    const [post] = await withTimeout(
      db
        .select()
        .from(blogPosts)
        .where(and(eq(blogPosts.slug, slug), eq(blogPosts.published, true)))
        .limit(1)
    );
    return post ?? null;
  } catch (error) {
    console.error("Failed to load post:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** First-publish date when known (published_at), else created date. */
export function postPublishedDate(post: BlogPost): Date | null {
  return post.publishedAt ?? post.createdAt ?? null;
}
