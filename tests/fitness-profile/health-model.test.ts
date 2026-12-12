/**
 * Health and habits (Phase 5 PR B), on the device: the `ft.health.v1` schema, each comparison, the heart-health
 * summary, the consent model, and that none of it changes a fitness number. Synthetic answers only.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CONSENT_VERSION, NO_DECISION, decide } from "@/lib/fitness-profile/athlete";
import * as T from "@/lib/fitness-profile/health/copy";
import {
  EMPTY_ANSWERS,
  HEALTH_CONSENT_VERSION,
  HEALTH_KEY,
  HealthAnswersSchema,
  HealthStoreSchema,
  NO_HEALTH_DECISION,
  answerIssues,
  canSaveHealth,
  compareActivity,
  compareBp,
  compareHealth,
  compareLabs,
  compareRhr,
  compareSleep,
  compareWhtr,
  decideHealth,
  emptyHealthStore,
  glucosePoints,
  hasAnswers,
  healthAllowed,
  healthCardAvailable,
  healthCardNeeded,
  healthSavingEnabled,
  heartSummary,
  parseHealthStore,
  rhrRow,
  setModelOptIn,
} from "@/lib/fitness-profile/health";
import { HEALTH_SAVING_ENV, LE8 } from "@/lib/fitness-profile/health/config";
import { NOT_FOR_FITNESS_TABLES } from "@/lib/reference-data/config";
import { scoreProfile } from "@/lib/fitness-profile/population";
import * as PC from "@/lib/fitness-profile/population/config";
import { MODEL_VERSION } from "@/lib/fitness-profile/score/config";
import { tablesNeeded } from "@/lib/reference-data/client";
import { fitnessTableVersions } from "@/lib/reference-data/attribution";
import { committed } from "../reference-data/helpers";
import { ALL_UNKNOWN, FULL, answers } from "./health-helpers";
import { POPULATION_ATHLETES, POPULATION_FIXTURES, plain, populationPath, readFixtureProfile } from "./golden";
import { allTables, lib } from "./population-helpers";

const RHR = committed("public/data/reference/ostchega-2011/nhanes-rhr-2026.12.json");
const ADULT = { sex: "female" as const, age_group: "35-39", age: null };

// ── The answer store ─────────────────────────────────────────────────────────────────────────────

test("ft.health.v1: its own key; empty, full and all-'I don't know' answers parse; nothing is required", () => {
  assert.equal(HEALTH_KEY, "ft.health.v1");
  for (const a of [EMPTY_ANSWERS, FULL, ALL_UNKNOWN]) HealthAnswersSchema.parse(a);
  const s = emptyHealthStore("2026-12-11T00:00:00.000Z");
  assert.deepEqual(HealthStoreSchema.parse(s), s);
  assert.equal(s.opened, false);
  assert.deepEqual(s.consent, NO_HEALTH_DECISION, "nothing pre-ticked");
  assert.equal(hasAnswers(EMPTY_ANSWERS), false);
  assert.equal(hasAnswers(ALL_UNKNOWN), true, "'I don't know' is an answer");
});

test("ft.health.v1 is strict: unknown keys, free text, out-of-range and non-step values are refused; unreadable stores start again", () => {
  assert.equal(HealthAnswersSchema.safeParse({ ...FULL, notes: "anything" }).success, false);
  assert.equal(HealthAnswersSchema.safeParse({ ...FULL, nicotine: "sometimes" }).success, false);
  assert.equal(HealthAnswersSchema.safeParse({ ...FULL, resting_hr: 12 }).success, false);
  assert.equal(HealthAnswersSchema.safeParse({ ...FULL, resting_hr: 60.5 }).success, false);
  assert.equal(HealthAnswersSchema.safeParse({ ...FULL, sleep_hours: 7.25 }).success, false);
  assert.equal(HealthAnswersSchema.safeParse({ ...FULL, nutrition: { ...FULL.nutrition, fruit: "lots" } }).success, false);
  assert.equal(HealthAnswersSchema.safeParse({ ...FULL, waist: { value: 30, unit: "ft" } }).success, false);
  assert.equal(parseHealthStore({ version: 2 }), null);
  assert.equal(parseHealthStore("nonsense"), null);
});

test("cross-field checks: diastolic below systolic, HDL below total, plausible waist and height in either unit", () => {
  assert.deepEqual(answerIssues(FULL), []);
  assert.equal(answerIssues(answers({ bp: { systolic: 90, diastolic: 95 } })).length, 1);
  assert.equal(answerIssues(answers({ labs: "yes", total_cholesterol: 150, hdl: 160 })).length, 1);
  assert.equal(answerIssues(answers({ waist: { value: 10, unit: "in" } })).length, 1, "25 cm is below the bound");
  assert.equal(answerIssues(answers({ height: { value: 170, unit: "cm" } })).length, 0);
  assert.equal(answerIssues(answers({ height: { value: 170, unit: "in" } })).length, 1, "432 cm is above the bound");
});

// ── Comparisons ──────────────────────────────────────────────────────────────────────────────────

test("adults only (D-182): under 18 by age or by the u18 group gets no section; unknown age still does", () => {
  assert.equal(healthAllowed({ sex: "female", age_group: "u18", age: null }), false);
  assert.equal(healthAllowed({ sex: "female", age_group: "u18", age: 17 }), false);
  assert.equal(healthAllowed({ sex: "female", age_group: "18-34", age: 18 }), true);
  assert.equal(healthAllowed({ sex: null, age_group: null, age: null }), true);
});

test("resting heart rate: the report's row by exact age, else by group (HEALTH_RHR_AGE_ROW, with spans-rows notes)", () => {
  assert.deepEqual(rhrRow({ sex: "male", age_group: "18-34", age: 19 }), { row: "16-19", spansRows: false });
  assert.deepEqual(rhrRow({ sex: "male", age_group: "18-34", age: 25 }), { row: "20-39", spansRows: false });
  assert.deepEqual(rhrRow({ sex: "male", age_group: "18-34", age: null }), { row: "20-39", spansRows: true });
  assert.deepEqual(rhrRow({ sex: "male", age_group: "45-49", age: null }), { row: "40-59", spansRows: false });
  assert.deepEqual(rhrRow({ sex: "male", age_group: "60+", age: null }), { row: "60-79", spansRows: true });
  assert.deepEqual(rhrRow({ sex: "male", age_group: "60+", age: 84 }), { row: "80+", spansRows: false });
  assert.equal(rhrRow({ sex: "male", age_group: "u18", age: null }), null);
});

test("resting heart rate: placed on Ostchega's printed percentiles, as the share with a higher pulse; clamped, never extrapolated", () => {
  // Table 3, females 20–39: 25th = 66, 50th = 74.
  const at = (bpm: number, about = ADULT) => compareRhr(answers({ resting_hr: bpm }), about, RHR);
  const median = at(74);
  assert.ok(median.status === "ok" && median.lowerThan === 50 && median.row === "20-39" && median.sex === "female");
  const q1 = at(66);
  assert.ok(q1.status === "ok" && q1.lowerThan === 75);
  const low = at(40);
  assert.ok(low.status === "ok" && low.clamped === "lowest" && low.lowerThan === 99);
  const high = at(130);
  assert.ok(high.status === "ok" && high.clamped === "highest" && high.lowerThan === 1);
  // 80 and over prints only the 2.5th–97.5th for men: a clamped line never claims more than the table prints.
  const old80 = (bpm: number) => compareRhr(answers({ resting_hr: bpm }), { ...ADULT, sex: "male", age: 84, age_group: "60+" }, RHR);
  const low80 = old80(40);
  assert.ok(low80.status === "ok" && low80.row === "80+" && low80.clamped === "lowest" && low80.lowerThan === 97);
  assert.equal(T.rhrLine(40, 97, "lowest", "male", "80+"), "40 beats per minute: lower than at least 97% of US men aged 80 and over.");
  const high80 = old80(110);
  assert.ok(high80.status === "ok" && high80.clamped === "highest" && high80.lowerThan === 3);
  assert.match(T.rhrLine(110, 3, "highest", "male", "80+"), /higher than at least 97% of US men aged 80 and over/);
  // A watch reading uses the same table; the copy adds the note (D-186).
  const watch = compareRhr(answers({ resting_hr: 74, resting_hr_source: "watch" }), ADULT, RHR);
  assert.ok(watch.status === "ok" && watch.lowerThan === 50 && watch.source === "watch");
  assert.equal(compareRhr(answers({ resting_hr: 60 }), { ...ADULT, sex: null }, RHR).status, "needs_sex");
  assert.equal(compareRhr(answers({ resting_hr: 60 }), { sex: "male", age_group: null, age: null }, RHR).status, "needs_age");
  assert.equal(compareRhr(answers({ resting_hr: 60 }), ADULT, "loading").status, "loading");
  assert.equal(compareRhr(answers({ resting_hr: 60 }), ADULT, null).status, "unavailable");
  assert.equal(compareRhr(answers({ resting_hr: "unknown" }), ADULT, RHR).status, "none");
});

test("blood pressure: the 2025 AHA/ACC category from the higher number; severe only above 180 and/or 120; age and medicine noted", () => {
  const cat = (s: number, d: number) => {
    const r = compareBp(answers({ bp: { systolic: s, diastolic: d } }));
    return r.status === "ok" ? r.category : null;
  };
  assert.equal(cat(119, 79), "normal");
  assert.equal(cat(120, 79), "elevated");
  assert.equal(cat(129, 79), "elevated");
  assert.equal(cat(118, 80), "stage_1");
  assert.equal(cat(130, 70), "stage_1");
  assert.equal(cat(139, 89), "stage_1");
  assert.equal(cat(140, 70), "stage_2");
  assert.equal(cat(115, 90), "stage_2");
  const sev = (s: number, d: number) => {
    const r = compareBp(answers({ bp: { systolic: s, diastolic: d } }));
    return r.status === "ok" && r.severe;
  };
  assert.equal(sev(180, 120), false, "'higher than 180 and/or higher than 120'");
  assert.equal(sev(181, 100), true);
  assert.equal(sev(150, 121), true);
  const r = compareBp(answers({ bp: { systolic: 125, diastolic: 75 }, bp_when: "over_2y", bp_meds: "yes" }));
  assert.ok(r.status === "ok" && r.old && r.onMedication === true);
  assert.equal(compareBp(answers({ bp: "unknown" })).status, "none");
});

test("waist-to-height: NICE NG246 bands from the ratio rounded to 2 decimals; cm and inches mix; either missing asks for it", () => {
  const band = (w: number, h: number, wu: "cm" | "in" = "cm", hu: "cm" | "in" = "cm") => {
    const r = compareWhtr(answers({ waist: { value: w, unit: wu }, height: { value: h, unit: hu } }));
    return r.status === "ok" ? [r.ratio, r.band] : r.status;
  };
  assert.deepEqual(band(66, 170), [0.39, "under_bands"]);
  assert.deepEqual(band(68, 170), [0.4, "healthy"]);
  assert.deepEqual(band(84, 170), [0.49, "healthy"]);
  assert.deepEqual(band(85, 170), [0.5, "increased"]);
  assert.deepEqual(band(102, 170), [0.6, "high"]);
  assert.deepEqual(band(30, 66, "in", "in"), [0.45, "healthy"]);
  assert.deepEqual(band(76.2, 66, "cm", "in"), [0.45, "healthy"], "units mix: 76.2 cm ÷ 167.64 cm");
  assert.equal(compareWhtr(answers({ waist: { value: 80, unit: "cm" } })).status, "needs_height");
  assert.equal(compareWhtr(answers({ height: { value: 170, unit: "cm" } })).status, "needs_waist");
  assert.equal(compareWhtr(answers({ waist: "unknown", height: "unknown" })).status, "none");
});

test("sleep: 7 hours or more meets the AASM/SRS recommendation", () => {
  const meets = (h: number) => {
    const r = compareSleep(answers({ sleep_hours: h }));
    return r.status === "ok" && r.meets;
  };
  assert.equal(meets(6.5), false);
  assert.equal(meets(7), true);
  assert.equal(meets(9.5), true);
});

test("activity: days × minutes, vigorous counts double; 150 minutes and 2 strength days; partial answers ask for the rest", () => {
  const r = compareActivity(answers({ exercise_days: 3, exercise_minutes: 30, exercise_intensity: "easy", strength_days: 2 }));
  assert.ok(r.status === "ok" && r.weeklyMinutes === 90 && r.aerobicMet === false && r.strengthMet === true && r.bothMet === false);
  const hard = compareActivity(answers({ exercise_days: 3, exercise_minutes: 30, exercise_intensity: "hard", strength_days: 1 }));
  assert.ok(hard.status === "ok" && hard.weeklyMinutes === 180 && hard.aerobicMet === true && hard.strengthMet === false);
  const partial = compareActivity(answers({ exercise_days: 4 }));
  assert.ok(partial.status === "ok" && partial.weeklyMinutes === null && partial.bothMet === null);
  const none = compareActivity(answers({ exercise_days: 0, strength_days: 0 }));
  assert.ok(none.status === "ok" && none.weeklyMinutes === 0 && none.aerobicMet === false);
  assert.equal(compareActivity(ALL_UNKNOWN).status, "none");
});

test("labs: only after 'I have recent results'; non-HDL is total minus HDL; glucose in LE8's words, the cautious reading when both are given", () => {
  assert.equal(compareLabs(answers({ labs: "no", total_cholesterol: 200, hdl: 50 })).status, "none");
  const g = (o: Parameters<typeof answers>[0]) => {
    const r = compareLabs(answers({ labs: "yes", diabetes: "no", ...o }));
    return r.status === "ok" ? r.glucose : null;
  };
  assert.equal(g({ fasting_glucose: 99 }), "normal");
  assert.equal(g({ fasting_glucose: 100 }), "prediabetes");
  assert.equal(g({ fasting_glucose: 126 }), "above_prediabetes");
  assert.equal(g({ a1c: 5.7 }), "prediabetes");
  assert.equal(g({ a1c: 6.5 }), "above_prediabetes");
  assert.equal(g({ fasting_glucose: 90, a1c: 5.9 }), "prediabetes");
  assert.equal(g({ diabetes: "yes", a1c: 6.8 }), "diabetes");
  const lip = compareLabs(answers({ labs: "yes", total_cholesterol: 190, hdl: 60 }));
  assert.ok(lip.status === "ok" && lip.nonHdl === 130);
});

// ── Heart-health summary ─────────────────────────────────────────────────────────────────────────

test("summary: LE8 Table 1 points per measure (spot checks against the paper's bands)", () => {
  const pts = (o: Parameters<typeof answers>[0], m: string) => heartSummary(answers(o)).measures.find((x) => x.measure === m)!.points;
  // Physical activity: ≥150 → 100 … 1–29 → 20, 0 → 0 (minutes, vigorous × 2).
  assert.equal(pts({ exercise_days: 5, exercise_minutes: 30, exercise_intensity: "easy" }, "activity"), 100);
  assert.equal(pts({ exercise_days: 4, exercise_minutes: 30, exercise_intensity: "easy" }, "activity"), 90);
  assert.equal(pts({ exercise_days: 3, exercise_minutes: 30, exercise_intensity: "easy" }, "activity"), 80);
  assert.equal(pts({ exercise_days: 1, exercise_minutes: 30, exercise_intensity: "hard" }, "activity"), 60);
  assert.equal(pts({ exercise_days: 1, exercise_minutes: 20, exercise_intensity: "easy" }, "activity"), 20);
  assert.equal(pts({ exercise_days: 0 }, "activity"), 0);
  // Nicotine, with the indoor-smoker −20 (unless 0).
  assert.equal(pts({ nicotine: "never" }, "nicotine"), 100);
  assert.equal(pts({ nicotine: "never", smoker_at_home: "yes" }, "nicotine"), 80);
  assert.equal(pts({ nicotine: "quit_1_to_5y" }, "nicotine"), 50);
  assert.equal(pts({ nicotine: "vape" }, "nicotine"), 25);
  assert.equal(pts({ nicotine: "smoke", smoker_at_home: "yes" }, "nicotine"), 0);
  // Sleep's inverse U.
  assert.equal(pts({ sleep_hours: 8 }, "sleep"), 100);
  assert.equal(pts({ sleep_hours: 9.5 }, "sleep"), 90);
  assert.equal(pts({ sleep_hours: 6.5 }, "sleep"), 70);
  assert.equal(pts({ sleep_hours: 5 }, "sleep"), 40);
  assert.equal(pts({ sleep_hours: 11 }, "sleep"), 40);
  assert.equal(pts({ sleep_hours: 4.5 }, "sleep"), 20);
  assert.equal(pts({ sleep_hours: 3 }, "sleep"), 0);
  // Non-HDL, with the treated −20.
  assert.equal(pts({ labs: "yes", total_cholesterol: 179, hdl: 50 }, "lipids"), 100);
  assert.equal(pts({ labs: "yes", total_cholesterol: 180, hdl: 50 }, "lipids"), 60);
  assert.equal(pts({ labs: "yes", total_cholesterol: 180, hdl: 50, cholesterol_meds: "yes" }, "lipids"), 40);
  assert.equal(pts({ labs: "yes", total_cholesterol: 290, hdl: 50 }, "lipids"), 0);
  // Glucose.
  assert.equal(pts({ labs: "yes", diabetes: "no", fasting_glucose: 92 }, "glucose"), 100);
  assert.equal(pts({ labs: "yes", diabetes: "no", a1c: 6.0 }, "glucose"), 60);
  assert.equal(pts({ labs: "yes", diabetes: "yes", a1c: 7.4 }, "glucose"), 30);
  assert.equal(pts({ labs: "yes", diabetes: "yes", a1c: 10.2 }, "glucose"), 0);
  // Blood pressure, with the treated −20.
  assert.equal(pts({ bp: { systolic: 118, diastolic: 76 } }, "bp"), 100);
  assert.equal(pts({ bp: { systolic: 125, diastolic: 76 } }, "bp"), 75);
  assert.equal(pts({ bp: { systolic: 125, diastolic: 85 } }, "bp"), 50);
  assert.equal(pts({ bp: { systolic: 150, diastolic: 85 } }, "bp"), 25);
  assert.equal(pts({ bp: { systolic: 118, diastolic: 76 }, bp_meds: "yes" }, "bp"), 80);
  assert.equal(pts({ bp: { systolic: 165, diastolic: 85 }, bp_meds: "yes" }, "bp"), 0, "floored at 0");
  assert.equal(LE8.treatedPenalty, 20);
});

test("summary: n of 8, never more than 6 (diet and BMI never scored, D-181), and never compared with the US mean", () => {
  const full = heartSummary(FULL);
  assert.equal(full.of, 8);
  assert.equal(full.counted, 6);
  assert.deepEqual(
    full.measures.filter((m) => m.points === null).map((m) => [m.measure, m.reason]),
    [
      ["diet", "not_scored"],
      ["bmi", "not_scored"],
    ]
  );
  assert.equal(full.average, Math.round(full.measures.reduce((s, m) => s + (m.points ?? 0), 0) / 6));
  assert.deepEqual(Object.keys(full).sort(), ["average", "counted", "measures", "of"], "no US-mean field to show");
  const none = heartSummary(ALL_UNKNOWN);
  assert.equal(none.counted, 0);
  assert.equal(none.average, null);
  // Unscorable glucose: no diagnosis but 126+, or a diagnosis without an HbA1c.
  assert.equal(glucosePoints(answers({ labs: "yes", diabetes: "no", fasting_glucose: 130 })), "not_scorable");
  assert.equal(glucosePoints(answers({ labs: "yes", diabetes: "yes", fasting_glucose: 130 })), "not_scorable");
  assert.equal(heartSummary(answers({ labs: "yes", diabetes: "no", fasting_glucose: 130 })).measures.find((m) => m.measure === "glucose")!.reason, "not_scorable");
});

// ── Consent ──────────────────────────────────────────────────────────────────────────────────────

test("health consent: separate version, CONSENT_VERSION unchanged; needs the switch, a current main yes and an adult; nothing pre-ticked", () => {
  assert.equal(CONSENT_VERSION, "2026-12-10.q.draft", "the main card's version doesn't change in PR B");
  assert.notEqual(HEALTH_CONSENT_VERSION, CONSENT_VERSION);
  assert.match(HEALTH_CONSENT_VERSION, /draft/);
  const main = decide("yes", "2026-12-11T00:00:00Z");
  const about = { age: 30, age_group: "18-34", is_13_or_older: null };
  const yes = decideHealth(NO_HEALTH_DECISION, "yes", "t");
  assert.equal(yes.model_opt_in, false, "the opt-in is its own, unticked choice");
  assert.equal(healthCardNeeded(NO_HEALTH_DECISION), true);
  assert.equal(healthCardNeeded(yes), false);
  assert.equal(healthCardNeeded({ ...yes, version: "older" }), true);
  assert.equal(healthCardNeeded(decideHealth(NO_HEALTH_DECISION, "no", "t")), false, "an earlier no stays no");
  assert.equal(canSaveHealth(true, main, about, yes), true);
  assert.equal(canSaveHealth(false, main, about, yes), false, "switch off");
  assert.equal(canSaveHealth(true, NO_DECISION, about, yes), false, "main card not answered");
  assert.equal(canSaveHealth(true, { ...main, version: "older" }, about, yes), false, "main card outdated");
  assert.equal(canSaveHealth(true, main, { age: 17, age_group: "u18", is_13_or_older: true }, yes), false, "under 18");
  assert.equal(canSaveHealth(true, main, about, NO_HEALTH_DECISION), false);
  assert.equal(healthCardAvailable(false, main, about), false);
  const opted = setModelOptIn(yes, true);
  assert.equal(opted.model_opt_in, true);
  assert.equal(decideHealth(opted, "no", "t").model_opt_in, false, "no also clears the opt-in");
  assert.equal(setModelOptIn(NO_HEALTH_DECISION, true).model_opt_in, false, "no opt-in without a saved copy");
});

test(`the switch: ${HEALTH_SAVING_ENV} is on only when exactly "on"`, () => {
  assert.equal(healthSavingEnabled({}), false);
  assert.equal(healthSavingEnabled({ [HEALTH_SAVING_ENV]: "true" }), false);
  assert.equal(healthSavingEnabled({ [HEALTH_SAVING_ENV]: "ON" }), false);
  assert.equal(healthSavingEnabled({ [HEALTH_SAVING_ENV]: "on" }), true);
});

// ── Never changes a fitness number (D-164) ─────────────────────────────────────────────────────

test("fitness numbers unchanged: the population layer never imports health code, never asks for the RHR table, and the goldens match", () => {
  for (const f of ["src/lib/fitness-profile/population/index.ts", "src/lib/fitness-profile/population/everyone.ts", "src/lib/fitness-profile/population/items.ts", "src/lib/fitness-profile/score/index.ts"])
    assert.doesNotMatch(readFileSync(f, "utf8"), /health/i, f);
  assert.ok(NOT_FOR_FITNESS_TABLES.includes("nhanes-rhr"));
  assert.ok(!("nhanes-rhr" in fitnessTableVersions()));
  assert.ok(!(Object.values(PC.TABLE) as string[]).includes("nhanes-rhr"));
  assert.ok(!tablesNeeded([...Object.keys(PC.METRIC_MAP), "peak-mets"]).includes("nhanes-rhr"));
  assert.equal(MODEL_VERSION, "2.0.0-alpha.6", "health never bumps MODEL_VERSION (D-180); alpha.6 is the ten skills (D-199)");
  // Domains, overall and "most room to grow": the goldens, scored with every table loaded (the RHR table included).
  for (const fixture of POPULATION_FIXTURES) {
    const golden = JSON.parse(readFileSync(populationPath(fixture), "utf8")) as { asOf: string; results: Record<string, unknown> };
    const profile = readFixtureProfile(fixture);
    for (const [key, athlete] of Object.entries(POPULATION_ATHLETES))
      assert.deepEqual(plain(scoreProfile(profile, {}, athlete, lib, golden.asOf, allTables()).population), golden.results[key], `${fixture} / ${key}`);
  }
});

test("compareHealth on the full synthetic answers gives every comparison", () => {
  const c = compareHealth(FULL, ADULT, RHR);
  assert.deepEqual(
    Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.status])),
    { rhr: "ok", bp: "ok", whtr: "ok", sleep: "ok", activity: "ok", nicotine: "ok", labs: "ok" }
  );
});
