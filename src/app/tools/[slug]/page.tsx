import type { Metadata } from "next";
import type React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ACCESS_LABELS, getLandingTools, getTool, toolCtaHref, toolPath, type Tool } from "@/data/tools";
import { ToolPage } from "@/components/tools/ToolPage";
import { PushPressConnectorSetup, PushPressConnectorTools } from "@/components/tools/PushPressConnector";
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

  let afterQuickAnswer: React.ReactNode = null;
  if (tool.slug === "pushpress-analyzer") {
    afterQuickAnswer = (
      <>
        <p className="mt-4 rounded-lg border border-green-500/30 bg-green-500/5 p-4 text-sm text-green-100">
          <strong className="text-white">Privacy:</strong> Your CSV is parsed in your browser and never uploaded, unless
          you choose Save Dashboard, which stores the processed results on ShredStack under a shareable link.
        </p>
        <p className="mt-4 rounded-lg border border-accent-500/30 bg-accent-500/5 p-4 text-sm text-surface-200">
          <strong className="text-white">New: skip the export.</strong> The{" "}
          <Link href="/tools/pushpress-ai-connector" className="text-accent-400 underline hover:text-accent-300">
            PushPress AI Connector
          </Link>{" "}
          lets Claude or ChatGPT read your PushPress account directly, so you can ask for tomorrow&apos;s goal time, your
          1RMs or a week of scaling advice. Coaches get athlete reports for their classes.
        </p>
      </>
    );
  } else if (tool.slug === "pushpress-ai-connector") {
    afterQuickAnswer = (
      <p className="mt-4 rounded-lg border border-green-500/30 bg-green-500/5 p-4 text-sm text-green-100">
        <strong className="text-white">Read-only and private:</strong> it can&apos;t book classes or log scores. Your
        password goes straight to PushPress and never reaches the connector&apos;s server. Not an official PushPress
        product.
      </p>
    );
  }

  const app =
    tool.slug === "pushpress-ai-connector" ? (
      <PushPressConnectorSetup />
    ) : tool.embedded ? (
      <EmbeddedAnalyzer tool={tool} />
    ) : (
      <PrimaryCta tool={tool} />
    );

  return (
    <ToolPage
      tool={tool}
      publishedSlugs={publishedSlugs}
      afterQuickAnswer={afterQuickAnswer}
      app={app}
      extra={tool.slug === "pushpress-ai-connector" ? <PushPressConnectorTools /> : undefined}
    />
  );
}
