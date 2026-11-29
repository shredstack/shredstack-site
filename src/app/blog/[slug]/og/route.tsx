import { getPublishedPost } from "@/lib/blog/posts";
import { titleCard } from "@/lib/og/card";

/** Generated 1200×630 share image for a published post (title + first tag). */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return new Response("Not found", { status: 404 });
  const tag = post.tags?.[0]?.replace(/-/g, " ");
  return titleCard({ kicker: tag ? `Blog · ${tag}` : "Blog", title: post.title, subtitle: "By Sarah Dorich" });
}
