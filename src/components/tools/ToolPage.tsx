import type { ReactNode } from "react";
import Link from "next/link";
import { ACCESS_LABELS, TOOL_PILLARS, getTool, showPersonalBox, toolPath, type Tool } from "@/data/tools";
import { JsonLd, PERSON_ID, breadcrumbSchema, faqSchema } from "@/components/JsonLd";
import { SarahTodo } from "@/components/SarahTodo";
import { AUTHOR, absoluteUrl } from "@/lib/site";

export const POST_TITLES: Record<string, string> = {
  "pushpress-data-analysis-crossfit-hyrox": "I connected my PushPress workouts to Claude and ChatGPT. Here's what you can ask.",
  "reluctant-reader-ai-stories-storybloom": "My daughter hated reading. So I built her stories where she was the hero.",
  "kids-skateboard-snowboard-size-guide": "What size skateboard (or snowboard) does my kid need? A mom's cheat sheet",
};

function formatDate(ymd: string): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function AccessBadge({ tool }: { tool: Tool }) {
  const tone =
    tool.access === "open"
      ? "bg-green-500/15 text-green-300 border-green-500/30"
      : tool.access === "free-login"
        ? "bg-accent-500/15 text-accent-300 border-accent-500/30"
        : tool.access === "private-beta"
          ? "bg-purple-500/15 text-purple-300 border-purple-500/30"
          : tool.access === "connector"
            ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
            : "bg-yellow-500/15 text-yellow-300 border-yellow-500/30";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone}`}>
      {ACCESS_LABELS[tool.access].badge}
    </span>
  );
}

export function ToolBreadcrumb({ tool, extra }: { tool: Tool; extra?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 text-sm text-surface-400">
      <ol className="flex flex-wrap items-center gap-2">
        <li>
          <Link href="/" className="hover:text-accent-400">Home</Link>
        </li>
        <li aria-hidden="true">/</li>
        <li>
          <Link href="/tools" className="hover:text-accent-400">Tools</Link>
        </li>
        <li aria-hidden="true">/</li>
        <li className={extra ? "" : "text-white"}>
          {extra ? <Link href={toolPath(tool)} className="hover:text-accent-400">{tool.shortName}</Link> : tool.shortName}
        </li>
        {extra && (
          <>
            <li aria-hidden="true">/</li>
            <li className="text-white">{extra}</li>
          </>
        )}
      </ol>
    </nav>
  );
}

export function Byline({ lastModified }: { lastModified: string }) {
  return (
    <p className="text-sm text-surface-400">
      By <Link href="/about" className="text-surface-200 hover:text-accent-400">{AUTHOR.name}</Link> · Last updated{" "}
      <time dateTime={lastModified}>{formatDate(lastModified)}</time>
    </p>
  );
}

export function QuickAnswer({ children }: { children: ReactNode }) {
  return (
    <section aria-label="Quick answer" className="rounded-xl border border-accent-500/30 bg-accent-500/5 p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-accent-400">Quick answer</p>
      <p className="mt-2 text-lg leading-relaxed text-surface-100">{children}</p>
    </section>
  );
}

export function SectionHeading({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="text-2xl font-bold text-white mt-12 mb-4 scroll-mt-24">
      {children}
    </h2>
  );
}

export function FaqList({ faq }: { faq: { q: string; a: string }[] }) {
  return (
    <div className="space-y-5">
      {faq.map((item) => (
        <div key={item.q}>
          <h3 className="text-lg font-semibold text-white">{item.q}</h3>
          <p className="mt-1 text-surface-300 leading-relaxed">{item.a}</p>
        </div>
      ))}
    </div>
  );
}

export function SourcesList({ sources }: { sources: { label: string; url: string; note?: string }[] }) {
  return (
    <ol className="list-decimal space-y-2 pl-5 text-sm text-surface-300">
      {sources.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
            {s.label}
          </a>
          {s.note && <span className="text-surface-400"> · {s.note}</span>}
        </li>
      ))}
    </ol>
  );
}

export function HowIBuiltIt({ lines }: { lines: string[] }) {
  return (
    <section
      id="how-i-built-it"
      aria-labelledby="how-i-built-it-heading"
      className="mt-12 rounded-xl border border-surface-700 bg-surface-800/60 p-5 scroll-mt-24"
    >
      <h2 id="how-i-built-it-heading" className="text-sm font-semibold uppercase tracking-wider text-primary-300">
        How I built it (for the engineers)
      </h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-surface-300">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

export function PersonalBox({ tool }: { tool: Tool }) {
  const state = showPersonalBox(tool);
  if (state === "hidden") return null;
  if (state === "todo") return <SarahTodo className="mt-10">{tool.sarahsBoxTodo}</SarahTodo>;
  const box = tool.sarahsBox!;
  return (
    <section className="mt-10 rounded-xl border border-rainbow-orange/40 bg-rainbow-orange/5 p-5">
      <h2 className="text-lg font-semibold text-white">{box.heading}</h2>
      <div className="mt-2 space-y-2 text-surface-300">
        {box.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </section>
  );
}

export function RelatedLinks({ tool, publishedSlugs }: { tool: Tool; publishedSlugs: Set<string> }) {
  const relatedTools = tool.related.tools.map(getTool).filter((t): t is Tool => Boolean(t));
  const relatedPosts = tool.related.posts.filter((slug) => publishedSlugs.has(slug));
  if (relatedTools.length === 0 && relatedPosts.length === 0) return null;
  return (
    <section aria-labelledby="related-heading" className="mt-12">
      <h2 id="related-heading" className="text-2xl font-bold text-white mb-4">Related</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {relatedPosts.map((slug) => (
          <li key={slug}>
            <Link href={`/blog/${slug}`} className="card block p-4 hover:border-surface-600">
              <span className="text-xs uppercase tracking-wider text-surface-500">Post</span>
              <span className="mt-1 block font-medium text-white">{POST_TITLES[slug] ?? slug}</span>
            </Link>
          </li>
        ))}
        {relatedTools.map((t) => (
          <li key={t.slug}>
            <Link href={toolPath(t)} className="card block p-4 hover:border-surface-600">
              <span className="text-xs uppercase tracking-wider text-surface-500">Tool · {TOOL_PILLARS[t.pillar].label}</span>
              <span className="mt-1 block font-medium text-white">
                {t.emoji} {t.shortName}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function toolJsonLd(tool: Tool) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: tool.shortName,
      description: tool.metaDescription,
      url: absoluteUrl(toolPath(tool)),
      applicationCategory: tool.applicationCategory,
      operatingSystem: "Web browser",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      author: { "@id": PERSON_ID },
      dateModified: tool.lastModified,
    },
    breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Tools", path: "/tools" },
      { name: tool.shortName, path: toolPath(tool) },
    ]),
    ...(tool.faq.length ? [faqSchema(tool.faq)] : []),
  ];
}

/**
 * The shared landing-page pattern: tool + story + proof. `app` is the CTA or embedded app;
 * `afterQuickAnswer` slots page-specific content (e.g. a privacy statement) under the answer.
 */
export function ToolPage({
  tool,
  app,
  afterQuickAnswer,
  extra,
  publishedSlugs,
}: {
  tool: Tool;
  app: ReactNode;
  afterQuickAnswer?: ReactNode;
  /** Page-specific sections after "How it works" (e.g. the wakesurf safety section). */
  extra?: ReactNode;
  publishedSlugs: Set<string>;
}) {
  return (
    <div className="py-12 md:py-16">
      <JsonLd data={toolJsonLd(tool)} />
      <div className="section-container">
        <article className="mx-auto max-w-3xl">
          <ToolBreadcrumb tool={tool} />
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold uppercase tracking-wider text-accent-400">
              Free tool · {TOOL_PILLARS[tool.pillar].label}
            </span>
            <AccessBadge tool={tool} />
          </div>
          <h1 className="mt-2 text-4xl md:text-5xl font-bold text-white">{tool.name}</h1>
          <div className="mt-3 mb-6">
            <Byline lastModified={tool.lastModified} />
          </div>

          <QuickAnswer>{tool.quickAnswer}</QuickAnswer>
          {afterQuickAnswer}

          <div className="mt-8">{app}</div>

          {tool.whyIBuiltIt.length > 0 && (
            <>
              <SectionHeading>Why I built it</SectionHeading>
              <div className="space-y-4 text-surface-300 leading-relaxed">
                {tool.whyIBuiltIt.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </>
          )}

          <PersonalBox tool={tool} />

          <SectionHeading>How to use it</SectionHeading>
          <ol className="list-decimal space-y-2 pl-5 text-surface-300">
            {tool.howTo.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          <SectionHeading>How it works</SectionHeading>
          <div className="space-y-4 text-surface-300 leading-relaxed">
            {tool.howItWorks.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>

          {extra}

          {tool.notes?.map((note) => (
            <aside key={note.heading} className="mt-8 rounded-xl border border-surface-700 bg-surface-800/60 p-5">
              <h2 className="font-semibold text-white">{note.heading}</h2>
              <p className="mt-1 text-surface-300">{note.body}</p>
              {note.href && (
                note.href.startsWith("http") ? (
                  <a href={note.href} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-medium text-accent-400 hover:text-accent-300">
                    {note.linkLabel ?? "Learn more"} ↗
                  </a>
                ) : (
                  <Link href={note.href} className="mt-3 inline-block text-sm font-medium text-accent-400 hover:text-accent-300">
                    {note.linkLabel ?? "Learn more"} &rarr;
                  </Link>
                )
              )}
            </aside>
          ))}

          <SectionHeading id="faq">FAQ</SectionHeading>
          <FaqList faq={tool.faq} />

          {tool.sources.length > 0 && (
            <>
              <SectionHeading id="sources">Sources</SectionHeading>
              <SourcesList sources={tool.sources} />
            </>
          )}

          <HowIBuiltIt lines={tool.howIBuiltIt} />
          <RelatedLinks tool={tool} publishedSlugs={publishedSlugs} />

          <footer className="mt-12 border-t border-surface-700 pt-6">
            <Byline lastModified={tool.lastModified} />
          </footer>
        </article>
      </div>
    </div>
  );
}
