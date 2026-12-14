/**
 * JSON schemas for Structured Outputs (Responses API, text.format json_schema, strict). Strict mode
 * needs every property in `required` and additionalProperties false, so optional fields are
 * nullable instead of omitted.
 */

import { LENSES, SEVERITIES, type Lens, type Severity } from "./config";

export type CheckStatus = "fixed" | "not_addressed" | "unclear";

export interface RawFinding {
  severity: Severity;
  lens: Lens;
  file: string;
  line: number | null;
  title: string;
  detail: string;
  fix: string | null;
  rule: string;
  preexisting: boolean;
}

export interface RawStatus {
  id: string;
  status: CheckStatus;
  note: string;
}

export interface LensOutput {
  findings: RawFinding[];
  statuses: RawStatus[];
}

export interface RefuteVerdict {
  ref: number;
  verdict: "upheld" | "downgraded" | "refuted";
  severity: Severity | null;
  reason: string;
}

export interface RefuteOutput {
  verdicts: RefuteVerdict[];
}

export const lensOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["findings", "statuses"],
  properties: {
    findings: {
      type: "array",
      description: "New findings only. Empty is a normal, good result.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["severity", "lens", "file", "line", "title", "detail", "fix", "rule", "preexisting"],
        properties: {
          severity: { type: "string", enum: [...SEVERITIES] },
          lens: { type: "string", enum: [...LENSES] },
          file: { type: "string", description: "Repo-relative path exactly as shown in a FILE header." },
          line: { type: ["integer", "null"], description: "Line number in the numbered current file, or null if not certain." },
          title: { type: "string", description: "One sentence: what is wrong." },
          detail: {
            type: "string",
            description: "The concrete failure (what breaks, for whom, under what input), or the quoted rule and where it lives. 1-3 sentences.",
          },
          fix: { type: ["string", "null"], description: "The smallest change that fixes it, in one or two sentences." },
          rule: { type: "string", description: "The rubric section that owns this finding, e.g. 'correctness: auth on admin routes'." },
          preexisting: { type: "boolean", description: "True if the problem is in code this PR didn't change." },
        },
      },
    },
    statuses: {
      type: "array",
      description: "One entry for every open finding you were asked to re-check. Empty on a first review.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "status", "note"],
        properties: {
          id: { type: "string", description: "The finding id exactly as given, e.g. F3." },
          status: {
            type: "string",
            enum: ["fixed", "not_addressed", "unclear"],
            description: "Judged on the failure the finding describes: fixed if that failure no longer happens, even if some other problem remains in the same code.",
          },
          note: { type: "string", description: "One short sentence of evidence." },
        },
      },
    },
  },
} as const;

export const refuteOutputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["verdicts"],
  properties: {
    verdicts: {
      type: "array",
      description: "One verdict per finding, by its ref number.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["ref", "verdict", "severity", "reason"],
        properties: {
          ref: { type: "integer" },
          verdict: { type: "string", enum: ["upheld", "downgraded", "refuted"] },
          severity: {
            type: ["string", "null"],
            enum: [...SEVERITIES, null],
            description: "The corrected severity when downgraded, otherwise null.",
          },
          reason: { type: "string", description: "One or two sentences citing the code shown." },
        },
      },
    },
  },
} as const;
