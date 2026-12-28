import { projects } from "@/data/projects";
import { tools, toolPath } from "@/data/tools";
import { getPublishedPosts } from "@/lib/blog/posts";
import { AUTHOR, SITE_NAME, absoluteUrl } from "@/lib/site";

// Rendered per request (never at build time, so builds don't need the database) and
// cached at the edge for an hour via Cache-Control.
export const dynamic = "force-dynamic";

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** /llms.txt: a plain-markdown map of the site for AI assistants (llmstxt.org format). */
export async function GET() {
  const posts = await getPublishedPosts();
  const personal = projects.filter((p) => p.category === "personal");

  const lines: string[] = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_NAME} is the personal site of ${AUTHOR.name}, an ${AUTHOR.jobTitle} at ${AUTHOR.worksFor}, CrossFit athlete and HYROX racer in Utah. She builds free tools whenever her family or training needs one the internet doesn't have: CrossFit and HYROX training tools, board-sizing and wakesurf calculators, apps for kids and her school's PTA, and 3D-printable toys she designs and prints at home with her kids. Tool pages cite their sources and say what each tool can't know.`,
    "",
    "## Tools",
    "",
    ...tools.map((t) => `- [${t.shortName}](${absoluteUrl(toolPath(t))}): ${oneLine(t.tagline)}`),
    "",
  ];

  if (posts.length > 0) {
    lines.push("## Posts", "", ...posts.map((p) => `- [${p.title}](${absoluteUrl(`/blog/${p.slug}`)}): ${oneLine(p.excerpt)}`), "");
  }

  lines.push(
    "## Projects",
    "",
    ...personal.map((p) => `- [${p.name}](${p.liveUrl?.startsWith("http") ? p.liveUrl : absoluteUrl("/projects")}): ${oneLine(p.description)}`),
    "",
    "## Optional",
    "",
    `- [About ${AUTHOR.name}](${absoluteUrl("/about")})`,
    `- [Games](${absoluteUrl("/games")}): free browser games invented by kids, with no ads or accounts, for computers, tablets and phones`,
    `- [3D-printable toys](${absoluteUrl("/3d-printing")}): treasure boxes, puzzle boxes and building kits for small 3D printers like the Toybox`,
    `- [Blog RSS feed](${absoluteUrl("/blog/rss.xml")})`,
    `- [Sitemap](${absoluteUrl("/sitemap.xml")})`,
    ""
  );

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
