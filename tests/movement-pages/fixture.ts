/** A small synthetic library for the movement-page tests (no real data). */
import type { MovementLibrarySource } from "@/lib/movement-pages/view";

const src = (id: string) => ({ id, title: `Title ${id}`, publisher: `Publisher ${id}`, url: `https://example.com/${id}`, accessed: "2026-12-10" });

export function syntheticLibrary(): MovementLibrarySource {
  return {
    version: "2099.01",
    tables: { sources: [src("s-alpha"), src("s-beta"), src("s-gamma"), src("s-unused")] },
    movements: [
      {
        slug: "alpha-pull",
        prefix: "ap",
        name: "Alpha pull",
        aliases: ["alpha pull", "zz pull"],
        abbreviations: ["ap"],
        category: "pull",
        domains: { strength: 1 },
        rx: { step_id: "ap.full", standard: "Pull all the way up.", notes: "A synthetic note." },
        ladder: [
          { id: "ap.easy", name: "Easy pull", difficulty: 20, is_rx: false, aliases: ["easy pull", "green band"], cue: "Easy cue." },
          { id: "ap.old", name: "Old pull", difficulty: 40, is_rx: false, aliases: [], deprecated: true, replaced_by: "ap.mid" },
          { id: "ap.mid", name: "Mid pull", difficulty: 60, is_rx: false, aliases: ["mid pull"] },
          { id: "ap.full", name: "Full pull", difficulty: 100, is_rx: true, aliases: ["full pull"], cue: "Full cue." },
          { id: "ap.full-alt", name: "Full pull, other grip", difficulty: 100, is_rx: true, variant_of: "ap.full", aliases: [], cue: "Alt cue." },
          { id: "ap.hard", name: "Hard pull", difficulty: 120, is_rx: false, beyond_rx: true, aliases: [], cue: "Hard cue." },
        ],
        prerequisites: [{ label: "Hangs", target: "30 seconds", evidence: "coach-consensus", source_id: "s-gamma" }],
        drills: [{ name: "Hang drill", note: "Hang a while.", source_id: "s-gamma" }, { name: "Plain drill" }],
        sources: ["s-alpha", "s-beta"],
        status: "published",
      },
      {
        slug: "beta-push",
        prefix: "bp",
        name: "Beta push",
        aliases: ["beta push"],
        abbreviations: [],
        category: "push",
        domains: { strength: 1 },
        rx: { step_id: "bp.full", standard: "Push all the way." },
        ladder: [
          { ref: "ap.easy", difficulty: 10 },
          { id: "bp.full", name: "Full push", difficulty: 100, is_rx: true, aliases: [], cue: "Push cue." },
        ],
        prerequisites: [],
        sources: ["s-beta"],
        status: "published",
      },
      {
        slug: "gamma-draft",
        prefix: "gd",
        name: "Gamma draft",
        aliases: [],
        abbreviations: [],
        category: "core",
        domains: { strength: 1 },
        rx: { step_id: "gd.full", standard: "Draft." },
        ladder: [{ id: "gd.full", name: "Draft step", difficulty: 100, is_rx: true, aliases: [] }],
        prerequisites: [],
        sources: ["s-alpha"],
        status: "draft",
      },
    ],
  };
}
