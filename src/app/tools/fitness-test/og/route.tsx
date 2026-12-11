import { getTool } from "@/data/tools";
import { PALETTE, titleCard } from "@/lib/og/card";

/** 1200×630 share image for the "How Fit Are You?" landing page. */
export async function GET() {
  const tool = getTool("fitness-test")!;
  return titleCard({
    kicker: "Free tool · Train",
    title: tool.shortName,
    subtitle: "Your fitness level, skill by skill, built on the 10 physical skills. From your logs, 15 quick questions or CrossFit's 5 tests.",
    accent: PALETTE.cyan,
  });
}
