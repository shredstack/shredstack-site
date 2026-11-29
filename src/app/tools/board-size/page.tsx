import type { Metadata } from "next";
import { getTool, toolPath } from "@/data/tools";
import { ToolPage } from "@/components/tools/ToolPage";
import { BoardSizeFinder } from "@/components/tools/BoardSizeFinder";
import { getPublishedPosts } from "@/lib/blog/posts";
import { buildMetadata } from "@/lib/seo";
import { DEFAULT_BOARD_PARAMS } from "@/lib/tools/board-size";

const tool = getTool("board-size")!;

export const metadata: Metadata = buildMetadata({
  title: tool.metaTitle,
  description: tool.metaDescription,
  path: toolPath(tool),
  ogImage: `${toolPath(tool)}/og`,
  ogImageAlt: `${tool.shortName}: ${tool.tagline}`,
});

// Re-render hourly so related-post links appear once a post is published.
export const revalidate = 3600;

export default async function Page() {
  const publishedSlugs = new Set((await getPublishedPosts()).map((p) => p.slug));
  return (
    <ToolPage
      tool={tool}
      publishedSlugs={publishedSlugs}
      app={<BoardSizeFinder initial={DEFAULT_BOARD_PARAMS} readUrl />}
      
    />
  );
}
