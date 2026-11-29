import { getPartner } from "@/data/partners";
import { blogPlacement } from "@/lib/affiliate/placements";

// Markdown link targets that point at an affiliate redirect: "/go/<partner>[/<product>]"
// or the "go:<partner>[/<product>]" shorthand.
const AFFILIATE_LINK_PATTERN = /\]\((?:\/go\/|go:)([^)\/?#\s]+)/g;

/**
 * For "/go/..." (or "go:...") hrefs, return the normalized "/go/..." href with
 * `src=blog-<post-slug>` appended when the link has no `src`. Returns null for
 * every other href.
 */
export function toAffiliateHref(href: string, postSlug: string): string | null {
  const raw = href.startsWith("go:") ? `/go/${href.slice(3)}` : href;
  if (!raw.startsWith("/go/")) return null;
  try {
    // Re-serializing through URL percent-encodes quotes/brackets in the path and query.
    const url = new URL(raw, "https://placeholder.invalid");
    if (!url.searchParams.has("src")) {
      url.searchParams.set("src", blogPlacement(postSlug));
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/** Known partners linked from the post via /go/ (or go:) links. */
export function getLinkedPartners(content: string) {
  const slugs = new Set(Array.from(content.matchAll(AFFILIATE_LINK_PATTERN), (m) => m[1]));
  return {
    hasAffiliateLinks: slugs.size > 0,
    partners: Array.from(slugs)
      .map((slug) => getPartner(slug))
      .filter((p): p is NonNullable<typeof p> => p !== undefined),
  };
}

/** URL-safe id for a heading, shared by the renderer and the table of contents. */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~[\]()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/** `## ` headings in order, skipping fenced code blocks. Used for the table of contents. */
export function extractHeadings(content: string): { id: string; text: string }[] {
  const headings: { id: string; text: string }[] = [];
  let inFence = false;
  for (const line of content.split("\n")) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    if (inFence) continue;
    const match = /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) {
      const text = match[1].replace(/[*_`]/g, "");
      headings.push({ id: headingId(text), text });
    }
  }
  return headings;
}

const WORDS_PER_MINUTE = 230;

/** Whole minutes at ~230 wpm, minimum 1. */
export function readingMinutes(content: string): number {
  const words = content.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function wordCount(content: string): number {
  return content.split(/\s+/).filter(Boolean).length;
}

/** Placeholder markers only Sarah can fill. Posts containing them must not be published. */
export const SARAH_MARKER_PATTERN = /\[SARAH[^\]]*\]/g;

export function countSarahMarkers(...texts: (string | null | undefined)[]): number {
  return texts.reduce((n, t) => n + (t ? (t.match(SARAH_MARKER_PATTERN)?.length ?? 0) : 0), 0);
}
