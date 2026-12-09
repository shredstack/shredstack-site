import { THRUSTER_STANDARD_LB, type TestId } from "@/lib/fitness-test/config";
import { kgToLb, lbToKg, parseTestInput, type TestInput } from "@/lib/fitness-test/scoring";
import type { StoredProfile, Units } from "./storage";

/** Form state for one test card: every field as the athlete typed it, loads in their unit. */
export type Draft = Record<string, string>;

const str = (n: number | undefined) => (n === undefined ? "" : String(n));

function loadIn(lb: number | undefined, units: Units): string {
  if (lb === undefined) return "";
  return units === "kg" ? String(lbToKg(lb)) : String(Math.round(lb * 100) / 100);
}

function toLb(text: string | undefined, units: Units): number | undefined {
  if (!text || text.trim() === "") return undefined;
  const n = Number(text);
  if (!Number.isFinite(n)) return NaN;
  return units === "kg" ? kgToLb(n) : n;
}

const num = (text: string | undefined) => (!text || text.trim() === "" ? undefined : Number(text));

/** Sensible starting variants: RX unless the athlete said Masters (55+ versions). */
export function defaultDraft(test: TestId, profile: StoredProfile): Draft {
  const masters = profile.division === "masters";
  switch (test) {
    case 1:
      return { variant: "kipping_or_butterfly", load: "", reps: "" };
    case 2:
      return { variant: "unbroken", load: "", breaks: "" };
    case 3:
      return { variant: masters ? "c2b_pullups" : "ring_mu", squat: "", reps: "", pullups: "", dips: "" };
    case 4:
      return { variant: masters ? "hspu_no_deficit" : "deficit_hspu", load: "", reps: "", press: "" };
    case 5: {
      const thr = masters ? (profile.sex === "female" ? 45 : 65) : profile.sex === "female" ? 55 : 75;
      return { variant: masters ? "pullup" : "l_pullup", run: masters ? "600" : "800", thr: String(thr), thrOther: "", min: "", sec: "" };
    }
  }
}

export function inputToDraft(input: TestInput, units: Units): Draft {
  switch (input.test) {
    case 1:
      return { variant: input.variant, load: loadIn(input.benchLb, units), reps: str(input.pullups) };
    case 2:
      return { variant: input.variant, load: loadIn(input.loadLb, units), breaks: str(input.breaks) };
    case 3:
      return {
        variant: input.variant,
        squat: str(input.squatLowest),
        reps: input.variant === "pullups_plus_dips" ? "" : str(input.reps),
        pullups: str(input.pullups),
        dips: str(input.dips),
      };
    case 4:
      return { variant: input.variant, load: loadIn(input.deadliftLb, units), reps: str(input.reps), press: loadIn(input.pressLb, units) };
    case 5: {
      const standard = (THRUSTER_STANDARD_LB as readonly number[]).includes(input.thrusterLb);
      return {
        variant: input.variant,
        run: String(input.runMeters),
        thr: standard ? String(input.thrusterLb) : "other",
        thrOther: standard ? "" : loadIn(input.thrusterLb, units),
        min: String(Math.floor(input.timeSeconds / 60)),
        sec: String(input.timeSeconds % 60).padStart(2, "0"),
      };
    }
  }
}

/** Draft → validated TestInput (loads converted to lb), or the errors to show. */
export function draftToInput(test: TestId, d: Draft, units: Units): { input?: TestInput; errors: string[] } {
  switch (test) {
    case 1:
      return parseTestInput({ test, variant: d.variant, benchLb: toLb(d.load, units), pullups: num(d.reps) });
    case 2:
      return parseTestInput({ test, variant: d.variant, loadLb: toLb(d.load, units), breaks: num(d.breaks) });
    case 3:
      return parseTestInput({ test, variant: d.variant, squatLowest: num(d.squat), reps: num(d.reps), pullups: num(d.pullups), dips: num(d.dips) });
    case 4:
      return parseTestInput({ test, variant: d.variant, deadliftLb: toLb(d.load, units), reps: num(d.reps), pressLb: toLb(d.press, units) });
    case 5: {
      const m = num(d.min);
      const s = num(d.sec);
      if (s !== undefined && s > 59) return { errors: ["Seconds must be 0–59."] };
      const timeSeconds = m === undefined && s === undefined ? undefined : (m ?? 0) * 60 + (s ?? 0);
      const thrusterLb = d.thr === "other" ? toLb(d.thrOther, units) : Number(d.thr);
      return parseTestInput({ test, variant: d.variant, runMeters: Number(d.run), thrusterLb, timeSeconds });
    }
  }
}
