/**
 * Shared (client + server) helpers for the admin blog AI assistant: which post fields it can
 * edit, finding [SARAH: ...] placeholders in them, applying a suggestion safely, and a small
 * word diff for reviewing suggestions.
 */

import { SARAH_MARKER_PATTERN } from "@/lib/blog/markdown";

export type FaqFieldKey = `faq.${number}.q` | `faq.${number}.a`;
export type EditableField = "title" | "excerpt" | "content" | "seoTitle" | "description" | FaqFieldKey;

/** The post as the assistant sees it: what's in the editor right now, saved or not. */
export interface AssistPost {
  title: string;
  excerpt: string;
  content: string;
  seoTitle: string;
  description: string;
  tags: string[];
  faq: { q: string; a: string }[];
}

export const META_FIELDS = ["title", "excerpt", "seoTitle", "description"] as const;
export type MetaField = (typeof META_FIELDS)[number];

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  excerpt: "Excerpt",
  content: "Content",
  seoTitle: "SEO title",
  description: "Meta description",
};

export function fieldLabel(field: EditableField): string {
  const faq = /^faq\.(\d+)\.(q|a)$/.exec(field);
  if (faq) return `FAQ ${Number(faq[1]) + 1} ${faq[2] === "q" ? "question" : "answer"}`;
  return FIELD_LABELS[field] ?? field;
}

export function isEditableField(value: unknown): value is EditableField {
  return typeof value === "string" && (value in FIELD_LABELS || /^faq\.\d{1,2}\.(q|a)$/.test(value));
}

export function getFieldValue(post: AssistPost, field: EditableField): string {
  const faq = /^faq\.(\d+)\.(q|a)$/.exec(field);
  if (faq) {
    const row = post.faq[Number(faq[1])];
    return row ? row[faq[2] as "q" | "a"] : "";
  }
  return post[field as Exclude<EditableField, FaqFieldKey>] ?? "";
}

/** Every editable field in on-page order (content first: that's where most markers live). */
export function editableFields(post: AssistPost): EditableField[] {
  const fields: EditableField[] = ["content", "title", "excerpt", "seoTitle", "description"];
  post.faq.forEach((_, i) => fields.push(`faq.${i}.q`, `faq.${i}.a`));
  return fields;
}

export interface MarkerHit {
  field: EditableField;
  /** Character offset of the marker in the field when it was found. */
  start: number;
  /** The full marker, e.g. "[SARAH: your real takeaway]". */
  text: string;
  /** What Sarah needs to supply: the marker text after "SARAH:". */
  ask: string;
  /** Stable-ish key for React and for remembering notes across edits. */
  key: string;
}

export function findMarkers(post: AssistPost): MarkerHit[] {
  const hits: MarkerHit[] = [];
  for (const field of editableFields(post)) {
    const value = getFieldValue(post, field);
    const seen = new Map<string, number>();
    for (const m of value.matchAll(new RegExp(SARAH_MARKER_PATTERN.source, "g"))) {
      const text = m[0];
      const n = seen.get(text) ?? 0;
      seen.set(text, n + 1);
      hits.push({
        field,
        start: m.index ?? 0,
        text,
        ask: text.replace(/^\[SARAH:?\s*/i, "").replace(/\]$/, "").trim() || "Fill this in",
        key: `${field}|${n}|${text}`,
      });
    }
  }
  return hits;
}

/**
 * Replace `original` in `value` with `replacement`. Prefers the exact position it was found at
 * (so a repeated phrase replaces the right copy) and falls back to its first occurrence when the
 * text has shifted. Returns null when `original` is no longer in the field at all.
 */
export function replaceInField(value: string, original: string, replacement: string, start?: number): string | null {
  let at = -1;
  if (start !== undefined && value.slice(start, start + original.length) === original) at = start;
  else at = value.indexOf(original);
  if (at === -1) return null;
  return value.slice(0, at) + replacement + value.slice(at + original.length);
}

export type DiffPart = { type: "same" | "add" | "del"; text: string };

/**
 * Word-level diff (LCS over whitespace-preserving tokens). Falls back to "delete all, add all"
 * for very long inputs so the browser never stalls.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.match(/\s+|[^\s]+/g) ?? [];
  const b = after.match(/\s+|[^\s]+/g) ?? [];
  if (a.length * b.length > 1_500_000) {
    return [
      ...(before ? [{ type: "del" as const, text: before }] : []),
      ...(after ? [{ type: "add" as const, text: after }] : []),
    ];
  }

  // dp[i][j] = LCS length of a[i:] and b[j:]
  const dp: Uint32Array[] = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const parts: DiffPart[] = [];
  const push = (type: DiffPart["type"], text: string) => {
    const last = parts[parts.length - 1];
    if (last && last.type === type) last.text += text;
    else parts.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push("same", a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push("del", a[i++]);
    } else {
      push("add", b[j++]);
    }
  }
  while (i < a.length) push("del", a[i++]);
  while (j < b.length) push("add", b[j++]);
  return parts;
}
