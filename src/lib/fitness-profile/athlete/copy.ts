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
  /** When this browser's profile is linked to an account (D-115): the link goes with the data. */
  confirmDeleteLinked:
    "Delete everything ShredStack saved for this profile, on every path, and stop saving? This also removes the link to your account. Your results stay on this device.",
  /** Another device deleted a profile this browser got by linking or restoring (D-115). */
  deletedElsewhere: "Your saved profile was deleted from another device, so nothing is saved from this browser now. Answer the question above to save again.",
} as const;

/**
 * The link card (accounts, D-112): fresh consent to link this browser's saved profile to a ShredStack email
 * account. DRAFT wording for Sarah and a privacy lawyer to review; versioned by LINK_CONSENT_VERSION (consent.ts).
 */
export const LINK_COPY = {
  heading: "Save your profile to your ShredStack account?",
  what: "What changes: your saved answers and results are linked to the email you signed in with, so you can get them back on another device. Answers you save from this browser later are linked too.",
  notChanged: "Your email stays in your account. It's never added to your answers or results, and never to the community percentiles; linking doesn't change what counts in them.",
  undo: "Unlink any time (your answers stay saved, without your email), or use Delete my data to delete them and the link. Signing out keeps everything on this device.",
  yes: "Yes, link to my account",
  no: "Not now",
} as const;

/** The account box under the saving line (accounts, D-120). */
export const ACCOUNT_COPY = {
  heading: "Your ShredStack account (optional)",
  signedOutIntro: "Sign in to save your profile to your account and get it back on another device. No password: we email you a sign-in link.",
  signIn: "Save to my account",
  emailLabel: "Email",
  sending: "Sending…",
  sent: "Check your email for a sign-in link (it expires in 15 minutes). It brings you back here.",
  sendFailed: "Couldn't send the link right now. Try again in a moment.",
  signedInAs: "Signed in as",
  signOut: "Sign out",
  needsSaving: "To save your profile to your account, say yes to saving first.",
  turnOnSaving: "Turn on saving",
  linked: "Saved to your account. Answers you save from this browser are added to it.",
  unlink: "Unlink",
  confirmUnlink: "Unlink this profile from your account? Your answers stay saved, without your email, and stay on this device.",
  unlinked: "Unlinked. Your answers stay saved without your email.",
  notNow: "Not linked. Your answers stay saved without your email.",
  restoreIntro: "Your account has a saved profile. Get it on this device?",
  restore: "Get my saved profile",
  conflictIntro: "Your account has a different saved profile from the one on this browser. Which one do you want here?",
  useAccount: "Use my account's profile here",
  keepBrowser: "Keep this browser's profile",
  confirmUseAccount:
    "Use your account's profile on this browser? This browser's own saved copy is deleted from ShredStack, and its answers, imported profile and test-week entries on this device are replaced by your account's.",
  keptBrowser: "Kept this browser's profile. It isn't linked to your account.",
  importAgain: "Your account also has a saved import. To see its results here, import again from your training history.",
  restored: "Your saved profile is on this device now.",
  failed: "Couldn't reach ShredStack right now. Nothing changed; try again in a moment.",
  conflictRefused: "Your account already has a different saved profile. Choose which one to keep on this browser.",
  otherAccount: "This browser's profile is linked to a different ShredStack account. Sign in with that one to change it.",
  linkUpdate: "The wording of the account link has changed. Answer again to keep your profile linked.",
} as const;
