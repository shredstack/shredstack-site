import { NextRequest, NextResponse } from 'next/server';
import { db, blogPosts } from '@/db';
import { desc, eq } from 'drizzle-orm';
import { isAdminRequest, requireAdmin } from '@/lib/admin-auth';
import { countSarahMarkers } from '@/lib/blog/markdown';
import { parseSeoFields } from '@/lib/blog/fields';

const listColumns = {
  id: blogPosts.id,
  slug: blogPosts.slug,
  title: blogPosts.title,
  excerpt: blogPosts.excerpt,
  published: blogPosts.published,
  tags: blogPosts.tags,
  color: blogPosts.color,
  createdAt: blogPosts.createdAt,
  updatedAt: blogPosts.updatedAt,
  publishedAt: blogPosts.publishedAt,
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// GET /api/blog - Published posts. `?all=true` (drafts included) requires the admin password.
export async function GET(request: NextRequest) {
  try {
    const includeUnpublished = request.nextUrl.searchParams.get('all') === 'true';
    if (includeUnpublished) {
      const denied = requireAdmin(request);
      if (denied) return denied;
    }

    const posts = includeUnpublished
      ? (
          await db
            .select({
              ...listColumns,
              content: blogPosts.content,
              description: blogPosts.description,
              seoTitle: blogPosts.seoTitle,
              faq: blogPosts.faq,
            })
            .from(blogPosts)
            .orderBy(desc(blogPosts.createdAt))
        ).map(({ content, description, seoTitle, faq, ...post }) => ({
          ...post,
          // Admin list only: how many [SARAH: ...] placeholders still need filling.
          placeholders: countSarahMarkers(post.title, post.excerpt, content, description, seoTitle, JSON.stringify(faq ?? [])),
        }))
      : await db
          .select(listColumns)
          .from(blogPosts)
          .where(eq(blogPosts.published, true))
          .orderBy(desc(blogPosts.createdAt));

    return NextResponse.json(posts, {
      headers: { 'Cache-Control': isAdminRequest(request) ? 'no-store' : 'public, max-age=60' },
    });
  } catch (error) {
    console.error('Error fetching blog posts:', error);
    return NextResponse.json(
      { error: 'Failed to fetch blog posts' },
      { status: 500 }
    );
  }
}

// POST /api/blog - Create a new blog post (admin only)
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  try {
    const body = await request.json();
    const { slug, title, excerpt, content, published, tags, color } = body;

    if (!slug || !title || !excerpt || !content) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }
    if (typeof slug !== 'string' || !SLUG_PATTERN.test(slug)) {
      return NextResponse.json(
        { error: 'Slug must be lowercase letters, numbers and single hyphens' },
        { status: 400 }
      );
    }

    const seo = parseSeoFields(body);
    if ('error' in seo) {
      return NextResponse.json({ error: seo.error }, { status: 400 });
    }

    if (published && countSarahMarkers(title, excerpt, content, seo.fields.description, seo.fields.seoTitle, JSON.stringify(seo.fields.faq ?? [])) > 0) {
      return NextResponse.json(
        { error: "Can't publish: the post still has [SARAH: ...] placeholders to fill." },
        { status: 422 }
      );
    }

    const result = await db
      .insert(blogPosts)
      .values({
        slug,
        title,
        excerpt,
        content,
        published: published || false,
        tags: tags || [],
        color: color || 'rainbow-cyan',
        ...seo.fields,
        ...(published ? { publishedAt: new Date() } : {}),
      })
      .returning();

    return NextResponse.json(result[0], { status: 201 });
  } catch (error) {
    console.error('Error creating blog post:', error);
    return NextResponse.json(
      { error: 'Failed to create blog post' },
      { status: 500 }
    );
  }
}
