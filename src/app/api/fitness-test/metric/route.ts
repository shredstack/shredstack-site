import { NextRequest, NextResponse } from "next/server";
import { METRIC_EVENTS, countMetric, type MetricEvent } from "@/lib/fitness-test/server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const limiter = createRateLimiter({ limit: 60, windowMs: 10 * 60 * 1000 });

/**
 * POST /api/fitness-test/metric { event }: bumps a first-party daily counter (no IP, no
 * identifiers stored). The client skips it when the browser opted out of analytics.
 */
export async function POST(request: NextRequest) {
  if (!limiter.check(clientIp(request)).ok) return new NextResponse(null, { status: 204 });
  try {
    const { event } = (await request.json()) as { event?: string };
    if (!METRIC_EVENTS.includes(event as MetricEvent)) return NextResponse.json({ error: "Unknown event" }, { status: 400 });
    await countMetric(event as MetricEvent);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Fitness test metric error:", error);
    return new NextResponse(null, { status: 204 });
  }
}
