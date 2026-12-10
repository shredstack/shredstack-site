/**
 * The movement library the import pipeline validates and scores against: the published, immutable
 * bundle for LIBRARY_CONFIG.version, imported statically so it ships with the page and the server
 * functions (no file-system reads at runtime). tests/fitness-profile/library.test.ts fails when
 * LIBRARY_CONFIG.version moves on and this import wasn't updated.
 */
import bundle from "../../../public/data/movement-library/2026.12.json";
import type { Bundle } from "@/lib/movement-library/schema";
import { buildLibraryView, type LibraryView } from "./library";

let view: LibraryView | null = null;

export const BUNDLED_LIBRARY_VERSION = (bundle as unknown as Bundle).version;

export function bundledLibrary(): LibraryView {
  view ??= buildLibraryView(bundle as unknown as Bundle);
  return view;
}
