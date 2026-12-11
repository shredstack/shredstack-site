/**
 * GET /api/fitness-profile/community (D-105): the newest community table, whole. Pure over a read store so it
 * can be tested without a database. The request carries nothing about the athlete and the handler reads
 * nothing from it except If-None-Match: no id, no value, no bucket, no query.
 */
import type { SnapshotHead } from "./build";
import { COMMUNITY_CACHE_CONTROL, COMMUNITY_NONE_CACHE_CONTROL, COMMUNITY_TABLE_ID } from "./config";

export interface CommunityReadStore {
  latest(tableId: string): Promise<SnapshotHead | null>;
}

export interface CommunityResponse {
  status: 200 | 304 | 404 | 503;
  headers: Record<string, string>;
  body: string | null;
}

const etagOf = (version: string) => `"${COMMUNITY_TABLE_ID}@${version}"`;

export async function handleCommunityGet(store: CommunityReadStore, ifNoneMatch: string | null): Promise<CommunityResponse> {
  let latest: SnapshotHead | null;
  try {
    latest = await store.latest(COMMUNITY_TABLE_ID);
  } catch {
    return { status: 503, headers: { "Cache-Control": "no-store", "Content-Type": "application/json" }, body: JSON.stringify({ error: { code: "unavailable", message: "Community data is unavailable right now." } }) };
  }
  if (!latest || latest.body === null) {
    return { status: 404, headers: { "Cache-Control": COMMUNITY_NONE_CACHE_CONTROL, "Content-Type": "application/json" }, body: JSON.stringify({ error: { code: "no_table", message: "No community table yet." } }) };
  }
  const etag = etagOf(latest.version);
  const headers = { "Cache-Control": COMMUNITY_CACHE_CONTROL, ETag: etag };
  if (ifNoneMatch && ifNoneMatch.split(",").some((t) => t.trim() === etag)) return { status: 304, headers, body: null };
  return { status: 200, headers: { ...headers, "Content-Type": "application/json" }, body: latest.body };
}
