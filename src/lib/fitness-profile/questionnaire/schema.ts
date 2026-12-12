/**
 * The questionnaire's config shape (plans/questionnaire.md "Item bank"), validated with zod when the config
 * in src/data/questionnaire/ is loaded. The config's library slugs, gate targets and source ids are checked
 * against the library and the source registries by tests/questionnaire/config.test.ts.
 */
import { z } from "zod";
import { MICRO_TEST_IDS, PERSONAS } from "../athlete/local";

export const MODULE_IDS = ["about", "strength", "engine", "gymnastics", "benchmarks", "strength_plus", "gymnastics_plus", "tests"] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

/** The modules the core stop rule needs one visited item in (plans/questionnaire.md "Core stop rule"). */
export const STOP_RULE_MODULES: readonly ModuleId[] = ["strength", "engine", "gymnastics"];

export const ABOUT_KINDS = ["persona", "sex", "age", "bodyweight", "training_days", "training_age"] as const;
export type AboutKind = (typeof ABOUT_KINDS)[number];

/** Phase 5 PR C (D-202): the quick tests' readiness check, and the tests themselves. Only in the "tests" module. */
export const TEST_KINDS = ["readiness", "micro_test"] as const;

export const ITEM_KINDS = [...ABOUT_KINDS, "lift", "benchmark", "ladder", "gate", ...TEST_KINDS] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

const Id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "kebab-case").max(38);

export const ModuleSchema = z.strictObject({
  id: z.enum(MODULE_IDS),
  label: z.string().min(1).max(40),
  /** Core modules are asked in the flow; deep dives only when opened or suggested. */
  core: z.boolean(),
});

export const WhySchema = z.strictObject({
  /** One line: what the answer is used for. */
  text: z.string().min(1).max(200),
  /** Source ids from the reference-data registry or the movement library's sources table. */
  sources: z.array(z.string().min(1)).min(1).max(3),
});

export const ItemSchema = z
  .strictObject({
    id: Id,
    module: z.enum(MODULE_IDS),
    kind: z.enum(ITEM_KINDS),
    /** Library slug for lift, benchmark and ladder items. */
    slug: z.string().optional(),
    prompt: z.string().min(1).max(140),
    why: WhySchema,
    /** Initial importance, 1–5. ShredStack judgment until calibration (plans/questionnaire.md). */
    base_value: z.number().min(1).max(5),
    /** Per persona, 0–1; unlisted personas are 1. ShredStack judgment. */
    relevance: z.partialRecord(z.enum(PERSONAS), z.number().min(0).max(1)).default({}),
    /** Rough time to answer. ShredStack judgment. */
    est_seconds: z.number().int().min(3).max(120),
    /** Gate items: the item ids a pick unlocks. */
    options: z.array(Id).optional(),
    /** Only eligible when this gate's picks include this item. */
    requires: z.strictObject({ gate: Id }).optional(),
    /** micro_test items: which test (athlete/local.ts MICRO_TEST_IDS). */
    test: z.enum(MICRO_TEST_IDS).optional(),
  })
  .superRefine((item, ctx) => {
    const needsSlug = item.kind === "lift" || item.kind === "benchmark" || item.kind === "ladder";
    if (needsSlug && !item.slug) ctx.addIssue({ code: "custom", message: `${item.id}: ${item.kind} items need a slug` });
    if (!needsSlug && item.slug) ctx.addIssue({ code: "custom", message: `${item.id}: only lift, benchmark and ladder items have a slug` });
    if (item.kind === "gate" && !item.options?.length) ctx.addIssue({ code: "custom", message: `${item.id}: a gate needs options` });
    if (item.kind !== "gate" && item.options) ctx.addIssue({ code: "custom", message: `${item.id}: only gates have options` });
    const isAbout = (ABOUT_KINDS as readonly string[]).includes(item.kind);
    if (isAbout !== (item.module === "about")) ctx.addIssue({ code: "custom", message: `${item.id}: About you kinds belong to the about module, and only there` });
    const isTest = (TEST_KINDS as readonly string[]).includes(item.kind);
    if (isTest !== (item.module === "tests")) ctx.addIssue({ code: "custom", message: `${item.id}: test kinds belong to the tests module, and only there` });
    if ((item.kind === "micro_test") !== Boolean(item.test)) ctx.addIssue({ code: "custom", message: `${item.id}: micro_test items, and only they, name a test` });
    if (isTest && item.requires) ctx.addIssue({ code: "custom", message: `${item.id}: tests follow the readiness check, not a gate` });
  });

export const QuestionnaireConfigSchema = z
  .strictObject({
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    modules: z.array(ModuleSchema).min(1),
    items: z.array(ItemSchema).min(1),
  })
  .superRefine((c, ctx) => {
    const ids = new Set<string>();
    for (const i of c.items) {
      if (ids.has(i.id)) ctx.addIssue({ code: "custom", message: `duplicate item id ${i.id}` });
      ids.add(i.id);
    }
    const modules = new Set(c.modules.map((m) => m.id));
    if (modules.size !== c.modules.length) ctx.addIssue({ code: "custom", message: "duplicate module id" });
    for (const i of c.items) {
      if (!modules.has(i.module)) ctx.addIssue({ code: "custom", message: `${i.id}: unknown module ${i.module}` });
      for (const o of i.options ?? []) {
        const target = c.items.find((x) => x.id === o);
        if (!target) ctx.addIssue({ code: "custom", message: `${i.id}: unknown option ${o}` });
        else if (target.requires?.gate !== i.id) ctx.addIssue({ code: "custom", message: `${o} must require gate ${i.id}` });
      }
      if (i.requires) {
        const gate = c.items.find((x) => x.id === i.requires!.gate);
        if (!gate || gate.kind !== "gate" || !gate.options?.includes(i.id)) ctx.addIssue({ code: "custom", message: `${i.id}: requires a gate that lists it` });
      }
    }
  });

export type QuestionnaireModule = z.infer<typeof ModuleSchema>;
export type QuestionnaireItem = z.infer<typeof ItemSchema>;
export type QuestionnaireConfig = z.infer<typeof QuestionnaireConfigSchema>;
