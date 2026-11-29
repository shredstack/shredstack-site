import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildMetadata } from "@/lib/seo";

// The app's canonical is its /tools landing page: that's the page that ranks.
export const metadata: Metadata = buildMetadata({
  title: "PushPress Analyzer (App)",
  description: "The in-browser PushPress score export analyzer. The landing page with how-to, FAQ and privacy details is at /tools/pushpress-analyzer.",
  path: "/tools/pushpress-analyzer",
  ogImage: "/tools/pushpress-analyzer/og",
});

export default function CfdDashboardLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
