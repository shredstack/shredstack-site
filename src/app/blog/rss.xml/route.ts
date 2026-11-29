import { getPublishedPosts, postPublishedDate } from "@/lib/blog/posts";
import { AUTHOR, SITE_NAME, absoluteUrl } from "@/lib/site";

// Rendered per request (never at build time, so builds don't need the database) and
// cached at the edge for an hour via Cache-Control.
export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** RSS 2.0 feed of published posts, newest first, with absolute URLs. */
export async function GET() {
  const posts = await getPublishedPosts();
  const feedUrl = absoluteUrl("/blog/rss.xml");
  const newest = posts[0] ? (posts[0].updatedAt ?? postPublishedDate(posts[0])) : null;

  const items = posts
    .map((post) => {
      const url = absoluteUrl(`/blog/${post.slug}`);
      const date = postPublishedDate(post);
      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${url}</link>`,
        `      <guid isPermaLink="true">${url}</guid>`,
        `      <description>${escapeXml(post.excerpt)}</description>`,
        ...(date ? [`      <pubDate>${date.toUTCString()}</pubDate>`] : []),
        `      <dc:creator>${escapeXml(AUTHOR.name)}</dc:creator>`,
        ...(post.tags ?? []).map((tag) => `      <category>${escapeXml(tag)}</category>`),
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(`${SITE_NAME} Blog`)}</title>
    <link>${absoluteUrl("/blog")}</link>
    <atom:link href="${feedUrl}" rel="self" type="application/rss+xml" />
    <description>${escapeXml(`Posts from ${AUTHOR.name}: free tools, training data and family projects.`)}</description>
    <language>en-us</language>
${newest ? `    <lastBuildDate>${newest.toUTCString()}</lastBuildDate>\n` : ""}${items}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
