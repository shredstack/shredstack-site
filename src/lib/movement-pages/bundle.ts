/**
 * The published movement library bundle the pages are built from (D-124): imported statically, so the pages
 * are generated at build time from the immutable file and never read the file system or a database at
 * runtime. Server-only in practice: client components get plain props, never this module.
 */
import bundle from "../../../public/data/movement-library/2026.12.json";
import type { Bundle } from "@/lib/movement-library/schema";
import type { MovementLibrarySource } from "./view";

export const bundledMovementLibrary = (): MovementLibrarySource => bundle as unknown as Bundle;
