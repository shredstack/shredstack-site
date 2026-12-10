import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_LIBRARY_DIR, loadLibrary, type Library } from "@/lib/movement-library/load";
import { isRef, type LadderStep, type Movement } from "@/lib/movement-library/schema";

let base: Library | null = null;

/** A fresh deep copy of the real library, safe to mutate in a test. */
export function cloneLibrary(): Library {
  base ??= loadLibrary();
  return structuredClone(base);
}

export function movement(lib: Library, slug: string): Movement {
  const m = lib.movements.find((x) => x.slug === slug);
  if (!m) throw new Error(`no movement ${slug}`);
  return m;
}

export function step(lib: Library, id: string): LadderStep {
  for (const m of lib.movements) for (const e of m.ladder) if (!isRef(e) && e.id === id) return e;
  throw new Error(`no step ${id}`);
}

/** Copy the real YAML data into a temp dir so a test can break one file. */
export function copyDataDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "movement-library-"));
  cpSync(DEFAULT_LIBRARY_DIR, dir, { recursive: true });
  return dir;
}
