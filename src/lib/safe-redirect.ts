/**
 * Where a magic link may send someone after sign-in (pure, so it's testable without the database). Re-exported by
 * src/lib/smart-cfd-auth.ts, which the login and verify routes use.
 */

/** The fitness test scorer; open to any email (sign-in only syncs history). */
export const FITNESS_TEST_PATH = "/tools/fitness-test";

/**
 * The "How Fit Are You?" pages a sign-in may return to (accounts, D-120): the v2 paths whose results page has
 * "Save to my account". Exact paths only, so the import's one-time token links (`/import/<token>`) are never a
 * redirect target, and a token never ends up inside a magic link.
 */
export const FITNESS_TEST_RETURN_PATHS = [FITNESS_TEST_PATH, `${FITNESS_TEST_PATH}/import`, `${FITNESS_TEST_PATH}/manual`, `${FITNESS_TEST_PATH}/questions`] as const;

/**
 * Where a magic link may send someone after sign-in: the playground apps or the fitness test scorer's pages.
 * Same-site paths only (no "//host", no backslashes, no control characters), to prevent open redirects.
 */
export function isSafeRedirect(path: unknown): path is string {
  if (typeof path !== "string" || path.length > 200 || path.includes("\\") || path.startsWith("//") || /[\u0000-\u001f\u007f]/.test(path)) return false;
  if (path.startsWith("/playground/")) return true;
  return FITNESS_TEST_RETURN_PATHS.some((p) => path === p || path.startsWith(`${p}?`) || path.startsWith(`${p}#`));
}
