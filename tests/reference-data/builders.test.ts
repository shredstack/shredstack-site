/**
 * Determinism and leak tests on synthetic raw rows (spec §7): every builder, run twice and on shuffled
 * input, gives byte-identical output; planted names, ids, teams and meet names never reach the table.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createOplBuilder } from "@/lib/reference-data/build/openpowerlifting";
import { createKaggleBuilder } from "@/lib/reference-data/build/kaggle-crossfit-athletes";
import { createVickersBuilder } from "@/lib/reference-data/build/vickers-vertosick-2016";
import { buildMangine, normalDeciles } from "@/lib/reference-data/build/mangine-2018";
import { BuildError } from "@/lib/reference-data/build/common";
import { serializeTable, TableSchema } from "@/lib/reference-data/format";
import { tableProblems } from "@/lib/reference-data/files";
import { percentileOf } from "@/lib/reference-data/lookup";
import { MANGINE } from "@/lib/reference-data/config";
import { META, PLANTED, rng, shuffle } from "./helpers";

type Rec = Record<string, string>;

function oplRows(seed: number): Rec[] {
  const r = rng(seed);
  const out: Rec[] = [];
  for (let i = 0; i < 400; i++) {
    const sex = i % 2 ? "F" : "M";
    const age = 18 + Math.floor(r() * 45);
    const bw = 55 + r() * 50;
    const name = i < PLANTED.length ? PLANTED[i] : `Lifter ${i}`;
    for (let meet = 0; meet < 2; meet++) {
      out.push({
        Name: name,
        Sex: sex,
        Event: i % 17 === 0 ? "B" : "SBD",
        Equipment: i % 13 === 0 ? "Single-ply" : "Raw",
        Age: i % 11 === 0 ? `${age}.5` : String(age),
        AgeClass: i % 7 === 0 ? "" : "",
        BodyweightKg: bw.toFixed(2),
        Best3SquatKg: (100 + r() * 150).toFixed(1),
        Best3BenchKg: i % 19 === 0 ? "-80" : (50 + r() * 100).toFixed(1),
        Best3DeadliftKg: (120 + r() * 180).toFixed(1),
        Place: i % 23 === 0 ? "DQ" : "1",
        MeetName: PLANTED[4],
        Federation: "USAPL",
        Country: "USA",
        State: PLANTED[5],
      });
    }
  }
  return out;
}

function kaggleRows(seed: number): Rec[] {
  const r = rng(seed);
  return Array.from({ length: 600 }, (_, i) => {
    const w = 120 + r() * 100;
    return {
      athlete_id: i < 3 ? PLANTED[2] + i : String(1000 + i),
      name: i < PLANTED.length ? PLANTED[i] : `Athlete ${i}`,
      region: PLANTED[5],
      team: PLANTED[3],
      affiliate: PLANTED[3],
      gender: i % 3 === 0 ? "Female" : i % 50 === 0 ? "--" : "Male",
      age: String(16 + Math.floor(r() * 40)),
      height: "68",
      weight: i % 9 === 0 ? "" : w.toFixed(0),
      fran: (150 + r() * 300).toFixed(0),
      helen: (450 + r() * 400).toFixed(0),
      grace: (100 + r() * 300).toFixed(0),
      filthy50: (1200 + r() * 1200).toFixed(0),
      fgonebad: (200 + r() * 200).toFixed(0),
      run400: (60 + r() * 40).toFixed(0),
      run5k: (1100 + r() * 800).toFixed(0),
      candj: (w * (0.8 + r() * 0.5)).toFixed(0),
      snatch: (w * (0.6 + r() * 0.3)).toFixed(0),
      deadlift: i % 41 === 0 ? "8388607" : (w * (1.5 + r())).toFixed(0),
      backsq: (w * (1.2 + r())).toFixed(0),
      pullups: "20",
      eat: "I eat whatever is convenient|",
      train: "I workout mostly at a CrossFit Affiliate|",
      background: "",
      experience: "",
      schedule: "",
      howlong: "1-2 years|",
    };
  });
}

function vickersRows(seed: number): Rec[] {
  const r = rng(seed);
  return Array.from({ length: 300 }, (_, i) => ({
    id: String(i + 1),
    age: String(20 + Math.floor(r() * 40)),
    female: String(i % 2),
    k5_d: i % 25 === 0 ? "" : "5000",
    k5_ti: i % 25 === 0 ? "" : (1100 + r() * 900).toFixed(0),
    k5_di: String(1 + Math.floor(r() * 5)),
  }));
}

function build(make: () => { add(r: Rec): void; finish: typeof createOplBuilder extends () => { finish: infer F } ? F : never }, rows: Rec[]): string {
  const b = make();
  for (const row of rows) b.add(row);
  return serializeTable(b.finish(META));
}

const CASES = [
  { name: "openpowerlifting", make: createOplBuilder, rows: oplRows(7) },
  { name: "kaggle-crossfit-athletes", make: createKaggleBuilder, rows: kaggleRows(11) },
  { name: "vickers-vertosick-2016", make: createVickersBuilder, rows: vickersRows(13) },
];

for (const c of CASES) {
  test(`determinism: ${c.name} gives byte-identical output twice and on shuffled input`, () => {
    const a = build(c.make, c.rows);
    assert.equal(build(c.make, c.rows), a);
    assert.equal(build(c.make, shuffle(c.rows, 99)), a);
    TableSchema.parse(JSON.parse(a));
  });

  test(`leak: ${c.name} never writes names, ids, teams, affiliates, meets or places`, () => {
    const out = build(c.make, c.rows);
    for (const s of PLANTED) assert.ok(!out.includes(s), `"${s}" leaked`);
    for (const s of ["Lifter ", "Athlete ", "USAPL", "I eat", "I workout"]) assert.ok(!out.includes(s), `"${s}" leaked`);
    const t = TableSchema.parse(JSON.parse(out));
    for (const r of t.rows) assert.equal(r.source_id, c.name);
    assert.deepEqual(tableProblems(`public/data/reference/${c.name}/${t.table_id}-${t.version}.json`, out, new Set([c.name])), []);
  });
}

test("OPL: equipped, single-lift, DQ and failed lifts are filtered and counted", () => {
  const b = createOplBuilder();
  for (const row of oplRows(7)) b.add(row);
  const t = b.finish(META);
  const rule = (name: string) => t.cleaning.find((c) => c.rule === name)?.dropped ?? 0;
  assert.ok(rule("row.equipment_not_raw") > 0);
  assert.ok(rule("row.event_not_sbd") > 0);
  assert.ok(rule("row.place_dq_dd_ns") > 0);
  assert.ok((t.cleaning.find((c) => c.rule === "blank.no_successful_best3" && c.metric === "bench-press")?.dropped ?? 0) > 0);
});

test("Kaggle: sentinel values are blanks, and a value rule dropping > 5% fails the build", () => {
  const b = createKaggleBuilder();
  for (const row of kaggleRows(11)) b.add(row);
  const t = b.finish(META);
  assert.ok((t.cleaning.find((c) => c.rule === "blank.sentinel_value" && c.metric === "deadlift")?.dropped ?? 0) > 0);

  const bad = createKaggleBuilder();
  for (const row of kaggleRows(11)) bad.add({ ...row, run400: "3120" });
  assert.throws(() => bad.finish(META), BuildError);
});

function mangineHtml(helenRows: Record<string, number[]> = {}): string {
  const tr = (cells: (string | number)[]) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
  let body = tr(["", "90th", "80th", "70th", "60th", "50th", "40th", "30th", "20th", "10th"]);
  for (const [section, { slug }] of Object.entries(MANGINE.sections)) {
    body += tr([section]);
    for (const group of Object.keys(MANGINE.groups)) {
      const lower = slug !== "fight-gone-bad";
      const mean = slug === "fight-gone-bad" ? 300 : slug === "helen" ? 10 : 250;
      const values = helenRows[group] && slug === "helen" ? helenRows[group] : normalDeciles(mean, mean / 5, lower).map((v) => Math.round(v * 100) / 100);
      body += tr([group.replace("’", "&#8217;"), ...values]);
    }
  }
  return `<html><body><table>${body}</table></body></html>`;
}

test("Mangine: parses Table 2, stores times on the value scale, and the lookup reads them back", () => {
  const helenTg = normalDeciles(...MANGINE.helenFromText["Teen girls"], true).map((v) => Math.round(v * 100) / 100);
  const t = buildMangine(mangineHtml({ "Teen girls": helenTg }), META);
  assert.equal(serializeTable(buildMangine(mangineHtml({ "Teen girls": helenTg }), META)), serializeTable(t));
  assert.equal(t.rows.length, 30);
  const fran = t.rows.find((r) => r.metric === "fran" && r.sex === "male" && r.age_group === "18-34")!;
  assert.equal(fran.q[0][0], 10, "the paper's 90th (fastest) is the 10th percentile of times");
  const p = percentileOf(t, { metric: "fran", sex: "male", ageGroup: "18-34" }, 250);
  assert.equal(p.status === "ok" && p.percentile, 50);
  const helen = t.rows.find((r) => r.metric === "helen" && r.sex === "male" && r.age_group === "18-34")!;
  assert.equal(helen.q.find((x) => x[0] === 50)![1], 570.6, "Helen comes from the text's mean (9.51 min), not the printed row");
});

test("Mangine: the build refuses if the Teen girls Helen check doesn't reproduce", () => {
  assert.throws(() => buildMangine(mangineHtml({ "Teen girls": [1, 2, 3, 4, 5, 6, 7, 8, 9] }), META), BuildError);
});
