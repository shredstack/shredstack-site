import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTool, toolPath } from "@/data/tools";
import { Byline, QuickAnswer, SourcesList, ToolBreadcrumb } from "@/components/tools/ToolPage";
import { HyroxDivisionExplorer } from "@/components/tools/HyroxDivisionExplorer";
import { JsonLd, breadcrumbSchema } from "@/components/JsonLd";
import { buildMetadata } from "@/lib/seo";
import { DIVISION_SOURCES, DIVISIONS, divisionPath, divisionQuickAnswer, getDivision } from "@/lib/hyrox/divisions";

const tool = getTool("hyrox-division-standards")!;

export const dynamicParams = false;

export function generateStaticParams() {
  return DIVISIONS.map((d) => ({ division: d.slug }));
}

type Params = { params: Promise<{ division: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const d = getDivision((await params).division);
  if (!d) return {};
  const answer = divisionQuickAnswer(d);
  return buildMetadata({
    title: `HYROX ${d.name} Weights, Distances & Rules (${d.season})`,
    description: answer.length > 300 ? `${answer.slice(0, 297).replace(/\s+\S*$/, "")}…` : answer,
    path: divisionPath(d),
    ogImage: `${divisionPath(d)}/og`,
    ogImageAlt: `HYROX ${d.name} race standards`,
  });
}

export default async function DivisionPage({ params }: Params) {
  const d = getDivision((await params).division);
  if (!d) notFound();
  const sources = [DIVISION_SOURCES[d.source], ...(d.statsPool ? [DIVISION_SOURCES.results] : [])];

  return (
    <div className="py-12 md:py-16">
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Tools", path: "/tools" },
          { name: tool.shortName, path: toolPath(tool) },
          { name: d.name, path: divisionPath(d) },
        ])}
      />
      <div className="section-container">
        <article className="mx-auto max-w-3xl">
          <ToolBreadcrumb tool={tool} extra={d.name} />
          <p className="text-sm font-semibold uppercase tracking-wider text-accent-400">Free tool · HYROX division standards</p>
          <h1 className="mt-2 text-4xl md:text-5xl font-bold text-white">HYROX {d.name}: weights, distances &amp; rules</h1>
          <div className="mt-3 mb-6">
            <Byline lastModified={tool.lastModified} />
          </div>

          <QuickAnswer>{divisionQuickAnswer(d)}</QuickAnswer>

          <div className="mt-8">
            <HyroxDivisionExplorer initialSlug={d.slug} navigate />
          </div>

          <h2 className="mt-12 mb-4 text-2xl font-bold text-white">Sources</h2>
          <SourcesList sources={sources} />

          <p className="mt-10 text-surface-300">
            Comparing divisions, or want to know how this was built?{" "}
            <Link href={toolPath(tool)} className="text-accent-400 hover:text-accent-300">
              See every HYROX division and the FAQ &rarr;
            </Link>
          </p>
        </article>
      </div>
    </div>
  );
}
