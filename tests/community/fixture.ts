/**
 * The synthetic community table the community goldens use (tests/fixtures/community/community-synthetic.json).
 * Made by the real aggregator from made-up athletes with evenly spread values, so it exercises full rows,
 * early reads, bodyweight bands, a 60+ row, a singles-only lift, rounds + reps and calories. No real data.
 * Regenerate with `npx tsx scripts/fitness-profile-golden.ts --community-fixture` and review the diff.
 */
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { buildCommunityTable, type CommunityInputRow } from "@/lib/fitness-profile/community/aggregate";
import type { ReferenceTable } from "@/lib/reference-data/format";
import { athlete, benchRow, liftRow, type Athlete } from "./helpers";

export const COMMUNITY_FIXTURE_PATH = "tests/fixtures/community/community-synthetic.json";
export const COMMUNITY_FIXTURE_BUILT = "2026-12-11";
export const COMMUNITY_FIXTURE_VERSION = "2026.12.1";

let next = 1;
function group(n: number, o: Partial<Athlete>, make: (a: Athlete, i: number) => CommunityInputRow): CommunityInputRow[] {
  const out: CommunityInputRow[] = [];
  for (let i = 0; i < n; i++) out.push(make(athlete(next++, o), i));
  return out;
}
/** Evenly spread from lo to hi over n people. */
const spread = (lo: number, hi: number, n: number, i: number) => Math.round((lo + ((hi - lo) * i) / Math.max(1, n - 1)) * 10) / 10;

export function communityFixtureRows(): CommunityInputRow[] {
  next = 1;
  const F35 = { sex: "female" as const, ageGroup: "35-39" };
  const M60 = { sex: "male" as const, ageGroup: "60+", bodyweightLb: 185 };
  return [
    // Full rows with a bodyweight band for the golden athlete (women 35–39, 140 lb).
    ...group(45, { ...F35, bodyweightLb: 140 }, (a, i) => liftRow(a, "front-squat", spread(95, 215, 45, i))),
    ...group(35, M60, (a, i) => liftRow(a, "front-squat", spread(135, 285, 35, i), { reps: 3 })),
    ...group(40, { ...F35, bodyweightLb: 145 }, (a, i) => liftRow(a, "clean", spread(75, 185, 40, i))),
    ...group(40, { ...F35, bodyweightLb: 138 }, (a, i) => liftRow(a, "power-snatch", spread(55, 135, 40, i))),
    ...group(36, F35, (a, i) => benchRow(a, "row-2000m", spread(420, 600, 36, i))),
    ...group(32, M60, (a, i) => benchRow(a, "row-2000m", spread(410, 560, 32, i))),
    // Early reads (all ages only).
    ...group(20, { ...F35, ageGroup: "18-34", bodyweightLb: 150 }, (a, i) => liftRow(a, "strict-press", spread(55, 115, 20, i))),
    ...group(15, F35, (a, i) => benchRow(a, "cindy", (10 + Math.floor(i / 2)) * 1000 + ((i * 7) % 30), { unit: "rounds_reps" })),
    ...group(14, { ...F35, ageGroup: "40-44" }, (a, i) => benchRow(a, "fran", spread(190, 520, 14, i))),
    ...group(12, M60, (a, i) => liftRow(a, "power-snatch", spread(75, 155, 12, i))),
    // Context lines where a reference exists.
    ...group(40, { ...F35, bodyweightLb: 142 }, (a, i) => liftRow(a, "back-squat", spread(115, 275, 40, i))),
    ...group(31, { ...M60, ageGroup: "55-59" }, (a, i) => benchRow(a, "run-5k", spread(1260, 2100, 31, i))),
    ...group(13, F35, (a, i) => benchRow(a, "bike-max-cal-1min", spread(14, 32, 13, i), { unit: "calories" })),
    // Never counted: self-reports, an older consent card, under 13.
    ...group(30, { ...F35, bodyweightLb: 140 }, (a) => liftRow(a, "front-squat", 400, { provenance: "self_report", sourceKind: "manual" })),
    ...group(30, { ...F35, consentVersion: "2026-12-10.draft" }, (a) => liftRow(a, "strict-press", 300)),
    ...group(30, { ...F35, ageGroup: "u18", age: 12 }, (a) => liftRow(a, "strict-press", 300)),
  ];
}

export function communityFixtureTable(): ReferenceTable {
  const { table } = buildCommunityTable(communityFixtureRows(), { built: COMMUNITY_FIXTURE_BUILT, version: COMMUNITY_FIXTURE_VERSION }, bundledLibrary());
  if (!table) throw new Error("the synthetic community table is empty");
  return table;
}
