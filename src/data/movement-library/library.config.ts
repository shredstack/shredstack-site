/**
 * Movement library release settings (spec §3). Bump `version` for any data change once the current
 * version is on main: patch (2026.12.1) for new aliases, copy fixes or sources; a new month
 * (2027.01) for new movements, new steps or changed difficulty values. Add a CHANGELOG.md entry
 * every time. Published versioned files are immutable, and the build refuses to overwrite them.
 */
export const LIBRARY_CONFIG = {
  library: "shredstack.movement-library",
  version: "2027.02",
  /** Shape version of the bundle (the Zod schemas in src/lib/movement-library/schema.ts). 1.1 adds basic_movements (D-151). */
  schema_version: "1.1",
  /** Fixed per version (not the clock) so rebuilding gives identical bytes. Set when you bump. */
  generated_at: "2026-12-11T00:00:00Z",
  /** The fitness-profile contract this library pairs with (src/lib/contracts). */
  fitness_profile_schema_version: "1.2",
  base_url: "https://www.shredstack.net",
  changelog: "src/data/movement-library/CHANGELOG.md",
} as const;

export type LibraryConfig = typeof LIBRARY_CONFIG;
