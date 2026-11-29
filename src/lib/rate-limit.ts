/**
 * Tiny in-memory fixed-window rate limiter. No infra: each serverless instance keeps its own
 * counts, so this is a speed bump against casual abuse, not a hard guarantee.
 */
export interface RateLimiter {
  /** True when this key may proceed (and records the hit). */
  check(key: string): { ok: boolean; retryAfterSeconds: number };
}

export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }): RateLimiter {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return {
    check(key: string) {
      const now = Date.now();
      // Opportunistic cleanup so the map can't grow without bound.
      if (hits.size > 5000) {
        for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      }
      const entry = hits.get(key);
      if (!entry || entry.resetAt <= now) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return { ok: true, retryAfterSeconds: 0 };
      }
      if (entry.count >= limit) {
        return { ok: false, retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000) };
      }
      entry.count += 1;
      return { ok: true, retryAfterSeconds: 0 };
    },
  };
}

/** Best-effort client IP from Vercel's proxy headers. Used only as an in-memory key, never stored. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}
