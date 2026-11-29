import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTool, toolPath } from "@/data/tools";
import { WakesurfCalculator } from "@/components/tools/WakesurfCalculator";
import { ResultHeader } from "@/components/tools/ResultHeader";
import { parseWakeParams } from "@/lib/tools/wakesurf";
import { wakeSummary, toSearchParams } from "@/lib/tools/share-summaries";
import { buildMetadata } from "@/lib/seo";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const SLUG = "wakesurf-setup";

/** Shared results: noindex (follow), canonical to the tool page, og:image built from the params. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const tool = getTool(SLUG)!;
  const params = toSearchParams(await searchParams);
  const input = parseWakeParams(params);
  const summary = wakeSummary(input);
  return buildMetadata({
    title: `${summary.headline}: ${tool.shortName}`,
    description: summary.description,
    path: toolPath(tool),
    ogImage: `${toolPath(tool)}/og?${params.toString()}`,
    ogImageAlt: summary.description,
    noindex: true,
    follow: true,
  });
}

export default async function ResultPage({ searchParams }: Props) {
  const tool = getTool(SLUG);
  if (!tool) notFound();
  const input = parseWakeParams(toSearchParams(await searchParams));
  const summary = wakeSummary(input);
  return (
    <div className="py-12 md:py-16">
      <div className="section-container">
        <div className="mx-auto max-w-3xl">
          <ResultHeader tool={tool} summary={summary} />
          <div className="mt-8">
            <WakesurfCalculator initial={input} />
          </div>
        </div>
      </div>
    </div>
  );
}
