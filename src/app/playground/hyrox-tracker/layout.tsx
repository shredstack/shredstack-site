import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildMetadata } from "@/lib/seo";
import { AppBreadcrumb } from "@/components/tools/AppBreadcrumb";

// The app's canonical is its /tools landing page: that's the page that ranks.
export const metadata: Metadata = buildMetadata({
  title: "HYROX Training Tracker (App)",
  description: "Sign in to the HYROX Training Tracker: your 24-week plan, session log, station benchmarks and finish estimate.",
  path: "/tools/hyrox-tracker",
  ogImage: "/tools/hyrox-tracker/og",
});

export default function HyroxTrackerLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppBreadcrumb toolSlug="hyrox-tracker" toolName="HYROX Tracker" />
      {children}
    </>
  );
}
