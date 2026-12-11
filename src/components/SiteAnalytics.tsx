"use client";

import { Analytics } from "@vercel/analytics/next";
import { usePathname } from "next/navigation";
import type { BeforeSendEvent } from "@vercel/analytics/next";

// Vercel Web Analytics (cookieless). Rendered only in production builds; see
// src/app/layout.tsx. This is the only file allowed to import @vercel/analytics
// (enforced by scripts/check-analytics.sh).

/**
 * Page views under these prefixes are never sent. "How Fit Are You?" pages handle consumer health data, so no
 * analytics script is rendered there at all (docs/how-fit-are-you/data-and-privacy.md, D-077); its funnel
 * uses first-party daily counters instead (D-007). The movement pages read this browser's saved profile for
 * "You are here", so they get the same rule (D-128).
 */
const PRIVATE_PATH_PREFIXES = ["/admin", "/api", "/tools/fitness-test", "/tools/crossfit-movements"];
/** Pages the analytics component isn't rendered on (so its script isn't loaded by them). */
export const NO_SCRIPT_PREFIXES = ["/tools/fitness-test", "/tools/crossfit-movements"];

/** Path segments that are secrets (one-time claim tokens), replaced before sending. */
const REDACTED_PATHS: [RegExp, string][] = [[/^\/tools\/fitness-test\/import\/[^/]+/, "/tools/fitness-test/import/[token]"]];

/** Query params kept on every page. Everything else is deleted before sending. */
const ALLOWED_PARAMS = new Set(["utm_source", "utm_medium", "utm_campaign", "src"]);

/** Extra params kept on specific pages (exact pathname, trailing slash ignored). */
const PAGE_ALLOWED_PARAMS: Record<string, string[]> = {
  "/partners": ["category"],
};

/** `?analytics=off` sets this; `?analytics=on` clears it. While set, nothing is sent. */
export const OPT_OUT_STORAGE_KEY = "shredstack_exclude_analytics";
const OPT_OUT_PARAM = "analytics";

function getStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Safari private mode and locked-down browsers can throw on access.
    return null;
  }
}

/** Applies ?analytics=off|on and reports whether this browser is opted out. */
function isOptedOut(url: URL): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    const toggle = url.searchParams.get(OPT_OUT_PARAM);
    if (toggle === "off") storage.setItem(OPT_OUT_STORAGE_KEY, "1");
    else if (toggle === "on") storage.removeItem(OPT_OUT_STORAGE_KEY);
    return storage.getItem(OPT_OUT_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  let url: URL;
  try {
    url = new URL(event.url);
  } catch {
    return null;
  }

  if (PRIVATE_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return null;
  if (isOptedOut(url)) return null;

  // Capability links carry a secret in the path: record the page, never the token.
  for (const [pattern, replacement] of REDACTED_PATHS) url.pathname = url.pathname.replace(pattern, replacement);

  const normalizedPath = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  const allowed = new Set([...ALLOWED_PARAMS, ...(PAGE_ALLOWED_PARAMS[normalizedPath] ?? [])]);
  for (const key of Array.from(url.searchParams.keys())) {
    if (!allowed.has(key)) url.searchParams.delete(key);
  }
  // Fragments never reach the server, so they can hold tokens (e.g. auth redirects). Drop them.
  url.hash = "";

  return { ...event, url: url.toString() };
}

export function SiteAnalytics() {
  const pathname = usePathname() ?? "";
  if (NO_SCRIPT_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null;
  return <Analytics beforeSend={beforeSend} />;
}
