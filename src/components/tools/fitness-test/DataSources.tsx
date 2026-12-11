/**
 * Methodology → "Data sources & licenses" (design spec §13.1). Generated from the sources registry and the
 * reference-data manifest; never edit attribution here. Each source has an anchor (#source-<source_id>)
 * that Phase 2b's source badges link to.
 */
import { dataSourceRows, type DataSourceRow } from "@/lib/reference-data/attribution";

const linkClass = "text-accent-400 underline hover:text-accent-300";

export function DataSources({ rows = dataSourceRows() }: { rows?: DataSourceRow[] }) {
  return (
    <div className="space-y-6">
      {rows.map(({ source: s, tables, anchor }) => (
        <section key={s.source_id} id={anchor} className="scroll-mt-24 rounded-lg border border-surface-700 p-4 text-sm text-surface-300">
          <h3 className="text-base font-semibold text-white">
            <a href={s.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
              {s.name}
            </a>
          </h3>
          <p className="mt-1 text-surface-400">{s.publisher}</p>
          {/* minmax(0,1fr) + overflow-wrap:anywhere: a long bare URL in a licence quote wraps instead of widening the page on a phone. */}
          <dl className="mt-3 grid grid-cols-[auto,minmax(0,1fr)] gap-x-4 gap-y-1.5 [overflow-wrap:anywhere]">
            <dt className="text-surface-400">Version used</dt>
            <dd>{s.source_version}</dd>
            <dt className="text-surface-400">License or terms</dt>
            <dd>
              {s.license.url ? (
                <a href={s.license.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {s.license.name}
                </a>
              ) : (
                s.license.name
              )}
              <span className="text-surface-400"> · {s.license.quote}</span>
            </dd>
            <dt className="text-surface-400">Used for</dt>
            <dd>{s.uses}</dd>
            <dt className="text-surface-400">Who it describes</dt>
            <dd>{s.population_label}</dd>
            <dt className="text-surface-400">Derived table</dt>
            <dd>
              {tables.length === 0
                ? "Not built yet."
                : tables.map((t) => (
                    <span key={t.table_id} className="block">
                      <code className="text-surface-200">{t.table_id}</code> version {t.version}, built {t.built} ({t.rows} buckets)
                    </span>
                  ))}
            </dd>
            <dt className="text-surface-400">Caveats</dt>
            <dd>{s.caveats.join(" ")}</dd>
            <dt className="text-surface-400">Attribution</dt>
            <dd>{s.attribution}</dd>
          </dl>
        </section>
      ))}
    </div>
  );
}
