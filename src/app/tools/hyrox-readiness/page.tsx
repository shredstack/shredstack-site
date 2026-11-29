import type { Metadata } from "next";
import { getTool, toolPath } from "@/data/tools";
import { ToolPage, SectionHeading } from "@/components/tools/ToolPage";
import { HyroxReadiness } from "@/components/tools/HyroxReadiness";
import { getPublishedPosts } from "@/lib/blog/posts";
import { buildMetadata } from "@/lib/seo";
import { DEFAULT_READINESS } from "@/lib/tools/hyrox-readiness";
import { HYROX_SOURCES, KG_TO_LB, singlesWeights } from "@/lib/hyrox/standards";

const tool = getTool("hyrox-readiness")!;

export const metadata: Metadata = buildMetadata({
  title: tool.metaTitle,
  description: tool.metaDescription,
  path: toolPath(tool),
  ogImage: `${toolPath(tool)}/og`,
  ogImageAlt: `${tool.shortName}: ${tool.tagline}`,
});

// Re-render hourly so related-post links appear once a post is published.
export const revalidate = 3600;

const DIVISIONS = [
  { label: "Women Open", w: singlesWeights("women", "open") },
  { label: "Men Open", w: singlesWeights("men", "open") },
  { label: "Women Pro", w: singlesWeights("women", "pro") },
  { label: "Men Pro", w: singlesWeights("men", "pro") },
];

const lb = (kg: number) => Math.round(kg * KG_TO_LB);

function StandardsTable() {
  return (
    <section aria-labelledby="standards-heading">
      <SectionHeading id="standards">HYROX station weights, 26/27 season</SectionHeading>
      <p className="mb-4 text-surface-300">
        Every race is 8 × (1 km run + 1 station): SkiErg 1,000 m, sled push 50 m, sled pull 50 m, burpee broad jumps 80 m, row 1,000 m,
        farmers carry 200 m, sandbag lunges 100 m and 100 wall balls. Loads by division, from the{" "}
        <a href={HYROX_SOURCES.rulebookSingles.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline">official rulebook</a>{" "}
        (sled weights include the sled; pounds are converted):
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-surface-400">
              <th className="py-2 pr-3 font-medium">Division</th>
              <th className="py-2 pr-3 font-medium">Sled push</th>
              <th className="py-2 pr-3 font-medium">Sled pull</th>
              <th className="py-2 pr-3 font-medium">Farmers carry</th>
              <th className="py-2 pr-3 font-medium">Sandbag</th>
              <th className="py-2 font-medium">Wall ball</th>
            </tr>
          </thead>
          <tbody className="text-surface-200">
            {DIVISIONS.map(({ label, w }) => (
              <tr key={label} className="border-t border-surface-700/60">
                <td className="py-2 pr-3 font-medium text-white">{label}</td>
                <td className="py-2 pr-3">{w.sledPushKg} kg ({lb(w.sledPushKg)} lb)</td>
                <td className="py-2 pr-3">{w.sledPullKg} kg ({lb(w.sledPullKg)} lb)</td>
                <td className="py-2 pr-3">2 × {w.farmersKgEach} kg</td>
                <td className="py-2 pr-3">{w.sandbagKg} kg</td>
                <td className="py-2">{w.wallBallKg} kg to {w.wallBallTargetM.toFixed(2)} m</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-surface-400">
        Doubles: Women use Women Open loads, Men and Mixed use Men Open loads, and Pro doubles use their singles Pro loads. Partners run every
        kilometer together and share each station&apos;s total (<a href={HYROX_SOURCES.rulebookDoubles.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline">doubles rulebook</a>).
      </p>
    </section>
  );
}

export default async function Page() {
  const publishedSlugs = new Set((await getPublishedPosts()).map((p) => p.slug));
  return (
    <ToolPage
      tool={tool}
      publishedSlugs={publishedSlugs}
      app={<HyroxReadiness initial={DEFAULT_READINESS} readUrl />}
      extra={<StandardsTable />}
    />
  );
}
