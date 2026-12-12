/**
 * Population layer, metric extraction and source choice (Phase 2b plan, tests 1–3). Tables are the
 * committed files, read from disk. Profiles are synthetic.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import * as C from "@/lib/fitness-profile/population/config";
import type { PopulationItem } from "@/lib/fitness-profile/population";
import { allTables, bench, FEMALE_35, fixture, lift, population, profileWith } from "./population-helpers";

const item = (items: PopulationItem[], id: string) => {
  const hit = items.find((i) => i.id === id);
  assert.ok(hit, `no item ${id} in ${items.map((i) => i.id).join(", ")}`);
  return hit!;
};

// ── 1. Metric extraction ────────────────────────────────────────────────────────────────────

test("extraction: what becomes a population metric, and every reason a result doesn't", () => {
  const p = profileWith(
    [lift("back-squat", 1, 185), lift("front-squat", 1, 150), lift("power-snatch", 1, 90)],
    [
      bench("fran", "5:05"),
      bench("grace", "3:40", { division: "scaled" }),
      bench("helen", "10:30", { canonical: false }),
      bench("run-400m", "1:25", { format: "interval" }),
      bench("filthy-fifty", "DNF"),
      bench("fight-gone-bad", "12:00", { score_type: "time" }),
      bench("murph", "45:00"),
      bench("row-2000m", "8:05", { format: "single" }),
      { name: "Open 24.1", date: "2026-11-01", score: "152", score_type: "reps", division: "rx" },
    ]
  );
  const pop = population(p);
  assert.equal(item(pop.items, "lift:back-squat").status, "ok");
  assert.equal(item(pop.items, "benchmark:fran").status, "ok");
  const reasons = Object.fromEntries(pop.items.filter((i) => i.status === "not_eligible").map((i) => [i.id, i.reason]));
  assert.deepEqual(reasons, {
    "lift:front-squat": "no_reference",
    "lift:power-snatch": "no_reference", // D-044: a power snatch isn't a snatch
    "benchmark:grace": "scaled",
    "benchmark:helen": "modified",
    "benchmark:run-400m": "interval",
    "benchmark:filthy-fifty": "unreadable",
    "benchmark:fight-gone-bad": "unreadable",
    "benchmark:murph": "no_reference",
    "benchmark:row-2000m": "no_reference",
    "benchmark-name:Open 24.1": "no_slug",
  });
  for (const i of pop.items.filter((x) => x.status === "not_eligible")) {
    assert.ok(i.message && i.message.length > 0, i.id);
    assert.deepEqual(i.precision, {}, `${i.id} feeds no domain`);
  }
  assert.match(item(pop.items, "benchmark:row-2000m").message!, /rowing, ski or bike yet/);
  assert.match(item(pop.items, "lift:front-squat").message!, /No population data for this lift yet/);
});

test("extraction (D-043): a not-enough-evidence movement is history only; a tiered one is a model estimate from its band", () => {
  const pop = population(fixture("synthetic-full"));
  const du = item(pop.items, "movement:double-under");
  assert.equal(du.reason, "not_enough_evidence");
  assert.match(du.message!, /yet/);
  const pu = item(pop.items, "movement:pull-up");
  assert.equal(pu.status, "estimate");
  assert.equal(pu.badge, "estimate");
  assert.deepEqual(pu.modelEstimate, { tier: "rx_reliable", ...C.TIER_BANDS.rx_reliable });
  // D-199: the library's ten skills map one to one (cardio_endurance → cardio); nothing is folded or dropped.
  const lib = bundledLibrary().movements.get("pull-up")!.domains as Record<string, number>;
  for (const [k, w] of Object.entries(lib)) if (typeof w === "number" && w > 0) assert.equal(pu.weights[C.LIBRARY_DOMAIN_TO_RADAR[k] as C.DomainKey], w, k);
  assert.equal(Object.keys(pu.weights).length, Object.values(lib).filter((w) => typeof w === "number" && w > 0).length);
  assert.ok(Object.keys(pu.weights).every((k) => C.SKILL_DOMAINS.includes(k as C.DomainKey)), "a movement never feeds an energy system");
});

test("D-049: snatch and clean & jerk compare from made singles only", () => {
  const onlyTriple = population(profileWith([lift("snatch", 3, 95)]));
  assert.equal(item(onlyTriple.items, "lift:snatch").reason, "singles_only");
  assert.match(item(onlyTriple.items, "lift:snatch").message!, /Add a 1-rep max/);

  // A heavier e1RM from a triple (Half 1's card number) is ignored: the single is what's compared.
  const both = population(profileWith([lift("snatch", 1, 85, "2026-11-01"), lift("snatch", 3, 90, "2026-11-20"), lift("clean-and-jerk", 1, 125), lift("clean-and-jerk", 1, 130, "2026-10-01", "lift_record", false)]));
  const sn = item(both.items, "lift:snatch");
  assert.equal(sn.value, 85);
  assert.equal(sn.reps, 1);
  assert.equal(sn.variance!.e1rm, 0, "no conversion term for a single");
  assert.equal(item(both.items, "lift:clean-and-jerk").value, 125, "a missed attempt is never used");
});

test("D-049: a class strength-part set of more than one rep is a lower bound, shown as 'at least'", () => {
  const pop = population(profileWith([lift("back-squat", 5, 150, "2026-12-01", "strength_part"), lift("deadlift", 3, 215, "2026-12-01", "lift_record")]));
  const sq = item(pop.items, "lift:back-squat");
  assert.equal(sq.lowerBound, true);
  assert.match(sq.comparison!.headline, /^At least the \d+(st|nd|rd|th) percentile$/);
  assert.ok(sq.variance!.e1rm > 0, "a 5-rep e1RM carries conversion error");
  const dl = item(pop.items, "lift:deadlift");
  assert.equal(dl.lowerBound, false, "a logged rep max isn't a floor");
  assert.ok(Math.abs(dl.variance!.e1rm - ((0.012 * 2) / 0.21) ** 2) < 1e-12);
  const single = population(profileWith([lift("back-squat", 1, 150, "2026-12-01", "strength_part")]));
  assert.equal(item(single.items, "lift:back-squat").lowerBound, false, "a single from a strength part is a point");
});

test("the best eligible benchmark result is used; others stay listed with their reason", () => {
  const pop = population(profileWith([], [bench("fran", "5:05", { date: "2026-10-01" }), bench("fran", "4:40", { date: "2026-11-01" }), bench("fran", "3:59", { date: "2026-11-15", division: "scaled" })]));
  const fran = item(pop.items, "benchmark:fran");
  assert.equal(fran.value, 280);
  assert.equal(fran.valueText, "4:40");
  assert.deepEqual(fran.excludedResults, [{ date: "2026-11-15", score: "3:59", reason: "scaled" }]);
  const fgb = population(profileWith([], [bench("fight-gone-bad", "240"), bench("fight-gone-bad", "262", { date: "2026-09-01" })]));
  assert.equal(item(fgb.items, "benchmark:fight-gone-bad").value, 262, "more reps is better");
});

// ── 2. Source choice (D-047) ────────────────────────────────────────────────────────────────

test("source: CrossFit primary at 35–39, with the powerlifter table as a context line only", () => {
  const pop = population(profileWith([lift("back-squat", 1, 185)]));
  const sq = item(pop.items, "lift:back-squat");
  assert.equal(sq.comparison!.table_id, C.TABLE.crossfit);
  assert.equal(sq.comparison!.ageGroup, "35-39");
  assert.equal(sq.comparison!.level, "age_bw");
  assert.equal(sq.comparison!.bwBand, "140-149lb");
  assert.deepEqual(sq.context.map((c) => [c.table_id, c.status]), [[C.TABLE.powerlifting, "ok"]]);
  assert.match(sq.context[0].text, /^Among raw powerlifters, not CrossFitters: /);
});

test("source: the nearest age group for a 60+ woman's squat is CrossFit 55–59 (no 60+ row exists)", () => {
  const pop = population(profileWith([lift("back-squat", 1, 135)]), { sex: "female", age_group: "60+", bodyweight: null, units: "lb" });
  const c = item(pop.items, "lift:back-squat").comparison!;
  assert.equal(c.table_id, C.TABLE.crossfit);
  assert.equal(c.ageGroup, "55-59");
  assert.equal(c.level, "nearest_age");
  assert.ok(c.matchNotes.some((n) => /the oldest group in this dataset/.test(n) && /understates you/.test(n)), c.matchNotes.join(" | "));
});

test("source: all ages only when the age is unknown", () => {
  const known = population(profileWith([lift("deadlift", 1, 225)]), { sex: "male", age_group: "45-49", bodyweight: null, units: "lb" });
  assert.equal(item(known.items, "lift:deadlift").comparison!.level, "age");
  const unknown = population(profileWith([lift("deadlift", 1, 225)]), { sex: "male", age_group: null, bodyweight: null, units: "lb" });
  const c = item(unknown.items, "lift:deadlift").comparison!;
  assert.equal(c.level, "all_ages");
  assert.equal(c.ageGroup, "all");
  assert.ok(c.matchNotes.includes("Compared with men of all ages. Add your age group for a closer comparison."));
});

test("source: raw powerlifters are the primary source only for bench press", () => {
  const pop = population(profileWith([lift("bench-press", 1, 105), lift("back-squat", 1, 185), lift("deadlift", 1, 225)]));
  assert.equal(item(pop.items, "lift:bench-press").comparison!.table_id, C.TABLE.powerlifting);
  assert.deepEqual(item(pop.items, "lift:bench-press").context, []);
  for (const id of ["lift:back-squat", "lift:deadlift"]) assert.equal(item(pop.items, id).comparison!.table_id, C.TABLE.crossfit);
  for (const [slug, def] of Object.entries(C.METRIC_MAP)) if (def.primary === C.TABLE.powerlifting) assert.equal(slug, "bench-press");
});

test("source: context lines never enter a domain (their table loading or not changes no domain score)", () => {
  const p = profileWith([lift("back-squat", 1, 185), lift("deadlift", 1, 225)], [bench("run-5k", "24:40", { format: "single" })]);
  const withContext = population(p);
  const withoutContext = population(p, FEMALE_35, allTables({ failed: [C.TABLE.powerlifting, C.TABLE.runners] }));
  assert.deepEqual(withoutContext.domains, withContext.domains);
  const sq = item(withContext.items, "lift:back-squat");
  const expected = (1 * 1 * 1) / sq.variance!.total; // map × CrossFit quality × exact match / σ²
  assert.ok(Math.abs(sq.precision.strength! - expected) < 1e-12);
});

test("source: Mangine is used only when the CrossFit table didn't load, and never alongside it", () => {
  const p = profileWith([], [bench("fran", "5:05"), bench("helen", "11:20")]);
  const normal = population(p);
  assert.ok(!normal.tables.used.some((t) => t.table_id === C.TABLE.mangine));
  assert.equal(item(normal.items, "benchmark:fran").fallbackFrom, null);
  const fallback = population(p, FEMALE_35, allTables({ failed: [C.TABLE.crossfit] }));
  const fran = item(fallback.items, "benchmark:fran");
  assert.equal(fran.status, "ok");
  assert.equal(fran.comparison!.table_id, C.TABLE.mangine);
  assert.equal(fran.fallbackFrom, C.TABLE.crossfit);
  assert.equal(fran.comparison!.ageGroup, "35+", "Mangine's masters row contains 35–39");
  assert.deepEqual(fallback.tables.failed, [C.TABLE.crossfit]);
});

test("a table that didn't load is never a low score: the item is load_failed and feeds nothing", () => {
  const pop = population(profileWith([lift("back-squat", 1, 185), lift("bench-press", 1, 105)]), FEMALE_35, allTables({ failed: [C.TABLE.powerlifting] }));
  const bp = item(pop.items, "lift:bench-press");
  assert.equal(bp.status, "load_failed");
  assert.equal(bp.message, "Couldn't load the Raw powerlifters, not CrossFitters comparison.");
  assert.deepEqual(bp.precision, {});
  assert.equal(item(pop.items, "lift:back-squat").context[0].status, "load_failed");
});

test("loading: items wait, and no domain score is shown until every needed table settles", () => {
  const pop = population(profileWith([lift("back-squat", 1, 185)]), FEMALE_35, allTables({ loading: [C.TABLE.crossfit] }));
  assert.equal(pop.status, "loading");
  assert.equal(pop.domains, null);
  assert.equal(item(pop.items, "lift:back-squat").message, "Loading comparison data…");
});

test("no sex: nothing is compared, and the message says what to add", () => {
  const pop = population(profileWith([lift("back-squat", 1, 185)], [bench("fran", "5:05")]), { sex: null, age_group: "35-39", bodyweight: null, units: "lb" });
  for (const id of ["lift:back-squat", "benchmark:fran"]) {
    assert.equal(item(pop.items, id).reason, "needs_sex");
    assert.match(item(pop.items, id).message!, /^Add your sex/);
  }
  assert.equal(pop.overall?.status, "not_enough_data");
  assert.equal(pop.overall?.text, "Not enough data for an overall range yet. Add your sex in About you to compare with women or men.", "suggest sex, not results the athlete already has");
});

// ── 3. Buckets and messages ─────────────────────────────────────────────────────────────────

test("each fallback level gives the right 'compared with' wording and match multiplier", () => {
  const sq = (athlete: Parameters<typeof population>[1], load = 185) => item(population(profileWith([lift("back-squat", 1, load)]), athlete).items, "lift:back-squat");

  const exact = sq(FEMALE_35);
  assert.match(exact.comparison!.comparedWith, /^women 35–39, 140–149 lb · CrossFit Games athletes \(2015 profiles\) · n = [\d,]+$/);
  assert.deepEqual(exact.comparison!.matchNotes, []);
  assert.equal(C.MATCH_MULTIPLIER[exact.comparison!.level], 1);

  const merged = sq({ sex: "male", age_group: "60+", bodyweight: null, units: "lb" }, 225);
  assert.equal(merged.comparison!.ageGroup, "55+");
  assert.equal(merged.comparison!.level, "age");
  assert.ok(merged.comparison!.matchNotes.includes("Compared with men 55 and over: this dataset has too few men 60 and over for their own group."));
  assert.equal(C.MATCH_MULTIPLIER[merged.comparison!.level], 1);

  const nearest = sq({ sex: "female", age_group: "60+", bodyweight: 140, units: "lb" }, 135);
  assert.match(nearest.comparison!.level, /^nearest_age/);
  assert.equal(C.MATCH_MULTIPLIER[nearest.comparison!.level], 0.85);
  assert.ok(Math.abs(nearest.precision.strength! - 0.85 / nearest.variance!.total) < 1e-12);

  const allAges = sq({ sex: "female", age_group: null, bodyweight: null, units: "lb" });
  assert.equal(C.MATCH_MULTIPLIER[allAges.comparison!.level], 0.6);
  assert.match(allAges.comparison!.comparedWith, /^women of all ages · /);
  assert.ok(allAges.comparison!.matchNotes.includes("Add your bodyweight to compare with people your size."));

  const kg = sq({ sex: "female", age_group: "35-39", bodyweight: 64, units: "kg" }); // 141.1 lb
  assert.equal(kg.comparison!.bwBand, "140-149lb", "kg bodyweight is converted before banding");
});

test("clamped results are written as bounds, never extrapolated", () => {
  const strong = item(population(profileWith([lift("back-squat", 1, 600)])).items, "lift:back-squat").comparison!;
  assert.equal(strong.clamped, "above_range");
  assert.match(strong.headline, /^Top \d+%$/);
  const light = item(population(profileWith([lift("back-squat", 1, 50)])).items, "lift:back-squat").comparison!;
  assert.equal(light.clamped, "below_range");
  assert.match(light.headline, /^Ahead of fewer than \d+%$/);
});

test("a benchmark row has no bodyweight note; a 5 km gets the recreational-runner context line", () => {
  const pop = population(profileWith([], [bench("run-5k", "24:40", { format: "single" })]));
  const run = item(pop.items, "benchmark:run-5k");
  assert.equal(run.metricClass, "run");
  assert.equal(run.comparison!.bwBand, null);
  assert.deepEqual(run.comparison!.matchNotes, []);
  assert.equal(run.context[0].table_id, C.TABLE.runners);
  assert.match(run.context[0].text, /^Among recreational runners who race: /);
});
