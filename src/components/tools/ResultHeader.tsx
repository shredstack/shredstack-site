import Link from "next/link";
import type { Tool } from "@/data/tools";
import { toolPath } from "@/data/tools";
import type { ShareSummary } from "@/lib/tools/share-summaries";
import { ToolBreadcrumb } from "@/components/tools/ToolPage";

/** Server-rendered summary at the top of a shared result, readable without JavaScript. */
export function ResultHeader({ tool, summary }: { tool: Tool; summary: ShareSummary }) {
  return (
    <div>
      <ToolBreadcrumb tool={tool} extra="Shared result" />
      <p className="text-sm font-semibold uppercase tracking-wider text-accent-400">{summary.kicker}</p>
      <h1 className="mt-1 text-4xl font-bold text-white">{summary.headline}</h1>
      {summary.sub && <p className="mt-2 text-lg text-surface-300">{summary.sub}</p>}
      {summary.rows.length > 0 && (
        <dl className="mt-5 grid gap-3 sm:grid-cols-3">
          {summary.rows.map((r) => (
            <div key={r.label} className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
              <dt className="text-xs text-surface-400">{r.label}</dt>
              <dd className="mt-1 text-xl font-semibold text-white">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href={toolPath(tool)} className="btn-primary">Try your own &rarr;</Link>
        <Link href={`${toolPath(tool)}#faq`} className="btn-secondary">How it works</Link>
      </div>
      <p className="mt-4 text-sm text-surface-400">
        Someone shared this with you. Change any input below to see your own numbers; the sources are on the{" "}
        <Link href={toolPath(tool)} className="text-accent-400 underline">{tool.shortName}</Link> page.
      </p>
    </div>
  );
}
