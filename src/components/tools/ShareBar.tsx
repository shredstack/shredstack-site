"use client";

import { useState } from "react";

/**
 * Share a tool result: Web Share API when available, else copy the link. No third-party
 * widgets, scripts or cookies. "Save story image" downloads the 1080×1920 PNG.
 */
export function ShareBar({
  resultPath,
  ogPath,
  title,
  text,
  shareLabel = "Share result",
  storyLabel = "Save story image",
}: {
  shareLabel?: string;
  storyLabel?: string;
  /** e.g. "/tools/board-size/result?tab=skate&age=8" */
  resultPath: string;
  /** e.g. "/tools/board-size/og?tab=skate&age=8" */
  ogPath: string;
  title: string;
  text: string;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  const absolute = () => new URL(resultPath, window.location.origin).toString();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(absolute());
      setStatus("copied");
    } catch {
      setStatus("error");
    }
    setTimeout(() => setStatus("idle"), 2500);
  };

  const share = async () => {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title, text, url: absolute() });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copy();
  };

  const storyHref = `${ogPath}${ogPath.includes("?") ? "&" : "?"}format=story`;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={share} className="btn-primary">
        {shareLabel}
      </button>
      <button type="button" onClick={copy} className="btn-secondary">
        {status === "copied" ? "Link copied!" : "Copy link"}
      </button>
      <a href={storyHref} download="shredstack-result.png" className="btn-secondary">
        {storyLabel}
      </a>
      <span aria-live="polite" className="text-sm text-surface-400">
        {status === "error" ? "Couldn't copy. Long-press the address bar to copy the link." : ""}
      </span>
    </div>
  );
}
