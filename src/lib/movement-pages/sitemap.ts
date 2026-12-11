/** Sitemap entries for the movement pages (Phase C, D-130): one canonical URL per published movement. */
import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site";
import { movementPath } from "./copy";
import { movementSlugs, type MovementLibrarySource } from "./view";

export function movementSitemapEntries(lib: MovementLibrarySource, lastModified: string): MetadataRoute.Sitemap {
  return movementSlugs(lib).map((slug) => ({ url: absoluteUrl(movementPath(slug)), lastModified, changeFrequency: "monthly", priority: 0.6 }));
}
