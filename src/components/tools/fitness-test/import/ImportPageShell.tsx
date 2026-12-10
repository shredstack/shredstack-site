import Link from "next/link";
import type { ReactNode } from "react";
import { getTool, toolPath } from "@/data/tools";
import { ToolBreadcrumb } from "@/components/tools/ToolPage";

const tool = getTool("fitness-test")!;

/** Layout shared by the upload page and the claim page. */
export function ImportPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="py-12 md:py-16">
      <div className="section-container">
        <article className="mx-auto max-w-4xl">
          <ToolBreadcrumb tool={tool} extra="From my training history" />
          <h1 className="text-4xl font-bold text-white md:text-5xl">How fit are you, from your training history</h1>
          <p className="mt-3 mb-8 text-lg text-surface-300">
            Your real lifts, benchmarks and how you scale gymnastics, compared with the RX standard and your own maxes. Made with the ShredStack PushPress connector in Claude.{" "}
            <Link href="/tools/pushpress-ai-connector" className="text-accent-400 hover:text-accent-300">
              Set up the connector
            </Link>
            {" · "}
            <Link href={`${toolPath(tool)}/methodology#privacy`} className="text-accent-400 hover:text-accent-300">
              Privacy
            </Link>
          </p>
          {children}
        </article>
      </div>
    </div>
  );
}
