/**
 * One movement's page (Phase C), in the tool-page structure: breadcrumbs, the "Free tool" badge, quick answer,
 * RX standard, ladder, prerequisites, drills, what's not here yet, FAQ, sources and related links. A server
 * component: only the ladder is interactive. All content comes from `movementView` (library data plus
 * ./copy.ts framing).
 */
import Link from "next/link";
import { JsonLd, PERSON_ID, breadcrumbSchema, faqSchema } from "@/components/JsonLd";
import { AccessBadge, Byline, FaqList, QuickAnswer, RelatedLinks, SectionHeading, SourcesList, ToolBreadcrumb } from "@/components/tools/ToolPage";
import { toolPath, type Tool } from "@/data/tools";
import { BASE_PATH, FITNESS_TEST_PATH, LADDER_COPY, PAGE_COPY } from "@/lib/movement-pages/copy";
import type { MovementView } from "@/lib/movement-pages/view";
import { absoluteUrl } from "@/lib/site";
import { LadderWithProfile } from "./LadderWithProfile";

export function movementJsonLd(view: MovementView, tool: Tool) {
  const url = absoluteUrl(view.href);
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: `${view.name}: RX standard and scaling ladder`,
      description: view.quickAnswer,
      url,
      mainEntityOfPage: url,
      image: absoluteUrl(`${view.href}/og`),
      inLanguage: "en-US",
      author: { "@id": PERSON_ID },
      dateModified: tool.lastModified,
      about: { "@type": "Thing", name: view.name },
      isPartOf: { "@type": "CollectionPage", name: tool.shortName, url: absoluteUrl(BASE_PATH) },
      citation: view.sources.map((s) => ({ "@type": "CreativeWork", name: s.title, url: s.url, publisher: { "@type": "Organization", name: s.publisher } })),
    },
    breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Tools", path: "/tools" },
      { name: tool.shortName, path: toolPath(tool) },
      { name: view.name, path: view.href },
    ]),
    faqSchema(view.faq),
  ];
}

export function MovementPage({ view, tool }: { view: MovementView; tool: Tool }) {
  const hasPrereqs = view.prerequisites.length > 0;
  return (
    <div className="py-12 md:py-16">
      <JsonLd data={movementJsonLd(view, tool)} />
      <div className="section-container">
        <article className="mx-auto max-w-3xl">
          <ToolBreadcrumb tool={tool} extra={view.name} />
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold uppercase tracking-wider text-accent-400">{PAGE_COPY.kicker}</span>
            <AccessBadge tool={tool} />
          </div>
          <h1 className="mt-2 text-4xl md:text-5xl font-bold text-white">{view.name}: RX standard &amp; scaling ladder</h1>
          <div className="mt-3 mb-6">
            <Byline lastModified={tool.lastModified} />
          </div>

          <QuickAnswer>{view.quickAnswer}</QuickAnswer>

          <SectionHeading id="rx-standard">{PAGE_COPY.rxHeading}</SectionHeading>
          <p className="text-sm text-surface-400">{PAGE_COPY.rxLead}</p>
          <blockquote className="mt-3 rounded-xl border border-amber-300/40 bg-amber-300/5 p-4 text-surface-100 leading-relaxed">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-200">{view.rx.stepName}</p>
            <p className="mt-1">{view.rx.standard}</p>
            {view.rx.notes && <p className="mt-2 text-sm text-surface-300">{view.rx.notes}</p>}
          </blockquote>

          <SectionHeading id="ladder">{LADDER_COPY.heading}</SectionHeading>
          <p className="mb-1 text-surface-300">{LADDER_COPY.lead}</p>
          <p className="mb-4 text-xs text-surface-400">
            The number on each step is its difficulty. {LADDER_COPY.difficultyNote}
          </p>
          <LadderWithProfile
            slug={view.slug}
            movementName={view.name}
            steps={view.steps}
            rxStepId={view.rx.stepId}
            prerequisitesHref={hasPrereqs ? "#prerequisites" : null}
            drillsHref={view.drills.length ? "#drills" : null}
          />

          <aside className="mt-6 rounded-xl border border-accent-500/30 bg-accent-500/5 p-5">
            <h2 className="font-semibold text-white">{PAGE_COPY.findStepHeading}</h2>
            <p className="mt-1 text-surface-300">{PAGE_COPY.findStepBody}</p>
            <Link href={FITNESS_TEST_PATH} className="mt-3 inline-block text-sm font-medium text-accent-400 hover:text-accent-300">
              {PAGE_COPY.findStepCta} &rarr;
            </Link>
          </aside>

          <SectionHeading id="prerequisites">{PAGE_COPY.prereqHeading}</SectionHeading>
          {hasPrereqs ? (
            <>
              <p className="mb-3 text-sm text-surface-400">{PAGE_COPY.prereqLead}</p>
              <ul className="space-y-3">
                {view.prerequisites.map((p) => (
                  <li key={p.label} className="rounded-xl border border-surface-700 bg-surface-800/50 p-4">
                    <p className="font-semibold text-white">{p.label}</p>
                    <p className="mt-1 text-surface-200">{p.target}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-surface-400">
                      <span className="rounded-full border border-surface-500 px-2 py-0.5 font-semibold uppercase tracking-wide text-surface-200" title={p.evidenceDetail}>
                        {p.evidenceLabel}
                      </span>
                      <a href={p.source.url} target="_blank" rel="noopener noreferrer" className="text-accent-400 underline hover:text-accent-300">
                        {p.source.publisher}
                      </a>
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-surface-300">{PAGE_COPY.prereqNone}</p>
          )}

          <SectionHeading id="drills">{PAGE_COPY.drillsHeading}</SectionHeading>
          {view.drills.length ? (
            <ul className="list-disc space-y-2 pl-5 text-surface-300">
              {view.drills.map((d) => (
                <li key={d.name}>
                  <span className="font-medium text-white">{d.name}</span>
                  {d.note && <>: {d.note}</>}
                  {d.source && (
                    <>
                      {" "}
                      <a href={d.source.url} target="_blank" rel="noopener noreferrer" className="text-sm text-accent-400 underline hover:text-accent-300">
                        ({d.source.publisher})
                      </a>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-surface-300">{PAGE_COPY.drillsNone}</p>
          )}

          <SectionHeading id="not-yet">{PAGE_COPY.notYetHeading}</SectionHeading>
          <ul className="list-disc space-y-2 pl-5 text-surface-300">
            {view.notYet.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>

          <SectionHeading id="faq">{PAGE_COPY.faqHeading}</SectionHeading>
          <FaqList faq={view.faq} />

          <SectionHeading id="sources">{PAGE_COPY.sourcesHeading}</SectionHeading>
          <p className="mb-3 text-sm text-surface-400">{PAGE_COPY.sourcesLead(view.libraryVersion)}</p>
          <SourcesList sources={view.sources.map((s) => ({ label: s.title, url: s.url, note: PAGE_COPY.sourceNote(s.publisher) }))} />

          {view.related.length > 0 && (
            <section aria-labelledby="more-heading" className="mt-12">
              <h2 id="more-heading" className="text-2xl font-bold text-white mb-4">
                {PAGE_COPY.moreHeading(view.categoryLabel)}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {view.related.map((r) => (
                  <li key={r.slug}>
                    <Link href={r.href} className="card inline-block px-4 py-2 text-white hover:border-surface-600">
                      {r.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="mt-6">
            <Link href={BASE_PATH} className="text-accent-400 hover:text-accent-300">
              &larr; {PAGE_COPY.allMovements}
            </Link>
          </p>

          <RelatedLinks tool={tool} publishedSlugs={new Set()} />

          <footer className="mt-12 border-t border-surface-700 pt-6">
            <Byline lastModified={tool.lastModified} />
          </footer>
        </article>
      </div>
    </div>
  );
}
