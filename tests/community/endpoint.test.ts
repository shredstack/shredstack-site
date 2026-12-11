/**
 * Stage C of community percentiles (D-105): the GET endpoint's handler (in-memory store) and the browser
 * loader (a fake fetch). The request carries nothing about the athlete; the response is a whole table.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { buildCommunityTable } from "@/lib/fitness-profile/community/aggregate";
import { clearCommunityTableCache, COMMUNITY_REQUEST, loadCommunityTable } from "@/lib/fitness-profile/community/client";
import { COMMUNITY_CACHE_CONTROL, COMMUNITY_ENDPOINT, COMMUNITY_TABLE_ID } from "@/lib/fitness-profile/community/config";
import { handleCommunityGet } from "@/lib/fitness-profile/community/handler";
import { serializeTable } from "@/lib/reference-data/format";
import { BUILT, liftRow, many, VERSION } from "./helpers";

const lib = bundledLibrary();
const body = serializeTable(buildCommunityTable(many(40, (a, i) => liftRow(a, "front-squat", 100 + i * 3)), { built: BUILT, version: VERSION }, lib).table!);
const store = (latest: { version: string; body: string | null } | null) => ({ latest: async (id: string) => (id === COMMUNITY_TABLE_ID ? latest : null) });

test("200: the whole newest table, cached publicly, with an ETag", async () => {
  const r = await handleCommunityGet(store({ version: VERSION, body }), null);
  assert.equal(r.status, 200);
  assert.equal(r.body, body);
  assert.equal(r.headers["Cache-Control"], COMMUNITY_CACHE_CONTROL);
  assert.equal(r.headers.ETag, `"${COMMUNITY_TABLE_ID}@${VERSION}"`);
  assert.equal(r.headers["Content-Type"], "application/json");
  assert.ok(!("Set-Cookie" in r.headers));
});

test("304 when the browser already has this version", async () => {
  const r = await handleCommunityGet(store({ version: VERSION, body }), `W/"x", "${COMMUNITY_TABLE_ID}@${VERSION}"`);
  assert.equal(r.status, 304);
  assert.equal(r.body, null);
  const stale = await handleCommunityGet(store({ version: VERSION, body }), `"${COMMUNITY_TABLE_ID}@2026.11.1"`);
  assert.equal(stale.status, 200);
});

test("404 when there's no table yet or the newest build is empty; 503 without detail when the store fails", async () => {
  assert.equal((await handleCommunityGet(store(null), null)).status, 404);
  const empty = await handleCommunityGet(store({ version: "2026.12.2", body: null }), null);
  assert.equal(empty.status, 404, "an emptied table is never served from an older snapshot");
  assert.match(empty.body!, /no_table/);
  const failed = await handleCommunityGet({ latest: async () => Promise.reject(new Error("connection to db-host failed for id 1234")) }, null);
  assert.equal(failed.status, 503);
  assert.ok(!failed.body!.includes("1234") && !failed.body!.includes("db-host"));
  assert.equal(failed.headers["Cache-Control"], "no-store");
});

test("the route reads only If-None-Match from the request, and logs only that it failed", () => {
  const src = readFileSync("src/app/api/fitness-profile/community/route.ts", "utf8");
  assert.deepEqual(src.match(/request\.[a-zA-Z.]+/g), ["request.headers.get"]);
  assert.match(src, /headers\.get\("if-none-match"\)/);
  assert.doesNotMatch(src, /searchParams|request\.url|nextUrl|cookies|clientIp|x-forwarded-for/i);
  assert.doesNotMatch(src, /console\.(log|error)\([^)]*(error|request)/);
});

test("client: one plain GET with no parameters, cookies or referrer; validated; cached once per page", async () => {
  clearCommunityTableCache();
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(body, { status: 200 });
  }) as unknown as typeof fetch;
  const r = await loadCommunityTable({ fetch: fake });
  await loadCommunityTable({ fetch: fake });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, COMMUNITY_ENDPOINT);
  assert.ok(!calls[0].url.includes("?"));
  assert.deepEqual(calls[0].init, COMMUNITY_REQUEST);
  assert.equal(COMMUNITY_REQUEST.credentials, "omit");
  assert.equal(COMMUNITY_REQUEST.referrerPolicy, "no-referrer");
  assert.equal(COMMUNITY_REQUEST.body, undefined);
  assert.equal(COMMUNITY_REQUEST.headers, undefined);
  assert.equal(r.status, "ok");
  assert.equal(r.status === "ok" && r.table.rows[0].metric, "front-squat");
});

test("client: 404 is 'none'; a malformed or unsafe table fails (and isn't cached, so Retry works)", async () => {
  clearCommunityTableCache();
  assert.deepEqual(await loadCommunityTable({ fetch: (async () => new Response("{}", { status: 404 })) as unknown as typeof fetch }), { status: "none" });
  clearCommunityTableCache();
  const json = JSON.parse(body);
  const unsafe = { ...json, rows: [{ ...json.rows[0], n: 9 }] };
  await assert.rejects(loadCommunityTable({ fetch: (async () => new Response(JSON.stringify(unsafe))) as unknown as typeof fetch }));
  await assert.rejects(loadCommunityTable({ fetch: (async () => new Response(JSON.stringify({ ...json, extra: 1 }))) as unknown as typeof fetch }));
  await assert.rejects(loadCommunityTable({ fetch: (async () => new Response("x", { status: 503 })) as unknown as typeof fetch }));
  const ok = await loadCommunityTable({ fetch: (async () => new Response(body)) as unknown as typeof fetch });
  assert.equal(ok.status, "ok");
  clearCommunityTableCache();
});
