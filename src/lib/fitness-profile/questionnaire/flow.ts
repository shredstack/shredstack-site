/**
 * The questionnaire's flow state, kept on the device in its own key (D-091). Item ids and statuses only:
 * every value lives in the shared answer stores (ft.athlete.v1's "About you", ft.selfReport.v1's entries),
 * so manual entry stays the edit-all-answers table. Never sent anywhere. Pure.
 */
import { z } from "zod";
import { MODULE_IDS } from "./schema";

export const QUESTIONNAIRE_KEY = "ft.questionnaire.v1";

/**
 * How a visited item was left. "answered" is also implied by a value in the answer stores, so an item typed
 * into manual entry counts as answered without a status here.
 */
export const FLOW_STATUSES = ["answered", "dont_know", "never_tried", "skipped"] as const;
export type FlowStatus = (typeof FLOW_STATUSES)[number];

const ItemId = z.string().regex(/^[a-z0-9-]{1,38}$/);

export const FlowStateSchema = z.object({
  version: z.literal(1),
  statuses: z.record(ItemId, z.enum(FLOW_STATUSES)),
  /** Gate item id → the follow-up item ids picked. */
  gates: z.record(ItemId, z.array(ItemId).max(20)),
  /** Deep-dive modules the athlete opened. */
  opened: z.array(z.enum(MODULE_IDS)).max(MODULE_IDS.length),
  /** Items in the order they were visited (for Back). */
  order: z.array(ItemId).max(200),
  /** "Answer N more to sharpen …": the items to ask next, in order (D-093). */
  focus: z.array(ItemId).max(20).default([]),
  /** Gap-filling: the items asked in this gap-fill session (D-097). */
  gap_asked: z.array(ItemId).max(50).default([]),
  /**
   * The quick tests' readiness check (D-202): "clear" when nothing on its list applies today, "stop" when something
   * does (the tests are skipped). Only the outcome is kept, never which item applied (D-092).
   */
  readiness: z.enum(["clear", "stop"]).nullable().default(null),
  updated_at: z.string().max(40),
});
export type FlowState = z.infer<typeof FlowStateSchema>;

export const emptyFlow = (nowIso: string): FlowState => ({ version: 1, statuses: {}, gates: {}, opened: [], order: [], focus: [], gap_asked: [], readiness: null, updated_at: nowIso });

/** A stored flow state, or null when there's none or it doesn't parse (a broken key never breaks the page). */
export function parseFlow(raw: unknown): FlowState | null {
  const p = FlowStateSchema.safeParse(raw);
  return p.success ? p.data : null;
}

/**
 * Record a visit: the status, and the item at the end of the visit order. A revisited item (Back, or Edit
 * from the summary) keeps its place: Next after Back walks forward through that order, so moving the item
 * to the end would send Next back to an earlier question, over and over.
 */
export function visit(flow: FlowState, itemId: string, status: FlowStatus, nowIso: string, gapMode = false): FlowState {
  return {
    ...flow,
    statuses: { ...flow.statuses, [itemId]: status },
    order: flow.order.includes(itemId) ? flow.order : [...flow.order, itemId],
    focus: flow.focus.filter((x) => x !== itemId),
    gap_asked: gapMode && !flow.gap_asked.includes(itemId) ? [...flow.gap_asked, itemId] : flow.gap_asked,
    updated_at: nowIso,
  };
}

/** Whether there's anything to resume. */
export const hasProgress = (flow: FlowState | null) => Boolean(flow && flow.order.length > 0);
