import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { fitnessTestSubmissions } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-auth";
import { CURRENT_EVENT, EVENTS } from "@/lib/fitness-test/config";
import { parseSeedCsv } from "@/lib/fitness-test/seed-csv";
import { ensureEvent, upsertResults } from "@/lib/fitness-test/server";

const LABEL_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;

/**
 * POST /api/admin/fitness-test/seed { label, csv, event?, dryRun?, replace? }: imports anonymized
 * historical results (spec §4.3) as source 'seed:<label>'. Seed rows count toward n and are
 * flagged as seed in the admin view. The athlete column groups rows and is never stored.
 * Only import results you have consent to use. A label that already has rows is refused unless
 * replace=true, which deletes that batch first (so re-running an import never double-counts).
 */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const body = (await request.json().catch(() => ({}))) as { label?: string; csv?: string; event?: string; dryRun?: boolean; replace?: boolean };
  const label = (body.label ?? "").trim().toLowerCase();
  if (!LABEL_RE.test(label)) return NextResponse.json({ error: "label: 2–61 lowercase letters, digits or dashes" }, { status: 400 });
  if (typeof body.csv !== "string" || body.csv.length > 2_000_000) return NextResponse.json({ error: "csv required (max 2 MB)" }, { status: 400 });
  const eventSlug = body.event ?? CURRENT_EVENT.slug;
  if (!EVENTS.some((e) => e.slug === eventSlug)) return NextResponse.json({ error: "Unknown event" }, { status: 400 });

  const parsed = parseSeedCsv(body.csv);
  const results = parsed.athletes.reduce((n, a) => n + a.results.length, 0);
  if (body.dryRun || parsed.athletes.length === 0) {
    return NextResponse.json({ dryRun: true, rows: parsed.rows, athletes: parsed.athletes.length, results, errors: parsed.errors });
  }

  try {
    const eventId = await ensureEvent(eventSlug);
    if (!eventId) return NextResponse.json({ error: "Unknown event" }, { status: 400 });
    const source = `seed:${label}`;
    const existing = await db.select({ id: fitnessTestSubmissions.id }).from(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.source, source)).limit(1);
    if (existing.length && !body.replace) {
      return NextResponse.json({ error: `${source} already exists. Tick "Replace" to swap it for this CSV, or use a new label.` }, { status: 409 });
    }
    const replaced = existing.length
      ? (await db.delete(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.source, source)).returning({ id: fitnessTestSubmissions.id })).length
      : 0;
    let flagged = 0;
    for (const athlete of parsed.athletes) {
      const [sub] = await db
        .insert(fitnessTestSubmissions)
        .values({
          eventId,
          sex: athlete.profile.sex,
          age: athlete.profile.age ?? null,
          ageGroup: athlete.profile.ageGroup,
          bodyweightLb: athlete.profile.bodyweightLb ?? null,
          contribute: true,
          source,
        })
        .returning({ id: fitnessTestSubmissions.id });
      const f = await upsertResults(sub.id, athlete.results, athlete.profile.bodyweightLb, false);
      flagged += Object.keys(f).length;
    }
    return NextResponse.json({ imported: true, source, replaced, athletes: parsed.athletes.length, results, flagged, errors: parsed.errors });
  } catch (error) {
    console.error("Fitness test seed import error:", error);
    return NextResponse.json({ error: "Import failed" }, { status: 500 });
  }
}

/** DELETE /api/admin/fitness-test/seed?label=: removes one seed batch (and its results). */
export async function DELETE(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const label = request.nextUrl.searchParams.get("label") ?? "";
  if (!LABEL_RE.test(label)) return NextResponse.json({ error: "label required" }, { status: 400 });
  try {
    const removed = await db.delete(fitnessTestSubmissions).where(eq(fitnessTestSubmissions.source, `seed:${label}`)).returning({ id: fitnessTestSubmissions.id });
    return NextResponse.json({ removed: removed.length });
  } catch (error) {
    console.error("Fitness test seed delete error:", error);
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
