import type { MetadataRoute } from "next";
import { getActivePartners } from "@/data/partners";
import { PARTNERS_LAST_MODIFIED, staticPages } from "@/data/pages";
import { tools, toolPath } from "@/data/tools";
import { DIVISIONS, divisionPath } from "@/lib/hyrox/divisions";
import { getPublishedPosts, postPublishedDate } from "@/lib/blog/posts";
import { absoluteUrl } from "@/lib/site";
import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { movementSitemapEntries } from "@/lib/movement-pages/sitemap";

// Regenerate at most hourly so new blog posts show up without a deploy.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = staticPages.map((p) => ({
    url: absoluteUrl(p.path),
    lastModified: p.lastModified,
    ...(p.changeFrequency ? { changeFrequency: p.changeFrequency } : {}),
    ...(p.priority !== undefined ? { priority: p.priority } : {}),
  }));

  const toolEntries: MetadataRoute.Sitemap = tools.map((t) => ({
    url: absoluteUrl(toolPath(t)),
    lastModified: t.lastModified,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const divisionTool = tools.find((t) => t.slug === "hyrox-division-standards");
  const divisionEntries: MetadataRoute.Sitemap = divisionTool
    ? DIVISIONS.map((d) => ({
        url: absoluteUrl(divisionPath(d)),
        lastModified: divisionTool.lastModified,
        changeFrequency: "monthly",
        priority: 0.6,
      }))
    : [];

  // Movement library pages (Phase C): one canonical page per published movement; the index comes from `tools`.
  const movementTool = tools.find((t) => t.slug === "crossfit-movements");
  const movementEntries = movementTool ? movementSitemapEntries(bundledMovementLibrary(), movementTool.lastModified) : [];

  const partnerEntries: MetadataRoute.Sitemap = getActivePartners()
    .filter((p) => p.story.length > 0)
    .map((p) => ({ url: absoluteUrl(`/partners/${p.slug}`), lastModified: PARTNERS_LAST_MODIFIED }));

  const posts = await getPublishedPosts();
  const postEntries: MetadataRoute.Sitemap = posts.map((post) => {
    const lastModified = post.updatedAt ?? postPublishedDate(post);
    return {
      url: absoluteUrl(`/blog/${post.slug}`),
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: "monthly",
      priority: 0.7,
    };
  });

  return [...pages, ...toolEntries, ...divisionEntries, ...movementEntries, ...partnerEntries, ...postEntries];
}
