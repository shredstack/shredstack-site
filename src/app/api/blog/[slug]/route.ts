import { NextRequest, NextResponse } from 'next/server';
import { db, blogPosts } from '@/db';
import { eq } from 'drizzle-orm';
import { isAdminRequest, requireAdmin } from '@/lib/admin-auth';
import { countSarahMarkers } from '@/lib/blog/markdown';
import { parseSeoFields } from '@/lib/blog/fields';

// GET /api/blog/[slug] - A published post, or any post for the admin.
// Drafts answer 404 (not 401) to everyone else, so their slugs don't leak.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const isAdmin = isAdminRequest(request);

    const posts = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.slug, slug));

    const post = posts[0];
    if (!post || (!post.published && !isAdmin)) {
      return NextResponse.json(
        { error: 'Blog post not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(post, {
      headers: { 'Cache-Control': isAdmin ? 'no-store' : 'public, max-age=60' },
    });
  } catch (error) {
    console.error('Error fetching blog post:', error);
    return NextResponse.json(
      { error: 'Failed to fetch blog post' },
      { status: 500 }
    );
  }
}

// PUT /api/blog/[slug] - Update a blog post (admin only)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  try {
    const { slug } = await params;
    const body = await request.json();
    const { title, excerpt, content, published, tags, color } = body;

    const [existing] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug));
    if (!existing) {
      return NextResponse.json({ error: 'Blog post not found' }, { status: 404 });
    }

    const seo = parseSeoFields(body);
    if ('error' in seo) {
      return NextResponse.json({ error: seo.error }, { status: 400 });
    }

    // A post that still has [SARAH: ...] placeholders can never go public.
    const willBePublished = published ?? existing.published;
    if (willBePublished) {
      const markers = countSarahMarkers(
        title ?? existing.title,
        excerpt ?? existing.excerpt,
        content ?? existing.content,
        seo.fields.description !== undefined ? seo.fields.description : existing.description,
        seo.fields.seoTitle !== undefined ? seo.fields.seoTitle : existing.seoTitle,
        JSON.stringify((seo.fields.faq !== undefined ? seo.fields.faq : existing.faq) ?? []),
      );
      if (markers > 0) {
        return NextResponse.json(
          { error: `Can't publish: the post still has ${markers} [SARAH: ...] placeholder(s) to fill.` },
          { status: 422 }
        );
      }
    }

    const result = await db
      .update(blogPosts)
      .set({
        ...(title !== undefined && { title }),
        ...(excerpt !== undefined && { excerpt }),
        ...(content !== undefined && { content }),
        ...(published !== undefined && { published }),
        ...(tags !== undefined && { tags }),
        ...(color !== undefined && { color }),
        ...seo.fields,
        // First publish stamps published_at; it never moves after that.
        ...(willBePublished && !existing.publishedAt ? { publishedAt: new Date() } : {}),
        updatedAt: new Date(),
      })
      .where(eq(blogPosts.slug, slug))
      .returning();

    if (result.length === 0) {
      return NextResponse.json(
        { error: 'Blog post not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(result[0]);
  } catch (error) {
    console.error('Error updating blog post:', error);
    return NextResponse.json(
      { error: 'Failed to update blog post' },
      { status: 500 }
    );
  }
}

// DELETE /api/blog/[slug] - Delete a blog post (admin only)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  try {
    const { slug } = await params;

    const result = await db
      .delete(blogPosts)
      .where(eq(blogPosts.slug, slug))
      .returning({ id: blogPosts.id });

    if (result.length === 0) {
      return NextResponse.json(
        { error: 'Blog post not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ message: 'Blog post deleted' });
  } catch (error) {
    console.error('Error deleting blog post:', error);
    return NextResponse.json(
      { error: 'Failed to delete blog post' },
      { status: 500 }
    );
  }
}
