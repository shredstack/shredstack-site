import type { Metadata } from "next";
import { WakesurfCalculator } from "@/components/tools/WakesurfCalculator";
import { DEFAULT_WAKE_INPUT } from "@/lib/tools/wakesurf";
import { absoluteUrl } from "@/lib/site";

// Framable copy of the calculator for other sites (see next.config.ts headers). Not indexed:
// the canonical page is /tools/wakesurf-setup.
export const metadata: Metadata = {
  title: "Wakesurf calculator (embed)",
  robots: { index: false, follow: true },
  alternates: { canonical: absoluteUrl("/tools/wakesurf-setup") },
};

export default function WakesurfEmbedPage() {
  return (
    <div className="p-3">
      <WakesurfCalculator initial={DEFAULT_WAKE_INPUT} readUrl />
      <p className="mt-3 text-center text-sm text-surface-400">
        <a href={absoluteUrl("/tools/wakesurf-setup")} target="_blank" rel="noopener" className="text-accent-400 underline">
          Wakesurf calculator by ShredStack
        </a>{" "}
        · sources and safety notes on the full page
      </p>
    </div>
  );
}
