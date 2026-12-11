/**
 * Phrase normalization for the alias indexes. The steps are also published in the bundle
 * (bundle.normalization) so the PushPress MCP (Python) can apply the same rule to athlete comments.
 * Keep NORMALIZATION_STEPS in sync with normalizePhrase().
 */

export const NORMALIZATION_DESCRIPTION =
  "Index keys are normalized phrases. Normalize a phrase with these steps, then look it up. " +
  "Indexes also hold hyphenated, joined and plural variants, so a lowercase lookup often works without normalizing.";

export const NORMALIZATION_STEPS = [
  "Unicode NFKC, then lowercase.",
  "Replace curly quotes (‘ ’ “ ”) with straight ones.",
  'Replace "&" with " and ".',
  "Delete apostrophes (').",
  "Replace every character that isn't a-z or 0-9 with a space.",
  "Collapse runs of spaces to one space and trim.",
] as const;

export function normalizePhrase(input: string): string {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/&/g, " and ")
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A signal phrase may end in "*" (prefix match); normalize the rest. */
export function normalizeSignal(input: string): string {
  const prefix = input.trimEnd().endsWith("*");
  const base = normalizePhrase(prefix ? input.trimEnd().slice(0, -1) : input);
  return prefix ? `${base}*` : base;
}

/**
 * The last word made plural: "es" after x, z, ch or sh (box → boxes, snatch → snatches), "ies" for
 * a consonant then y (fifty → fifties), otherwise "s". Library 2026.12 was built with "s" only, so
 * its published indexes hold keys like "boxs"; 2027.01 onward use these rules.
 */
export function pluralize(phrase: string): string | null {
  const words = phrase.split(" ");
  const last = words[words.length - 1];
  if (!last || /^\d+$/.test(last) || last.endsWith("s")) return null;
  if (/(x|z|ch|sh)$/.test(last)) words[words.length - 1] = `${last}es`;
  else if (/[^aeiou]y$/.test(last)) words[words.length - 1] = `${last.slice(0, -1)}ies`;
  else words[words.length - 1] = `${last}s`;
  return words.join(" ");
}

/**
 * Every index key a phrase produces: the normalized form, its hyphenated and joined forms, and the
 * same three for its plural (the last word, see pluralize). "Box MU" → box mu, box-mu, boxmu,
 * box mus, box-mus, boxmus.
 */
export function phraseVariants(input: string): string[] {
  const base = normalizePhrase(input);
  if (!base) return [];
  const forms = [base];
  const plural = pluralize(base);
  if (plural) forms.push(plural);
  const out = new Set<string>();
  for (const form of forms) {
    out.add(form);
    if (form.includes(" ")) {
      out.add(form.replace(/ /g, "-"));
      out.add(form.replace(/ /g, ""));
    }
  }
  return [...out];
}
