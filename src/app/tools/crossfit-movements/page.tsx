import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/JsonLd";
import { MovementIndex } from "@/components/tools/movements/MovementIndex";
import { SectionHeading, ToolPage } from "@/components/tools/ToolPage";
import { getTool, toolPath } from "@/data/tools";
import { bundledMovementLibrary } from "@/lib/movement-pages/bundle";
import { FITNESS_TEST_PATH, LADDER_COPY, PAGE_COPY } from "@/lib/movement-pages/copy";
import { categoryOptions, indexEntries, librarySources } from "@/lib/movement-pages/view";
import { buildMetadata } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";

/** The movement library index (Phase C, D-123). Static: built from the published bundle, no database. */
const tool = getTool("crossfit-movements")!;

export const metadata: Metadata = buildMetadata({
  title: tool.metaTitle,
  description: tool.metaDescription,
  path: toolPath(tool),
  ogImage: `${toolPath(tool)}/og`,
  ogImageAlt: `${tool.shortName}: ${tool.tagline}`,
});

export const dynamic = "force-static";

export default function MovementLibraryPage() {
  const lib = bundledMovementLibrary();
  const entries = indexEntries(lib);
  const sources = librarySources(lib).map((s) => ({ label: s.title, url: s.url, note: s.publisher }));
  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: tool.shortName,
    numberOfItems: entries.length,
    itemListElement: entries.map((e, i) => ({ "@type": "ListItem", position: i + 1, url: absoluteUrl(e.href), name: e.name })),
  };

  return (
    <ToolPage
      tool={{ ...tool, sources }}
      publishedSlugs={new Set()}
      afterQuickAnswer={
        <p className="mt-4 text-sm text-surface-400">
          Library version {lib.version}. {PAGE_COPY.findStepHeading}{" "}
          <Link href={FITNESS_TEST_PATH} className="text-accent-400 underline hover:text-accent-300">
            {PAGE_COPY.findStepCta} with How Fit Are You?
          </Link>
        </p>
      }
      app={<MovementIndex entries={entries} categories={categoryOptions(entries)} />}
      extra={
        <>
          <JsonLd data={itemList} />
          <SectionHeading id="difficulty">How to read a ladder</SectionHeading>
          <div className="space-y-4 text-surface-300 leading-relaxed">
            <p>
              Each step has a difficulty number. {LADDER_COPY.difficultyNote} Steps above 100 are beyond RX: harder versions,
              like strict or butterfly reps.
            </p>
            <p>{LADDER_COPY.profileRule}</p>
          </div>
        </>
      }
    />
  );
}
