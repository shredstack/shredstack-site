import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Field Day Station Map",
  description:
    "Draper Elementary Field Day 2026: an interactive station map with schedules and activities for students, parents and volunteers.",
  path: "/pta/field-day",
});

export default function FieldDayLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
