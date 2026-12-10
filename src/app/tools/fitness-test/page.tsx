import type { Metadata } from "next";
import Link from "next/link";
import { getTool, toolPath } from "@/data/tools";
import { SectionHeading, ToolPage } from "@/components/tools/ToolPage";
import { FitnessTestApp } from "@/components/tools/fitness-test/FitnessTestApp";
import { ImportEntryCard } from "@/components/tools/fitness-test/import/ImportEntryCard";
import { getPublishedPosts } from "@/lib/blog/posts";
import { buildMetadata } from "@/lib/seo";
import { ORIGINAL_MIN_SCORE, ORIGINAL_TOTAL_QUOTE, SOURCES } from "@/lib/fitness-test/config";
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

function WhyNotTheTable() {
  return (
    <section id="why-not-the-table" aria-labelledby="why-not-the-table-heading" className="scroll-mt-24">
      <SectionHeading id="why-not-the-table-heading">Why the original table doesn&apos;t work for most athletes</SectionHeading>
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
      app={
        <>
          <ImportEntryCard />
          <FitnessTestApp />
        </>
      }
      extra={<WhyNotTheTable />}
    />
  );
}
