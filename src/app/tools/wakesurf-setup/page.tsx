import type { Metadata } from "next";
import { getTool, toolPath } from "@/data/tools";
import { ToolPage, SectionHeading } from "@/components/tools/ToolPage";
import { WakesurfCalculator } from "@/components/tools/WakesurfCalculator";
import { getPublishedPosts } from "@/lib/blog/posts";
import { buildMetadata } from "@/lib/seo";
import { DEFAULT_WAKE_INPUT, WAKESURF_SOURCES, type WakeSourceId } from "@/lib/tools/wakesurf";

const tool = getTool("wakesurf-setup")!;

export const metadata: Metadata = buildMetadata({
  title: tool.metaTitle,
  description: tool.metaDescription,
  path: toolPath(tool),
  ogImage: `${toolPath(tool)}/og`,
  ogImageAlt: `${tool.shortName}: ${tool.tagline}`,
});

// Re-render hourly so related-post links appear once a post is published.
export const revalidate = 3600;

function S({ id }: { id: WakeSourceId }) {
  const s = WAKESURF_SOURCES[id];
  return (
    <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
      {s.label.split(":")[0]}
    </a>
  );
}

function EmbedSnippet() {
  const snippet = `<iframe src="https://www.shredstack.net/tools/wakesurf-setup/embed" title="Wakesurf boat setup calculator" width="100%" height="900" style="border:0" loading="lazy"></iframe>
<p><a href="https://www.shredstack.net/tools/wakesurf-setup">Wakesurf calculator by ShredStack</a></p>`;
  return (
    <details className="mt-8 rounded-xl border border-surface-700 bg-surface-800/60 p-5">
      <summary className="cursor-pointer font-semibold text-white">Embed this calculator on your site</summary>
      <p className="mt-2 text-sm text-surface-300">
        Boat dealers, marinas and clubs are welcome to embed it. Please keep the attribution link.
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-surface-900 p-3 text-xs text-surface-200"><code>{snippet}</code></pre>
    </details>
  );
}

function SafetySection() {
  return (
    <section aria-labelledby="safety-heading">
      <SectionHeading id="safety">Safety first</SectionHeading>
      <ul className="list-disc space-y-3 pl-5 text-surface-300 leading-relaxed">
        <li>
          <strong className="text-white">Prop and drive type.</strong> Surf only behind a boat whose propeller is under the hull.
          Traditional sterndrives and outboards put the prop near the rider and &quot;should never be used for surfing&quot; (<S id="dbSafety" />, <S id="evoSetup" />).
        </li>
        <li>
          <strong className="text-white">Carbon monoxide.</strong> Engine exhaust builds up near the stern and swim platform, and dangerous levels can build within seconds (<S id="cdcCo" />).
          The Coast Guard says never sit, teak surf or hang on the back deck or swim platform while the engines are running (<S id="uscgCo" />).
          Shut the engine off before anyone gears up on the platform, gets in, or climbs back aboard (<S id="dbSafety" />). In Utah it&apos;s the law:
          no running the engine, even at idle, while someone is on the swim platform, deck, step or ladder (<S id="utahTow" />).
        </li>
        <li>
          <strong className="text-white">Spotter, flag and towing laws vary by state.</strong> In Utah, an observer at least 8 years old must watch the rider,
          no towing between sunset and sunrise (<S id="utahNav" />), and an observer shows an international-orange flag at least 12 inches square, on a handle,
          while the rider is in the water or getting ready (<S id="utahTow" />). Other boats must stay at wakeless speed (5 mph) within 150 feet of a towed rider (<S id="utahNav" />).
        </li>
        <li>
          <strong className="text-white">Capacity includes ballast.</strong> A boat&apos;s maximum capacity counts ballast bags and the water in them, gear and every
          person aboard (<S id="mastercraftWeight" />). The federal capacity-plate rule only covers boats under 20 feet (<S id="cfr183" />), so most wake boats rely on
          the manufacturer&apos;s label; Utah requires enough capacity, per the manufacturer, for everyone aboard and the rider (<S id="utahTow" />).
        </li>
        <li>
          <strong className="text-white">Drain before you trailer.</strong> Never trailer with ballast in: it hurts road handling, burns fuel, wears tires and can
          fail trailer bearings (<S id="evoSetup" />).
        </li>
        <li>
          <strong className="text-white">Life jackets.</strong> Children under 13 must wear one while underway under federal rules (<S id="cfr175" />); in Utah,
          everyone 12 and under wears one at all times aboard, and towed riders must wear one too. Inflatables don&apos;t count (<S id="utahPfd" />, <S id="utahTow" />).
        </li>
      </ul>
      <EmbedSnippet />
    </section>
  );
}

export default async function Page() {
  const publishedSlugs = new Set((await getPublishedPosts()).map((p) => p.slug));
  return (
    <ToolPage
      tool={tool}
      publishedSlugs={publishedSlugs}
      app={<WakesurfCalculator initial={DEFAULT_WAKE_INPUT} readUrl />}
      extra={<SafetySection />}
    />
  );
}
