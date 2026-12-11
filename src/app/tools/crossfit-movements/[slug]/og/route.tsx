import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { movementSlugs, movementView } from "@/lib/movement-pages/view";
import { PALETTE, titleCard } from "@/lib/og/card";

export const dynamicParams = false;

export function generateStaticParams() {
  return movementSlugs(bundledMovementLibrary()).map((slug) => ({ slug }));
}

/** 1200×630 share image for one movement page. */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const view = movementView(bundledMovementLibrary(), (await params).slug);
  if (!view) return new Response("Not found", { status: 404 });
  return titleCard({
    kicker: "CrossFit movement library",
    title: view.name,
    subtitle: `The RX standard and a ${view.steps.length}-step scaling ladder, with coaching cues and CrossFit sources.`,
    accent: PALETTE.teal,
  });
}
