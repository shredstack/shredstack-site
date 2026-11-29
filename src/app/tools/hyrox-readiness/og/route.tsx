import { parseReadinessParams } from "@/lib/tools/hyrox-readiness";
import { readinessSummary } from "@/lib/tools/share-summaries";
import { PALETTE, resultCard } from "@/lib/og/card";

/**
 * Share image for a hyrox-readiness result: 1200×630 by default, 1080×1920 with ?format=story.
 * Params are validated and clamped by the parser; bad params fall back to defaults.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const summary = readinessSummary(parseReadinessParams(params));
  return resultCard({
    format: params.get("format") === "story" ? "story" : "og",
    kicker: summary.kicker,
    headline: summary.headline,
    sub: summary.sub,
    rows: summary.rows,
    bars: summary.bars,
    footer: summary.footer,
    accent: PALETTE.orange,
  });
}
