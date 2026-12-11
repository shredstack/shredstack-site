/**
 * The movement libraries the import pipeline validates and scores against: every published, immutable
 * bundle (2027.02, 2027.01, 2026.12), imported statically so they ship with the page and the server
 * functions (no file-system reads at runtime).
 *
 * A profile scores against its own library version when it's one of these (D-147, D-156), so a profile
 * made with an earlier version, including one a browser imported and re-scores on every visit, scores
 * exactly as it did before the bump. Any other version scores against the current library, and the
 * review screen says the versions differ. tests/fitness-profile/bundled-library.test.ts fails when
 * LIBRARY_CONFIG.version moves on and these imports weren't updated.
 */
import current from "../../../public/data/movement-library/2027.02.json";
import previous from "../../../public/data/movement-library/2027.01.json";
import first from "../../../public/data/movement-library/2026.12.json";
import type { Bundle } from "@/lib/movement-library/schema";
import { buildLibraryView, type LibraryView } from "./library";

const BUNDLES = [current, previous, first] as unknown as Bundle[];
const views = new Map<string, LibraryView>();

export const BUNDLED_LIBRARY_VERSION = BUNDLES[0].version;
/** Library versions a profile may name and still score against its own library: every published one, newest first (D-156). */
export const ACCEPTED_LIBRARY_VERSIONS: readonly string[] = BUNDLES.map((b) => b.version);

/** The current library, or an accepted earlier version's. */
export function bundledLibrary(version: string = BUNDLED_LIBRARY_VERSION): LibraryView {
  const bundle = BUNDLES.find((b) => b.version === version);
  if (!bundle) throw new Error(`Movement library ${version} isn't bundled`);
  let view = views.get(version);
  if (!view) views.set(version, (view = buildLibraryView(bundle)));
  return view;
}

/** The library a profile scores against: its own version when accepted, else the current one (D-147). */
export const libraryFor = (version: string | null | undefined): LibraryView =>
  bundledLibrary(version && ACCEPTED_LIBRARY_VERSIONS.includes(version) ? version : BUNDLED_LIBRARY_VERSION);
