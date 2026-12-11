import { getTool } from "@/data/tools";
import { PALETTE, titleCard } from "@/lib/og/card";

/** 1200×630 share image for the movement library index. */
export async function GET() {
  const tool = getTool("crossfit-movements")!;
  return titleCard({
    kicker: "Free tool · Train",
    title: tool.shortName,
    subtitle: "RX standards and scaling ladders for CrossFit gymnastics, with coaching cues and cited sources.",
    accent: PALETTE.teal,
  });
}
