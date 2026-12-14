import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AffiliateDisclosure } from "@/components/affiliate/AffiliateDisclosure";
import { BlogMarkdown } from "@/components/BlogMarkdown";
import { JsonLd, PERSON_ID, breadcrumbSchema, faqSchema } from "@/components/JsonLd";
import { LiteYouTube } from "@/components/LiteYouTube";
import { FaqList } from "@/components/tools/ToolPage";
import { tools, toolPath, type Tool } from "@/data/tools";
import type { BlogPost } from "@/db/schema";
import { youtubeId } from "@/lib/blog/fields";
import { extractHeadings, getLinkedPartners, readingMinutes, wordCount } from "@/lib/blog/markdown";
import { getPublishedPost, getPublishedPosts, postPublishedDate } from "@/lib/blog/posts";
import { buildMetadata } from "@/lib/seo";
import { AUTHOR, SITE_NAME, absoluteUrl } from "@/lib/site";

const TOC_MIN_WORDS = 1200;

function postTitle(post: BlogPost): { title: string; absolute: boolean } {
  const seo = post.seoTitle?.trim();
  if (!seo) return { title: post.title, absolute: false };
  // Drafts' SEO titles already end in "| ShredStack"; don't let the template add it twice.
  return /\|\s*ShredStack\s*$/i.test(seo) ? { title: seo, absolute: true } : { title: seo, absolute: false };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) return { title: "Post Not Found", robots: { index: false, follow: false } };
  const { title, absolute } = postTitle(post);
  return buildMetadata({
    title,
    absoluteTitle: absolute,
    description: post.description?.trim() || post.excerpt,
    path: `/blog/${post.slug}`,
    ogImage: post.ogImage?.trim() || `/blog/${post.slug}/og`,
    ogImageAlt: post.title,
    type: "article",
    publishedTime: postPublishedDate(post)?.toISOString(),
    modifiedTime: post.updatedAt?.toISOString(),
  });
}

function formatDate(date: Date | null): string {
  return date ? date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "";
}

/** Up to 3 other published posts ranked by shared tags (then recency). */
function relatedPosts(post: BlogPost, all: BlogPost[]): BlogPost[] {
  const tags = new Set(post.tags ?? []);
  return all
    .filter((p) => p.slug !== post.slug)
    .map((p) => ({ p, shared: (p.tags ?? []).filter((t) => tags.has(t)).length }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared)
    .slice(0, 3)
    .map((x) => x.p);
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) notFound();

  const all = await getPublishedPosts();
  const affiliate = getLinkedPartners(post.content);
  const published = postPublishedDate(post);
  const updated = post.updatedAt;
  const minutes = readingMinutes(post.content);
  const headings = wordCount(post.content) > TOC_MIN_WORDS ? extractHeadings(post.content) : [];
  const faq = post.faq ?? [];
  const videoId = youtubeId(post.videoUrl);
  const relatedTools: Tool[] = tools.filter((t) => t.related.posts.includes(post.slug));
  const related = relatedPosts(post, all);
  const primaryTool = relatedTools[0];
  const url = absoluteUrl(`/blog/${post.slug}`);
  const image = absoluteUrl(post.ogImage?.trim() || `/blog/${post.slug}/og`);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description: post.description?.trim() || post.excerpt,
      url,
      mainEntityOfPage: url,
      image,
      ...(published ? { datePublished: published.toISOString() } : {}),
      ...(updated ? { dateModified: updated.toISOString() } : {}),
      author: { "@type": "Person", "@id": PERSON_ID, name: AUTHOR.name, url: AUTHOR.url },
      publisher: { "@id": PERSON_ID },
      keywords: (post.tags ?? []).join(", "),
      wordCount: wordCount(post.content),
      inLanguage: "en-US",
      isPartOf: { "@type": "Blog", name: `${SITE_NAME} Blog`, url: absoluteUrl("/blog") },
    },
    breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Blog", path: "/blog" },
      { name: post.title, path: `/blog/${post.slug}` },
    ]),
    ...(faq.length ? [faqSchema(faq)] : []),
    ...(videoId
      ? [
          {
            "@context": "https://schema.org",
            "@type": "VideoObject",
            name: post.title,
            description: post.description?.trim() || post.excerpt,
            thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
            contentUrl: `https://www.youtube.com/watch?v=${videoId}`,
          },
        ]
      : []),
  ];

  return (
    <div className="py-16">
      <JsonLd data={jsonLd} />
      <div className="section-container">
        <article className="max-w-3xl mx-auto">
          <nav aria-label="Breadcrumb" className="mb-8 text-sm text-surface-400">
            <Link href="/blog" className="inline-flex items-center hover:text-primary-400 transition-colors">
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              Back to Blog
            </Link>
          </nav>

          <header className="mb-10">
            <div className="flex flex-wrap gap-2 mb-4">
              {(post.tags ?? []).map((tag, i) => (
                <Link key={tag} href={`/blog?tag=${encodeURIComponent(tag)}`} className={`tag ${i % 2 === 0 ? "tag-primary" : "tag-accent"}`}>
                  {tag}
                </Link>
              ))}
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">{post.title}</h1>
            <p className="text-xl text-surface-400">{post.excerpt}</p>
            <p className="mt-6 text-sm text-surface-400">
              By{" "}
              <Link href="/about" className="text-surface-200 hover:text-accent-400">
                {AUTHOR.name}
              </Link>
              {published && (
                <>
                  {" "}· Published <time dateTime={published.toISOString()}>{formatDate(published)}</time>
                </>
              )}
              {updated && published && updated.getTime() - published.getTime() > 86_400_000 && (
                <>
                  {" "}· Updated <time dateTime={updated.toISOString()}>{formatDate(updated)}</time>
                </>
              )}{" "}
              · {minutes} min read
            </p>
          </header>

          <div className={`h-1 w-24 bg-${post.color} rounded mb-10`} />

          {/* Affiliate disclosure: required above the first affiliate link */}
          {affiliate.hasAffiliateLinks && (
            <AffiliateDisclosure
              variant={affiliate.partners.length === 1 ? "single" : "multi"}
              partner={affiliate.partners.length === 1 ? affiliate.partners[0] : undefined}
              className="mb-10"
            />
          )}

          {headings.length > 2 && (
            <nav aria-labelledby="toc-heading" className="mb-10 rounded-xl border border-surface-700 bg-surface-800/60 p-5">
              <h2 id="toc-heading" className="text-sm font-semibold uppercase tracking-wider text-surface-300">In this post</h2>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
                {headings.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`} className="text-accent-400 hover:text-accent-300">{h.text}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <BlogMarkdown content={post.content} postSlug={post.slug} publishedSlugs={new Set(all.map((p) => p.slug))} />

          {videoId && <LiteYouTube id={videoId} title={post.title} />}

          {faq.length > 0 && (
            <section aria-labelledby="faq-heading" className="mt-12">
              <h2 id="faq-heading" className="text-2xl font-bold text-white mb-4">FAQ</h2>
              <FaqList faq={faq} />
            </section>
          )}

          <section className="mt-12 rounded-xl border border-accent-500/30 bg-accent-500/5 p-6">
            {primaryTool ? (
              <>
                <h2 className="text-lg font-semibold text-white">Try the tool</h2>
                <p className="mt-1 text-surface-300">{primaryTool.tagline}</p>
                <Link href={toolPath(primaryTool)} className="btn-primary mt-4 inline-flex">
                  Open {primaryTool.shortName} &rarr;
                </Link>
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold text-white">Questions or ideas?</h2>
                <p className="mt-1 text-surface-300">I&apos;d love to hear how this landed for you.</p>
                <Link href="/contact" className="btn-primary mt-4 inline-flex">Get in touch</Link>
              </>
            )}
          </section>

          {(relatedTools.length > 0 || related.length > 0) && (
            <section aria-labelledby="related-heading" className="mt-12">
              <h2 id="related-heading" className="text-2xl font-bold text-white mb-4">Related</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {related.map((p) => (
                  <li key={p.slug}>
                    <Link href={`/blog/${p.slug}`} className="card block p-4 hover:border-surface-600">
                      <span className="text-xs uppercase tracking-wider text-surface-500">Post</span>
                      <span className="mt-1 block font-medium text-white">{p.title}</span>
                    </Link>
                  </li>
                ))}
                {relatedTools.map((t) => (
                  <li key={t.slug}>
                    <Link href={toolPath(t)} className="card block p-4 hover:border-surface-600">
                      <span className="text-xs uppercase tracking-wider text-surface-500">Free tool</span>
                      <span className="mt-1 block font-medium text-white">{t.emoji} {t.shortName}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <footer className="mt-12 pt-8 border-t border-surface-700 text-sm text-surface-400">
            By {AUTHOR.name}
            {updated && <> · Last updated <time dateTime={updated.toISOString()}>{formatDate(updated)}</time></>}
          </footer>
        </article>
      </div>
    </div>
  );
}
