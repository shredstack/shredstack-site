"use client";

import { useState } from "react";

/**
 * Click-to-load YouTube: nothing is requested from YouTube (no iframe, no thumbnail) until the
 * reader presses play, and then only from youtube-nocookie.com. Keeps the no-cookie promise.
 */
export function LiteYouTube({ id, title }: { id: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative my-8 aspect-video w-full overflow-hidden rounded-xl border border-surface-700 bg-surface-900">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white hover:bg-surface-800/60"
          aria-label={`Play video: ${title}`}
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rainbow-pink shadow-lg" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="ml-1 h-8 w-8 fill-current"><path d="M8 5v14l11-7z" /></svg>
          </span>
          <span className="text-sm text-surface-300">Play video (loads from YouTube when you click)</span>
        </button>
      )}
    </div>
  );
}
