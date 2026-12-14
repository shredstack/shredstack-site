/**
 * One structured-output call to OpenAI's Responses API, retried once. Follows the response
 * handling in src/lib/blog/ai.ts: refusals, incomplete responses and invalid JSON are errors,
 * never an empty review.
 */

import OpenAI from "openai";
import { MAX_OUTPUT_TOKENS, PRICES_PER_MILLION, REQUEST_TIMEOUT_MS, type ModelChoice } from "./config";

export interface Usage {
  input: number;
  cached: number;
  output: number;
  reasoning: number;
}

export interface CallResult<T> {
  data: T;
  usage: Usage;
  model: string;
  seconds: number;
}

export interface CallSpec {
  /** Schema name, also used as the prompt cache key. */
  name: string;
  choice: ModelChoice;
  developer: string;
  user: string;
  schema: object;
}

export class ReviewError extends Error {}

let cached: OpenAI | null = null;
function client(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new ReviewError("OPENAI_API_KEY isn't set (repo secret, or your shell for a local run)");
  cached ??= new OpenAI({ apiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: 0 });
  return cached;
}

export function costOf(model: string, u: Usage): number | null {
  const p = PRICES_PER_MILLION[model];
  if (!p) return null;
  return ((u.input - u.cached) * p.input + u.cached * p.cached + u.output * p.output) / 1_000_000;
}

async function once<T>(spec: CallSpec): Promise<CallResult<T>> {
  const started = Date.now();
  let response;
  try {
    response = await client().responses.create({
      model: spec.choice.model,
      input: [
        { role: "developer", content: spec.developer },
        { role: "user", content: spec.user },
      ],
      text: { format: { type: "json_schema", name: spec.name, schema: spec.schema as Record<string, unknown>, strict: true } },
      reasoning: { effort: spec.choice.effort },
      max_output_tokens: MAX_OUTPUT_TOKENS,
      prompt_cache_key: `shredstack-pr-review-${spec.name}`,
      store: false,
    });
  } catch (error) {
    if (error instanceof OpenAI.APIError) {
      if (error.status === 401) throw new ReviewError("OpenAI rejected the API key (OPENAI_API_KEY)");
      if (error.status === 404 || error.status === 400) {
        throw new ReviewError(`OpenAI couldn't run model "${spec.choice.model}" (retired or unknown? check the deprecations page): ${error.message}`);
      }
      throw new ReviewError(`OpenAI API error ${error.status ?? ""}: ${error.message}`);
    }
    throw error;
  }

  if (response.status === "incomplete") {
    throw new ReviewError(`${spec.name}: response incomplete (${response.incomplete_details?.reason ?? "unknown reason"})`);
  }
  const refusal = response.output
    .flatMap((item) => (item.type === "message" ? item.content : []))
    .find((part) => part.type === "refusal");
  if (refusal && refusal.type === "refusal") throw new ReviewError(`${spec.name}: the model declined: ${refusal.refusal}`);

  let data: T;
  try {
    data = JSON.parse(response.output_text) as T;
  } catch {
    throw new ReviewError(`${spec.name}: the model returned invalid JSON`);
  }
  const u = response.usage;
  return {
    data,
    model: spec.choice.model,
    seconds: (Date.now() - started) / 1000,
    usage: {
      input: u?.input_tokens ?? 0,
      cached: u?.input_tokens_details?.cached_tokens ?? 0,
      output: u?.output_tokens ?? 0,
      reasoning: u?.output_tokens_details?.reasoning_tokens ?? 0,
    },
  };
}

/** Retry once on any failure except a rejected key; then give up loudly. */
export async function call<T>(spec: CallSpec): Promise<CallResult<T>> {
  try {
    return await once<T>(spec);
  } catch (error) {
    if (error instanceof ReviewError && /API key/.test(error.message)) throw error;
    console.warn(`${spec.name}: first attempt failed (${(error as Error).message}); retrying once.`);
    return once<T>(spec);
  }
}
