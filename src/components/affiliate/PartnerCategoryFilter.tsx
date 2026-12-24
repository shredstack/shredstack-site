"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

export interface CategoryGroup {
  key: string;
  label: string;
  emoji: string;
  count: number;
  /** Server-rendered section content (heading + cards). */
  content: ReactNode;
  /** Server-rendered disclosure for this category's partners alone (null when none pay me). */
  disclosure: ReactNode;
}

interface FilterProps {
  groups: CategoryGroup[];
  /** Disclosure for every partner, shown when no category is selected. */
  allDisclosure: ReactNode;
}

function chipClass(active: boolean) {
  return `inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
    active
      ? "border-accent-400 bg-accent-500/20 text-accent-300"
      : "border-surface-600 bg-surface-800 text-surface-300 hover:border-surface-500 hover:text-white"
  }`;
}

/**
 * Filter chips for 2+ categories. Filtering is client-side via `?category=`
 * so filtered views are shareable. Unknown categories show everything.
 * The disclosure follows the filter, so it names only the brands whose cards are showing.
 */
export function PartnerCategoryFilter({ groups, allDisclosure }: FilterProps) {
  const searchParams = useSearchParams();
  const requested = searchParams.get("category");
  const selectedGroup = groups.find((g) => g.key === requested);
  const selected = selectedGroup?.key ?? null;
  const visible = selectedGroup ? [selectedGroup] : groups;

  return (
    <>
      {selectedGroup ? selectedGroup.disclosure : allDisclosure}
      <nav aria-label="Filter by category" className="mb-10 flex flex-wrap gap-2">
        <Link href="/partners" scroll={false} className={chipClass(selected === null)}>
          All
        </Link>
        {groups.map((g) => (
          <Link
            key={g.key}
            href={`/partners?category=${encodeURIComponent(g.key)}`}
            scroll={false}
            className={chipClass(selected === g.key)}
          >
            <span aria-hidden="true">{g.emoji}</span>
            {g.label}
            <span className="text-xs text-surface-400">{g.count}</span>
          </Link>
        ))}
      </nav>
      <div className="space-y-14">
        {visible.map((g) => (
          <div key={g.key}>{g.content}</div>
        ))}
      </div>
    </>
  );
}

/** Suspense fallback / no-JS rendering: every category, no filtering. */
export function AllCategorySections({ groups, allDisclosure }: FilterProps) {
  return (
    <>
      {allDisclosure}
      <div className="space-y-14">
        {groups.map((g) => (
          <div key={g.key}>{g.content}</div>
        ))}
      </div>
    </>
  );
}
