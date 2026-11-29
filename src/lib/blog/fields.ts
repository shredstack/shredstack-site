/** Validation for the optional SEO fields on a blog post (shared by POST and PUT). */

export interface SeoFields {
  description?: string | null;
  seoTitle?: string | null;
  ogImage?: string | null;
  faq?: { q: string; a: string }[] | null;
  videoUrl?: string | null;
}

/** youtube.com/watch?v=ID, youtu.be/ID, youtube.com/shorts/ID or /embed/ID → ID */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1);
    else if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      id = u.searchParams.get("v") ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1] ?? null;
    }
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

/** Returns the cleaned fields present in the body, or an error message. */
export function parseSeoFields(body: Record<string, unknown>): { fields: SeoFields } | { error: string } {
  const fields: SeoFields = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k);

  for (const [key, max] of [["description", 320], ["seoTitle", 200]] as const) {
    if (!has(key)) continue;
    const v = emptyToNull(body[key]);
    if (v !== null && (typeof v !== "string" || v.length > max)) return { error: `${key} must be text up to ${max} characters` };
    fields[key] = v as string | null;
  }
  if (has("ogImage")) {
    const v = emptyToNull(body.ogImage);
    if (v !== null && (typeof v !== "string" || !(/^\/[^\s]*$/.test(v) || /^https:\/\/[^\s]+$/.test(v)))) {
      return { error: "ogImage must be a site path (/...) or an https:// URL" };
    }
    fields.ogImage = v as string | null;
  }
  if (has("videoUrl")) {
    const v = emptyToNull(body.videoUrl);
    if (v !== null && !youtubeId(v as string)) return { error: "videoUrl must be a YouTube link" };
    fields.videoUrl = v as string | null;
  }
  if (has("faq")) {
    const v = body.faq;
    if (v === null) fields.faq = null;
    else if (
      !Array.isArray(v) ||
      v.length > 20 ||
      !v.every((x) => x && typeof x.q === "string" && typeof x.a === "string" && x.q.length <= 300 && x.a.length <= 2000)
    ) {
      return { error: "faq must be a list of up to 20 {q, a} pairs" };
    } else {
      const rows = (v as { q: string; a: string }[]).map(({ q, a }) => ({ q: q.trim(), a: a.trim() })).filter((x) => x.q && x.a);
      fields.faq = rows.length ? rows : null;
    }
  }
  return { fields };
}
