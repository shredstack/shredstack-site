import { TOOL_PILLARS, getLandingTools, getTool } from "@/data/tools";
import { titleCard } from "@/lib/og/card";

export const dynamicParams = false;

export function generateStaticParams() {
  return getLandingTools().map((t) => ({ slug: t.slug }));
}

/** 1200×630 share image for an existing tool's landing page, from the registry. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return new Response("Not found", { status: 404 });
  return titleCard({
    kicker: `Free tool · ${TOOL_PILLARS[tool.pillar].label}`,
    title: tool.shortName,
    subtitle: tool.tagline,
  });
}
