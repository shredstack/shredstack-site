import { and, desc, eq } from "drizzle-orm";
import type { BlogPost } from "@/db/schema";

/**
 * Published-post queries shared by /blog, the homepage, the sitemap, RSS and llms.txt.
 * The DB module is imported lazily so a missing or unreachable database (CI builds use a dummy
 * URL) degrades to "no posts" instead of failing the page.
 */
export async function getPublishedPosts(limit?: number): Promise<BlogPost[]> {
  try {
    const { db, blogPosts } = await import("@/db");
    const query = db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.published, true))
      .orderBy(desc(blogPosts.createdAt));
    return limit ? await query.limit(limit) : await query;
  } catch (error) {
    console.error("Failed to load published posts", error);
    return [];
  }
}

export async function getPublishedPost(slug: string): Promise<BlogPost | null> {
  try {
    const { db, blogPosts } = await import("@/db");
    const [post] = await db
      .select()
      .from(blogPosts)
      .where(and(eq(blogPosts.slug, slug), eq(blogPosts.published, true)))
      .limit(1);
    return post ?? null;
  } catch (error) {
    console.error("Failed to load post", error);
    return null;
  }
}

/** First-publish date when known, else created date. */
export function postPublishedDate(post: BlogPost): Date | null {
  return post.createdAt ?? null;
}
