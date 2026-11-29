// Lets the scripts/check-*.mjs known-answer checks import the app's TypeScript modules with
// Node's built-in type stripping (Node 22.6+): maps "@/..." to src/ and adds the ".ts"
// extension Node needs for extensionless relative imports. No dependencies.
import { register } from "node:module";

register(
  "data:text/javascript," +
    encodeURIComponent(`
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const SRC = new URL("../../src/", ${JSON.stringify(import.meta.url)});
export async function resolve(specifier, context, next) {
  let spec = specifier;
  if (spec.startsWith("@/")) spec = new URL(spec.slice(2), SRC).href;
  if (spec.startsWith(".") || spec.startsWith("file:")) {
    const base = spec.startsWith("file:") ? spec : new URL(spec, context.parentURL).href;
    if (!/\\.[cm]?[jt]sx?$/.test(base)) {
      for (const ext of [".ts", ".tsx", "/index.ts"]) {
        if (existsSync(fileURLToPath(base + ext))) return next(base + ext, context);
      }
    }
    return next(base, context);
  }
  return next(spec, context);
}
`)
);
