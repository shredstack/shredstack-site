import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MovementPage } from "@/components/tools/movements/MovementPage";
import { getTool } from "@/data/tools";
import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { movementSlugs, movementView } from "@/lib/movement-pages/view";
import { buildMetadata } from "@/lib/seo";

/** One page per published library movement (Phase C), generated at build time; any other slug is a 404. */
const tool = getTool("crossfit-movements")!;

export const dynamicParams = false;

export function generateStaticParams() {
  return movementSlugs(bundledMovementLibrary()).map((slug) => ({ slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const view = movementView(bundledMovementLibrary(), (await params).slug);
  if (!view) return { title: "Movement Not Found", robots: { index: false, follow: false } };
  const scaled = view.steps.findIndex((s) => s.isRx);
  return buildMetadata({
    title: `${view.name}: RX Standard & Scaling Ladder`,
    description: `The ${view.name.toLowerCase()} RX standard and its scaling ladder: ${scaled} step${scaled === 1 ? "" : "s"} from ${view.steps[0].name} to RX, with coaching cues and CrossFit sources. Free.`,
    path: view.href,
    ogImage: `${view.href}/og`,
    ogImageAlt: `${view.name}: RX standard and scaling ladder`,
  });
}

export default async function MovementRoute({ params }: Params) {
  const view = movementView(bundledMovementLibrary(), (await params).slug);
  if (!view) notFound();
  return <MovementPage view={view} tool={tool} />;
}
