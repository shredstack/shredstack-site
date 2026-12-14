import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import Link from "next/link";
import { getPublishedPosts, postPublishedDate } from "@/lib/blog/posts";
import { readingMinutes } from "@/lib/blog/markdown";

export const metadata: Metadata = buildMetadata({
  title: "Blog",
  description:
    "Posts from Sarah Dorich: the stories and real numbers behind ShredStack's free tools, from CrossFit and HYROX training data to board sizing and parenting.",
  path: "/blog",
});

// Force dynamic rendering to always fetch fresh data
export const dynamic = 'force-dynamic';

function formatDate(date: Date | null): string {
  if (!date) return '';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string | string[] }>;
}) {
  // Only published posts are ever queried: drafts (and their titles) never reach this page.
  const publishedPosts = await getPublishedPosts();
  const rawTag = (await searchParams).tag;
  const activeTag = typeof rawTag === "string" ? rawTag : undefined;
  const allTags = Array.from(new Set(publishedPosts.flatMap((p) => p.tags ?? []))).sort();
  const posts = activeTag ? publishedPosts.filter((p) => (p.tags ?? []).includes(activeTag)) : publishedPosts;

  return (
    <div className="py-16">
      <div className="section-container">
        {/* Header */}
        <div className="max-w-3xl mb-12">
          <h1 className="text-4xl font-bold text-white mb-4">
            <span className="text-gradient-rainbow">Blog</span>
          </h1>
          <p className="text-xl text-surface-300">
            The stories and real numbers behind the free tools: training data, board sizing, and building things for my family.
          </p>
        </div>

        {allTags.length > 1 && (
          <nav aria-label="Filter by tag" className="mb-8 flex flex-wrap gap-2">
            <Link href="/blog" className={`tag ${!activeTag ? "tag-primary" : ""}`} aria-current={!activeTag ? "page" : undefined}>
              All
            </Link>
            {allTags.map((tag) => (
              <Link
                key={tag}
                href={`/blog?tag=${encodeURIComponent(tag)}`}
                className={`tag ${activeTag === tag ? "tag-primary" : ""}`}
                aria-current={activeTag === tag ? "page" : undefined}
              >
                {tag}
              </Link>
            ))}
          </nav>
        )}

        {posts.length > 0 ? (
          <section className="mb-16">
            <h2 className="sr-only">{activeTag ? `Posts tagged ${activeTag}` : "Latest posts"}</h2>
            <div className="space-y-6">
              {posts.map((post) => (
                <Link key={post.slug} href={`/blog/${post.slug}`} className="block">
                  <article className="card p-6 relative overflow-hidden group hover:border-primary-500/50 transition-all">
                    <div className={`absolute top-0 left-0 right-0 h-1 bg-${post.color}`} />
                    <div className="flex flex-wrap items-center gap-3 mb-3">
                      <span className="px-2 py-1 text-xs font-medium bg-surface-700/50 text-surface-300 rounded-full border border-surface-600">
                        {formatDate(postPublishedDate(post))} · {readingMinutes(post.content)} min read
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {(post.tags ?? []).map((tag, i) => (
                          <span key={tag} className={`tag ${i % 2 === 0 ? "tag-primary" : "tag-accent"}`}>
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2 group-hover:text-primary-400 transition-colors">
                      {post.title}
                    </h3>
                    <p className="text-surface-400">{post.excerpt}</p>
                    <span className="inline-flex items-center text-primary-400 mt-4 text-sm font-medium">
                      Read more
                      <svg className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </span>
                  </article>
                </Link>
              ))}
            </div>
          </section>
        ) : (
          <div className="mb-12 p-6 card relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rainbow-indigo via-rainbow-cyan to-rainbow-teal" />
            <h2 className="font-semibold text-white">{activeTag ? `No posts tagged "${activeTag}" yet.` : "The first posts are on the way."}</h2>
            <p className="text-surface-400 mt-1">
              In the meantime, the free tools are ready to use: a CrossFit-to-HYROX readiness check, a board size finder,
              a wakesurf setup calculator and more.
            </p>
            <Link href="/tools" className="btn-primary mt-4 inline-flex">
              Browse the free tools
            </Link>
          </div>
        )}

        {/* Newsletter CTA */}
        <div className="mt-16 p-8 bg-gradient-to-r from-rainbow-indigo via-primary-600 to-rainbow-cyan rounded-xl text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-surface-900/50" />
          <div className="relative z-10">
            <h3 className="text-xl font-semibold text-white mb-2">
              Stay in the loop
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

        {/* Discreet admin link */}
        <div className="mt-12 text-center">
          <Link
            href="/admin/blog"
            rel="nofollow"
            className="text-surface-500 hover:text-surface-300 text-xs transition-colors"
          >
            Manage
          </Link>
        </div>
      </div>
    </div>
  );
}
