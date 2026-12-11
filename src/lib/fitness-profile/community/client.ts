/**
 * Browser side of community percentiles (D-105): fetch the newest whole table once per page and look up
 * locally, the same way /data/reference/ tables work. The request carries nothing about the athlete: no
 * parameters, no cookies, no referrer. A 404 means no table yet ("none"), which scores exactly as if community
 * data didn't exist. A failure isn't cached, so "Retry" fetches again.
 */
import type { ReferenceTable } from "@/lib/reference-data/format";
import { COMMUNITY_ENDPOINT } from "./config";
import { parseCommunityTable } from "./format";

export type CommunityLoad = { status: "ok"; table: ReferenceTable } | { status: "none" };

/** The exact request options: nothing that identifies the athlete or the page. */
export const COMMUNITY_REQUEST: RequestInit = { method: "GET", credentials: "omit", referrerPolicy: "no-referrer", cache: "default" };

let inflight: Promise<CommunityLoad> | null = null;

/** Test hook. */
export function clearCommunityTableCache() {
  inflight = null;
}

export function loadCommunityTable(opts: { fetch?: typeof fetch } = {}): Promise<CommunityLoad> {
  if (inflight) return inflight;
  const run = (async (): Promise<CommunityLoad> => {
    const res = await (opts.fetch ?? fetch)(COMMUNITY_ENDPOINT, COMMUNITY_REQUEST);
    if (res.status === 404) return { status: "none" };
    if (!res.ok) throw new Error(`community table: HTTP ${res.status}`);
    return { status: "ok", table: parseCommunityTable(await res.json()) };
  })();
  inflight = run;
  run.catch(() => {
    inflight = null;
  });
  return run;
}
