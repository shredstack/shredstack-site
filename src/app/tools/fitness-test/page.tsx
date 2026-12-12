import type { Metadata } from "next";
import Link from "next/link";
import { getTool, toolPath } from "@/data/tools";
import { SectionHeading, ToolPage } from "@/components/tools/ToolPage";
import { FitnessTestApp } from "@/components/tools/fitness-test/FitnessTestApp";
import { PathChooser } from "@/components/tools/fitness-test/PathChooser";
import { getPublishedPosts } from "@/lib/blog/posts";
import { buildMetadata } from "@/lib/seo";
import { ORIGINAL_MIN_SCORE, ORIGINAL_TOTAL_QUOTE, SOURCES } from "@/lib/fitness-test/config";
import { MEASURABLE_SKILLS } from "@/lib/fitness-profile/population/config";
import { formatNumber } from "@/lib/fitness-test/scoring";

const tool = getTool("fitness-test")!;

export const metadata: Metadata = buildMetadata({
  title: tool.metaTitle,
  description: tool.metaDescription,
  path: toolPath(tool),
  ogImage: `${toolPath(tool)}/og`,
  ogImageAlt: `${tool.shortName}: ${tool.tagline}`,
});

// Re-render hourly so related-post links appear once a post is published.
export const revalidate = 3600;

/** Glassman's ten general physical skills, in the order "What Is Fitness?" (2002) lists them (SOURCES.whatIsFitness). */
const TEN_SKILLS = [
  { key: "cardio", label: "Cardiovascular/respiratory endurance" },
  { key: "stamina", label: "Stamina" },
  { key: "strength", label: "Strength" },
  { key: "flexibility", label: "Flexibility" },
  { key: "power", label: "Power" },
  { key: "speed", label: "Speed" },
  { key: "coordination", label: "Coordination" },
  { key: "agility", label: "Agility" },
  { key: "balance", label: "Balance" },
  { key: "accuracy", label: "Accuracy" },
] as const;

/** D-199, D-200: the skills results can score; the rest are low-confidence model estimates from movement readiness. */
const MEASURED = new Set<string>(MEASURABLE_SKILLS);

/** Under the quick answer: the framework the tool is built on, and which skills are only model estimates (D-170, D-205). */
function TenSkills() {
  return (
    <section aria-labelledby="ten-skills-heading" className="mt-6">
      <h2 id="ten-skills-heading" className="text-sm font-semibold uppercase tracking-wider text-surface-300">
        Built on the 10 general physical skills
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {TEN_SKILLS.map((s) => {
          const estimate = !MEASURED.has(s.key);
          return (
            <li
              key={s.key}
              className={`rounded-full border px-3 py-1 text-sm ${estimate ? "border-dashed border-surface-500 text-surface-300" : "border-accent-500/40 bg-accent-500/10 text-surface-100"}`}
            >
              {s.label}
              {estimate && <span className="sr-only"> (model estimate)</span>}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm text-surface-400">
        From CrossFit&apos;s{" "}
        <a href={SOURCES.whatIsFitness.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
          &ldquo;What Is Fitness?&rdquo;
        </a>{" "}
        (2002). Solid: scored from your results. Dashed: a rough model estimate from where you are on movements, until a result can measure it.{" "}
        <a href="#faq" className="text-accent-400 underline hover:text-accent-300">
          More in the FAQ
        </a>
      </p>
    </section>
  );
}

function WhyNotTheTable() {
  return (
    <section id="why-not-the-table" aria-labelledby="why-not-the-table-heading" className="scroll-mt-24">
      <SectionHeading id="why-not-the-table-heading">CrossFit&apos;s 5 &ldquo;How Fit Are You?&rdquo; tests, and why the original table doesn&apos;t fit most athletes</SectionHeading>
      <div className="space-y-4 text-surface-300 leading-relaxed">
        <p>
          The points table in{" "}
          <a href={SOURCES.hfay.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
            CrossFit&apos;s 2003 article
          </a>{" "}
          gives 4 to 20 points per test using absolute loads, reps and times. Its lowest band on test 1 is {formatNumber(ORIGINAL_MIN_SCORE[1][0])} (300 lb × 20 pull-ups), and on
          test 2 a {ORIGINAL_MIN_SCORE[2][0]} lb clean and jerk for 15 reps. There are no women&apos;s numbers, no bodyweight adjustment, and the scaled options it lists aren&apos;t
          scored.
        </p>
        <p>The article is upfront about who it was designed for:</p>
        <blockquote className="border-l-4 border-accent-500/60 pl-4 italic text-surface-200">
          &ldquo;Unfortunately this last consideration rendered the design troublesome for many who are other than already very fit and male. So, what we ended up with was a
          competition where the ability even to complete the test suggests a fairly advanced level of fitness.&rdquo;
        </blockquote>
        <blockquote className="border-l-4 border-accent-500/60 pl-4 italic text-surface-200">&ldquo;{ORIGINAL_TOTAL_QUOTE}&rdquo;</blockquote>
        <p>
          So landing outside the table says more about the table than about you. The test is still a great one, and the{" "}
          <a href={SOURCES.hfayReprint.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
            reprint
          </a>{" "}
          says why you do it: &ldquo;The key reason for completing the tests is to identify weaknesses in our fitness.&rdquo; That needs a yardstick that fits you, which is what
          the community percentiles and the profile are for.
        </p>
        <p>
          <Link href="/tools/fitness-test/methodology" className="font-medium text-accent-400 hover:text-accent-300">
            Methodology &amp; sources: every threshold, weight and assumption &rarr;
          </Link>
        </p>
      </div>
    </section>
  );
}

export default async function Page() {
  const publishedSlugs = new Set((await getPublishedPosts()).map((p) => p.slug));
  return (
    <ToolPage
      tool={tool}
      publishedSlugs={publishedSlugs}
      afterQuickAnswer={<TenSkills />}
      app={
        <>
          <PathChooser />
          <FitnessTestApp />
        </>
      }
      extra={<WhyNotTheTable />}
    />
  );
}
