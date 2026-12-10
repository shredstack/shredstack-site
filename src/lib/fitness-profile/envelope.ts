/**
 * Upload envelope (decision D9). An uploaded file may be the bare profile, or exactly the MCP's
 * send_fitness_profile file-mode response: { mode: "file", filename, profile, note, warning?,
 * unanswered_items? }. In that case the inner `profile` is unwrapped and validated strictly. Anything
 * else is passed through unchanged (and layer 1 decides). The import endpoint accepts only the bare profile.
 */

const ENVELOPE_KEYS = new Set(["mode", "filename", "profile", "note", "warning", "unanswered_items"]);
const REQUIRED = ["mode", "filename", "profile", "note"];

export interface Unwrapped {
  value: unknown;
  /** Set when the file was the MCP's envelope. */
  envelope: { unansweredItems: number | null; warning: string | null } | null;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function unwrapEnvelope(value: unknown): Unwrapped {
  if (!isObject(value)) return { value, envelope: null };
  const keys = Object.keys(value);
  const isEnvelope =
    value.mode === "file" &&
    REQUIRED.every((k) => k in value) &&
    keys.every((k) => ENVELOPE_KEYS.has(k)) &&
    typeof value.filename === "string" &&
    typeof value.note === "string" &&
    isObject(value.profile);
  if (!isEnvelope) return { value, envelope: null };
  return {
    value: value.profile,
    envelope: {
      unansweredItems: typeof value.unanswered_items === "number" ? value.unanswered_items : null,
      warning: typeof value.warning === "string" ? value.warning : null,
    },
  };
}
