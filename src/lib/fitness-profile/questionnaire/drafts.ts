/**
 * One screen's typed-in values ("drafts") and turning them into answers, with the same checks as manual
 * entry (manual.ts) and the server. Pure: the page passes the stores, the time and the library.
 */
import { HARD_LIMITS } from "@/lib/fitness-test/config";
import { aboutIssues } from "../athlete/about";
import type { About, SelfReport } from "../athlete/local";
import { monthIssue, monthOfMs, scoreReadable } from "../athlete/manual";
import { contractScoreType } from "../athlete/evidence";
import type { LibraryView } from "../library";
import { aboutPatch, entryId, writeBenchmark, writeGate, writeLevel, writeLift } from "./answers";
import { type FlowState, visit } from "./flow";
import type { QuestionnaireItem } from "./schema";

export interface Draft {
  persona?: NonNullable<About["persona"]>;
  sex?: "female" | "male";
  age?: string;
  age_group?: string;
  bodyweight?: string;
  units?: "lb" | "kg";
  training_days?: string;
  training_age?: NonNullable<About["training_age"]>;
  reps?: "1" | "3" | "5";
  load?: string;
  month?: string;
  max_effort?: "yes" | "no";
  division?: "rx" | "scaled";
  min?: string;
  sec?: string;
  score?: string;
  step?: string;
  rx?: "sometimes" | "most";
  picks?: string[];
}

export interface AnswerState {
  about: About;
  sr: SelfReport;
  flow: FlowState;
}

/** Runs are single efforts as written: no Rx/Scaled question. */
export const isRun = (item: QuestionnaireItem) => item.kind === "benchmark" && /^run-/.test(item.slug ?? "");

/** The benchmark's score type, as manual entry reads it ("time", "reps", …). */
export const scoreTypeOf = (lib: LibraryView, item: QuestionnaireItem) => contractScoreType(lib.benchmarks.get(item.slug ?? "")?.score_type ?? "other");

/** The draft a screen starts from: what's already stored for the item, else defaults. */
export function draftFrom(item: QuestionnaireItem, s: AnswerState, lib: LibraryView, nowMs: number): Draft {
  const month = monthOfMs(nowMs);
  const a = s.about;
  switch (item.kind) {
    case "persona":
      return { persona: a.persona ?? undefined };
    case "sex":
      return { sex: a.sex ?? undefined };
    case "age":
      return { age: a.age === null ? "" : String(a.age), age_group: a.age_group ?? "" };
    case "bodyweight":
      return { bodyweight: a.bodyweight === null ? "" : String(a.bodyweight), units: a.units };
    case "training_days":
      return { training_days: a.training_days == null ? "" : String(a.training_days) };
    case "training_age":
      return { training_age: a.training_age ?? undefined };
    case "lift": {
      const l = s.sr.lifts.find((x) => x.id === entryId(item));
      return l ? { reps: String(l.reps) as Draft["reps"], load: String(l.load), month: l.month, max_effort: l.max_effort ? "yes" : "no" } : { load: "", month };
    }
    case "benchmark": {
      const b = s.sr.benchmarks.find((x) => x.id === entryId(item));
      if (!b) return { division: isRun(item) ? "rx" : undefined, min: "", sec: "", score: "", month };
      const t = /^(\d+):(\d{2})$/.exec(b.score);
      return { division: b.division, min: t ? t[1] : "", sec: t ? t[2] : "", score: t ? "" : b.score, month: b.month };
    }
    case "ladder": {
      const v = s.sr.levels.find((x) => x.slug === item.slug);
      return v ? { step: v.step_id, rx: v.rx_frequency ?? undefined } : {};
    }
    case "gate":
      return { picks: [...(s.flow.gates[item.id] ?? [])] };
  }
}

export type Applied = { ok: true; state: AnswerState } | { ok: false; errors: string[] };

const num = (v: string | undefined) => (v && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * Check a draft and write it. Every message says what to add (product.md copy rules), and "I don't know"
 * or "Skip" are always the other way forward.
 */
export function applyDraft(item: QuestionnaireItem, d: Draft, s: AnswerState, ctx: { nowMs: number; nowIso: string; lib: LibraryView; gapMode: boolean }): Applied {
  const errors: string[] = [];
  const answered = (state: Omit<AnswerState, "flow"> & { flow?: FlowState }): Applied => ({
    ok: true,
    state: { about: state.about, sr: state.sr, flow: state.flow ?? visit(s.flow, item.id, "answered", ctx.nowIso, ctx.gapMode) },
  });
  const about = (patch: Partial<About>): Applied => {
    const next = aboutPatch(s.about, patch);
    const issues = aboutIssues(next);
    if (issues.length) return { ok: false, errors: issues.map((i) => (i.startsWith("bodyweight") ? `Add a bodyweight from ${HARD_LIMITS.bodyweightLb.min} to ${HARD_LIMITS.bodyweightLb.max} lb.` : "Check your age and age group.")) };
    return answered({ about: next, sr: s.sr });
  };
  switch (item.kind) {
    case "persona":
      return d.persona ? about({ persona: d.persona }) : { ok: false, errors: ["Pick the closest one, or Skip."] };
    case "sex":
      return d.sex ? about({ sex: d.sex }) : { ok: false, errors: ["Pick women or men, or Skip."] };
    case "age": {
      const age = num(d.age);
      if (age !== null) {
        if (!Number.isInteger(age) || age < HARD_LIMITS.age.min || age > HARD_LIMITS.age.max) return { ok: false, errors: [`Add an age from ${HARD_LIMITS.age.min} to ${HARD_LIMITS.age.max}, or pick an age group.`] };
        return about({ age, age_group: null });
      }
      if (d.age_group) return about({ age: null, age_group: d.age_group as About["age_group"] });
      return { ok: false, errors: ["Add your age or pick an age group, or Skip."] };
    }
    case "bodyweight": {
      const bw = num(d.bodyweight);
      if (bw === null || bw <= 0) return { ok: false, errors: ["Add your bodyweight, or Skip."] };
      return about({ bodyweight: bw, units: d.units ?? s.about.units });
    }
    case "training_days": {
      const n = num(d.training_days);
      if (n === null || !Number.isInteger(n) || n < 0 || n > 7) return { ok: false, errors: ["Add a number of days from 0 to 7, or Skip."] };
      return about({ training_days: n });
    }
    case "training_age":
      return d.training_age ? about({ training_age: d.training_age }) : { ok: false, errors: ["Pick one, or Skip."] };
    case "lift": {
      const load = num(d.load);
      if (!d.reps) errors.push("Pick 1, 3 or 5 reps.");
      if (load === null || load <= 0 || load > 2000) errors.push(`Add the load in ${s.about.units}.`);
      const m = monthIssue(d.month ?? "", ctx.nowMs);
      if (m) errors.push(m);
      if (!d.max_effort) errors.push("Say whether it was a max effort.");
      if (errors.length) return { ok: false, errors };
      return answered({ about: s.about, sr: writeLift(s.sr, item, { reps: Number(d.reps) as 1 | 3 | 5, load: load!, unit: s.about.units, month: d.month!, max_effort: d.max_effort === "yes" }, ctx.nowIso) });
    }
    case "benchmark": {
      const type = scoreTypeOf(ctx.lib, item);
      const score = type === "time" ? (d.min || d.sec ? `${Number(d.min || 0)}:${String(Number(d.sec || 0)).padStart(2, "0")}` : "") : (d.score ?? "").trim();
      const division = isRun(item) ? "rx" : d.division;
      if (!division) errors.push("Pick Rx or Scaled.");
      if (type === "time" && Number(d.sec || 0) > 59) errors.push("Seconds go up to 59.");
      else if (!scoreReadable(type, score)) errors.push(type === "time" ? "Add your time as minutes and seconds." : "Add your score.");
      const m = monthIssue(d.month ?? "", ctx.nowMs);
      if (m) errors.push(m);
      if (errors.length) return { ok: false, errors };
      return answered({ about: s.about, sr: writeBenchmark(s.sr, item, { division: division!, score, month: d.month! }, ctx.nowIso) });
    }
    case "ladder": {
      const step = (ctx.lib.ladders.get(item.slug!) ?? []).find((x) => x.id === d.step);
      if (!step) return { ok: false, errors: ["Pick where you are today, or I don't know."] };
      return answered({ about: s.about, sr: writeLevel(s.sr, item, { step_id: step.id, rx_frequency: step.isRx ? d.rx ?? null : null, month: monthOfMs(ctx.nowMs) }, ctx.nowIso) });
    }
    case "gate":
      return answered({ about: s.about, sr: s.sr, flow: writeGate(s.flow, item, d.picks ?? [], ctx.nowIso, ctx.gapMode) });
  }
}
