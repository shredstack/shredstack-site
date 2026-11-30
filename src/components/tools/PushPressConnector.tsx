"use client";

import { useState } from "react";
import {
  COACH_TOOL_GROUP,
  MEMBER_TOOL_GROUPS,
  PUSHPRESS_MCP_URL,
  SETUP_APPS,
  type ToolGroup,
} from "@/data/pushpress-connector";

function CopyUrl() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(PUSHPRESS_MCP_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable: the URL is still visible to copy by hand.
    }
  };
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <code className="flex-1 break-all rounded-lg border border-surface-700 bg-surface-950 px-3 py-2 font-mono text-sm text-accent-300">
        {PUSHPRESS_MCP_URL}
      </code>
      <button type="button" onClick={copy} className="btn-primary whitespace-nowrap" aria-label="Copy the connector URL">
        <span aria-live="polite">{copied ? "Copied!" : "Copy URL"}</span>
      </button>
    </div>
  );
}

/** Setup steps for Claude and ChatGPT, with a tab per app. */
export function PushPressConnectorSetup() {
  const [active, setActive] = useState<(typeof SETUP_APPS)[number]["id"]>("claude");
  const app = SETUP_APPS.find((a) => a.id === active)!;
  return (
    <section id="setup" aria-labelledby="setup-heading" className="scroll-mt-24 rounded-xl border border-surface-700 bg-surface-800/60 p-5">
      <h2 id="setup-heading" className="text-xl font-bold text-white">
        Set it up (about 5 minutes, once)
      </h2>
      <p className="mt-1 mb-3 text-sm text-surface-400">The connector URL, for both apps:</p>
      <CopyUrl />

      <div role="tablist" aria-label="Choose your AI app" className="mt-6 flex gap-2">
        {SETUP_APPS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={`setup-tab-${a.id}`}
            aria-selected={a.id === active}
            aria-controls={`setup-panel-${a.id}`}
            onClick={() => setActive(a.id)}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
              a.id === active
                ? "border-accent-500 bg-accent-500/15 text-white"
                : "border-surface-700 text-surface-300 hover:border-surface-500"
            }`}
          >
            {a.name}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`setup-panel-${app.id}`} aria-labelledby={`setup-tab-${app.id}`} className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent-400">{app.plan}</p>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-surface-200">
          {app.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-surface-400">{app.tip}</p>
      </div>

      <ul className="mt-5 space-y-1.5 border-t border-surface-700 pt-4 text-sm text-surface-300">
        <li>
          <strong className="text-white">First time:</strong> your full history loads in the background (about 5–30
          minutes), but you can start asking right away.
        </li>
        <li>
          <strong className="text-white">About every 2 months</strong> you&apos;ll need to reconnect. It tells you when.
        </li>
        <li>
          <strong className="text-white">Google or Apple sign-in?</strong> If you don&apos;t have a PushPress password,
          this won&apos;t work yet.
        </li>
      </ul>
    </section>
  );
}

function GroupCard({ group }: { group: ToolGroup }) {
  return (
    <div className="rounded-xl border border-surface-700 bg-surface-800/40 p-5">
      <h3 className="text-lg font-semibold text-white">{group.heading}</h3>
      <p className="mt-1 text-sm text-surface-400">{group.blurb}</p>
      <ul className="mt-3 space-y-2 text-sm">
        {group.tools.map((t) => (
          <li key={t.name}>
            <code className="font-mono text-xs text-accent-300">{t.name}</code>
            <span className="text-surface-300"> · {t.does}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-surface-500">Try asking</p>
      <ul className="mt-1 space-y-1.5">
        {group.prompts.map((p) => (
          <li key={p} className="rounded-lg bg-surface-900/70 px-3 py-2 text-sm italic text-surface-200">
            &ldquo;{p}&rdquo;
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Every tool the connector offers, grouped for members and coaches. */
export function PushPressConnectorTools() {
  return (
    <section aria-labelledby="connector-tools-heading" className="mt-12">
      <h2 id="connector-tools-heading" className="text-2xl font-bold text-white mb-2 scroll-mt-24">
        What you can ask
      </h2>
      <p className="mb-5 text-surface-300">
        You don&apos;t call these tools yourself: ask in plain English, and Claude or ChatGPT picks the ones it needs.
        Here&apos;s everything it can reach for.
      </p>
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-primary-300">For members</h3>
      <div className="grid gap-4 md:grid-cols-2">
        {MEMBER_TOOL_GROUPS.map((g) => (
          <GroupCard key={g.heading} group={g} />
        ))}
      </div>
      <h3 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wider text-primary-300">For coaches</h3>
      <GroupCard group={COACH_TOOL_GROUP} />
    </section>
  );
}
