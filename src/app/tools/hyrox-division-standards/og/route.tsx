import { getTool } from "@/data/tools";
import { PALETTE, titleCard } from "@/lib/og/card";

/** 1200×630 share image for the HYROX Division Standards landing page. */
export async function GET() {
  const tool = getTool("hyrox-division-standards")!;
  return titleCard({
    kicker: "Free tool · Train",
    title: tool.shortName,
    subtitle: "Weights, distances and race rules for every division, Youngstars and Adaptive included.",
    accent: PALETTE.orange,
  });
}
