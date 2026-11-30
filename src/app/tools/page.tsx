import type { Metadata } from "next";
import Link from "next/link";
import {
  TOOL_PILLARS,
  familyLinks,
  getToolsByPillar,
  toolPath,
  tools,
  type ToolPillar,
} from "@/data/tools";
import { AccessBadge } from "@/components/tools/ToolPage";
import { JsonLd, breadcrumbSchema } from "@/components/JsonLd";
import { buildMetadata } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = buildMetadata({
  title: "Free Tools: HYROX, CrossFit, Wakesurf & Board Size Calculators",
  description:
    "Free tools from an active Utah family: CrossFit-to-HYROX readiness, a PushPress connector for Claude and ChatGPT, a wakesurf boat setup calculator, a kids' board size finder and more.",
  path: "/tools",
});

const PILLAR_ORDER: ToolPillar[] = ["train", "ride"];

export default function ToolsPage() {
  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Free tools",
    itemListElement: tools.map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: absoluteUrl(toolPath(t)),
      name: t.shortName,
    })),
  };

  return (
    <div className="py-16">
      <JsonLd data={[breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Tools", path: "/tools" }]), itemList]} />
      <div className="section-container">
        <div className="max-w-3xl mb-12">
          <h1 className="text-4xl font-bold text-white mb-4">
            <span className="text-gradient-rainbow">Free tools</span>
          </h1>
          <p className="text-xl text-surface-300">
            Calculators and trackers I built because my family or my training needed one and the internet
            didn&apos;t have it. Every tool says where its numbers come from and what it can&apos;t know.
          </p>
        </div>

        {PILLAR_ORDER.map((pillar) => {
          const pillarTools = getToolsByPillar(pillar);
          if (pillarTools.length === 0) return null;
          const meta = TOOL_PILLARS[pillar];
          return (
            <section key={pillar} id={pillar} aria-labelledby={`${pillar}-heading`} className="mb-14 scroll-mt-24">
              <h2 id={`${pillar}-heading`} className="text-2xl font-bold text-white">
                <span aria-hidden="true">{meta.emoji}</span> {meta.label}
              </h2>
              <p className="mt-1 mb-6 text-surface-400">{meta.blurb}</p>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {pillarTools.map((tool) => (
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
          );
        })}

        <section id="family" aria-labelledby="family-heading" className="mb-14 scroll-mt-24">
          <h2 id="family-heading" className="text-2xl font-bold text-white">
            <span aria-hidden="true">{TOOL_PILLARS.family.emoji}</span> {TOOL_PILLARS.family.label}
          </h2>
          <p className="mt-1 mb-6 text-surface-400">{TOOL_PILLARS.family.blurb}</p>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {familyLinks.map((link) => {
              const body = (
                <>
                  <span className="text-3xl" aria-hidden="true">{link.emoji}</span>
                  <h3 className="mt-3 text-lg font-semibold text-white group-hover:text-accent-400 transition-colors">
                    {link.name} {link.external && <span aria-hidden="true">↗</span>}
                  </h3>
                  <p className="mt-1 text-sm text-surface-400">{link.description}</p>
                </>
              );
              return link.external ? (
                <a key={link.name} href={link.href} target="_blank" rel="noopener noreferrer" className="card group block p-6">
                  {body}
                </a>
              ) : (
                <Link key={link.name} href={link.href} className="card group block p-6">
                  {body}
                </Link>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-surface-700 bg-surface-800/60 p-6">
          <h2 className="text-lg font-semibold text-white">Experiments &amp; older demos</h2>
          <p className="mt-1 text-surface-400">
            The apps behind these tools, plus works in progress, live in the playground.
          </p>
          <Link href="/playground" className="mt-3 inline-block text-sm font-medium text-accent-400 hover:text-accent-300">
            Visit the playground &rarr;
          </Link>
        </section>
      </div>
    </div>
  );
}
