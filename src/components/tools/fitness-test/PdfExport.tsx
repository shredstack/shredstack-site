"use client";

/**
 * "Save as PDF" for the results pages (v2 profile and v1 test week): docs/how-fit-are-you/product.md#save-as-pdf.
 * The PDF is the page itself, printed by the browser (vector text, the site's dark theme, the radars), so it always
 * matches what the athlete sees. The print rules live in src/app/globals.css ("Results PDF"): they keep only the
 * element marked `PDF_ROOT`, hide controls, and show the print-only header below.
 * Nothing is sent anywhere: the browser makes the file on the device.
 *
 * The header carries the `hidden` attribute, so Tailwind's `space-y-*` on the results skips it on screen; the print
 * rules show it. There's no closing footer: Chrome can leave one alone on an extra page, so its note is in the header.
 */
import { useId } from "react";

/** The class that marks what goes in the PDF. Everything outside it is hidden when printing. */
export const PDF_ROOT = "pdf-root";

export const PDF_COPY = {
  button: "Save as PDF",
  /** Shown next to the button when Health and habits has answers; off by default, because a PDF gets passed around. */
  includeHealth: "Include health and habits",
  title: "How Fit Are You?",
  subtitle: "Your results",
  url: "shredstack.net/tools/fitness-test",
  note: "Estimates to guide your training, not medical advice.",
} as const;

/** The suggested file name (browsers use the document title): "How Fit Are You - ShredStack - 2026-12-11". */
export function pdfTitle(isoDate: string): string {
  return `How Fit Are You - ShredStack - ${isoDate}`;
}

function localIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Opens the browser's print dialog ("Save as PDF" on desktop, Share → Save to Files on a phone) with a useful file name. */
export function savePdf() {
  const before = document.title;
  document.title = pdfTitle(localIsoDate(new Date()));
  const restore = () => {
    document.title = before;
    window.removeEventListener("afterprint", restore);
  };
  window.addEventListener("afterprint", restore);
  window.print();
}

/** The button, and (when `health` is given) the "Include health and habits" tick box beside it. */
export function SavePdfButton({ health }: { health?: { checked: boolean; onChange: (v: boolean) => void } }) {
  const id = useId();
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 print:hidden">
      <button
        type="button"
        onClick={savePdf}
        className="rounded-lg border border-accent-400/60 px-3 py-1.5 font-semibold text-accent-300 transition-colors hover:border-accent-300 hover:bg-accent-400/10 hover:text-accent-200"
      >
        {PDF_COPY.button}
      </button>
      {health && (
        <label htmlFor={id} className="inline-flex items-center gap-1.5 text-surface-300">
          <input id={id} type="checkbox" checked={health.checked} onChange={(e) => health.onChange(e.target.checked)} className="h-4 w-4 accent-accent-400" />
          {PDF_COPY.includeHealth}
        </label>
      )}
    </span>
  );
}

/**
 * Print-only: the branded header at the top of the PDF. Solid colours only: gradient text (background-clip) leaves
 * hairlines in Chrome's PDF output.
 */
export function PdfHeader() {
  const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  return (
    <header hidden className="pdf-only mb-8 items-center justify-between gap-6 border-b border-surface-700 pb-5">
      <div className="flex items-center gap-3">
        {/* A plain, eager <img>: next/image lazy-loads, and a hidden image might not be fetched before printing. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/shredstack_logo.png" alt="ShredStack" width={44} height={44} loading="eager" className="h-11 w-11 rounded-lg" />
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-300">ShredStack</p>
          <p className="text-2xl font-bold leading-tight text-white">
            {PDF_COPY.title} <span className="text-accent-300">{PDF_COPY.subtitle}</span>
          </p>
          <p className="mt-0.5 text-xs text-surface-400">{PDF_COPY.note}</p>
        </div>
      </div>
      <div className="text-right text-xs text-surface-400">
        <p className="font-medium text-surface-200">{today}</p>
        <p className="font-medium text-accent-300">{PDF_COPY.url}</p>
      </div>
    </header>
  );
}
