"use client";

/** sessionStorage key the admin layout stores the password under after sign-in. */
export const ADMIN_PASSWORD_KEY = "admin_password";

/** Headers for admin API calls; the server re-checks the password on every request. */
export function adminHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const password = typeof window === "undefined" ? "" : sessionStorage.getItem(ADMIN_PASSWORD_KEY) ?? "";
  return { ...extra, "x-admin-password": password };
}

/** Clears the stored admin session and reloads, so the sign-in form shows again. */
export function signOutAndReload() {
  sessionStorage.removeItem("admin_authenticated");
  sessionStorage.removeItem(ADMIN_PASSWORD_KEY);
  window.location.reload();
}
