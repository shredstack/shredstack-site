import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ACCESS_LABELS, getLandingTools, getTool, toolCtaHref, toolPath, type Tool } from "@/data/tools";
import { ToolPage } from "@/components/tools/ToolPage";
import { getPublishedPosts } from "@/lib/blog/posts";
import { buildMetadata } from "@/lib/seo";

export const dynamicParams = false;
// Re-render hourly so related-post links appear once a post is published.
export const revalidate = 3600;

export function generateStaticParams() {
  return getLandingTools().map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return { title: "Tool Not Found", robots: { index: false, follow: false } };
  return buildMetadata({
    title: tool.metaTitle,
    description: tool.metaDescription,
    path: toolPath(tool),
    ogImage: `${toolPath(tool)}/og`,
    ogImageAlt: `${tool.shortName}: ${tool.tagline}`,
  });
}

function PrimaryCta({ tool }: { tool: Tool }) {
  const label = ACCESS_LABELS[tool.access].cta;
  const help =
    tool.access === "free-login"
      ? "Anyone can sign in with a one-time email link. No password, no payment."
      : tool.access === "private-beta"
        ? "Invite-only for now: each AI analysis has a real per-run cost. Tell me a bit about how you'd use it."
        : tool.access === "follow-along"
          ? "One shared program: follow along, no sign-in needed."
          : null;
  return (
    <div className="rounded-xl border border-surface-700 bg-surface-800/60 p-5">
      <Link href={toolCtaHref(tool)} className="btn-primary">
        {label} &rarr;
      </Link>
      {help && <p className="mt-3 text-sm text-surface-400">{help}</p>}
    </div>
  );
}

/** The PushPress analyzer runs right on its landing page. */
function EmbeddedAnalyzer({ tool }: { tool: Tool }) {
  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-surface-700">
        <iframe
          src="/playground/cfd-dashboard.html"
          title="PushPress score export analyzer"
          className="block h-[80vh] min-h-[560px] w-full border-0 bg-surface-950"
          loading="lazy"
        />
      </div>
      <p className="mt-3 text-sm text-surface-400">
        Prefer more room?{" "}
        <Link href={tool.appHref} className="text-accent-400 hover:text-accent-300">
          {ACCESS_LABELS[tool.access].cta} full screen &rarr;
        </Link>
      </p>
    </div>
  );
}

export default async function ToolLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool || tool.customPage) notFound();

  const posts = await getPublishedPosts();
  const publishedSlugs = new Set(posts.map((p) => p.slug));

  const afterQuickAnswer =
    tool.slug === "pushpress-analyzer" ? (
      <p className="mt-4 rounded-lg border border-green-500/30 bg-green-500/5 p-4 text-sm text-green-100">
        <strong className="text-white">Privacy:</strong> Your CSV is parsed in your browser and never uploaded, unless
        you choose Save Dashboard, which stores the processed results on ShredStack under a shareable link.
      </p>
    ) : null;

  return (
    <ToolPage
      tool={tool}
      publishedSlugs={publishedSlugs}
      afterQuickAnswer={afterQuickAnswer}
      app={tool.embedded ? <EmbeddedAnalyzer tool={tool} /> : <PrimaryCta tool={tool} />}
    />
  );
}
