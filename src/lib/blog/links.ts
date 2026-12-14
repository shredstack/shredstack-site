/**
 * The post a markdown link points at, if it's an internal blog post link, so the renderer can drop
 * links to posts that aren't published yet. Pure: no imports, so it's testable on its own.
 */

/**
 * Slug of the blog post `href` links to, or null for anything else (external sites, other routes,
 * in-page anchors, the RSS feed, malformed URLs).
 *
 * The href is resolved the way a browser would, from the current post's URL, so these all count:
 * "/blog/foo", "/blog/foo#bar", "foo" (sibling-relative), "https://www.example.com/blog/foo" on the
 * site's own origin (with or without "www."), and "/blog/%66oo" (decoded to "foo").
 */
export function internalPostSlug(href: string, postSlug: string, siteUrl: string): string | null {
  if (href.startsWith("#")) return null; // an anchor on the current page
  let site: URL;
  let url: URL;
  try {
    site = new URL(siteUrl);
    url = new URL(href, `${site.origin}/blog/${encodeURIComponent(postSlug)}`);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");
  // Same host and port: a different port is a different origin, even on the same host.
  if (bare(url.hostname) !== bare(site.hostname) || url.port !== site.port) return null;
  const m = /^\/blog\/([^/]+)\/?$/.exec(url.pathname);
  if (!m) return null;
  let slug: string;
  try {
    slug = decodeURIComponent(m[1]);
  } catch {
    return null;
  }
  return slug === "rss.xml" ? null : slug;
}
