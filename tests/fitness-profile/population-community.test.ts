/**
 * Stage D of community percentiles (D-106): the population layer with a community table. Goldens with the
 * synthetic table; byte-identical output without one; primary only where no reference exists; early reads
 * shown but never in a domain; loading and failure; the copy word list.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { COMMUNITY_SOURCE } from "@/data/reference-data/sources";
import { COMMUNITY_METRICS, COMMUNITY_TABLE_ID, EARLY_MIN_N, MIN_N } from "@/lib/fitness-profile/community/config";
import { parseCommunityTable } from "@/lib/fitness-profile/community/format";
import { communityNeeded, scoreProfile, type ReferenceTables } from "@/lib/fitness-profile/population";
import * as C from "@/lib/fitness-profile/population/config";
import * as T from "@/lib/fitness-profile/population/copy";
import { MODEL_VERSION, score } from "@/lib/fitness-profile/score";
import { fitnessTableVersions } from "@/lib/reference-data/attribution";
import { serializeTable } from "@/lib/reference-data/format";
import { communityFixtureTable, COMMUNITY_FIXTURE_PATH } from "../community/fixture";
import { communityPath, POPULATION_ATHLETES, POPULATION_FIXTURES, plain, readFixtureProfile } from "./golden";
import { allTables, ASOF, FEMALE_35, lib } from "./population-helpers";

const community = parseCommunityTable(JSON.parse(readFileSync(COMMUNITY_FIXTURE_PATH, "utf8")));
const withCommunity = (state: ReferenceTables[string] = { status: "ok", table: community }): ReferenceTables => ({ ...allTables(), [COMMUNITY_TABLE_ID]: state });
const pop = (fixture: string, tables: ReferenceTables, athlete = FEMALE_35) => scoreProfile(readFixtureProfile(fixture), {}, athlete, lib, ASOF, tables).population;
const BANNED = /\b(can['’]t|cannot|failed|bad|poor|worst|bottom|behind|lacking|weak\w*)\b|below table/i;

test("MODEL_VERSION is 2.0.0-alpha.6 (community since alpha.4, D-106; Among everyone in alpha.5; ten skills in alpha.6, D-199)", () => {
  assert.equal(MODEL_VERSION, "2.0.0-alpha.6");
});

test("the synthetic community table is the aggregator's output for its made-up athletes, and passes the publish checks", () => {
  assert.equal(readFileSync(COMMUNITY_FIXTURE_PATH, "utf8"), serializeTable(communityFixtureTable()));
  assert.ok(community.rows.some((r) => r.n < MIN_N), "it has early reads");
  assert.ok(community.rows.every((r) => r.n >= EARLY_MIN_N));
  assert.ok(!community.rows.some((r) => r.metric === "strict-press" && r.q.some(([, v]) => v >= 300)), "self-reports, older cards and under-13s never count");
});

for (const fixture of POPULATION_FIXTURES) {
  test(`community golden: ${fixture}`, () => {
    const golden = JSON.parse(readFileSync(communityPath(fixture), "utf8")) as { asOf: string; tables: Record<string, string>; results: Record<string, unknown> };
    assert.deepEqual(golden.tables, { ...fitnessTableVersions(), [COMMUNITY_TABLE_ID]: community.version });
    for (const [key, athlete] of Object.entries(POPULATION_ATHLETES)) {
      assert.deepEqual(plain(scoreProfile(readFixtureProfile(fixture), {}, athlete, lib, golden.asOf, withCommunity()).population), golden.results[key], `${fixture} / ${key}`);
    }
  });

  test(`no community table, or "none" (404): output is exactly as before (${fixture})`, () => {
    for (const athlete of Object.values(POPULATION_ATHLETES)) {
      const before = JSON.stringify(pop(fixture, allTables(), athlete));
      assert.equal(JSON.stringify(pop(fixture, withCommunity({ status: "none" }), athlete)), before);
    }
  });
}

test("community is primary only where no reference table exists; elsewhere a context line, never in a domain", () => {
  for (const fixture of POPULATION_FIXTURES) {
    for (const athlete of Object.values(POPULATION_ATHLETES)) {
      for (const i of pop(fixture, withCommunity(), athlete).items) {
        if (C.METRIC_MAP[i.key]) {
          assert.notEqual(i.comparison?.source_id, COMMUNITY_SOURCE.source_id, i.id);
          assert.notEqual(i.badge, "community");
        }
        if (i.badge === "community") assert.ok(C.communityPrimaryDef(i.key), i.id);
      }
    }
  }
  assert.deepEqual(
    Object.keys(C.COMMUNITY_WEIGHTS).sort(),
    Object.keys(COMMUNITY_METRICS).filter((s) => !C.METRIC_MAP[s]).sort(),
    "every metric without a reference has community weights, and none with a reference does"
  );
  for (const w of Object.values(C.COMMUNITY_WEIGHTS)) for (const [d, v] of Object.entries(w)) assert.ok(C.DOMAIN_DEFS.some((x) => x.key === d) && v! > 0 && v! <= 1);
});

test("an early read is shown with its label but feeds no domain; a full one counts at the community quality weight", () => {
  const p = pop("synthetic-2b-population", withCommunity());
  const cindy = p.items.find((i) => i.id === "benchmark:cindy")!;
  assert.equal(cindy.badge, "community");
  assert.equal(cindy.comparison!.early, true);
  assert.deepEqual(cindy.precision, {});
  assert.ok(!Object.values(p.domains!).some((d) => d?.contributors.some((c) => c.itemId === cindy.id)));
  const row = p.items.find((i) => i.id === "benchmark:row-2000m")!;
  assert.equal(row.comparison!.early, undefined);
  assert.equal(COMMUNITY_SOURCE.quality_weight, 0.7);
  const expected = (1 * 0.7 * C.MATCH_MULTIPLIER[row.comparison!.level]) / row.variance!.total;
  assert.ok(Math.abs(row.precision.cardio! - expected) < 1e-12);
  assert.ok(Object.values(p.domains!).some((d) => d?.contributors.some((c) => c.itemId === row.id)));
});

test("loading: community-primary results wait (no domains yet); a failure names itself and leaves them out", () => {
  const loading = pop("synthetic-full", withCommunity({ status: "loading" }));
  assert.equal(loading.status, "loading");
  assert.equal(loading.items.find((i) => i.id === "lift:front-squat")!.status, "loading");
  const failed = pop("synthetic-full", withCommunity({ status: "failed" }));
  assert.equal(failed.status, "ok");
  const fs = failed.items.find((i) => i.id === "lift:front-squat")!;
  assert.equal(fs.status, "load_failed");
  assert.equal(fs.message, "Couldn't load the ShredStack athletes comparison.");
  assert.ok(failed.tables.failed.includes(COMMUNITY_TABLE_ID));
  assert.ok(!Object.values(failed.domains!).some((d) => d?.contributors.some((c) => c.itemId === fs.id)), "never shown as low");
});

test("communityNeeded: asks for the table only when a result would use it", () => {
  const half1 = (f: string, athlete = FEMALE_35) => score(readFixtureProfile(f), {}, athlete, lib, ASOF);
  assert.equal(communityNeeded(half1("synthetic-full"), lib, ASOF), true);
  assert.equal(communityNeeded(half1("synthetic-full", { ...FEMALE_35, sex: null }), lib, ASOF), false, "without a sex nothing is compared");
});

test("community copy passes the word list; early-read and badge text say who and how many", () => {
  const strings = [T.COMMUNITY_NOTE, ...[10, 14, 29, 30, 1234].flatMap((n) => [T.communityBadge(n, n < MIN_N), T.communityEarlyNote(n)])];
  strings.push(T.loadFailedText(COMMUNITY_SOURCE.population_label), T.contextLoadingText(COMMUNITY_SOURCE.population_label), T.contextText(COMMUNITY_SOURCE.population_label, "Top 40%"));
  strings.push(COMMUNITY_SOURCE.uses, COMMUNITY_SOURCE.attribution, ...COMMUNITY_SOURCE.caveats, COMMUNITY_SOURCE.license.quote);
  for (const s of strings) assert.doesNotMatch(s, BANNED, s);
  assert.equal(T.communityBadge(14, true), "Community · early read · n = 14");
  assert.equal(T.communityBadge(1234, false), "Community · n = 1,234");
  assert.equal(T.contextText(COMMUNITY_SOURCE.population_label, "Top 40%"), "Among ShredStack athletes: Top 40%");
  for (const s of [...pop("synthetic-2b-population", withCommunity()).items.flatMap((i) => [i.message ?? "", i.comparison?.comparedWith ?? "", ...(i.comparison?.matchNotes ?? []), ...i.context.map((x) => x.text)])]) assert.doesNotMatch(s, BANNED, s);
});
