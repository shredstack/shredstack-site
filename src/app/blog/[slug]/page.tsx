import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, blogPosts, type BlogPost } from "@/db";
import { and, eq } from "drizzle-orm";
import { AffiliateDisclosure } from "@/components/affiliate/AffiliateDisclosure";
import { BlogMarkdown } from "@/components/BlogMarkdown";
import { getLinkedPartners } from "@/lib/blog/markdown";

/** Published posts only: drafts are never rendered publicly (admins preview them in the editor). */
async function getBlogPost(slug: string): Promise<BlogPost | null> {
  try {
    const posts = await db
      .select()
      .from(blogPosts)
      .where(and(eq(blogPosts.slug, slug), eq(blogPosts.published, true)));
    return posts.length > 0 ? posts[0] : null;
  } catch (error) {
    console.error('Error fetching blog post:', error);
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPost(slug);

  if (!post) {
    return {
      title: "Post Not Found",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: post.title,
    description: post.excerpt,
  };
}

function formatDate(date: Date | null): string {
  if (!date) return '';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getBlogPost(slug);

  if (!post) {
    notFound();
  }

  const affiliate = getLinkedPartners(post.content);

  return (
    <div className="py-16">
      <div className="section-container">
        <article className="max-w-3xl mx-auto">
          {/* Back Link */}
          <Link
            href="/blog"
            className="inline-flex items-center text-surface-400 hover:text-primary-400 mb-8 transition-colors"
          >
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back to Blog
          </Link>

          {/* Header */}
          <header className="mb-12">
            <div className="flex items-center gap-3 mb-4">
              <span className="px-2 py-1 text-xs font-medium bg-surface-700/50 text-surface-300 rounded-full border border-surface-600">
                {formatDate(post.createdAt)}
              </span>
              <div className="flex gap-2">
                {(post.tags ?? []).map((tag, i) => (
                  <span
                    key={tag}
                    className={`tag ${i % 2 === 0 ? 'tag-primary' : 'tag-accent'}`}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">
              {post.title}
            </h1>
            <p className="text-xl text-surface-400">
              {post.excerpt}
            </p>
          </header>

          {/* Divider */}
          <div className={`h-1 w-24 bg-${post.color} rounded mb-12`} />

          {/* Affiliate disclosure: required above the first affiliate link */}
          {affiliate.hasAffiliateLinks && (
            <AffiliateDisclosure
              variant={affiliate.partners.length === 1 ? "single" : "multi"}
              partner={affiliate.partners.length === 1 ? affiliate.partners[0] : undefined}
              className="mb-10"
            />
          )}

          {/* Content */}
          <BlogMarkdown content={post.content} postSlug={post.slug} />

          {/* Footer */}
          <footer className="mt-16 pt-8 border-t border-surface-700">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="text-center sm:text-left">
                <p className="text-surface-400 text-sm">
                  Last updated: {formatDate(post.updatedAt)}
                </p>
              </div>
              <Link
                href="/contact"
                className="btn-primary"
              >
                Get in Touch
              </Link>
            </div>
          </footer>
        </article>

        {/* Newsletter CTA */}
        <div className="max-w-3xl mx-auto mt-16 p-8 bg-gradient-to-r from-rainbow-indigo via-primary-600 to-rainbow-cyan rounded-xl text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-surface-900/50" />
          <div className="relative z-10">
            <h3 className="text-xl font-semibold text-white mb-2">
              Enjoyed this post?
            </h3>
            <p className="text-surface-200 mb-6">
              Get notified when new posts go live.
            </p>
            <Link
              href="/contact"
              className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-white text-surface-900 font-semibold hover:bg-surface-100 transition-colors shadow-lg"
            >
              Subscribe via Contact
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
