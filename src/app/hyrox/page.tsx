import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { HYROX_RACE_LIST } from "@/lib/hyroxCheer/races";
import { formatDateLong } from "@/lib/hyroxCheer/time";
import { getTool, toolPath, type Tool } from "@/data/tools";
import { POST_SLUGS } from "@/data/posts";
import { getPublishedPosts } from "@/lib/blog/posts";
import { SarahTodo } from "@/components/SarahTodo";
import { AccessBadge, POST_TITLES } from "@/components/tools/ToolPage";

// Re-render hourly so related posts appear once published.
export const revalidate = 3600;

const HYROX_TOOL_SLUGS = ["hyrox-readiness", "hyrox-tracker", "pushpress-ai-connector"];

export const metadata: Metadata = buildMetadata({
  title: "HYROX: Races, Tools & Training",
  description:
    "Sarah's HYROX races and live cheer cards, plus free HYROX tools: a CrossFit-to-HYROX readiness check, a 24-week training tracker and a PushPress connector for Claude and ChatGPT.",
  path: "/hyrox",
});

export default async function HyroxPage() {
  const hyroxTools = HYROX_TOOL_SLUGS.map(getTool).filter((t): t is Tool => Boolean(t));
  const published = new Set((await getPublishedPosts()).map((p) => p.slug));
  const relatedPosts = [POST_SLUGS.pushpress].filter((slug) => published.has(slug));

  return (
    <div className="py-16">
      <div className="section-container">
        <div className="max-w-3xl mb-12">
          <h1 className="text-4xl font-bold text-white mb-4">
            <span className="text-gradient-rainbow">HYROX</span>: races, tools &amp; training
          </h1>
          <p className="text-xl text-surface-300">
            I came to HYROX from CrossFit. This is where my races live, plus the free tools I built to train
            for them.
          </p>
        </div>

        <section aria-labelledby="story-heading" className="mb-12 max-w-3xl">
          <h2 id="story-heading" className="text-2xl font-bold text-white mb-3">My HYROX story so far</h2>
          <p className="text-surface-300">
            My official results live on{" "}
            <a
              href="https://www.hyresult.com/athlete/sarah-dorich"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-400 underline hover:text-accent-300"
            >
              HyResult
            </a>
            , and every race I&apos;ve tracked live is in the cheer cards below.
          </p>
          <SarahTodo className="mt-4">
            [SARAH: my HYROX story so far: races done, division, result link.]
          </SarahTodo>
        </section>

        <section aria-labelledby="tools-heading" className="mb-12">
          <h2 id="tools-heading" className="text-2xl font-bold text-white mb-6">HYROX &amp; CrossFit tools</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {hyroxTools.map((tool) => (
              <Link key={tool.slug} href={toolPath(tool)} className="card group block p-6">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-3xl" aria-hidden="true">{tool.emoji}</span>
                  <AccessBadge tool={tool} />
                </div>
                <h3 className="mt-3 text-lg font-semibold text-white group-hover:text-accent-400 transition-colors">
                  {tool.shortName}
                </h3>
                <p className="mt-1 text-sm text-surface-400">{tool.tagline}</p>
              </Link>
            ))}
          </div>
        </section>

        {relatedPosts.length > 0 && (
          <section aria-labelledby="posts-heading" className="mb-12">
            <h2 id="posts-heading" className="text-2xl font-bold text-white mb-6">Related posts</h2>
            <ul className="space-y-3">
              {relatedPosts.map((slug) => (
                <li key={slug}>
                  <Link href={`/blog/${slug}`} className="text-accent-400 hover:text-accent-300 font-medium">
                    {POST_TITLES[slug]} &rarr;
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="text-2xl font-bold text-white mb-6">Race cheer cards</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {HYROX_RACE_LIST.map((race) => (
              <Link
                key={race.slug}
                href={`/hyrox/${race.slug}`}
                className="card p-6 relative overflow-hidden group hover:border-surface-600 transition-colors"
              >
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rainbow-orange to-rainbow-yellow" />
                <div className="text-4xl mb-4">🏁</div>
                <h3 className="text-lg font-semibold text-white mb-2 group-hover:text-accent-400 transition-colors">
                  {race.eventLabel}
                </h3>
                <p className="text-surface-400 text-sm">
                  {formatDateLong(new Date(race.startISO), race.timeZone)}
                </p>
                <div className="mt-4 inline-flex items-center text-accent-400 text-sm font-medium">
                  Open cheer card
                  <svg
                    className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M17 8l4 4m0 0l-4 4m4-4H3"
                    />
                  </svg>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
