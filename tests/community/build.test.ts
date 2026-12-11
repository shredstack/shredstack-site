/**
 * Stage B of community percentiles (D-104, D-107): the nightly build over in-memory stores with a fake clock.
 * Athletes are saved and deleted through the real 2c handlers, so the build sees exactly what they store.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CONSENT_VERSION, type EvidenceRow } from "@/lib/fitness-profile/athlete";
import { handleAthleteDelete, handleAthleteSave, handleSourceSave, type AthleteDeps } from "@/lib/fitness-profile/athlete/handlers";
import { runRetention } from "@/lib/fitness-profile/athlete/retention";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { buildDate, communityLogLine, nextVersion, runCommunityBuild } from "@/lib/fitness-profile/community/build";
import { COMMUNITY_KEEP_SNAPSHOTS, COMMUNITY_TABLE_ID } from "@/lib/fitness-profile/community/config";
import { parseCommunityTable } from "@/lib/fitness-profile/community/format";
import { MODEL_VERSION } from "@/lib/fitness-profile/score";
import { MemoryAthleteStore } from "../fitness-profile/athlete-memory-store";
import { FakeClock } from "../fitness-profile/helpers";
import { aid } from "./helpers";
import { MemoryCommunityStore } from "./memory-store";

const lib = bundledLibrary();
const T0 = Date.UTC(2026, 11, 11, 7); // 2026-12-11 07:00 UTC
const DAY = 86_400;

const squat = (load: number, o: Partial<EvidenceRow> = {}): EvidenceRow => ({
  kind: "lift_set",
  key: "front-squat",
  step_id: null,
  value: load,
  unit: "lb",
  reps: 1,
  division: null,
  month: "2026-11-01",
  confidence: null,
  provenance: "logged",
  quality: "lift_record",
  flags: { made: true, max_effort: true },
  ...o,
});

function setup() {
  const clock = new FakeClock(T0);
  const athletes = new MemoryAthleteStore();
  const deps: AthleteDeps = { store: athletes, now: clock.now, lib };
  const community = new MemoryCommunityStore(athletes);
  const save = async (n: number, evidence: EvidenceRow[], kind: "import" | "manual" = "import", version = CONSENT_VERSION) => {
    const id = aid(n);
    const a = await handleAthleteSave({ athlete_id: id, about: { sex: "female", age_group: "35-39", age: null, bodyweight: 140, units: "lb", is_13_or_older: null }, consent: { save: "yes", version } }, deps);
    assert.equal(a.status, 200, JSON.stringify(a.body));
    const s = await handleSourceSave(
      {
        athlete_id: id,
        kind,
        versions: { generator: kind === "import" ? "shredstack-pushpress-mcp@1.0.0" : "shredstack-manual@1", schema_version: kind === "import" ? "1.0" : null, model_version: MODEL_VERSION, library_version: lib.version },
        window: { start: evidence.map((e) => e.month).sort()[0], end: evidence.map((e) => e.month).sort().at(-1)! },
        evidence,
      },
      deps
    );
    assert.equal(s.status, 200, JSON.stringify(s.body));
    return id;
  };
  const build = () => runCommunityBuild(community, clock.now(), lib);
  return { clock, athletes, deps, community, save, build };
}

test("versions: YYYY.MM.N, counting up within a month and starting again in a new one", () => {
  assert.equal(nextVersion("2026-12-11", null), "2026.12.1");
  assert.equal(nextVersion("2026-12-11", "2026.12.1"), "2026.12.2");
  assert.equal(nextVersion("2026-12-11", "2026.12.9"), "2026.12.10");
  assert.equal(nextVersion("2027-01-01", "2026.12.4"), "2027.01.1");
  assert.equal(buildDate(T0), "2026-12-11");
});

test("nothing publishable: no snapshot is written, and the log carries counts only", async () => {
  const s = setup();
  for (let i = 1; i <= 9; i++) await s.save(i, [squat(100 + i)]);
  const r = await s.build();
  assert.equal(r.status, "empty");
  assert.equal(s.community.snapshots.length, 0);
  const line = communityLogLine(r);
  assert.equal(line, "fitness-profile community: empty (9 athletes counted, 0 rows, 0 old snapshots pruned)");
  for (const id of s.athletes.athletes.keys()) assert.ok(!line.includes(id));
});

test("a table is built from import evidence; manual entries and older consent versions don't count", async () => {
  const s = setup();
  for (let i = 1; i <= 12; i++) await s.save(i, [squat(100 + i * 5)]);
  for (let i = 13; i <= 20; i++) await s.save(i, [squat(300, { provenance: "self_report", quality: null })], "manual");
  const r = await s.build();
  assert.equal(r.status, "built");
  assert.equal(r.version, "2026.12.1");
  assert.equal(r.athletes, 12);
  const table = parseCommunityTable(JSON.parse(s.community.snapshots[0].body!));
  assert.equal(table.rows.length, 1);
  assert.equal(table.rows[0].n, 12, "the 8 manual entries aren't counted");
  assert.ok(table.rows[0].q.every(([, v]) => v < 300));
});

test("an unchanged night writes nothing; a change writes the next version", async () => {
  const s = setup();
  for (let i = 1; i <= 12; i++) await s.save(i, [squat(100 + i * 5)]);
  await s.build();
  s.clock.advance(DAY);
  const again = await s.build();
  assert.equal(again.status, "unchanged");
  assert.equal(s.community.snapshots.length, 1);
  await s.save(13, [squat(250)]);
  s.clock.advance(DAY);
  const next = await s.build();
  assert.equal(next.status, "built");
  assert.equal(next.version, "2026.12.2");
  assert.equal(JSON.parse(s.community.snapshots.at(-1)!.body!).rows[0].n, 13);
});

test("deletion: an athlete deleted today is gone from tonight's table; emptied tables stop being served", async () => {
  const s = setup();
  const ids: string[] = [];
  for (let i = 1; i <= 12; i++) ids.push(await s.save(i, [squat(100 + i * 5)]));
  await s.build();
  assert.equal(JSON.parse((await s.community.latest(COMMUNITY_TABLE_ID))!.body!).rows[0].n, 12);
  await handleAthleteDelete({ athlete_id: ids[0] }, s.deps);
  await handleAthleteDelete({ athlete_id: ids[1] }, s.deps);
  s.clock.advance(DAY);
  const r = await s.build();
  assert.equal(r.status, "emptied", "10 left keep only a median, so nothing is publishable");
  assert.equal((await s.community.latest(COMMUNITY_TABLE_ID))!.body, null, "the newest snapshot is empty, so nothing older is served");
  for (const snap of s.community.snapshots) if (snap.body) for (const id of ids) assert.ok(!snap.body.includes(id));
});

test("retention runs first: an expired athlete leaves the same night's table", async () => {
  const s = setup();
  for (let i = 1; i <= 13; i++) await s.save(i, [squat(100 + i * 5)]);
  await s.build();
  // Athlete 1 goes quiet for 37 months; everyone else saves a recent value, so the table stays.
  s.clock.ms = Date.UTC(2030, 0, 15);
  for (let i = 1; i <= 13; i++) await s.deps.store.touchAthlete(aid(i), new Date(i === 1 ? T0 : s.clock.now()));
  const athlete1 = s.athletes.athletes.get(aid(1))!;
  athlete1.lastActiveAt = new Date(T0);
  for (let i = 2; i <= 13; i++) await s.save(i, [squat(100 + i * 5, { month: "2029-12-01" })]);
  // Athlete 1's evidence is moved into the window too, so only retention can remove it.
  for (const src of s.athletes.sources.values()) if (src.athleteId === aid(1)) src.evidence = src.evidence.map((e) => ({ ...e, month: "2029-12-01" }));
  athlete1.lastActiveAt = new Date(T0);
  const ret = await runRetention(s.athletes, s.clock.now());
  assert.equal(ret.athletesDeleted, 1);
  const r = await s.build();
  assert.equal(r.status, "built");
  assert.equal(JSON.parse(s.community.snapshots.at(-1)!.body!).rows[0].n, 12, "the expired athlete is gone the same night");
});

test(`pruning keeps the newest ${COMMUNITY_KEEP_SNAPSHOTS} snapshots`, async () => {
  const s = setup();
  for (let i = 1; i <= 12; i++) await s.save(i, [squat(100 + i * 5)]);
  for (let night = 0; night < 5; night++) {
    await s.save(100 + night, [squat(200 + night)]);
    s.clock.advance(DAY);
    await s.build();
  }
  assert.equal(s.community.snapshots.length, COMMUNITY_KEEP_SNAPSHOTS);
  assert.deepEqual(
    s.community.snapshots.map((x) => x.version),
    ["2026.12.3", "2026.12.4", "2026.12.5"]
  );
});

test("the cron runs the build after retention, in its own try block, logging only that it failed", () => {
  const src = readFileSync("src/app/api/cron/fitness-profile-sweep/route.ts", "utf8");
  const retention = src.indexOf("runRetention(");
  const community = src.indexOf("runCommunityBuild(");
  assert.ok(retention > 0 && community > retention);
  assert.match(src, /console\.error\("fitness-profile community: failed"\)/);
  assert.doesNotMatch(src.slice(community), /console\.error\([^)]*error/);
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.equal(vercel.crons.filter((c: { path: string }) => c.path.includes("fitness-profile")).length, 1, "no new vercel.json cron");
});
