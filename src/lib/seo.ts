import type { Metadata } from "next";
import { SITE_NAME, absoluteUrl } from "@/lib/site";

export interface BuildMetadataInput {
  /** Page title WITHOUT the " | ShredStack" suffix (the root layout's template adds it). */
  title: string;
  description: string;
  /** Site path, e.g. "/tools/board-size". Used for the canonical and og:url. */
  path: string;
  /** Path or absolute URL of a 1200×630 image. Defaults to the site-wide /opengraph-image. */
  ogImage?: string;
  ogImageAlt?: string;
  type?: "website" | "article";
  noindex?: boolean;
  /** Keep links followable on a noindexed page (e.g. tool result pages). Default false. */
  follow?: boolean;
  /** Use the title as-is, without the template suffix (e.g. the homepage). */
  absoluteTitle?: boolean;
  /** Article dates for og:article tags. */
  publishedTime?: string;
  modifiedTime?: string;
}

export const DEFAULT_OG_IMAGE = "/opengraph-image";

/** Repeated on every page: a child's `alternates` replaces the root's, so the RSS link goes here. */
export const RSS_ALTERNATE = { "application/rss+xml": [{ url: "/blog/rss.xml", title: `${SITE_NAME} Blog` }] };

/**
 * One place that turns a page's title/description/path into Next metadata: canonical,
 * Open Graph and Twitter tags. Use it on every page so none ships as a bare link.
 */
export function buildMetadata({
  title,
  description,
  path,
  ogImage = DEFAULT_OG_IMAGE,
  ogImageAlt,
  type = "website",
  noindex = false,
  follow = false,
  absoluteTitle = false,
  publishedTime,
  modifiedTime,
}: BuildMetadataInput): Metadata {
  const url = absoluteUrl(path);
  const fullTitle = absoluteTitle ? title : `${title} | ${SITE_NAME}`;
  const image = { url: ogImage, width: 1200, height: 630, alt: ogImageAlt ?? fullTitle };

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: url, types: RSS_ALTERNATE },
    openGraph: {
      title: fullTitle,
      description,
      url,
      siteName: SITE_NAME,
      locale: "en_US",
      type,
      images: [image],
      ...(type === "article" && publishedTime ? { publishedTime } : {}),
      ...(type === "article" && modifiedTime ? { modifiedTime } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [image.url],
    },
    ...(noindex ? { robots: { index: false, follow } } : {}),
  };
}
