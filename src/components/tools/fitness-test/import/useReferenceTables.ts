"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { loadCommunityTable } from "@/lib/fitness-profile/community/client";
import { COMMUNITY_TABLE_ID } from "@/lib/fitness-profile/community/config";
import type { CommunityState, ReferenceTables, TableState } from "@/lib/fitness-profile/population";
import { loadReferenceTable, tablesNeeded } from "@/lib/reference-data/client";

/**
 * Loads only the reference tables these metrics need (tablesNeeded), once each, and tracks loading and
 * failure per table so the page can show "Loading comparison data…" and "Couldn't load … [Retry]".
 * With `community`, it also fetches the community table once (D-105): a plain GET that carries nothing about
 * the athlete. A 404 is "none", which scores exactly as if community data didn't exist.
 */
export function useReferenceTables(metrics: readonly string[], community = false): { tables: ReferenceTables; retry: (tableId: string) => void } {
  const [tables, setTables] = useState<Record<string, TableState | CommunityState>>({});
  const failed = useMemo(() => new Set(Object.entries(tables).filter(([, s]) => s.status === "failed").map(([id]) => id)), [tables]);
  const neededKey = [...tablesNeeded(metrics, failed), ...(community ? [COMMUNITY_TABLE_ID] : [])].join("|");

  const load = useCallback((tableId: string) => {
    setTables((t) => ({ ...t, [tableId]: { status: "loading" } }));
    if (tableId === COMMUNITY_TABLE_ID) {
      loadCommunityTable().then(
        (r) => setTables((t) => ({ ...t, [tableId]: r })),
        () => setTables((t) => ({ ...t, [tableId]: { status: "failed" } }))
      );
      return;
    }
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
