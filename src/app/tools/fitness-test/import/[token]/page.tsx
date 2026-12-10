import type { Metadata } from "next";
import { ImportFlow } from "@/components/tools/fitness-test/import/ImportFlow";
import { ImportPageShell } from "@/components/tools/fitness-test/import/ImportPageShell";

/**
 * The one-time claim link from the MCP (phase-3-import-spec.md §4, decision D7). Opening it (GET) never
 * uses it up, so chat link previews can't burn it: the page only shows "Load my profile", and the button
 * POSTs the token in the body. Rendered per request (Cache-Control: no-store), not indexed, no referrer
 * (next.config headers + metadata), and analytics record the page, never the token (SiteAnalytics).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Load your fitness profile | How Fit Are You?",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <ImportPageShell>
      <ImportFlow token={token} />
    </ImportPageShell>
  );
}
