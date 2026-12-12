/**
 * The questionnaire's item bank (Phase Q; docs/how-fit-are-you/plans/questionnaire.md "Item bank").
 *
 * Only what something uses today is asked (D-092): metrics with population data (METRIC_MAP in
 * src/lib/fitness-profile/population/config.ts), ladder movements (readiness tiers → model estimates, D-043),
 * the "About you" fields fitness_athletes already has columns for, and (Phase 5 PR C, D-202) quick tests with a
 * reference or a published threshold. Everything else is on the plan's Later list, with its reason.
 *
 * `base_value`, `relevance` and `est_seconds` are ShredStack judgment (from the first draft) until
 * calibration replaces them. Order within a module is the tie-break. Validated by ./index.ts (shape) and
 * tests/questionnaire/config.test.ts (slugs, gates, sources).
 */
import type { z } from "zod";
import type { PERSONAS } from "@/lib/fitness-profile/athlete/local";
import type { QuestionnaireConfigSchema } from "@/lib/fitness-profile/questionnaire/schema";

type ConfigInput = z.input<typeof QuestionnaireConfigSchema>;
type Relevance = Partial<Record<(typeof PERSONAS)[number], number>>;

/** Bump with any change to the items, their order or their weights. */
export const QUESTIONNAIRE_VERSION = "1.1.0";

const KAGGLE = "kaggle-crossfit-athletes";
const OPL = "openpowerlifting";
const VICKERS = "vickers-vertosick-2016";
const METHOD = "shredstack-methodology";
const NHANES = "nhanes-2011-2014";
const KJAER = "kjaer-2016";

/** CrossFit persona first; for everyone else a CrossFit-specific skill is less likely to be known. */
const CF_SKILL: Relevance = { gym: 0.4, endurance: 0.3, sport: 0.4, new: 0.3 };
const CF_ADVANCED: Relevance = { gym: 0.25, endurance: 0.2, sport: 0.25, new: 0.1 };
/** Draft §5: an endurance athlete gets engine questions earlier, so everyday gymnastics weighs a little less for them. */
const EVERYDAY_GYM: Relevance = { endurance: 0.4, new: 0.6 };
const BARBELL: Relevance = { endurance: 0.5, sport: 0.6, new: 0.4 };

const ladder = (id: string, module: "gymnastics" | "gymnastics_plus", slug: string, name: string, source: string, base_value: number, relevance: Relevance) => ({
  id,
  module,
  kind: "ladder" as const,
  slug,
  prompt: `${name}: where are you today?`,
  why: { text: "Your step on the scaling ladder gives a readiness tier, counted as a model estimate.", sources: [source, METHOD] },
  base_value,
  relevance,
  est_seconds: 15,
});

const benchmark = (slug: string, name: string, source: string) => ({
  id: `bm-${slug}`,
  module: "benchmarks" as const,
  kind: "benchmark" as const,
  slug,
  prompt: `Your best recent ${name}?`,
  why: { text: `Rx ${name} times are compared with CrossFit Games athletes (2015 profiles). Scaled results stay in your history.`, sources: [KAGGLE, source] },
  base_value: 3,
  relevance: {},
  est_seconds: 20,
  requires: { gate: "benchmarks" },
});

const test = (id: string, which: "grip" | "push_ups" | "sit_and_reach" | "one_leg_stand" | "sitting_rising", prompt: string, why: string, sources: string[], est_seconds: number) => ({
  id,
  module: "tests" as const,
  kind: "micro_test" as const,
  test: which,
  prompt,
  why: { text: `${why} Kept on this device only.`, sources },
  base_value: 3,
  est_seconds,
});

export const QUESTIONNAIRE_CONFIG: ConfigInput = {
  version: QUESTIONNAIRE_VERSION,
  modules: [
    { id: "about", label: "About you", core: true },
    { id: "strength", label: "Strength", core: true },
    { id: "engine", label: "Engine", core: true },
    { id: "gymnastics", label: "Gymnastics", core: true },
    { id: "benchmarks", label: "Benchmarks", core: true },
    { id: "strength_plus", label: "Olympic lifts", core: false },
    { id: "gymnastics_plus", label: "More gymnastics", core: false },
    { id: "tests", label: "Quick tests", core: false },
  ],
  items: [
    // ── About you (always first, in this order) ──────────────────────────────────────────────
    {
      id: "persona",
      module: "about",
      kind: "persona",
      prompt: "Which best describes your training?",
      why: { text: "Sets which questions come first, so a runner isn't asked about muscle-ups first.", sources: [METHOD] },
      base_value: 5,
      est_seconds: 6,
    },
    {
      id: "sex",
      module: "about",
      kind: "sex",
      prompt: "Who should we compare you with?",
      why: { text: "Picks the comparison group (women or men) and the RX loads.", sources: [KAGGLE] },
      base_value: 5,
      est_seconds: 4,
    },
    {
      id: "age",
      module: "about",
      kind: "age",
      prompt: "How old are you?",
      why: { text: "Compares you with your own age group, as the Open does.", sources: [KAGGLE, "games-open-2026"] },
      base_value: 5,
      est_seconds: 6,
    },
    {
      id: "bodyweight",
      module: "about",
      kind: "bodyweight",
      prompt: "What's your bodyweight?",
      why: { text: "Lifts are compared with people your size when we know it.", sources: [KAGGLE] },
      base_value: 4,
      est_seconds: 6,
    },
    {
      id: "training-days",
      module: "about",
      kind: "training_days",
      prompt: "How many days a week do you train?",
      why: { text: "Context only: it doesn't change your scores, and helps us check the model later.", sources: [METHOD] },
      base_value: 2,
      est_seconds: 4,
    },
    {
      id: "training-age",
      module: "about",
      kind: "training_age",
      prompt: "How long have you trained consistently?",
      why: { text: "Context only: it doesn't change your scores, and helps us check the model later.", sources: [METHOD] },
      base_value: 2,
      est_seconds: 4,
    },

    // ── Strength (core) ──────────────────────────────────────────────────────────────────────
    {
      id: "deadlift",
      module: "strength",
      kind: "lift",
      slug: "deadlift",
      prompt: "Your heaviest recent deadlift?",
      why: { text: "One heavy lift says a lot about strength. Compared with CrossFit Games athletes, with raw powerlifters alongside.", sources: [KAGGLE, OPL] },
      base_value: 5,
      relevance: { endurance: 0.6, new: 0.6 },
      est_seconds: 25,
    },
    {
      id: "back-squat",
      module: "strength",
      kind: "lift",
      slug: "back-squat",
      prompt: "Your heaviest recent back squat?",
      why: { text: "Compared with CrossFit Games athletes, with raw powerlifters alongside.", sources: [KAGGLE, OPL] },
      base_value: 4,
      relevance: { endurance: 0.6, new: 0.6 },
      est_seconds: 25,
    },
    {
      id: "bench-press",
      module: "strength",
      kind: "lift",
      slug: "bench-press",
      prompt: "Your heaviest recent bench press?",
      why: { text: "Compared with raw powerlifters: the only bench press data we have.", sources: [OPL] },
      base_value: 4,
      relevance: { endurance: 0.5, new: 0.6 },
      est_seconds: 25,
    },

    // ── Engine (core) ────────────────────────────────────────────────────────────────────────
    {
      id: "run-5k",
      module: "engine",
      kind: "benchmark",
      slug: "run-5k",
      prompt: "Your best recent 5 km run?",
      why: { text: "Your engine: compared with CrossFit Games athletes, with recreational runners alongside.", sources: [KAGGLE, VICKERS] },
      base_value: 5,
      relevance: { endurance: 1, gym: 0.7, new: 0.7 },
      est_seconds: 20,
    },
    {
      id: "run-400m",
      module: "engine",
      kind: "benchmark",
      slug: "run-400m",
      prompt: "Your best recent 400 m run?",
      why: { text: "A short, hard run: speed and power as well as engine. Compared with CrossFit Games athletes.", sources: [KAGGLE] },
      base_value: 3,
      relevance: { gym: 0.6, new: 0.5 },
      est_seconds: 20,
    },

    // ── Gymnastics (core) ────────────────────────────────────────────────────────────────────
    ladder("pull-up", "gymnastics", "pull-up", "Pull-ups", "crossfit-scaling-pull-ups", 5, EVERYDAY_GYM),
    ladder("push-up", "gymnastics", "push-up", "Push-ups", "crossfit-push-up", 4, { endurance: 0.5 }),
    ladder("handstand-push-up", "gymnastics", "handstand-push-up", "Handstand push-ups", "crossfit-hspu-variations", 3, CF_SKILL),
    ladder("toes-to-bar", "gymnastics", "toes-to-bar", "Toes-to-bar", "crossfit-t2b-rx-plan", 3, CF_SKILL),
    ladder("double-under", "gymnastics", "double-under", "Double-unders", "crossfit-double-under", 3, CF_SKILL),
    ladder("box-jump", "gymnastics", "box-jump", "Box jumps", "crossfit-box-jump", 3, { endurance: 0.5, new: 0.6 }),

    // ── Benchmarks (core for CrossFitters): a gate, then one question per pick ───────────────
    {
      id: "benchmarks",
      module: "benchmarks",
      kind: "gate",
      prompt: "Which of these do you know a recent score for?",
      why: { text: "These five benchmarks have population data from CrossFit Games athletes.", sources: [KAGGLE] },
      base_value: 3,
      relevance: CF_ADVANCED,
      est_seconds: 10,
      options: ["bm-fran", "bm-grace", "bm-helen", "bm-filthy-fifty", "bm-fight-gone-bad"],
    },
    benchmark("fran", "Fran", "crossfit-wod-261005-fran"),
    benchmark("grace", "Grace", "crossfit-wod-260921-grace"),
    benchmark("helen", "Helen", "crossfit-wod-261109-helen"),
    benchmark("filthy-fifty", "Filthy Fifty", "crossfit-wod-240715-filthy-fifty"),
    { ...benchmark("fight-gone-bad", "Fight Gone Bad", "crossfit-wod-261106-fight-gone-bad"), why: { text: "Rx Fight Gone Bad scores are compared with CrossFit Games athletes (2015 profiles). Scaled results stay in your history.", sources: [KAGGLE, "crossfit-wod-261106-fight-gone-bad"] } },

    // ── Olympic lifts (deep dive) ────────────────────────────────────────────────────────────
    {
      id: "snatch",
      module: "strength_plus",
      kind: "lift",
      slug: "snatch",
      prompt: "Your heaviest recent snatch (squat or full)?",
      why: { text: "Compared from a 1-rep max only: no study validates rep conversions for the Olympic lifts. A power snatch isn't counted as a snatch.", sources: [KAGGLE, METHOD] },
      base_value: 3,
      relevance: BARBELL,
      est_seconds: 25,
    },
    {
      id: "clean-and-jerk",
      module: "strength_plus",
      kind: "lift",
      slug: "clean-and-jerk",
      prompt: "Your heaviest recent clean and jerk?",
      why: { text: "Compared from a 1-rep max only: no study validates rep conversions for the Olympic lifts.", sources: [KAGGLE, METHOD] },
      base_value: 3,
      relevance: BARBELL,
      est_seconds: 25,
    },

    // ── More gymnastics (deep dive) ──────────────────────────────────────────────────────────
    ladder("ring-muscle-up", "gymnastics_plus", "ring-muscle-up", "Ring muscle-ups", "crossfit-how-to-muscle-up", 3, CF_ADVANCED),
    ladder("bar-muscle-up", "gymnastics_plus", "bar-muscle-up", "Bar muscle-ups", "crossfit-bar-muscle-up", 3, CF_ADVANCED),
    ladder("chest-to-bar-pull-up", "gymnastics_plus", "chest-to-bar-pull-up", "Chest-to-bar pull-ups", "crossfit-chest-to-bar", 3, CF_ADVANCED),
    ladder("rope-climb", "gymnastics_plus", "rope-climb", "Rope climbs", "crossfit-modified-rope-climb", 3, CF_SKILL),
    ladder("wall-walk", "gymnastics_plus", "wall-walk", "Wall walks", "crossfit-wall-walk", 2, CF_SKILL),
    ladder("handstand-walk", "gymnastics_plus", "handstand-walk", "Handstand walking", "crossfit-handstand-walk-rx-plan", 2, CF_ADVANCED),
    ladder("pistol", "gymnastics_plus", "pistol", "Pistols (single-leg squats)", "crossfit-single-leg-squat-scaling", 2, {}),
    ladder("ring-dip", "gymnastics_plus", "ring-dip", "Ring dips", "crossfit-modified-ring-dip", 2, CF_SKILL),
    ladder("l-sit", "gymnastics_plus", "l-sit", "L-sits", "crossfit-l-sit", 2, {}),

    // ── Quick tests (deep dive, Phase 5 PR C, D-202): the readiness check first, then each test in this order ──
    {
      id: "ready",
      module: "tests",
      kind: "readiness",
      prompt: "Before the quick tests: does any of this apply to you today?",
      why: { text: "The tests are short but hard. If any of these apply, skip them today. Only your yes or no is kept, on this device.", sources: [METHOD] },
      base_value: 5,
      est_seconds: 10,
    },
    test("test-push-ups", "push_ups", "Push-ups: as many as you can in 40 seconds", "Compared with a random sample of Norwegian adults, with the study's own protocol. It feeds Stamina among everyone your age.", [KJAER, METHOD], 60),
    test("test-grip", "grip", "Grip strength, with a hand dynamometer", "Compared with US adults from a national survey (NHANES 2011–2014). It feeds Strength among everyone your age.", [NHANES, METHOD], 90),
    test("test-sit-and-reach", "sit_and_reach", "Sit-and-reach", "Compared with a random sample of Norwegian adults. It feeds Flexibility among everyone your age.", [KJAER, METHOD], 45),
    test("test-one-leg-stand", "one_leg_stand", "One-leg stand: can you hold it for 10 seconds?", "Shown against a published threshold from a study of adults aged 51–75 (Araújo 2022), never as a percentile.", [METHOD], 40),
    test("test-sitting-rising", "sitting_rising", "Sitting-rising test: sit down to the floor and stand back up", "Shown against the score groups of a study of adults aged 51–80 (Brito 2014), never as a percentile.", [METHOD], 40),
  ],
};
