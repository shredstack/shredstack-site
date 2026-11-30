/**
 * Server-only: the OpenAI calls behind the admin blog assistant (/api/admin/blog-ai).
 *
 * Every action returns a *suggestion*; nothing here writes to the database. The admin editor
 * shows the suggestion as a diff and Sarah accepts or discards it.
 *
 * Env:
 *   OPENAI_API_KEY            required
 *   OPENAI_MODEL              optional, default "gpt-6.2-sol"
 *   OPENAI_REASONING_EFFORT   optional, default "low"; set to "" for models without reasoning
 */

import OpenAI from "openai";
import type { ReasoningEffort } from "openai/resources/shared";
import { EXPERIENCE_LABELS, partners } from "@/data/partners";
import { type AssistPost, type EditableField, fieldLabel, getFieldValue, META_FIELDS, type MetaField } from "@/lib/blog/assist";

export const DEFAULT_MODEL = "gpt-6.2-sol";

export type RewriteMode = "polish" | "tighten" | "expand" | "simplify" | "custom";

export class BlogAiError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

function client(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new BlogAiError("OPENAI_API_KEY isn't set. Add it to .env.local (and Vercel) to use the assistant.", 503);
  return new OpenAI({ apiKey });
}

// ---------------------------------------------------------------------------------------------
// Prompts
// ---------------------------------------------------------------------------------------------

function partnerRules(): string {
  const lines = partners
    .filter((p) => p.status !== "ended")
    .map((p) => `- ${p.name}: experience "${p.experience}" (${EXPERIENCE_LABELS[p.experience].badge})`);
  return lines.length ? lines.join("\n") : "- (none)";
}

const SYSTEM_PROMPT = `You are the editor for ShredStack (shredstack.net), Sarah Dorich's personal site. Sarah is an AI/data engineer, a CrossFit and HYROX athlete, a snowboarder, skateboarder and wake-boat owner, and a mom of two. She builds a tool whenever the internet doesn't have one. You help her finish blog posts; she reviews every suggestion before it goes in.

VOICE
- Write as Sarah: first person, warm, direct, practical, lightly playful. Plain words, short paragraphs, answer first.
- Match the voice, tone and formatting already in the post. Don't make it sound like marketing copy or a generic AI article.
- Output GitHub-flavored Markdown. No raw HTML. Keep every link and URL exactly as written, including affiliate links like /go/... and the go:... shorthand.

FACTS: THE HARD RULES
- Never invent facts about Sarah, her kids, her family, her results, times, numbers, quotes, dates, gear she owns, or things she did. Use only facts already in the post or in Sarah's notes.
- If a sentence needs a personal fact you don't have, write a placeholder instead of guessing: [SARAH: short description of what's needed]. The site refuses to publish a post that still has one, so a placeholder is always safer than a guess.
- Keep every existing [SARAH: ...] placeholder exactly as it is, unless your task is to fill that specific one.
- Don't add outside statistics, studies, prices or claims about other companies that the post doesn't already contain.

PARTNERS (affiliate honesty)
Only a partner with experience "own" may be described as something Sarah uses or loves. "ordered" means it's on order and hasn't been used yet: say "on order" or "we're getting one", never "we love ours". "tried" means she tried it but doesn't own it. "wishlist" means she hasn't tried it.
${partnerRules()}`;

const TARGET_OPEN = "⟦TARGET⟧";
const TARGET_CLOSE = "⟦/TARGET⟧";

/** The whole post as text, with an optional span of one field wrapped in TARGET markers. */
function renderPost(post: AssistPost, target?: { field: EditableField; start: number; end: number }): string {
  const show = (field: EditableField) => {
    const value = getFieldValue(post, field);
    if (!target || target.field !== field) return value || "(empty)";
    return value.slice(0, target.start) + TARGET_OPEN + value.slice(target.start, target.end) + TARGET_CLOSE + value.slice(target.end);
  };
  const faq = post.faq.length
    ? post.faq.map((_, i) => `Q${i + 1}: ${show(`faq.${i}.q`)}\nA${i + 1}: ${show(`faq.${i}.a`)}`).join("\n")
    : "(none)";
  return [
    `TITLE: ${show("title")}`,
    `EXCERPT: ${show("excerpt")}`,
    `SEO TITLE: ${show("seoTitle")}`,
    `META DESCRIPTION: ${show("description")}`,
    `TAGS: ${post.tags.join(", ") || "(none)"}`,
    `FAQ:\n${faq}`,
    `CONTENT (Markdown):\n${show("content")}`,
  ].join("\n\n");
}

const REWRITE_MODES: Record<Exclude<RewriteMode, "custom">, string> = {
  polish: "Polish it: fix grammar, spelling, rhythm and flow. Keep the meaning, length and voice; change as little as needed.",
  tighten: "Tighten it: cut it by roughly 20–40% without losing any facts or the voice. Remove filler and repetition.",
  expand:
    "Expand it: add helpful detail, explanation or an example so it reads more completely. Any new personal fact must be a [SARAH: ...] placeholder, not an invention.",
  simplify: "Simplify it: plainer words, shorter sentences, easier to skim. Keep every fact.",
};

// ---------------------------------------------------------------------------------------------
// Structured-output schemas
// ---------------------------------------------------------------------------------------------

const textResultSchema = {
  type: "object",
  additionalProperties: false,
  required: ["replacement", "note"],
  properties: {
    replacement: { type: "string", description: "The exact text that replaces the TARGET span. Markdown, no TARGET markers." },
    note: { type: "string", description: "One short sentence to Sarah about what you changed or what still needs her input. Empty if nothing to say." },
  },
} as const;

const reviewSchema = {
  type: "object",
  additionalProperties: false,
  required: ["overview", "edits", "meta"],
  properties: {
    overview: { type: "string", description: "2–4 sentences: what's working and what most needs attention before publishing." },
    edits: {
      type: "array",
      description: "Up to 8 concrete edits to CONTENT, most valuable first.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["original", "replacement", "reason"],
        properties: {
          original: { type: "string", description: "Text copied verbatim (character for character) from CONTENT. 1–3 sentences or one list item." },
          replacement: { type: "string", description: "What to replace it with." },
          reason: { type: "string", description: "Why, in one short sentence." },
        },
      },
    },
    meta: {
      type: "array",
      description: "Suggestions for the title, excerpt, SEO title or meta description. Only when the current one is empty, weak or no longer matches the post.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["field", "suggestion", "reason"],
        properties: {
          field: { type: "string", enum: [...META_FIELDS] },
          suggestion: { type: "string" },
          reason: { type: "string" },
        },
      },
    },
  },
} as const;

export interface TextResult {
  replacement: string;
  note: string;
}

export interface ReviewResult {
  overview: string;
  edits: { original: string; replacement: string; reason: string }[];
  meta: { field: MetaField; suggestion: string; reason: string }[];
}

// ---------------------------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------------------------

async function run<T>(name: string, schema: object, task: string, maxOutputTokens: number, signal?: AbortSignal): Promise<T> {
  const model = process.env.OPENAI_MODEL || DEFAULT_MODEL;
  const effort = (process.env.OPENAI_REASONING_EFFORT ?? "low") as ReasoningEffort | "";

  let response;
  try {
    response = await client().responses.create(
      {
        model,
        input: [
          { role: "developer", content: SYSTEM_PROMPT },
          { role: "user", content: task },
        ],
        text: { format: { type: "json_schema", name, schema: schema as Record<string, unknown>, strict: true } },
        max_output_tokens: maxOutputTokens,
        // Drafts can hold personal details: don't keep the response on OpenAI's side.
        store: false,
        ...(effort ? { reasoning: { effort } } : {}),
      },
      { signal },
    );
  } catch (error) {
    if (error instanceof BlogAiError) throw error;
    if (error instanceof OpenAI.APIError) {
      console.error("OpenAI error:", error.status, error.message);
      if (error.status === 401) throw new BlogAiError("OpenAI rejected the API key (OPENAI_API_KEY).", 503);
      if (error.status === 429) throw new BlogAiError("OpenAI rate limit or quota hit. Wait a minute and try again.", 429);
      if (error.status === 404 || error.status === 400) throw new BlogAiError(`OpenAI couldn't run model "${model}": ${error.message}`, 502);
    }
    throw error;
  }

  if (response.status === "incomplete") {
    throw new BlogAiError("The suggestion was cut off before it finished. Try a smaller selection.");
  }
  const refusal = response.output
    .flatMap((item) => (item.type === "message" ? item.content : []))
    .find((part) => part.type === "refusal");
  if (refusal && refusal.type === "refusal") throw new BlogAiError(`The model declined: ${refusal.refusal}`);

  try {
    return JSON.parse(response.output_text) as T;
  } catch {
    throw new BlogAiError("The model returned something that wasn't valid JSON. Try again.");
  }
}

/** Turn Sarah's notes into prose that replaces one [SARAH: ...] placeholder. */
export function fillPlaceholder(
  post: AssistPost,
  target: { field: EditableField; start: number; text: string },
  notes: string,
  signal?: AbortSignal,
): Promise<TextResult> {
  const task = `Fill ONE placeholder in Sarah's post.

The placeholder is wrapped in ${TARGET_OPEN}…${TARGET_CLOSE} in the ${fieldLabel(target.field)} field below. It says what she needs to supply:
${target.text}

Sarah's notes for it (her facts; the only new facts you may use):
"""
${notes}
"""

Write the text that replaces the whole placeholder, brackets included, so it reads naturally with the sentences around it. Use her notes faithfully: keep her specifics, details and any wording that sounds like her, and fix grammar and flow. Follow any formatting the placeholder or its surroundings imply (a sentence, a paragraph, a list item, a FAQ answer). Don't repeat what the surrounding text already says.
If her notes don't cover something the placeholder asks for, put a shorter [SARAH: ...] placeholder for just that part, and mention it in the note.
${target.field === "content" ? "" : "This field is plain text: no Markdown headings or lists.\n"}
THE POST:
${renderPost(post, { field: target.field, start: target.start, end: target.start + target.text.length })}`;

  return run<TextResult>("placeholder_fill", textResultSchema, task, 4000, signal);
}

/** Rewrite one span of a field (usually a selection in the content). */
export function rewriteSelection(
  post: AssistPost,
  target: { field: EditableField; start: number; end: number },
  mode: RewriteMode,
  instruction: string,
  signal?: AbortSignal,
): Promise<TextResult> {
  const what = mode === "custom" ? `Do what Sarah asks: ${instruction}` : REWRITE_MODES[mode];
  const extra = mode !== "custom" && instruction ? `\nShe also says: ${instruction}` : "";
  const selected = getFieldValue(post, target.field).slice(target.start, target.end);
  const task = `Sarah selected the text wrapped in ${TARGET_OPEN}…${TARGET_CLOSE} in the ${fieldLabel(target.field)} field below.

${what}${extra}

Return only the replacement for the selected text. It must fit seamlessly where the selection was: keep the same Markdown structure (headings stay headings, list items stay list items) unless she asked for a different structure, and keep the same leading and trailing line breaks. Keep any [SARAH: ...] placeholders inside the selection. The selection is ${selected.length} characters long.

THE POST:
${renderPost(post, { ...target })}`;

  const budget = Math.min(16000, 2000 + Math.ceil(selected.length / 2));
  return run<TextResult>("selection_rewrite", textResultSchema, task, budget, signal);
}

/** Read the whole draft and suggest concrete, individually-applicable edits. */
export function reviewPost(post: AssistPost, focus: string, signal?: AbortSignal): Promise<ReviewResult> {
  const task = `Review Sarah's draft as her editor before she publishes it.${focus ? `\nShe wants you to focus on: ${focus}` : ""}

Look for: unclear or clunky sentences, an opening that doesn't answer the reader's question quickly, repetition, structure and headings that don't help a skimmer, weak transitions, typos, and anything that breaks the fact and partner rules.

Give:
1. overview: 2–4 sentences. Mention how many [SARAH: ...] placeholders are left if there are any, but don't try to fill them.
2. edits: up to 8 concrete edits to CONTENT. "original" MUST be copied verbatim from CONTENT so it can be found and replaced; keep it short (1–3 sentences or one list item) and don't include any [SARAH: ...] placeholder in it.
3. meta: suggestions for title, excerpt (1–2 sentences), seoTitle (under 60 characters) or description (under 160 characters), only where the current one is empty, weak, or doesn't match the post. Return an empty list otherwise.

THE POST:
${renderPost(post)}`;

  return run<ReviewResult>("draft_review", reviewSchema, task, 10000, signal);
}
