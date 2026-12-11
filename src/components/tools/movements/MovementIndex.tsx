"use client";

/**
 * The movement library index: search and a category filter, in the browser, over the entries already in the
 * page (D-131). No requests and no URL state. The first render lists every movement, so the page works
 * without JavaScript.
 */
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import type { MovementCategory } from "@/lib/movement-library/schema";
import { INDEX_COPY } from "@/lib/movement-pages/copy";
import { searchEntries, type CategoryOption, type IndexEntry } from "@/lib/movement-pages/view";

const chip =
  "rounded-full border px-3 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-900";

export function MovementIndex({ entries, categories }: { entries: IndexEntry[]; categories: CategoryOption[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<MovementCategory | null>(null);
  const shown = useMemo(() => searchEntries(entries, query, category), [entries, query, category]);
  const searchId = useId();
  const countId = useId();

  return (
    <section aria-label="Movements" className="space-y-4">
      <div className="rounded-xl border border-surface-700 bg-surface-800/60 p-4">
        <label htmlFor={searchId} className="block text-sm font-semibold text-surface-100">
          {INDEX_COPY.searchLabel}
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={INDEX_COPY.searchPlaceholder}
            aria-describedby={countId}
            autoComplete="off"
            className="min-w-0 flex-1 rounded-lg border border-surface-600 bg-surface-900 px-3 py-2.5 text-base text-white placeholder:text-surface-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400"
          />
        </div>
        <fieldset className="mt-3">
          <legend className="text-sm font-semibold text-surface-100">{INDEX_COPY.categoryLabel}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {[{ id: null, label: INDEX_COPY.allCategories, count: entries.length }, ...categories].map((c) => {
              const on = category === c.id;
              return (
                <button
                  key={c.id ?? "all"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCategory(c.id as MovementCategory | null)}
                  className={`${chip} ${on ? "border-accent-400 bg-accent-500/20 text-white" : "border-surface-600 text-surface-300 hover:border-surface-500"}`}
                >
                  {c.label} <span className="text-surface-400">({c.count})</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <p id={countId} className="mt-3 text-sm text-surface-400" aria-live="polite">
          {INDEX_COPY.results(shown.length, entries.length)}
        </p>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-xl border border-surface-700 p-4 text-surface-300">
          <p>{INDEX_COPY.none}</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategory(null);
            }}
            className="mt-2 text-sm font-medium text-accent-400 underline hover:text-accent-300"
          >
            {INDEX_COPY.clear}
          </button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((e) => (
            <li key={e.slug}>
              <Link href={e.href} className="card block h-full p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400">
                <span className="text-xs uppercase tracking-wider text-surface-500">{e.categoryLabel}</span>
                <span className="mt-1 block text-lg font-semibold text-white">{e.name}</span>
                <span className="mt-1 block text-sm text-surface-400">
                  {INDEX_COPY.rxIs(e.rxStepName)} · {INDEX_COPY.steps(e.stepCount)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
