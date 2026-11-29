#!/usr/bin/env node
/**
 * Seed the blog drafts in src/content/blog-drafts/*.md into blog_posts as UNPUBLISHED posts.
 *
 * Idempotent: a post is inserted only if its slug doesn't exist yet (ON CONFLICT DO NOTHING),
 * so it never overwrites edits made in /admin/blog. Run AFTER the blog-seo-fields migration.
 *
 *   node scripts/seed_blog_drafts.mjs            # uses NEON_DATABASE_URL from .env.local
 *   node scripts/seed_blog_drafts.mjs --dry-run  # parse and print, no database
 *   node scripts/seed_blog_drafts.mjs --sql      # print the same inserts as SQL, no database
 *                                                # (paste into the Neon SQL editor or psql to
 *                                                # seed a branch .env.local doesn't point at)
 *
 * Frontmatter is a small YAML subset: `key: "string"`, `key: bare`, `tags: [a, b]`, and
 * `faq:` followed by `- q: "..."` / `a: "..."` pairs. Strings use JSON double-quote escaping.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const draftsDir = join(root, "src", "content", "blog-drafts");
const dryRun = process.argv.includes("--dry-run");
const printSql = process.argv.includes("--sql");

function scalar(raw) {
  const v = raw.trim();
  if (v.startsWith('"')) return JSON.parse(v);
  return v;
}

export function parseDraft(text, file) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`${file}: missing --- frontmatter ---`);
  const [, front, body] = match;
  const meta = { faq: [] };
  let inFaq = false;
  let current = null;
  for (const line of front.split("\n")) {
    if (!line.trim()) continue;
    if (inFaq && /^\s+- q:/.test(line)) {
      current = { q: scalar(line.replace(/^\s+- q:/, "")), a: "" };
      meta.faq.push(current);
      continue;
    }
    if (inFaq && /^\s+a:/.test(line) && current) {
      current.a = scalar(line.replace(/^\s+a:/, ""));
      continue;
    }
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!kv) throw new Error(`${file}: can't parse frontmatter line: ${line}`);
    const [, key, value] = kv;
    inFaq = key === "faq";
    if (inFaq) continue;
    if (key === "tags") {
      meta.tags = value.replace(/^\[|\]$/g, "").split(",").map((t) => t.trim()).filter(Boolean);
    } else {
      meta[key] = scalar(value);
    }
  }
  for (const required of ["title", "slug", "excerpt"]) {
    if (!meta[required]) throw new Error(`${file}: frontmatter needs "${required}"`);
  }
  if (meta.faq.some((f) => !f.q || !f.a)) throw new Error(`${file}: every faq item needs q and a`);
  return { ...meta, content: body.trim() + "\n" };
}

const files = readdirSync(draftsDir).filter((f) => f.endsWith(".md")).sort();
const drafts = files.map((f) => parseDraft(readFileSync(join(draftsDir, f), "utf8"), f));

if (dryRun) {
  for (const d of drafts) {
    const markers = (d.content.match(/\[SARAH[^\]]*\]/g) ?? []).length;
    console.log(`${d.slug}: "${d.title}" · ${d.tags?.length ?? 0} tags · ${d.faq.length} FAQ · ${markers} [SARAH] markers`);
  }
  process.exit(0);
}

if (printSql) {
  // Dollar-quoted literals, so markdown quotes and backslashes need no escaping.
  const TAG = "$seed$";
  const lit = (v) => {
    if (v === null || v === undefined) return "NULL";
    const s = String(v);
    if (s.includes(TAG)) throw new Error(`value contains ${TAG}; pick another quote tag`);
    return `${TAG}${s}${TAG}`;
  };
  for (const d of drafts) {
    const tags = `ARRAY[${(d.tags ?? []).map(lit).join(", ")}]::text[]`;
    const faq = d.faq.length ? `${lit(JSON.stringify(d.faq))}::jsonb` : "NULL";
    console.log(
      `INSERT INTO blog_posts (slug, title, excerpt, content, published, tags, color, description, seo_title, faq)\n` +
        `VALUES (${lit(d.slug)}, ${lit(d.title)}, ${lit(d.excerpt)}, ${lit(d.content)}, false, ${tags}, ` +
        `${lit(d.color ?? "rainbow-cyan")}, ${lit(d.description ?? null)}, ${lit(d.seo_title ?? null)}, ${faq})\n` +
        `ON CONFLICT (slug) DO NOTHING;\n`
    );
  }
  process.exit(0);
}

config({ path: join(root, ".env.local") });
if (!process.env.NEON_DATABASE_URL) {
  console.error("NEON_DATABASE_URL is not set (expected in .env.local)");
  process.exit(1);
}
const sql = neon(process.env.NEON_DATABASE_URL);

for (const d of drafts) {
  const rows = await sql`
    INSERT INTO blog_posts (slug, title, excerpt, content, published, tags, color, description, seo_title, faq)
    VALUES (
      ${d.slug}, ${d.title}, ${d.excerpt}, ${d.content}, false, ${d.tags ?? []}, ${d.color ?? "rainbow-cyan"},
      ${d.description ?? null}, ${d.seo_title ?? null}, ${d.faq.length ? JSON.stringify(d.faq) : null}::jsonb
    )
    ON CONFLICT (slug) DO NOTHING
    RETURNING id`;
  console.log(rows.length ? `inserted  ${d.slug} (draft)` : `skipped   ${d.slug} (already exists; left untouched)`);
}
