import { NextRequest, NextResponse } from "next/server";
import { EVENTS } from "@/lib/fitness-test/config";
import { parseProfile, validateTest, type TestInput } from "@/lib/fitness-test/scoring";
import { deleteAnonForEvent, deleteOwn, ensureEvent, getRequester, upsertResults, upsertSubmission } from "@/lib/fitness-test/server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

// Generous enough for someone editing all five tests a few times; a speed bump for scripts.
const limiter = createRateLimiter({ limit: 40, windowMs: 10 * 60 * 1000 });

/**
 * POST /api/fitness-test/results: save results for one event.
 *
 * Body: { event, anonId?, profile, contribute, result? | results?, website? }
 * - `result` upserts one test (spec §8). `results` is the athlete's full set for the event:
 *   tests missing from it are removed (how the client syncs after sign-in or a local delete).
 * - Signed-in athletes are always saved (that's their history). Anonymous athletes are only
 *   saved when they opted in; sending contribute=false with an anonId deletes their rows.
 * - `website` is a honeypot: a non-empty value is accepted and silently dropped.
 */
export async function POST(request: NextRequest) {
  const limit = limiter.check(clientIp(request));
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many saves. Try again in a few minutes." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (typeof body.website === "string" && body.website.trim() !== "") return NextResponse.json({ ok: true });

  const event = typeof body.event === "string" ? body.event : "";
  if (!EVENTS.some((e) => e.slug === event)) return NextResponse.json({ error: "Unknown event" }, { status: 400 });

  const { profile, errors: profileErrors } = parseProfile(body.profile);
  if (!profile) return NextResponse.json({ error: "Check your profile", errors: profileErrors }, { status: 400 });

  const rawList: unknown[] = Array.isArray(body.results) ? body.results : body.result ? [body.result] : [];
  if (rawList.length > 5) return NextResponse.json({ error: "At most five results" }, { status: 400 });
  const inputs: TestInput[] = [];
  const errors: string[] = [];
  for (const raw of rawList) {
    const v = validateTest(raw, profile.bodyweightLb);
    if (v.input) inputs.push(v.input);
    else errors.push(...v.errors);
  }
  if (errors.length) return NextResponse.json({ error: "Check your results", errors }, { status: 400 });
  if (new Set(inputs.map((i) => i.test)).size !== inputs.length) return NextResponse.json({ error: "One result per test" }, { status: 400 });

  const contribute = body.contribute === true;

  try {
    const who = await getRequester(request, body.anonId);
    const eventId = await ensureEvent(event);
    if (!eventId) return NextResponse.json({ error: "Unknown event" }, { status: 400 });

    if (!who.userId) {
      if (!who.anonId) return NextResponse.json({ error: "Missing anonymous id" }, { status: 400 });
      if (!contribute) {
        // Anonymous + not contributing = nothing belongs on the server. Opting out deletes.
        await deleteAnonForEvent(eventId, who.anonId);
        return NextResponse.json({ saved: false, deleted: true });
      }
    }

    const submissionId = await upsertSubmission({ eventId, who, profile, contribute });
    const flagged = await upsertResults(submissionId, inputs, profile.bodyweightLb, Array.isArray(body.results));
    return NextResponse.json({ saved: true, submissionId, signedIn: Boolean(who.userId), flagged });
  } catch (error) {
    console.error("Fitness test save error:", error);
    return NextResponse.json({ error: "Couldn't save right now" }, { status: 500 });
  }
}

/** DELETE /api/fitness-test/results: delete everything the requester owns (all events). */
export async function DELETE(request: NextRequest) {
  const limit = limiter.check(clientIp(request));
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  try {
    const who = await getRequester(request);
    if (!who.userId && !who.anonId) return NextResponse.json({ error: "Nothing to delete" }, { status: 400 });
    const deleted = await deleteOwn(who);
    return NextResponse.json({ deleted });
  } catch (error) {
    console.error("Fitness test delete error:", error);
    return NextResponse.json({ error: "Couldn't delete right now" }, { status: 500 });
  }
}
