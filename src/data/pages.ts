/**
 * Static public pages and when their content last changed (YYYY-MM-DD). Drives sitemap.xml.
 * Update `lastModified` when a page's visible content changes, not for code-only refactors.
 *
 * Tool landing pages come from src/data/tools.ts, partner pages from partners.ts and posts
 * from the database. Not listed on purpose:
 * - /playground/<app> routes: they canonicalize to their /tools/<slug> landing page, and a
 *   sitemap should list canonical URLs only.
 * - noindexed and user-data routes (saved dashboards, shares, admin, tool result pages).
 */
export interface StaticPage {
  path: string;
  lastModified: string;
  changeFrequency?: "daily" | "weekly" | "monthly" | "yearly";
  priority?: number;
}

export const staticPages: StaticPage[] = [
  { path: "/", lastModified: "2026-12-28", changeFrequency: "weekly", priority: 1 },
  { path: "/tools", lastModified: "2026-12-09", changeFrequency: "weekly", priority: 0.9 },
  { path: "/tools/fitness-test/methodology", lastModified: "2026-12-09", changeFrequency: "monthly", priority: 0.5 },
  { path: "/blog", lastModified: "2026-11-29", changeFrequency: "weekly", priority: 0.8 },
  { path: "/games", lastModified: "2026-12-28", changeFrequency: "monthly", priority: 0.7 },
  { path: "/3d-printing", lastModified: "2026-12-24", changeFrequency: "monthly", priority: 0.7 },
  { path: "/hyrox", lastModified: "2026-11-29", changeFrequency: "monthly", priority: 0.7 },
  { path: "/projects", lastModified: "2026-12-23", changeFrequency: "monthly", priority: 0.6 },
  { path: "/about", lastModified: "2026-12-23", changeFrequency: "yearly", priority: 0.6 },
  { path: "/partners", lastModified: "2026-12-24", changeFrequency: "monthly", priority: 0.6 },
  { path: "/pta", lastModified: "2026-03-27", changeFrequency: "monthly", priority: 0.5 },
  { path: "/pta/field-day", lastModified: "2026-03-27", changeFrequency: "yearly", priority: 0.4 },
  { path: "/hyrox/slc-2026", lastModified: "2026-09-15", changeFrequency: "yearly", priority: 0.4 },
  { path: "/playground", lastModified: "2026-11-29", changeFrequency: "monthly", priority: 0.4 },
  { path: "/contact", lastModified: "2026-01-20", changeFrequency: "yearly", priority: 0.4 },
  { path: "/links", lastModified: "2026-12-28", changeFrequency: "monthly", priority: 0.3 },
  { path: "/disclosure", lastModified: "2026-12-24", changeFrequency: "yearly", priority: 0.3 },
];

/** Partner pages change when partners.ts does. */
export const PARTNERS_LAST_MODIFIED = "2026-12-24";
