import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildMetadata } from "@/lib/seo";
import { AppBreadcrumb } from "@/components/tools/AppBreadcrumb";

// The app's canonical is its /tools landing page: that's the page that ranks.
export const metadata: Metadata = buildMetadata({
  title: "Daily Movers (App)",
  description: "Sign in to Daily Movers, the private-beta 4-week rotating office mobility and strength program.",
  path: "/tools/daily-movers",
  ogImage: "/tools/daily-movers/og",
});

export default function DailyMoversLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppBreadcrumb toolSlug="daily-movers" toolName="Daily Movers" />
      {children}
    </>
  );
}
