import { NextRequest, NextResponse } from "next/server";
import { AGE_GROUPS, EARLY_MIN_N, MIN_N, TESTS, type Sex, type TestId } from "@/lib/fitness-test/config";
import { testPercentiles, type PercentileResult } from "@/lib/fitness-test/percentile";
import type { Components } from "@/lib/fitness-test/scoring";
import { fetchTestRows, getRequester } from "@/lib/fitness-test/server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const limiter = createRateLimiter({ limit: 120, windowMs: 10 * 60 * 1000 });
const VARIANT_KEY_RE = /^t[1-5]\|[a-z0-9_=|]{1,90}$/;

function legacyShape(r: PercentileResult) {
  return r.status === "ok"
    ? { percentile: r.percentile, n: r.n, bucket_used: r.bucket, early: Boolean(r.early) }
    : { percentile: null, n: r.n, n_all_ages: r.nAllAges, bucket_used: null };
}

/**
 * GET /api/fitness-test/percentile?test=&sex=&age_group=&variant_key=&score=[&load=&reps=&squat=&load_bw=]
 *
 * Returns { percentile, n, bucket_used, status, components } (spec §8). Only opted-in,
 * unflagged results count, and the requester's own rows are excluded (session cookie or
 * the x-ft-anon header). Below MIN_N in the age bucket it falls back to all ages; an all-ages
 * bucket with EARLY_MIN_N to MIN_N - 1 results returns an early read (early: true).
 */
export async function GET(request: NextRequest) {
  const limit = limiter.check(clientIp(request));
  if (!limit.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const q = request.nextUrl.searchParams;
  const test = Number(q.get("test")) as TestId;
  const sex = q.get("sex") as Sex;
  const ageGroup = q.get("age_group") ?? "";
  const variantKey = q.get("variant_key") ?? "";
  const score = Number(q.get("score"));

  if (![1, 2, 3, 4, 5].includes(test)) return NextResponse.json({ error: "test must be 1-5" }, { status: 400 });
  if (sex !== "female" && sex !== "male") return NextResponse.json({ error: "sex must be female or male" }, { status: 400 });
  if (!AGE_GROUPS.some((g) => g.key === ageGroup)) return NextResponse.json({ error: "Unknown age_group" }, { status: 400 });
  if (!VARIANT_KEY_RE.test(variantKey) || !variantKey.startsWith(`t${test}|`)) return NextResponse.json({ error: "Bad variant_key" }, { status: 400 });
  if (!Number.isFinite(score)) return NextResponse.json({ error: "score must be a number" }, { status: 400 });

  const components: Components = {};
  for (const k of ["load", "reps", "squat", "load_bw"] as const) {
    const v = q.get(k);
    if (v !== null && v !== "" && Number.isFinite(Number(v))) components[k] = Number(v);
  }

  try {
    const who = await getRequester(request);
    const rows = await fetchTestRows(test, sex, who);
    const p = testPercentiles(rows, { test, variantKey, ageGroup, score, components, lowerIsBetter: TESTS[test].lowerIsBetter }, MIN_N, EARLY_MIN_N);
    return NextResponse.json(
      { ...legacyShape(p.score), status: p.score.status, minN: MIN_N, earlyMinN: EARLY_MIN_N, score: p.score, components: p.components },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("Fitness test percentile error:", error);
    return NextResponse.json({ error: "Community data is unavailable right now" }, { status: 503 });
  }
}
