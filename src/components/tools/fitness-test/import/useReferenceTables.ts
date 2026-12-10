"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReferenceTables, TableState } from "@/lib/fitness-profile/population";
import { loadReferenceTable, tablesNeeded } from "@/lib/reference-data/client";

/**
 * Loads only the reference tables these metrics need (tablesNeeded), once each, and tracks loading and
 * failure per table so the page can show "Loading comparison data…" and "Couldn't load … [Retry]".
 */
export function useReferenceTables(metrics: readonly string[]): { tables: ReferenceTables; retry: (tableId: string) => void } {
  const [tables, setTables] = useState<Record<string, TableState>>({});
  const failed = useMemo(() => new Set(Object.entries(tables).filter(([, s]) => s.status === "failed").map(([id]) => id)), [tables]);
  const neededKey = tablesNeeded(metrics, failed).join("|");

  const load = useCallback((tableId: string) => {
    setTables((t) => ({ ...t, [tableId]: { status: "loading" } }));
    loadReferenceTable(tableId).then(
      (table) => setTables((t) => ({ ...t, [tableId]: { status: "ok", table } })),
      () => setTables((t) => ({ ...t, [tableId]: { status: "failed" } }))
    );
  }, []);

  useEffect(() => {
    for (const id of neededKey ? neededKey.split("|") : []) if (!(id in tables)) load(id);
  }, [neededKey, tables, load]);

  return { tables, retry: load };
}
