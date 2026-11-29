import { NextRequest, NextResponse } from 'next/server';
import { db, cfdDashboards } from '@/db';
import { eq } from 'drizzle-orm';
import { clientIp, createRateLimiter } from '@/lib/rate-limit';

/**
 * The saved payload is the dashboard's processed summary (monthly counts, movements, lifts and
 * the last 100 workouts), typically tens of KB. 512 KB leaves lots of headroom for long
 * histories while stopping someone from using the table as free file storage.
 */
const MAX_BODY_BYTES = 512 * 1024;
const MAX_NAME_LENGTH = 80;

/** 10 saves per IP per 10 minutes, per server instance. */
const saveLimiter = createRateLimiter({ limit: 10, windowMs: 10 * 60 * 1000 });

export async function POST(request: NextRequest) {
  const limit = saveLimiter.check(clientIp(request));
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many saves from this connection. Try again in a few minutes.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'Dashboard is too large to save.' }, { status: 413 });
  }

  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'Dashboard is too large to save.' }, { status: 413 });
    }

    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }
    const { name, data } = (body ?? {}) as { name?: unknown; data?: unknown };

    if (typeof name !== 'string' || typeof data !== 'string' || !name || !data) {
      return NextResponse.json(
        { error: 'Name and data are required' },
        { status: 400 }
      );
    }
    if (name.trim().length > MAX_NAME_LENGTH) {
      return NextResponse.json(
        { error: `Name must be ${MAX_NAME_LENGTH} characters or fewer` },
        { status: 400 }
      );
    }

    // Sanitize name into a URL-friendly slug
    const cleanName = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    if (!cleanName) {
      return NextResponse.json(
        { error: 'Name must contain at least one letter or number' },
        { status: 400 }
      );
    }

    // Build slug: name_YYYYMMDD
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const slug = `${cleanName}_${dateStr}`;

    // Validate data is parseable JSON
    try {
      JSON.parse(data);
    } catch {
      return NextResponse.json(
        { error: 'Invalid dashboard data' },
        { status: 400 }
      );
    }

    // Upsert: if slug exists, update it
    const existing = await db
      .select()
      .from(cfdDashboards)
      .where(eq(cfdDashboards.slug, slug));

    if (existing.length > 0) {
      await db
        .update(cfdDashboards)
        .set({ data, displayName: name.trim() })
        .where(eq(cfdDashboards.slug, slug));
    } else {
      await db.insert(cfdDashboards).values({
        slug,
        displayName: name.trim(),
        data,
      });
    }

    return NextResponse.json(
      { slug, message: 'Dashboard saved!' },
      { status: 201 }
    );
  } catch (error) {
    console.error('CFD dashboard save error:', error);
    return NextResponse.json(
      { error: 'Failed to save dashboard. Please try again.' },
      { status: 500 }
    );
  }
}
