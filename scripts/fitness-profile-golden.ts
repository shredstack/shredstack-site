/**
 * Writes the fitness-profile golden snapshots (see tests/fitness-profile/golden.ts for what each set is
 * and when it may be regenerated). Synthetic fixtures only.
 *
 *   npx tsx scripts/fitness-profile-golden.ts --half1        # Half 1 (only for a deliberate Half 1 change)
 *   npx tsx scripts/fitness-profile-golden.ts --population   # population layer, fixtures A and B
 *   npx tsx scripts/fitness-profile-golden.ts --community-fixture  # the synthetic community table (made-up athletes)
 *   npx tsx scripts/fitness-profile-golden.ts --community    # population layer with that table (D-106)
 *
 * Reference tables are read from public/data/reference (never fetched).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { scoreProfile, type ReferenceTables } from "@/lib/fitness-profile/population";
import { BUNDLED_MANIFEST, fitnessTableVersions } from "@/lib/reference-data/attribution";
import { PUBLIC_DIR } from "@/lib/reference-data/config";
import { TableSchema } from "@/lib/reference-data/format";
import { libraryFor } from "@/lib/fitness-profile/bundled-library";
import { score } from "@/lib/fitness-profile/score";
import { serializeTable } from "@/lib/reference-data/format";
import { COMMUNITY_TABLE_ID } from "@/lib/fitness-profile/community/config";
import { parseCommunityTable } from "@/lib/fitness-profile/community/format";
import { communityFixtureTable, COMMUNITY_FIXTURE_PATH } from "../tests/community/fixture";
import { communityPath, CONTRACT_1_1_FIXTURES, GOLDEN_AS_OF, GOLDEN_ATHLETES, GOLDEN_DIR, HALF1_FIXTURES, half1Path, POPULATION_ATHLETES, POPULATION_FIXTURES, populationPath, readFixtureProfile } from "../tests/fitness-profile/golden";

const args = new Set(process.argv.slice(2));
mkdirSync(GOLDEN_DIR, { recursive: true });

if (args.has("--half1")) {
  for (const fixture of [...HALF1_FIXTURES, ...CONTRACT_1_1_FIXTURES]) {
    const profile = readFixtureProfile(fixture);
    const lib = libraryFor(profile.generator.library_version); // as the import page scores it (D-147)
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

if (args.has("--community-fixture")) {
  writeFileSync(COMMUNITY_FIXTURE_PATH, serializeTable(communityFixtureTable()));
  console.log(`wrote ${COMMUNITY_FIXTURE_PATH}`);
}

if (args.has("--population") || args.has("--community")) {
  const tables: ReferenceTables = {};
  for (const t of BUNDLED_MANIFEST.tables) {
    if (BUNDLED_MANIFEST.latest[t.table_id] !== t.version) continue;
    tables[t.table_id] = { status: "ok", table: TableSchema.parse(JSON.parse(readFileSync(`${PUBLIC_DIR}/${t.path}`, "utf8"))) };
  }
  for (const fixture of POPULATION_FIXTURES) {
    const profile = readFixtureProfile(fixture);
    const lib = libraryFor(profile.generator.library_version);
    const out: Record<string, unknown> = {};
    for (const [key, athlete] of Object.entries(POPULATION_ATHLETES)) out[key] = scoreProfile(profile, {}, athlete, lib, GOLDEN_AS_OF, tables).population;
    if (args.has("--population")) {
      writeFileSync(populationPath(fixture), `${JSON.stringify({ asOf: GOLDEN_AS_OF, tables: fitnessTableVersions(), results: out }, null, 2)}\n`);
      console.log(`wrote ${populationPath(fixture)}`);
    }
  }
  if (args.has("--community")) {
    const community = parseCommunityTable(JSON.parse(readFileSync(COMMUNITY_FIXTURE_PATH, "utf8")));
    const withCommunity: ReferenceTables = { ...tables, [COMMUNITY_TABLE_ID]: { status: "ok", table: community } };
    for (const fixture of POPULATION_FIXTURES) {
      const profile = readFixtureProfile(fixture);
      const lib = libraryFor(profile.generator.library_version);
      const out: Record<string, unknown> = {};
      for (const [key, athlete] of Object.entries(POPULATION_ATHLETES)) out[key] = scoreProfile(profile, {}, athlete, lib, GOLDEN_AS_OF, withCommunity).population;
      writeFileSync(communityPath(fixture), `${JSON.stringify({ asOf: GOLDEN_AS_OF, tables: { ...fitnessTableVersions(), [COMMUNITY_TABLE_ID]: community.version }, results: out }, null, 2)}\n`);
      console.log(`wrote ${communityPath(fixture)}`);
    }
  }
}
