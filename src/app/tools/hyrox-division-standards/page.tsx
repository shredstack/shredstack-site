import type { Metadata } from "next";
import Link from "next/link";
import { getTool, toolPath } from "@/data/tools";
import { ToolPage, SectionHeading } from "@/components/tools/ToolPage";
import { HyroxDivisionExplorer } from "@/components/tools/HyroxDivisionExplorer";
import { getPublishedPosts } from "@/lib/blog/posts";
import { buildMetadata } from "@/lib/seo";
import { DEFAULT_DIVISION_SLUG, DIVISION_GROUPS, divisionPath, divisionsInGroup } from "@/lib/hyrox/divisions";

const tool = getTool("hyrox-division-standards")!;

export const metadata: Metadata = buildMetadata({
  title: tool.metaTitle,
  description: tool.metaDescription,
  path: toolPath(tool),
  ogImage: `${toolPath(tool)}/og`,
  ogImageAlt: `${tool.shortName}: ${tool.tagline}`,
});

// Re-render hourly so related-post links appear once a post is published.
export const revalidate = 3600;

function DivisionIndex() {
  return (
    <section aria-labelledby="all-divisions">
      <SectionHeading id="all-divisions">Every division, one page each</SectionHeading>
      <p className="mb-5 text-surface-300">Bookmark or share the page for your division.</p>
      <div className="grid gap-6 sm:grid-cols-2">
        {DIVISION_GROUPS.map((g) => (
          <div key={g.id}>
            <h3 className="font-semibold text-white">{g.label}</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {divisionsInGroup(g.id).map((d) => (
                <li key={d.slug}>
                  <Link href={divisionPath(d)} className="text-accent-400 hover:text-accent-300">
                    {d.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function Page() {
  const publishedSlugs = new Set((await getPublishedPosts()).map((p) => p.slug));
  return (
    <ToolPage
      tool={tool}
      publishedSlugs={publishedSlugs}
      app={<HyroxDivisionExplorer initialSlug={DEFAULT_DIVISION_SLUG} />}
      extra={<DivisionIndex />}
    />
  );
}
