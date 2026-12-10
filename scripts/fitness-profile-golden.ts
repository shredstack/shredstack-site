/**
 * Writes the fitness-profile golden snapshots (see tests/fitness-profile/golden.ts for what each set is
 * and when it may be regenerated). Synthetic fixtures only.
 *
 *   npx tsx scripts/fitness-profile-golden.ts --half1        # Half 1 (only for a deliberate Half 1 change)
 *   npx tsx scripts/fitness-profile-golden.ts --population   # population layer, fixtures A and B
 *
 * Reference tables are read from public/data/reference (never fetched).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { scoreProfile, type ReferenceTables } from "@/lib/fitness-profile/population";
import { BUNDLED_MANIFEST } from "@/lib/reference-data/attribution";
import { PUBLIC_DIR } from "@/lib/reference-data/config";
import { TableSchema } from "@/lib/reference-data/format";
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { score } from "@/lib/fitness-profile/score";
import { GOLDEN_AS_OF, GOLDEN_ATHLETES, GOLDEN_DIR, HALF1_FIXTURES, half1Path, POPULATION_ATHLETES, POPULATION_FIXTURES, populationPath, readFixtureProfile } from "../tests/fitness-profile/golden";

const args = new Set(process.argv.slice(2));
const lib = bundledLibrary();
mkdirSync(GOLDEN_DIR, { recursive: true });

if (args.has("--half1")) {
  for (const fixture of HALF1_FIXTURES) {
    const profile = readFixtureProfile(fixture);
    const out: Record<string, unknown> = {};
    for (const [key, athlete] of Object.entries(GOLDEN_ATHLETES)) {
      const result: Partial<ReturnType<typeof score>> = score(profile, {}, athlete, lib, GOLDEN_AS_OF);
      delete result.modelVersion;
      out[key] = result;
    }
    writeFileSync(half1Path(fixture), `${JSON.stringify({ asOf: GOLDEN_AS_OF, results: out }, null, 2)}\n`);
    console.log(`wrote ${half1Path(fixture)}`);
  }
}

if (args.has("--population")) {
  const tables: ReferenceTables = {};
  for (const t of BUNDLED_MANIFEST.tables) {
    if (BUNDLED_MANIFEST.latest[t.table_id] !== t.version) continue;
    tables[t.table_id] = { status: "ok", table: TableSchema.parse(JSON.parse(readFileSync(`${PUBLIC_DIR}/${t.path}`, "utf8"))) };
  }
  for (const fixture of POPULATION_FIXTURES) {
    const profile = readFixtureProfile(fixture);
    const out: Record<string, unknown> = {};
    for (const [key, athlete] of Object.entries(POPULATION_ATHLETES)) out[key] = scoreProfile(profile, {}, athlete, lib, GOLDEN_AS_OF, tables).population;
    writeFileSync(populationPath(fixture), `${JSON.stringify({ asOf: GOLDEN_AS_OF, tables: BUNDLED_MANIFEST.latest, results: out }, null, 2)}\n`);
    console.log(`wrote ${populationPath(fixture)}`);
  }
}
