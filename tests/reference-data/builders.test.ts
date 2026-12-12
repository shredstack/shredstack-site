/**
 * Determinism and leak tests on synthetic raw rows (spec §7): every builder, run twice and on shuffled
 * input, gives byte-identical output; planted names, ids, teams and meet names never reach the table.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createOplBuilder } from "@/lib/reference-data/build/openpowerlifting";
import { createKaggleBuilder } from "@/lib/reference-data/build/kaggle-crossfit-athletes";
import { createVickersBuilder } from "@/lib/reference-data/build/vickers-vertosick-2016";
import { createKjaerBuilder } from "@/lib/reference-data/build/kjaer-2016";
import { buildNhanesGrip, weightedQuantile } from "@/lib/reference-data/build/nhanes-2011-2014";
import { buildMangine, normalDeciles } from "@/lib/reference-data/build/mangine-2018";
import { buildMandsager, parseMandsagerTable2 } from "@/lib/reference-data/build/mandsager-2018";
import { buildOstchega, parseOstchegaTables } from "@/lib/reference-data/build/ostchega-2011";
import { BuildError } from "@/lib/reference-data/build/common";
import { serializeTable, TableSchema } from "@/lib/reference-data/format";
import { tableProblems } from "@/lib/reference-data/files";
import { percentileOf } from "@/lib/reference-data/lookup";
import { KJAER, MANDSAGER, MANGINE, NHANES_GRIP, OSTCHEGA } from "@/lib/reference-data/config";
import { readFileSync } from "node:fs";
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

/** Kjær 2016's data sheet, synthetic: the sheet's headings, planted ids, a few blanks and a duplicate-free id column. */
function kjaerRows(seed: number): Rec[] {
  const r = rng(seed);
  return Array.from({ length: 420 }, (_, i) => ({
    [KJAER.columns.id]: i < PLANTED.length ? PLANTED[i] : `athlete-${100000 + i}`,
    [KJAER.columns.sex]: String(i % 2),
    [KJAER.columns.age]: (20 + r() * 44.9).toFixed(2),
    "MPU (no)": i % 9 === 0 ? "" : String(Math.floor(r() * 30)),
    "SR (cm)": i % 23 === 0 ? "" : (r() * 50).toFixed(1),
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
  { name: "kjaer-2016", make: createKjaerBuilder, rows: kjaerRows(17) },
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

// ── Mandsager 2018 Table 2 (Phase 5, D-173): a saved excerpt of the article's HTML ───────────────

const MANDSAGER_HTML = readFileSync("tests/fixtures/reference-data/mandsager-2018-table2.html", "utf8");

test("Mandsager: parses Table 2 from the saved page: 16 rows, each group's lower bound at its percentile", () => {
  const t = buildMandsager(MANDSAGER_HTML, META);
  assert.equal(serializeTable(buildMandsager(MANDSAGER_HTML, META)), serializeTable(t), "deterministic");
  TableSchema.parse(JSON.parse(serializeTable(t)));
  assert.deepEqual(tableProblems(`public/data/reference/mandsager-2018/${t.table_id}-${t.version}.json`, serializeTable(t), new Set(["mandsager-2018"])), []);
  assert.equal(t.rows.length, 16);
  assert.equal(t.kind, "published_percentiles");
  assert.equal(t.interp, "z_linear");
  assert.equal(t.metrics[MANDSAGER.metric].unit, "mets");
  const row = (sex: "female" | "male", age: string) => t.rows.find((r) => r.sex === sex && r.age_group === age)!.q;
  // Printed in Table 2: women 30–39 "<7.7 | 7.7-9.3 | 9.4-10.8 | 10.9-13.6 | ≥13.7"; men 80+ "<5.1 | 5.1-6.2 | 6.3-7.2 | 7.3-9.9 | ≥10.0".
  assert.deepEqual(row("female", "30-39"), [[25, 7.7], [50, 9.4], [75, 10.9], [97.7, 13.7]]);
  assert.deepEqual(row("male", "80+"), [[25, 5.1], [50, 6.3], [75, 7.3], [97.7, 10]]);
  assert.deepEqual(row("female", "18-19"), [[25, 10], [50, 11.1], [75, 13], [97.7, 15]], "'10-11.0' parses as 10");
  for (const r of t.rows) assert.equal(r.n, MANDSAGER.wholeStudyN, "no n per cell: the whole study (D-175)");
  const p = percentileOf(t, { metric: MANDSAGER.metric, sex: "female", ageGroup: "35-39" }, 9.4);
  assert.equal(p.status === "ok" && p.percentile, 50, "an age group inside a decade finds it");
});

test("Mandsager: the build refuses a table that doesn't add up, or no Table 2 at all", () => {
  assert.throws(() => parseMandsagerTable2(MANDSAGER_HTML.replace("Classification of Cardiorespiratory Fitness by Age and Sex", "Something else")), BuildError);
  // Low's "<7.7" must equal below average's start.
  assert.throws(() => parseMandsagerTable2(MANDSAGER_HTML.replace("&lt;7.7", "&lt;7.6")), BuildError);
  // A range that overlaps the next group.
  assert.throws(() => parseMandsagerTable2(MANDSAGER_HTML.replace("9.4-10.8", "9.4-11.8")), BuildError);
  // A missing row.
  assert.throws(() => parseMandsagerTable2(MANDSAGER_HTML.replace(/>\s*70-79\s*</, ">70-89<")), BuildError);
});

// ── Ostchega 2011 Tables 2 and 3 (Phase 5 PR B): a committed excerpt of the report's pdftotext output ──────

const OSTCHEGA_TEXT = readFileSync("tests/fixtures/reference-data/ostchega-2011-tables-2-3.txt", "utf8");

test("Ostchega: parses Tables 2 and 3 from the saved text: 10 adult rows, the printed percentiles, † skipped", () => {
  const t = buildOstchega(OSTCHEGA_TEXT, META);
  assert.equal(serializeTable(buildOstchega(OSTCHEGA_TEXT, META)), serializeTable(t), "deterministic");
  TableSchema.parse(JSON.parse(serializeTable(t)));
  assert.deepEqual(tableProblems(`public/data/reference/ostchega-2011/${t.table_id}-${t.version}.json`, serializeTable(t), new Set(["ostchega-2011"])), []);
  assert.equal(t.rows.length, 10);
  assert.equal(t.kind, "published_percentiles");
  assert.equal(t.interp, "z_linear");
  assert.equal(t.metrics[OSTCHEGA.metric].unit, "bpm");
  assert.equal(t.metrics[OSTCHEGA.metric].direction, "lower_is_better");
  const row = (sex: "female" | "male", age: string) => t.rows.find((r) => r.sex === sex && r.age_group === age)!;
  // Printed in Table 3, females 20–39: n 3,061; 52 55 57 60 66 74 82 89 95 99 104.
  assert.equal(row("female", "20-39").n, 3061);
  assert.deepEqual(row("female", "20-39").q.map((x) => x[1]), [52, 55, 57, 60, 66, 74, 82, 89, 95, 99, 104]);
  // Table 2, males 80 and over: "† 48 51 54 61 68 78 86 94 97 †" → the 1st and 99th are skipped.
  assert.deepEqual(row("male", "80+").q, [[2.5, 48], [5, 51], [10, 54], [25, 61], [50, 68], [75, 78], [90, 86], [95, 94], [97.5, 97]]);
  assert.equal(row("male", "80+").age_max, 120);
  // Children's rows aren't read.
  assert.ok(!t.rows.some((r) => r.age_min < 16));
  // Lower pulse → higher percentile: a 66 bpm woman 20–39 sits at the 25th of the value distribution, so lower than 75%.
  const p = percentileOf(t, { metric: OSTCHEGA.metric, sex: "female", ageGroup: "35-39" }, 66);
  assert.equal(p.status === "ok" && p.percentile, 75);
});

test("Ostchega: the build refuses a missing table, a missing row, a changed column or a non-number", () => {
  assert.throws(() => parseOstchegaTables(OSTCHEGA_TEXT.replace(OSTCHEGA.tables.female, "Table 3. Something else")), BuildError);
  assert.throws(() => parseOstchegaTables(OSTCHEGA_TEXT.replace("40–59 years", "40–58 years")), BuildError);
  assert.throws(() => parseOstchegaTables(OSTCHEGA_TEXT.replace(/97\.5th/g, "97th")), BuildError);
  assert.throws(() => parseOstchegaTables(OSTCHEGA_TEXT.replace("3,061", "3.061")), BuildError);
  // Descending values within a row.
  assert.throws(() => parseOstchegaTables(OSTCHEGA_TEXT.replace(/(20–39 years[^\n]*?)\b66\b/, "$1 99")), BuildError);
});

// ── Kjær 2016 (Phase 5 PR C, D-201) ────────────────────────────────────────────────────────────

test("Kjær: a duplicate id fails the build; blank trailing rows are skipped; small decades merge, others stand alone", () => {
  const rows = kjaerRows(17);
  const dup = createKjaerBuilder();
  dup.add(rows[0]);
  assert.throws(() => dup.add(rows[0]), BuildError);
  const b = createKjaerBuilder();
  for (const row of rows) b.add(row);
  b.add({ [KJAER.columns.id]: "", [KJAER.columns.sex]: "", [KJAER.columns.age]: "", "MPU (no)": "", "SR (cm)": "" });
  const t = b.finish(META);
  assert.ok(t.cleaning.some((c) => c.rule === "blank.no_id" && c.dropped === 1));
  for (const r of t.rows) assert.ok(r.n >= 30, `${r.metric} ${r.sex} ${r.age_group}`);
  // 210 people per sex over 20–64.9: every decade but 60–64 holds ≥ 30 on its own.
  const groups = t.rows.filter((r) => r.metric === "sit-and-reach" && r.sex === "female").map((r) => r.age_group);
  assert.ok(groups.includes("30-39") && groups.includes("40-49"));
});

// ── NHANES 2011–2014 grip (Phase 5 PR C, D-201) ───────────────────────────────────────────────

test("weightedQuantile: Hazen's rule with equal weights, and a heavy person pulls the percentile toward them", () => {
  const eq = [1, 2, 3, 4].map((value) => ({ value, weight: 1 }));
  assert.equal(weightedQuantile(eq, 50), 2.5);
  assert.equal(weightedQuantile(eq, 12.5), 1, "the first midpoint");
  assert.equal(weightedQuantile(eq, 5), 1, "below the first midpoint: the smallest value");
  assert.equal(weightedQuantile(eq, 99), 4);
  const heavy = [
    { value: 10, weight: 1 },
    { value: 20, weight: 3 },
  ];
  // Midpoints at 0.5 (10) and 2.5 (20) of 4: the 50th (2.0) is three quarters of the way to 20.
  assert.equal(weightedQuantile(heavy, 50), 17.5);
  assert.throws(() => weightedQuantile([], 50), BuildError);
});

/** NHANES's four files, synthetic: SEQN joins grip to demographics; weights vary; a few one-hand tests and minors. */
function nhanesFiles(seed: number, order = 0): Record<string, string> {
  const r = rng(seed);
  const files: Record<string, string> = {};
  let seqn = 90000;
  for (const c of NHANES_GRIP.cycles) {
    const grip: string[] = [];
    const demo: string[] = [];
    for (let i = 0; i < 900; i++) {
      seqn++;
      const sex = i % 2 ? "1" : "2";
      const age = 12 + Math.floor(r() * 69);
      const status = i % 31 === 0 ? "2" : "1";
      const value = status === "1" ? (sex === "1" ? 70 + r() * 50 : 45 + r() * 35).toFixed(1) : "";
      grip.push(`${seqn},${status},${value}`);
      demo.push(`${seqn},${sex},${age},${(5000 + r() * 40000).toFixed(2)}`);
    }
    const shuffled = (xs: string[]) => (order ? shuffle(xs, order) : xs);
    files[c.grip] = ["SEQN,MGDEXSTS,MGDCGSZ", ...shuffled(grip)].join("\n");
    files[c.demo] = ["SEQN,RIAGENDR,RIDAGEYR,WTMEC2YR", ...shuffled(demo)].join("\n");
  }
  return files;
}

test("NHANES: deterministic on shuffled files, adults only, both hands only, no SEQN in the table, weights halved for two cycles", () => {
  const a = serializeTable(buildNhanesGrip(nhanesFiles(5), META));
  assert.equal(serializeTable(buildNhanesGrip(nhanesFiles(5, 3), META)), a, "file order never matters");
  const t = TableSchema.parse(JSON.parse(a));
  assert.deepEqual(tableProblems(`public/data/reference/nhanes-2011-2014/${t.table_id}-${t.version}.json`, a, new Set(["nhanes-2011-2014"])), []);
  assert.ok(!/9\d{4}/.test(JSON.stringify(t.rows)), "no SEQN in the rows");
  assert.ok(t.rows.every((r) => r.age_min >= 18 && r.metric === NHANES_GRIP.metric));
  assert.ok(t.cleaning.some((c) => c.rule === "row.not_tested_on_both_hands" && c.dropped > 0));
  assert.ok(t.cleaning.some((c) => c.rule === "row.under_18" && c.dropped > 0));
  assert.match(JSON.stringify(t.filters), /WTMEC2YR \/ 2/);
});

test("NHANES: a grip SEQN missing from the demographics, or a missing column or file, fails the build", () => {
  const files = nhanesFiles(5);
  assert.throws(() => buildNhanesGrip({ ...files, [NHANES_GRIP.cycles[0].demo]: "SEQN,RIAGENDR,RIDAGEYR,WTMEC2YR\n1,1,30,100" }, META), BuildError);
  assert.throws(() => buildNhanesGrip({ ...files, [NHANES_GRIP.cycles[0].grip]: "SEQN,MGDEXSTS\n1,1" }, META), BuildError);
  const { [NHANES_GRIP.cycles[1].grip]: _gone, ...missing } = files;
  void _gone;
  assert.throws(() => buildNhanesGrip(missing, META), BuildError);
});
