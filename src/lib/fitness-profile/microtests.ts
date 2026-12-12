/**
 * The questionnaire's micro-tests (Phase 5 PR C, D-202): what each one measures, its unit and its plausible range.
 * Results live in ft.selfReport.v1's `tests` (athlete/local.ts), on this device only. Which reference each one is
 * compared with: population/config.ts EVERYONE_MEASURES (percentiles) and SITTING_RISING / ONE_LEG_STAND (thresholds).
 * Design: docs/how-fit-are-you/scoring-model.md#among-everyone-your-age-more-skills.
 */
import type { MicroTestId, SelfReport, SelfReportTest } from "./athlete/local";

export interface MicroTestDef {
  id: MicroTestId;
  /** Short name for the summary and the results page. */
  name: string;
  /** How the value is entered and shown. */
  unit: "kg" | "reps" | "cm" | "held" | "points";
  /** Plausible range (ShredStack judgment), and the step a value must sit on. */
  min: number;
  max: number;
  step: number;
  /** A countdown on the test's screen, when the test is timed. */
  timerSeconds: number | null;
}

/**
 * Ranges are ShredStack judgment, a little wider than the reference data: NHANES combined grip runs 8–170 kg,
 * Kjær's modified push-ups 0–31 and sit-and-reach −23 to 60 cm on the box (−46 to +37 from the toes). Sitting-rising
 * is Brito 2014's 0–10 score in half points; the one-leg stand is held (1) or not (0).
 */
export const MICRO_TESTS: Record<MicroTestId, MicroTestDef> = {
  grip: { id: "grip", name: "Grip strength (both hands)", unit: "kg", min: 5, max: 200, step: 0.1, timerSeconds: null },
  push_ups: { id: "push_ups", name: "Push-ups in 40 seconds", unit: "reps", min: 0, max: 60, step: 1, timerSeconds: 40 },
  sit_and_reach: { id: "sit_and_reach", name: "Sit-and-reach", unit: "cm", min: -50, max: 50, step: 0.5, timerSeconds: null },
  one_leg_stand: { id: "one_leg_stand", name: "One-leg stand, 10 seconds", unit: "held", min: 0, max: 1, step: 1, timerSeconds: 10 },
  sitting_rising: { id: "sitting_rising", name: "Sitting-rising test", unit: "points", min: 0, max: 10, step: 0.5, timerSeconds: null },
};

/**
 * The readiness check (D-163, D-202): any one of these skips the tests today. ShredStack wording of D-163's list (chest
 * pain, dizziness, a recent injury, a doctor's advice against exercise). Only the yes or no is kept.
 */
export const READINESS_ITEMS = [
  "Chest pain or pressure, at rest or when you're active",
  "Dizziness, fainting or losing your balance from dizziness",
  "An injury, surgery or flare-up in the last few weeks that these tests would load",
  "A doctor has told you not to exercise, or to only exercise under supervision",
] as const;
export const READINESS_STOP_NOTE = "Then skip the tests today. Everything else still works, and you can come back to them any time.";

/**
 * How to do each test, as shown on its screen. Push-ups and sit-and-reach follow Kjær 2016's protocols (Additional file
 * 1), and grip NHANES's (the MGX codebook). The one-leg stand and sitting-rising steps are ShredStack wording: the
 * studies' abstracts give the scoring (Brito 2014: a point off for each support, 0–10 in half points) but not every
 * detail, so research.md §8 lists them as not checked against the full papers.
 */
export const MICRO_TEST_HOW: Record<MicroTestId, readonly string[]> = {
  push_ups: [
    "Lie face down with your arms by your sides.",
    "Touch your hips with both hands, then place your hands and push up with your body straight, on your toes.",
    "At the top, touch one hand to the other. That's one. Lower down and go again.",
    "Count as many as you can in 40 seconds. Can't do one on your toes yet? Skip this test: the study's comparison is for push-ups on toes.",
  ],
  grip: [
    "Stand, and set the handle so it fits your hand.",
    "Squeeze as hard as you can for a few seconds. Do 3 tries with each hand, switching hands each time.",
    "Add your best right-hand reading to your best left-hand reading.",
  ],
  sit_and_reach: [
    "Warm up first. Sit on the floor, legs straight, heels against a step or box, with a ruler along the top.",
    "Put one hand on the other and reach forward slowly, as far as you can. Hold for 2 seconds.",
    "Measure from your toes: past them is plus, short of them is minus (−5 means 5 cm short).",
  ],
  one_leg_stand: [
    "Stand next to something you can grab. Lift one foot and rest its front against the back of your standing leg.",
    "Arms by your sides, eyes straight ahead. Hold for 10 seconds.",
    "You get 3 tries, on either foot.",
  ],
  sitting_rising: [
    "Barefoot, with clear floor around you. Sit down to the floor and stand back up, using as little support as you can.",
    "Start at 10. Take off 1 point for each hand, knee, forearm or side of a leg you put down for support, on the way down or up.",
    "Take off half a point if you clearly lose your balance. Your score is what's left.",
  ],
};

/** Whether a value is in range and on the test's step. */
export function microTestValueOk(test: MicroTestId, value: number): boolean {
  const d = MICRO_TESTS[test];
  if (!Number.isFinite(value) || value < d.min || value > d.max) return false;
  const k = (value - d.min) / d.step;
  return Math.abs(k - Math.round(k)) < 1e-6;
}

/** The athlete's result for a test, or null. */
export const testResult = (sr: Pick<SelfReport, "tests"> | null | undefined, test: MicroTestId): SelfReportTest | null => sr?.tests.find((t) => t.test === test) ?? null;

/** "12 reps", "+4.5 cm past your toes", "Held", "7.5 of 10", "62.4 kg". */
export function microTestValueText(test: MicroTestId, value: number): string {
  switch (test) {
    case "grip":
      return `${value} kg`;
    case "push_ups":
      return `${value} ${value === 1 ? "push-up" : "push-ups"}`;
    case "sit_and_reach":
      return value === 0 ? "level with your toes" : value > 0 ? `${value} cm past your toes` : `${-value} cm short of your toes`;
    case "one_leg_stand":
      return value >= 1 ? "Held for 10 seconds" : "Not held for 10 seconds";
    case "sitting_rising":
      return `${value} of 10`;
  }
}
