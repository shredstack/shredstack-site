/**
 * Turn a real fitness-profile export into a committable test fixture (phase-3-import-spec.md §11).
 *
 *   npx tsx scripts/anonymize-fitness-profile.ts test_data/fitness-profile/real-export.json \
 *       tests/fixtures/fitness-profile/anonymized-export.json [--shift-days -41] [--load-factor 0.9] [--seed <text>]
 *
 * What changes (the structure the scorer reads is preserved, so results stay comparable):
 * - Comments, workout excerpts, evidence, gym-modification notes and unrecognized warnings → synthetic text
 *   that keeps the signals (the pr/struggle/pain flags are separate fields and stay as they are; an Open
 *   comment that supplied the total reps says only "<n> reps").
 * - Every date and timestamp → shifted by one fixed offset (so recency and windows keep their shape).
 * - Workout ids and exposure ids → re-hashed with a fresh salt (consistently, so references still match).
 * - Every load (lifts, used, prescribed and common RX) → multiplied by one factor, so ratios (% of common
 *   RX, % of max) are unchanged but no real load remains; bodyweight → scaled, then rounded to 10 lb / 5 kg.
 *   Exception: a result with common_rx null is compared with the library's (unscaled) default, so its
 *   lens-B ratio moves by the load factor.
 * What doesn't: benchmark/Open scores and times, movement names in other_movements, variant notes. Read the
 * diff before committing (Sarah reviews every anonymized fixture). The input file stays in test_data/.
 */
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import type { FitnessProfile } from "@/lib/contracts/fitness-profile.schema";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { parseProfileFile } from "@/lib/fitness-profile/pipeline";
import { validateLayer1 } from "@/lib/fitness-profile/validate";

export interface AnonymizeOptions {
  shiftDays: number;
  loadFactor: number;
  salt: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
/** MCP warning templates that carry no personal text (fitness_profile.py build()). */
const SAFE_WARNINGS = [
  /^\d+ more movement results need your input/,
  /^Sex isn't set/,
  /^Bodyweight isn't set/,
  /^No scores are cached yet/,
  /^Open \d{2}\.\d: total reps unknown/,
];

const shift = (iso: string, days: number) => {
  const d = new Date(Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : iso) + days * 86_400_000);
  return iso.length === 10 ? d.toISOString().slice(0, 10) : d.toISOString().replace(/\.\d{3}Z$/, "Z");
};

/** Shift every ISO date / timestamp string anywhere in the value. */
function shiftDates<T>(value: T, days: number): T {
  if (typeof value === "string") return (DATE.test(value) || DATETIME.test(value) ? shift(value, days) : value) as T;
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, days)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftDates(v, days)])) as T;
  return value;
}

const scaleLoad = (x: number, f: number) => Math.round(x * f * 2) / 2;

export function anonymize(input: FitnessProfile, o: AnonymizeOptions): FitnessProfile {
  const lib = bundledLibrary();
  const rehash = (raw: string, width: number) => createHash("sha256").update(`${o.salt}${raw}`).digest("hex").slice(0, width);
  const workoutId = (id: string) => rehash(id, id.length);
  const exposureId = (id: string) => (id.startsWith("ex_") ? `ex_${rehash(id, 12)}` : rehash(id, Math.max(12, id.length)));
  const stepName = (slug: string, id: string | null) => (id ? lib.ladders.get(slug)?.find((s) => s.id === id)?.name ?? id : null);

  const p: FitnessProfile = structuredClone(input);
  if (p.athlete.bodyweight) {
    const width = p.athlete.units === "kg" ? 5 : 10;
    p.athlete.bodyweight = Math.max(width, Math.round((p.athlete.bodyweight * o.loadFactor) / width) * width);
  }
  for (const l of p.lifts) l.load = scaleLoad(l.load, o.loadFactor);
  for (const b of p.benchmarks) if (b.comment) b.comment = "Anonymized note.";
  for (const m of p.movements) {
    const name = lib.movements.get(m.slug)?.name ?? lib.loaded.get(m.slug)?.name ?? m.slug;
    for (const e of m.exposures) {
      e.exposure_id = exposureId(e.exposure_id);
      e.workout_id = workoutId(e.workout_id);
      e.workout_excerpt = e.load?.sets ? `${e.load.sets.length} sets of ${name}` : `Workout with ${name}`;
      const source = /^(answer|capped|rx|division|score):/.test(e.evidence) ? e.evidence.split(":")[0] : "comment";
      const step = stepName(m.slug, e.performed_step);
      e.evidence =
        source === "answer" || source === "capped"
          ? e.evidence // library labels and fixed text, nothing personal
          : `${source}: anonymized note${step ? ` naming ${step}` : ""}${e.load ? ` with a load` : ""}`;
      if (e.load) {
        e.load.used = scaleLoad(e.load.used, o.loadFactor);
        if (e.load.prescribed_rx) e.load.prescribed_rx = scaleLoad(e.load.prescribed_rx, o.loadFactor);
        if (e.load.common_rx) e.load.common_rx = scaleLoad(e.load.common_rx, o.loadFactor);
      }
    }
  }
  for (const g of p.gym_modifications) {
    g.workout_id = workoutId(g.workout_id);
    g.note = "Anonymized gym modification note.";
  }
  for (const op of p.open_history) {
    if (op.comment !== null) op.comment = op.total_reps_source === "comment" && op.total_reps !== null ? `${op.total_reps} reps (anonymized note)` : "Anonymized note.";
  }
  for (const t of p.test_week) if (t.comment) t.comment = "Anonymized note.";
  p.data_quality.warnings = p.data_quality.warnings.map((w) => (SAFE_WARNINGS.some((r) => r.test(w)) ? w : "Anonymized warning."));
  return shiftDates(p, o.shiftDays);
}

/** Free text from the input that must not survive (≥ 8 characters), for the leak check. */
export function freeText(p: FitnessProfile): string[] {
  const out: string[] = [];
  const add = (s: string | null | undefined) => {
    if (s && s.trim().length >= 8) out.push(s.trim());
  };
  p.benchmarks.forEach((b) => add(b.comment));
  p.open_history.forEach((o) => add(o.comment));
  p.test_week.forEach((t) => add(t.comment));
  p.gym_modifications.forEach((g) => add(g.note));
  p.movements.forEach((m) => m.exposures.forEach((e) => (add(e.workout_excerpt), e.evidence.startsWith("comment") && add(e.evidence))));
  return out;
}

function main(argv: string[]) {
  const [inPath, outPath] = argv.filter((a) => !a.startsWith("--") && !/^-?\d/.test(a));
  const flag = (name: string) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  if (!inPath || !outPath) {
    console.error("usage: npx tsx scripts/anonymize-fitness-profile.ts <real-export.json> <out-fixture.json> [--shift-days -41] [--load-factor 0.9] [--seed <text>]");
    process.exit(2);
  }
  const parsed = parseProfileFile(readFileSync(inPath, "utf8"));
  if (!parsed.ok) {
    console.error(`input isn't a valid fitness profile (${parsed.stage}):`, parsed.issues.slice(0, 5));
    process.exit(1);
  }
  const options: AnonymizeOptions = {
    shiftDays: Number(flag("--shift-days") ?? -41),
    loadFactor: Number(flag("--load-factor") ?? 0.9),
    salt: flag("--seed") ?? randomBytes(16).toString("hex"),
  };
  const out = anonymize(parsed.profile, options);
  const check = validateLayer1(out);
  if (!check.ok) {
    console.error("anonymized output fails the schema:", check.issues.slice(0, 5));
    process.exit(1);
  }
  const text = `${JSON.stringify(out, null, 2)}\n`;
  const leaks = freeText(parsed.profile).filter((s) => text.includes(s));
  if (leaks.length) {
    console.error(`refusing to write: ${leaks.length} original text fragment(s) survived`);
    process.exit(1);
  }
  writeFileSync(outPath, text);
  const exposures = out.movements.reduce((s, m) => s + m.exposures.length, 0);
  console.log(`wrote ${outPath}: ${out.lifts.length} lifts, ${out.benchmarks.length} benchmarks, ${out.movements.length} movements (${exposures} exposures), ${out.open_history.length} Opens`);
  console.log(`dates shifted ${options.shiftDays} days; loads × ${options.loadFactor}. Unchanged: benchmark/Open scores, other_movements names, variant notes. Review the diff before committing.`);
}

if (process.argv[1]?.endsWith("anonymize-fitness-profile.ts")) main(process.argv.slice(2));
