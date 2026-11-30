import { SOCIAL_LINKS } from "@/components/SocialLinks";

/**
 * Canonical public origin. Everything that prints an absolute URL (metadataBase, canonicals,
 * sitemap, robots, JSON-LD, RSS, llms.txt) derives from this. The apex shredstack.net
 * redirects to www, so www is canonical. Override with NEXT_PUBLIC_SITE_URL.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.shredstack.net").replace(/\/+$/, "");

export const SITE_NAME = "ShredStack";

/** One-line identity used by the default OG image, footer and llms.txt. */
export const SITE_TAGLINE = "Free tools from an active Utah family, built by the mom who codes";

export const SITE_DESCRIPTION =
  "Free calculators and trackers from a mom who codes: wakesurf boat setup, kids' board sizing, CrossFit-to-HYROX readiness, PushPress workouts in Claude and ChatGPT, and the stories behind them.";

/** Google Search Console HTML-tag verification token (public; it's in the page source).
 * Empty string = no tag rendered. Get it from Search Console → Add property → URL prefix
 * → the SITE_URL origin → "HTML tag" method; copy only the content="..." value. */
export const GOOGLE_SITE_VERIFICATION = "AKDrrpoMGZsQpvv-c_nDWKfQ7WT0npPe3dtMBtrasIU";

/** Absolute URL for a site path ("/tools" → "https://www.shredstack.net/tools"). */
export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//.test(path)) return path;
  const clean = path.startsWith("/") ? path : `/${path}`;
  return clean === "/" ? SITE_URL : `${SITE_URL}${clean}`;
}

/**
 * Sarah's public identity for the `Person` JSON-LD and bylines. sameAs URLs are the exact
 * profile URLs already used elsewhere on the site (SocialLinks.tsx and the homepage tiles).
 * homeLocation is pending Sarah's OK (spec Part 10, Q6).
 */
export const AUTHOR = {
  name: "Sarah Dorich",
  jobTitle: "AI & Data Engineer",
  worksFor: "Locumsmart",
  homeLocation: "Draper, Utah",
  url: absoluteUrl("/about"),
  sameAs: [
    ...SOCIAL_LINKS.map((l) => l.href),
    "https://games.crossfit.com/athlete/2005988",
    "https://www.hyresult.com/athlete/sarah-dorich",
  ],
} as const;
