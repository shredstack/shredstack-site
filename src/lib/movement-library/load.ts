/**
 * Loads the movement library from YAML (src/data/movement-library), validates every file against its
 * Zod schema, then runs the cross-file rules in validate.ts. Any problem throws one
 * LibraryValidationError that lists every issue as "file:line field: message".
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { LineCounter, parseDocument, type Document } from "yaml";
import type { z } from "zod";
import { MovementSchema, TableFileSchemas, type Movement, type TableName, type Tables } from "./schema";
import { validateLibrary } from "./validate";

export const DEFAULT_LIBRARY_DIR = path.join(process.cwd(), "src", "data", "movement-library");

export interface Library {
  movements: Movement[];
  tables: Tables;
}

export class LibraryValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Movement library is invalid (${issues.length} issue${issues.length === 1 ? "" : "s"}):\n  - ${issues.join("\n  - ")}`);
    this.name = "LibraryValidationError";
  }
}

const TABLE_KEYS: Record<TableName, keyof Tables> = {
  abbreviations: "abbreviations",
  bands: "bands",
  "loaded-movements": "loaded_movements",
  "basic-movements": "basic_movements",
  lifts: "lifts",
  benchmarks: "benchmarks",
  signals: "signals",
  sources: "sources",
};

function formatPath(p: readonly PropertyKey[]): string {
  return p.reduce<string>((out, key) => (typeof key === "number" ? `${out}[${key}]` : out ? `${out}.${String(key)}` : String(key)), "");
}

/** The YAML line for a Zod issue path, walking up to the nearest node that exists. */
function lineFor(doc: Document, counter: LineCounter, issuePath: readonly PropertyKey[]): number | null {
  for (let n = issuePath.length; n >= 0; n--) {
    const node = n === 0 ? doc.contents : doc.getIn(issuePath.slice(0, n) as (string | number)[], true);
    const range = (node as { range?: [number, number, number] } | undefined)?.range;
    if (range) return counter.linePos(range[0]).line;
  }
  return null;
}

/** Parse + validate one YAML file. Returns the data, or pushes readable issues and returns null. */
export function parseYamlFile<T extends z.ZodType>(file: string, schema: T, issues: string[], label = file): z.infer<T> | null {
  const text = readFileSync(file, "utf8");
  const counter = new LineCounter();
  const doc = parseDocument(text, { lineCounter: counter, prettyErrors: true, uniqueKeys: true });
  if (doc.errors.length) {
    for (const e of doc.errors) issues.push(`${label}: YAML syntax: ${e.message.split("\n")[0]}`);
    return null;
  }
  const result = schema.safeParse(doc.toJS());
  if (result.success) return result.data;
  for (const issue of flattenUnions(result.error.issues)) {
    const line = lineFor(doc, counter, issue.path);
    const where = formatPath(issue.path);
    issues.push(`${label}${line ? `:${line}` : ""}${where ? ` ${where}` : ""}: ${issue.message}`);
  }
  return null;
}

type Issue = z.core.$ZodIssue;

/**
 * Zod reports a failed union (a ladder step vs a ref) as one "Invalid input". Replace it with the
 * issues from the branch that came closest to matching (fewest issues), so the message names the
 * actual field.
 */
function flattenUnions(issues: readonly Issue[]): Issue[] {
  return issues.flatMap((issue) => {
    if (issue.code !== "invalid_union" || !issue.errors.length) return [issue];
    const best = [...issue.errors].sort((a, b) => a.length - b.length)[0];
    return flattenUnions(best.map((sub) => ({ ...sub, path: [...issue.path, ...sub.path] }) as Issue));
  });
}

export function loadLibrary(dir: string = DEFAULT_LIBRARY_DIR): Library {
  const issues: string[] = [];
  const rel = (f: string) => path.relative(dir, f);

  const movementsDir = path.join(dir, "movements");
  const movementFiles = existsSync(movementsDir)
    ? readdirSync(movementsDir).filter((f) => f.endsWith(".yaml")).sort()
    : [];
  if (!movementFiles.length) issues.push(`movements/: no .yaml files found`);

  const movements: Movement[] = [];
  for (const name of movementFiles) {
    const file = path.join(movementsDir, name);
    const movement = parseYamlFile(file, MovementSchema, issues, rel(file));
    if (!movement) continue;
    if (`${movement.slug}.yaml` !== name) issues.push(`${rel(file)}: file name must be "${movement.slug}.yaml" (the slug)`);
    movements.push(movement);
  }

  const tables: Partial<Tables> = {};
  for (const name of Object.keys(TABLE_KEYS) as TableName[]) {
    const file = path.join(dir, "tables", `${name}.yaml`);
    if (!existsSync(file)) {
      issues.push(`tables/${name}.yaml: missing`);
      continue;
    }
    const data = parseYamlFile(file, TableFileSchemas[name], issues, rel(file));
    if (data) (tables as Record<string, unknown>)[TABLE_KEYS[name]] = data;
  }

  if (issues.length) throw new LibraryValidationError(issues);

  const library: Library = { movements, tables: tables as Tables };
  const ruleIssues = validateLibrary(library);
  if (ruleIssues.length) throw new LibraryValidationError(ruleIssues);
  return library;
}
