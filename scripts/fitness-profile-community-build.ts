/**
 * Runs the nightly community build once, by hand, against the database in .env.local (the dev branch).
 * The same code the daily cron runs (src/lib/fitness-profile/community/build.ts); prints only its counts line.
 *
 *   npx dotenv -e .env.local -- npx tsx scripts/fitness-profile-community-build.ts --dev [--keep N]
 *
 * `--dev` is required: it's your confirmation that .env.local points at the dev branch. Never run this against
 * production; production builds only in the cron. `--keep` overrides COMMUNITY_KEEP_SNAPSHOTS (e.g. 1 after a
 * test clean-up, so only the newest, empty snapshot remains).
 */
import { bundledLibrary } from "@/lib/fitness-profile/bundled-library";
import { communityLogLine, runCommunityBuild } from "@/lib/fitness-profile/community/build";
import { COMMUNITY_KEEP_SNAPSHOTS } from "@/lib/fitness-profile/community/config";
import { postgresCommunityStore } from "@/lib/fitness-profile/community-store";

const args = process.argv.slice(2);
if (!args.includes("--dev")) {
  console.error("Refusing to run without --dev (confirm .env.local targets the dev branch first).");
  process.exit(2);
}
const keepAt = args.indexOf("--keep");
const keep = keepAt >= 0 ? Number(args[keepAt + 1]) : COMMUNITY_KEEP_SNAPSHOTS;
if (!Number.isInteger(keep) || keep < 1) {
  console.error("--keep must be a whole number of at least 1");
  process.exit(2);
}

runCommunityBuild(postgresCommunityStore, Date.now(), bundledLibrary(), keep).then(
  (r) => console.log(communityLogLine(r)),
  () => {
    console.error("fitness-profile community: failed");
    process.exit(1);
  }
);
