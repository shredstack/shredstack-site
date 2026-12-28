import type { NextConfig } from "next";

const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
const IMMUTABLE = { key: "Cache-Control", value: "public, max-age=31536000, immutable" };
const CORS = { key: "Access-Control-Allow-Origin", value: "*" };

const nextConfig: NextConfig = {
  env: {
    // Inline Vercel's own VERCEL_ENV at build time (it is never set by hand). The root layout
    // uses it to include analytics only in production builds; in every other build the import
    // sits in a dead branch and is dropped from the bundle entirely.
    VERCEL_ENV: process.env.VERCEL_ENV ?? "",
  },
  images: {
    // /3d-printing loads each toy's picture straight from the public toy-stack repo (docs/3d-printing.md),
    // and /games loads each game's cover from Game Stack (docs/games.md).
    remotePatterns: [
      { protocol: "https", hostname: "raw.githubusercontent.com", pathname: "/sarahdorich/toy-stack/main/**" },
      { protocol: "https", hostname: "games.shredstack.net", pathname: "/**" },
    ],
  },
  async headers() {
    return [
      // Only our own pages may frame ShredStack (clickjacking protection)...
      {
        source: "/((?!tools/wakesurf-setup/embed).*)",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }],
      },
      // ...except the embeddable wakesurf calculator, which any site may iframe.
      {
        source: "/tools/wakesurf-setup/embed",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }],
      },
      // User-data and admin pages (also noindexed via page metadata; the header covers
      // responses that can't carry metadata, like the static dashboard HTML).
      { source: "/admin/:path*", headers: NOINDEX },
      { source: "/playground/cfd-dashboard/:slug", headers: NOINDEX },
      // The raw analyzer HTML is embedded by /tools/pushpress-analyzer and, with ?saved=,
      // shows someone's saved data. The landing page is what should rank.
      { source: "/playground/cfd-dashboard.html", headers: NOINDEX },
      { source: "/playground/smart-cfd/share/:slug", headers: NOINDEX },
      { source: "/playground/mobility/admin", headers: NOINDEX },
      // Fitness-profile import (phase-3-import-spec.md §4): /import/<token> is a one-time capability
      // link, so it must never leak through a Referer, be indexed or be cached. The upload page shares
      // the prefix and gets the same treatment (it can show an imported profile).
      {
        source: "/tools/fitness-test/import/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "no-store" }, ...NOINDEX],
      },
      // Manual entry (Phase 2c) shows the athlete's own numbers: never indexed or leaked through a Referer.
      { source: "/tools/fitness-test/manual", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, ...NOINDEX] },
      // Movement library + contracts (movement_library_spec.md §5). Versioned files never change
      // (a change ships as a new version), so they cache forever. latest.json is only a pointer, so it's
      // short-lived; it comes after the general rule so its Cache-Control wins.
      { source: "/data/movement-library/:file", headers: [IMMUTABLE, CORS] },
      { source: "/schemas/:file", headers: [IMMUTABLE, CORS] },
      // Reference tables (docs/how-fit-are-you/reference-data.md): versioned and immutable (D-039), fetched
      // lazily by the results page. manifest.json sits one level up, so it isn't matched and stays revalidated.
      { source: "/data/reference/:source/:file", headers: [IMMUTABLE] },
      { source: "/data/movement-library/latest.json", headers: [{ key: "Cache-Control", value: "public, max-age=300" }] },
      {
        source: "/data/movement-library/:file(.+\\.sha256)",
        headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }],
      },
    ];
  },
};

export default nextConfig;
