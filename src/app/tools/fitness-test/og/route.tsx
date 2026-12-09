import { getTool } from "@/data/tools";
import { PALETTE, titleCard } from "@/lib/og/card";

/** 1200×630 share image for the "How Fit Are You?" scorer landing page. */
export async function GET() {
  const tool = getTool("fitness-test")!;
  return titleCard({
    kicker: "Free tool · Train",
    title: tool.shortName,
    subtitle: "CrossFit's 5 tests, scored for women, masters and scaled athletes too. Find your weakest link.",
    accent: PALETTE.cyan,
  });
}
