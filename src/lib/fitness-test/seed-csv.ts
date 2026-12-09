/**
 * Admin seed import (spec §4.3): anonymized historical results as CSV, one row per test
 * result. Rows that share an `athlete` value become one submission (one athlete, one event).
 *
 * Columns (header row required, order doesn't matter, unknown columns are ignored):
 *   athlete        any id that groups rows (never stored)
 *   sex            female | male | f | m
 *   age            optional whole number; or
 *   age_group      u18 | 18-34 | 35-39 | 40-44 | 45-49 | 50-54 | 55-59 | 60+, or "unknown"
 *                  when the source never stated an age (counted in all-ages buckets only)
 *   bodyweight_lb  optional
 *   test           1–5
 *   variant        variant key for the test (e.g. kipping_or_butterfly, unbroken, ring_mu,
 *                  deficit_hspu, l_pullup); defaults to the RX variant when blank
 *   division       optional rx | scaled. A scaled row must name its variant, so a scaled
 *                  result can never be imported as RX by leaving variant blank
 *   load_lb        T1 bench, T2 clean & jerk, T4 deadlift
 *   reps           T1 pull-ups, T3 muscle-ups, T4 HSPU
 *   squat_lowest   T3
 *   pullups, dips  T3 pullups_plus_dips
 *   press_lb       T4 strict_press_sub
 *   breaks         T2 broken
 *   time           T5 mm:ss
 *   run_m          T5 (default 800)
 *   thruster_lb    T5
 */
import { AGE_GROUPS, UNKNOWN_AGE_GROUP } from "./config";
import { ageGroupFor, parseTestInput, parseTime, validateProfile, type AthleteProfile, type TestInput } from "./scoring";

export interface SeedAthlete {
  key: string;
  profile: AthleteProfile;
  results: TestInput[];
}

export interface SeedParse {
  athletes: SeedAthlete[];
  errors: { line: number; message: string }[];
  rows: number;
}

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

const DEFAULT_VARIANT: Record<number, string> = {
  1: "kipping_or_butterfly",
  2: "unbroken",
  3: "ring_mu",
  4: "deficit_hspu",
  5: "l_pullup",
};

export function parseSeedCsv(text: string): SeedParse {
  const table = parseCsv(text.replace(/^﻿/, ""));
  const errors: SeedParse["errors"] = [];
  if (table.length < 2) return { athletes: [], errors: [{ line: 1, message: "Need a header row and at least one data row." }], rows: 0 };
  const header = table[0].map((h) => h.trim().toLowerCase());
  for (const col of ["athlete", "sex", "test"]) {
    if (!header.includes(col)) errors.push({ line: 1, message: `Missing required column "${col}".` });
  }
  if (errors.length) return { athletes: [], errors, rows: 0 };

  const byKey = new Map<string, SeedAthlete>();
  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const get = (col: string) => (cells[header.indexOf(col)] ?? "").trim();
    const num = (col: string) => (get(col) === "" ? undefined : Number(get(col)));

    const sexRaw = get("sex").toLowerCase();
    const sex = sexRaw === "f" || sexRaw === "female" ? "female" : sexRaw === "m" || sexRaw === "male" ? "male" : undefined;
    const age = num("age");
    const ageGroupRaw = get("age_group");
    const unknownAge = ageGroupRaw.toLowerCase() === UNKNOWN_AGE_GROUP && age === undefined;
    const ageGroup = AGE_GROUPS.some((g) => g.key === ageGroupRaw)
      ? (ageGroupRaw as AthleteProfile["ageGroup"])
      : age !== undefined && Number.isFinite(age)
        ? ageGroupFor(age)
        : undefined;
    const profile: Partial<AthleteProfile> = { sex, ageGroup, ...(age !== undefined ? { age } : {}), ...(num("bodyweight_lb") !== undefined ? { bodyweightLb: num("bodyweight_lb") } : {}) };
    // An unknown age is validated as if it had a group, then stored as "unknown" (seed rows only).
    const profileErrors = validateProfile(unknownAge ? { ...profile, ageGroup: AGE_GROUPS[1].key } : profile);
    if (profileErrors.length) {
      errors.push({ line, message: profileErrors.join(" ") });
      return;
    }
    if (unknownAge) profile.ageGroup = UNKNOWN_AGE_GROUP as AthleteProfile["ageGroup"];

    const division = get("division").toLowerCase();
    if (division === "scaled" && get("variant") === "") {
      errors.push({ line, message: "A scaled row needs its variant (e.g. banded, jumping, ring_row); leaving it blank would import it as RX." });
      return;
    }

    const test = Number(get("test"));
    const variant = get("variant") || DEFAULT_VARIANT[test];
    const time = get("time");
    const raw: Record<string, unknown> = { test, variant };
    switch (test) {
      case 1:
        Object.assign(raw, { benchLb: num("load_lb"), pullups: num("reps") });
        break;
      case 2:
        Object.assign(raw, { loadLb: num("load_lb"), breaks: num("breaks") });
        break;
      case 3:
        Object.assign(raw, { squatLowest: num("squat_lowest"), reps: num("reps"), pullups: num("pullups"), dips: num("dips") });
        break;
      case 4:
        Object.assign(raw, { deadliftLb: num("load_lb"), reps: num("reps"), pressLb: num("press_lb") });
        break;
      case 5:
        Object.assign(raw, { timeSeconds: time ? parseTime(time) : undefined, runMeters: num("run_m") ?? 800, thrusterLb: num("thruster_lb") });
        break;
    }
    const parsed = parseTestInput(raw);
    if (!parsed.input) {
      errors.push({ line, message: parsed.errors.join(" ") });
      return;
    }

    const key = get("athlete");
    if (!key) {
      errors.push({ line, message: "athlete is empty." });
      return;
    }
    const existing = byKey.get(key);
    if (existing) {
      if (existing.profile.sex !== profile.sex || existing.profile.ageGroup !== profile.ageGroup) {
        errors.push({ line, message: `athlete "${key}" has a different sex or age group on another row.` });
        return;
      }
      if (existing.results.some((r) => r.test === parsed.input!.test)) {
        errors.push({ line, message: `athlete "${key}" already has a test ${test} row.` });
        return;
      }
      existing.results.push(parsed.input);
    } else {
      byKey.set(key, { key, profile: profile as AthleteProfile, results: [parsed.input] });
    }
  });

  return { athletes: [...byKey.values()], errors, rows: table.length - 1 };
}
