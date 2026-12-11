/**
 * The questionnaire engine's own constants (plans/questionnaire.md "Adaptive engine"). Every number is
 * ShredStack judgment, taken from the first draft, until calibration (plans/questionnaire.md "Calibration").
 * The uncertainty itself comes from the population layer's constants (population/config.ts), never from here.
 */

/** Items whose relevance for the athlete's persona is below this aren't asked unless their module is opened (draft §3). */
export const RELEVANCE_MIN = 0.3;

/** "Answer N more to sharpen <area>": at most this many (draft §5). */
export const SHARPEN_MAX = 3;

/** Gap-filling after an import asks at most this many questions (draft §7.5, "Answer 4 quick questions"). */
export const GAP_FILL_MAX = 4;

/** Desktop screens group up to this many questions: About you items are small, the rest have several inputs (draft §7.1). */
export const DESKTOP_GROUP_ABOUT = 3;
export const DESKTOP_GROUP_OTHER = 2;
