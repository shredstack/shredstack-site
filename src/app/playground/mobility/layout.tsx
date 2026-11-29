import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildMetadata } from "@/lib/seo";
import { AppBreadcrumb } from "@/components/tools/AppBreadcrumb";

// The app's canonical is its /tools landing page: that's the page that ranks.
export const metadata: Metadata = buildMetadata({
  title: "Mobility Tracker (App)",
  description: "Sarah's 3-day mobility program with video demos and per-exercise check-off.",
  path: "/tools/mobility-tracker",
  ogImage: "/tools/mobility-tracker/og",
});

export default function MobilityLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppBreadcrumb toolSlug="mobility-tracker" toolName="Mobility Tracker" />
      {children}
    </>
  );
}
