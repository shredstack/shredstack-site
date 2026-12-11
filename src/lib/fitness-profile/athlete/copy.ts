/**
 * Every string the consent card and the saving line show (D-055). DRAFT wording for Sarah and a privacy
 * lawyer to review before launch (docs/how-fit-are-you/data-and-privacy.md#consent). Changing what someone
 * agrees to means bumping CONSENT_VERSION (consent.ts). Checked against product.md's no-shaming word list
 * by tests/fitness-profile/athlete-copy.test.ts.
 */

/** The Consumer Health Data Privacy Policy page (a draft too), linked from the card and the site footer. */
export const POLICY_PATH = "/health-data-privacy";

export const CONSENT_COPY = {
  heading: "Can we save your answers?",
  kept: "What we keep: your answers and results (including how you train, if you tell us), without your name or email.",
  why: "Why: to build fairer comparisons for everyone, from real athletes.",
  notKept: "What we never keep: your comments, exact dates (we keep the month only) or anything that identifies you.",
  delete: "Delete it any time from your results. Your results show either way: saving only adds yours to the data.",
  policyLink: "Health data privacy policy",
  yes: "Yes, save my answers",
  no: "No, keep them on this device",
  ageQuestion: "Are you 13 or older?",
  ageNote: "We don't save anything from anyone under 13.",
  ageYes: "Yes",
  ageNo: "No",
  under13: "Nothing is saved, because you're under 13. Your results still work on this device.",
  answeredYes: "Thanks. Your answers are saved without your name or email.",
  answeredNo: "Got it. Nothing is saved; your results stay on this device.",
} as const;

export const SAVING_COPY = {
  label: "Saving:",
  on: "on",
  off: "off",
  under13: "off (under 13)",
  turnOn: "Turn on",
  delete: "Delete my data",
  confirmDelete: "Delete everything ShredStack saved from this browser, on every path, and stop saving? Your results stay on this device.",
  deleted: "Deleted everything saved from this browser. Saving is off.",
  deleteFailed: "Couldn't reach ShredStack to delete your data. Try again in a moment.",
  saveFailed: "Couldn't reach ShredStack to save right now. Your results are still on this device; we'll try again next time you save.",
} as const;
