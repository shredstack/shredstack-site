import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { getTool, toolPath } from "@/data/tools";
import { EVENTS, RETEST_MONTHS, type TestId } from "@/lib/fitness-test/config";
import { buildResultsEmail, type MoreTool } from "@/lib/fitness-test/email";
import type { TestPercentiles } from "@/lib/fitness-test/percentile";
import { addMonths, retestIcs } from "@/lib/fitness-test/profile";
import { parseProfile, scoreTest, validateTest, type TestInput } from "@/lib/fitness-test/scoring";
import { countMetric, getRequester, percentilesFor } from "@/lib/fitness-test/server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { absoluteUrl } from "@/lib/site";

// Each request sends an email to any address, so keep it from becoming a mail cannon:
// a few per IP, and fewer per recipient.
const ipLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
const toLimiter = createRateLimiter({ limit: 3, windowMs: 60 * 60 * 1000 });

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DIVISIONS = ["rx", "scaled", "masters"] as const;

/** The tools promoted at the bottom of the email, in order. Edit freely; unknown slugs are skipped. */
const MORE_TOOL_SLUGS = ["hyrox-readiness", "hyrox-division-standards", "pushpress-ai-connector", "wakesurf-setup"];

/** Tags links from the email so site analytics can tell they came from it. */
function tracked(path: string): string {
  const url = new URL(absoluteUrl(path));
  url.searchParams.set("utm_source", "fitness-test-email");
  url.searchParams.set("utm_medium", "email");
  return url.toString();
}

function moreTools(): MoreTool[] {
  return MORE_TOOL_SLUGS.flatMap((slug) => {
    const t = getTool(slug);
    return t ? [{ emoji: t.emoji, name: t.shortName, tagline: t.tagline, url: tracked(toolPath(t)) }] : [];
  });
}

/**
 * POST /api/fitness-test/email: email the athlete their full report (no sign-in needed).
 *
 * Body: { email, event, anonId?, profile, division, units, showEstimate, retestMonths, results, website? }
 * The results come from the browser (anonymous athletes' results live there); they're
 * validated like a save, and percentiles are recomputed here so the email matches the page.
 * Nothing is stored: not the address, not the results. Every line of the email is generated
 * from validated, structured data, so it can't carry anyone's free text.
 */
export async function POST(request: NextRequest) {
  const ipLimit = ipLimiter.check(clientIp(request));
  if (!ipLimit.ok) {
    return NextResponse.json({ error: "Too many emails from here. Try again in a few minutes." }, { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  // Honeypot: pretend it worked.
  if (typeof body.website === "string" && body.website.trim() !== "") return NextResponse.json({ ok: true });

  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });

  const event = typeof body.event === "string" ? body.event : "";
  if (!EVENTS.some((e) => e.slug === event)) return NextResponse.json({ error: "Unknown event" }, { status: 400 });

  const { profile, errors: profileErrors } = parseProfile(body.profile);
  if (!profile) return NextResponse.json({ error: "Check your profile", errors: profileErrors }, { status: 400 });

  const division = DIVISIONS.find((d) => d === body.division) ?? "rx";
  const units = body.units === "kg" ? "kg" : "lb";
  const retestMonths = RETEST_MONTHS.find((m) => m === body.retestMonths) ?? RETEST_MONTHS[0];
  const showEstimate = body.showEstimate === true;

  const rawList: unknown[] = Array.isArray(body.results) ? body.results : [];
  if (rawList.length === 0) return NextResponse.json({ error: "Log at least one test first." }, { status: 400 });
  if (rawList.length > 5) return NextResponse.json({ error: "At most five results" }, { status: 400 });
  const inputs: Partial<Record<TestId, TestInput>> = {};
  const errors: string[] = [];
  for (const raw of rawList) {
    const v = validateTest(raw, profile.bodyweightLb);
    if (!v.input) errors.push(...v.errors);
    else if (inputs[v.input.test]) errors.push("One result per test");
    else inputs[v.input.test] = v.input;
  }
  if (errors.length) return NextResponse.json({ error: "Check your results", errors }, { status: 400 });

  // Only spend the per-recipient allowance on a request that would actually send.
  const toLimit = toLimiter.check(email.toLowerCase());
  if (!toLimit.ok) {
    return NextResponse.json({ error: "We've already sent a few reports to that address. Try again later." }, { status: 429, headers: { "Retry-After": String(toLimit.retryAfterSeconds) } });
  }

  // Same numbers as the page: the requester's own rows are left out of their percentiles.
  let percentiles: Partial<Record<TestId, TestPercentiles>> = {};
  let percentilesUnavailable = false;
  try {
    const who = await getRequester(request, body.anonId);
    const scored = Object.values(inputs).map((input) => scoreTest(input!, profile.bodyweightLb));
    percentiles = await percentilesFor(profile, scored, who);
  } catch (error) {
    console.error("Fitness test email: percentiles unavailable:", error);
    percentilesUnavailable = true;
  }

  const today = new Date().toISOString().slice(0, 10);
  const retestDate = addMonths(today, retestMonths);
  const toolUrl = tracked("/tools/fitness-test");
  const ics = retestIcs({ date: retestDate, url: absoluteUrl("/tools/fitness-test"), uid: `hfay-retest-${retestDate}-${crypto.randomUUID().slice(0, 8)}` });

  const report = buildResultsEmail({
    profile,
    division,
    units,
    inputs,
    percentiles,
    percentilesUnavailable,
    showEstimate,
    today,
    retestDate,
    icsAttached: true,
    links: { tool: toolUrl, methodology: tracked("/tools/fitness-test/methodology"), allTools: tracked("/tools"), home: tracked("/") },
    moreTools: moreTools(),
  });

  try {
    if (resend) {
      const { error } = await resend.emails.send({
        from: "ShredStack <noreply@shredstack.net>",
        to: email,
        subject: report.subject,
        html: report.html,
        text: report.text,
        attachments: [{ filename: "retest-how-fit-are-you.ics", content: Buffer.from(ics, "utf-8"), contentType: "text/calendar; charset=utf-8" }],
        tags: [{ name: "category", value: "fitness_test_report" }],
      });
      if (error) throw new Error(error.message);
    } else {
      // Dev fallback (no RESEND_API_KEY): nothing is sent. Preview the design with
      // scripts/preview-fitness-test-email.mjs.
      console.log(`\n✉️  Fitness test report for ${email} (not sent: RESEND_API_KEY is unset)\n   Subject: ${report.subject}\n`);
    }
  } catch (error) {
    console.error("Fitness test email send error:", error);
    return NextResponse.json({ error: "Couldn't send the email right now. Try again in a minute." }, { status: 502 });
  }

  countMetric("email_report").catch(() => {});
  return NextResponse.json({ ok: true });
}
