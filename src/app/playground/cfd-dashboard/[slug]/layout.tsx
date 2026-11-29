import type { Metadata } from "next";
import type { ReactNode } from "react";

// Saved dashboards contain a person's training history and name: never index them.
// The /tools/pushpress-analyzer landing page is what ranks.
export const metadata: Metadata = {
  title: "Saved PushPress Dashboard",
  robots: { index: false, follow: false },
};

export default function SavedCfdDashboardLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
