import type { NextConfig } from "next";

const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

const nextConfig: NextConfig = {
  env: {
    // Inline Vercel's own VERCEL_ENV at build time (it is never set by hand). The root layout
    // uses it to include analytics only in production builds; in every other build the import
    // sits in a dead branch and is dropped from the bundle entirely.
    VERCEL_ENV: process.env.VERCEL_ENV ?? "",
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
    ];
  },
};

export default nextConfig;
