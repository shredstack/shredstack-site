import type { Metadata } from "next";
import Link from "next/link";
import { ProjectCard } from "@/components/ProjectCard";
import {
  getFeaturedPersonalProjects,
  getFeaturedProfessionalProjects,
} from "@/data/projects";
import { getFeaturedPartners } from "@/data/partners";
import { PLACEMENTS } from "@/lib/affiliate/placements";
import { AffiliateDisclosure } from "@/components/affiliate/AffiliateDisclosure";
import { PartnerCard } from "@/components/affiliate/PartnerCard";
import { buildMetadata } from "@/lib/seo";
import { getPublishedPosts } from "@/lib/blog/posts";
import { POST_SLUGS } from "@/data/posts";
import { SarahTodo } from "@/components/SarahTodo";
import { PathCards } from "@/components/home/PathCards";
import { SkateSizerInline } from "@/components/tools/SkateSizerInline";
import { readingMinutes } from "@/lib/blog/markdown";

// Re-render at most hourly so newly published posts show up without a deploy.
export const revalidate = 3600;

export const metadata: Metadata = buildMetadata({
  title: "ShredStack: Free Tools for Family, Fitness & Board Sports",
  description:
    "Free calculators and trackers from a mom who codes: wakesurf boat setup, kids' board sizing, CrossFit-to-HYROX readiness, PushPress analysis, and the stories behind them.",
  path: "/",
  absoluteTitle: true,
});

function formatDate(date: Date | null): string {
  return date ? date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "";
}

export default async function Home() {
  const featuredPartners = getFeaturedPartners().slice(0, 3);
  const posts = await getPublishedPosts();
  const latestPosts = posts.slice(0, 3);
  const published = new Set(posts.map((p) => p.slug));
  const postHref = (slug: string, hash = "") => (published.has(slug) ? `/blog/${slug}${hash}` : null);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-surface-900">
        <div className="section-container py-20 md:py-32 relative z-10">
          <div className="max-w-3xl">
            <h1 className="text-4xl md:text-6xl font-bold text-white leading-tight">
              Free tools for the family that{" "}
              <span className="text-gradient-rainbow">lifts, races &amp; shreds</span>
            </h1>
            <p className="mt-6 text-lg md:text-2xl text-surface-300 leading-relaxed">
              I&apos;m Sarah: AI &amp; data engineer, CrossFit athlete, HYROX racer, snowboarder, wake-boat mom of
              two in Draper, Utah. When the internet doesn&apos;t have the tool my family or training needs, I build
              it and share it here, free.
            </p>
            <SarahTodo className="mt-4">
              [SARAH: confirm &quot;snowboarder&quot; and &quot;wake-boat mom&quot; read right; swap in
              &quot;wakesurfer&quot; if that&apos;s you. Also OK to show &quot;Draper, Utah&quot; publicly here and in
              the Person schema? (Part 10, Q6)]
            </SarahTodo>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link href="/tools" className="btn-primary">
                Browse free tools
              </Link>
              <Link href="/projects" className="btn-secondary">
                View Projects
              </Link>
              {/* Featured: promotes /partners while there are featured partners */}
              {featuredPartners.length > 0 && (
                <Link
                  href="/partners"
                  className="relative inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-gradient-to-r from-rainbow-orange to-rainbow-yellow text-surface-900 font-semibold shadow-lg shadow-rainbow-orange/25 hover:shadow-xl hover:shadow-rainbow-orange/40 hover:brightness-110 transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-rainbow-orange focus:ring-offset-2 focus:ring-offset-surface-900"
                >
                  Partners
                  <span className="absolute -top-2 -right-2 rounded-full bg-rainbow-pink px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow">
                    New
                  </span>
                </Link>
              )}
              <Link href="/contact" className="btn-secondary">
                Get in Touch
              </Link>
              <Link href="#beyond-the-code" className="btn-secondary">
                Beyond the Code
              </Link>
            </div>
          </div>
        </div>

        {/* Colorful decorative elements */}
        <div className="absolute -right-20 -top-20 w-96 h-96 bg-rainbow-indigo rounded-full blur-3xl opacity-20" />
        <div className="absolute -right-10 top-40 w-72 h-72 bg-rainbow-cyan rounded-full blur-3xl opacity-20" />
        <div className="absolute left-10 bottom-10 w-64 h-64 bg-rainbow-purple rounded-full blur-3xl opacity-15" />
        <div className="absolute left-1/3 top-20 w-48 h-48 bg-rainbow-teal rounded-full blur-3xl opacity-15" />
      </section>

      {/* Pick your path */}
      <section aria-labelledby="paths-heading" className="py-16 bg-surface-900 border-t border-surface-800">
        <div className="section-container">
          <h2 id="paths-heading" className="text-3xl font-bold text-white mb-2">Pick your path</h2>
          <p className="text-surface-400 mb-8">Four kinds of people land here. Start with yours.</p>
          <PathCards
            storyBloomPostHref={postHref(POST_SLUGS.storybloom)}
            pushPressBuildHref={postHref(POST_SLUGS.pushpress, "#how-i-built-it")}
          />
        </div>
      </section>

      {/* Try one now: the fastest possible interaction */}
      <section aria-labelledby="try-heading" className="py-16 bg-surface-800">
        <div className="section-container">
          <p className="text-sm font-semibold uppercase tracking-wider text-accent-400">Try one now</p>
          <h2 id="try-heading" className="mt-1 text-3xl font-bold text-white">What size skateboard does my kid need?</h2>
          <p className="mt-2 mb-8 max-w-2xl text-surface-400">
            Enter an age, a shoe size or a height. You&apos;ll see where four published size charts agree, and where
            they don&apos;t.
          </p>
          <SkateSizerInline />
        </div>
      </section>

      {/* Latest from the blog (hidden until something is published) */}
      {latestPosts.length > 0 && (
        <section aria-labelledby="latest-heading" className="py-16 bg-surface-900">
          <div className="section-container">
            <div className="flex items-end justify-between gap-4 mb-8">
              <h2 id="latest-heading" className="text-3xl font-bold text-white">Latest from the blog</h2>
              <Link href="/blog" className="text-accent-400 hover:text-accent-300 font-medium transition-colors">
                All posts &rarr;
              </Link>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              {latestPosts.map((post) => (
                <Link key={post.slug} href={`/blog/${post.slug}`} className="card p-6 group block">
                  <p className="text-xs text-surface-500">
                    {formatDate(post.createdAt)} · {readingMinutes(post.content)} min read
                  </p>
                  <h3 className="mt-2 text-lg font-semibold text-white group-hover:text-accent-400 transition-colors">
                    {post.title}
                  </h3>
                  <p className="mt-2 text-sm text-surface-400 line-clamp-3">{post.excerpt}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Partner Spotlight (renders nothing without featured partners) */}
      {featuredPartners.length > 0 && (
        <section id="partners" className="py-20 bg-surface-800 scroll-mt-20">
          <div className="section-container">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wider text-rainbow-orange">
                  Partner spotlight
                </p>
                <h2 className="mt-1 text-3xl font-bold text-white">Brands I Support</h2>
                <p className="mt-2 text-surface-400 max-w-2xl">
                  Brands my family and I love and are happy to tell you about. I&apos;ll always tell
                  you whether we own it, have one on order, have tried it, or just want it.
                </p>
              </div>
              <Link
                href="/partners"
                className="text-accent-400 hover:text-accent-300 font-medium transition-colors"
              >
                See all partners &rarr;
              </Link>
            </div>

            <AffiliateDisclosure partners={featuredPartners} className="mb-8 max-w-3xl" />

            {featuredPartners.length === 1 ? (
              <PartnerCard partner={featuredPartners[0]} src={PLACEMENTS.home} wide />
            ) : (
              <div className={`grid md:grid-cols-2 gap-6 ${featuredPartners.length > 2 ? "lg:grid-cols-3" : ""}`}>
                {featuredPartners.map((partner) => (
                  <PartnerCard key={partner.slug} partner={partner} src={PLACEMENTS.home} compact />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Personal Projects Section */}
      <section className="py-20 bg-surface-900">
        <div className="section-container">
          <div className="flex items-center justify-between mb-12">
            <h2 className="text-3xl font-bold text-white">
              Personal Projects
            </h2>
            <Link
              href="/projects"
              className="text-accent-400 hover:text-accent-300 font-medium transition-colors"
            >
              View all &rarr;
            </Link>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {getFeaturedPersonalProjects().map((project) => (
              <ProjectCard key={project.id} project={project} compact />
            ))}
          </div>
        </div>
      </section>

      {/* Professional Work Section */}
      <section className="py-20 bg-surface-800">
        <div className="section-container">
          <div className="mb-12">
            <h2 className="text-3xl font-bold text-white">
              Professional Work
            </h2>
            <p className="mt-2 text-surface-400">
              Projects I&apos;ve built at Locumsmart
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {getFeaturedProfessionalProjects().map((project) => (
              <ProjectCard key={project.id} project={project} compact />
            ))}
          </div>
        </div>
      </section>

      {/* Beyond the Code Section */}
      <section id="beyond-the-code" className="py-20 bg-surface-900 scroll-mt-20">
        <div className="section-container">
          <h2 className="text-3xl font-bold text-white text-center mb-4">
            Beyond the Code
          </h2>
          <p className="text-surface-400 text-center mb-12 max-w-2xl mx-auto">
            When I&apos;m not building data pipelines or training models, you&apos;ll find me chasing adventures and spending time with my favorite people.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
            {([
              { icon: "🏋️", label: "CrossFit", color: "from-rainbow-red to-rainbow-orange", href: "/tools/pushpress-ai-connector", secondary: { href: "https://games.crossfit.com/athlete/2005988", label: "Games profile" } },
              { icon: "🏄‍♀️", label: "Wakeboarding", color: "from-rainbow-cyan to-rainbow-teal", href: "/tools/wakesurf-setup" },
              { icon: "🏂", label: "Snowboarding", color: "from-rainbow-indigo to-rainbow-purple", href: "/tools/board-size" },
              { icon: "🧗‍♀️", label: "Rock Climbing", color: "from-rainbow-orange to-rainbow-yellow" },
              {
                icon: (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/hyrox-emoji.svg" alt="" className="w-9 h-9 mx-auto" />
                ),
                label: "Hyrox",
                color: "from-rainbow-orange to-rainbow-pink",
                href: "/hyrox",
                secondary: { href: "https://www.hyresult.com/athlete/sarah-dorich", label: "HyResult" },
              },
              { icon: "👧👦", label: "Mom of Two", color: "from-rainbow-purple to-rainbow-indigo", href: postHref(POST_SLUGS.storybloom) ?? "/pta" },
              { icon: "💕", label: "Wife Life", color: "from-rainbow-red to-rainbow-purple" },
              { icon: "🧸", label: "3D Printing", color: "from-rainbow-cyan to-rainbow-indigo", href: "/3d-printing" },
            ] as { icon: React.ReactNode; label: string; color: string; href?: string; secondary?: { href: string; label: string } }[]).map((interest) => {
              const tileClass =
                "group relative p-4 rounded-xl bg-surface-800 border border-surface-700 hover:border-surface-600 transition-all hover:scale-105";
              const content = (
                <>
                  <div className={`absolute inset-0 bg-gradient-to-br ${interest.color} opacity-0 group-hover:opacity-10 rounded-xl transition-opacity`} />
                  <div className="text-3xl mb-2">{interest.icon}</div>
                  <div className="text-sm font-medium text-surface-300 group-hover:text-white transition-colors">
                    {interest.label}
                  </div>
                </>
              );

              return (
                <div key={interest.label} className="flex flex-col items-stretch gap-1 text-center">
                  {interest.href ? (
                    <Link href={interest.href} className={`${tileClass} cursor-pointer`}>
                      {content}
                    </Link>
                  ) : (
                    <div className={tileClass}>{content}</div>
                  )}
                  {interest.secondary && (
                    <a
                      href={interest.secondary.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-surface-500 hover:text-accent-400 transition-colors"
                    >
                      {interest.secondary.label} ↗
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* About Preview Section */}
      <section className="py-20 bg-surface-800 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-rainbow-soft opacity-30" />
        <div className="section-container relative z-10">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl font-bold text-white mb-6">
              Building at the Intersection of{" "}
              <span className="text-gradient-rainbow">Data & AI</span>
            </h2>
            <p className="text-lg text-surface-300 mb-8">
              With a background in data engineering and a passion for machine learning,
              I enjoy tackling complex problems and building tools that make a difference.
            </p>
            <Link href="/about" className="btn-secondary">
              Learn More About Me
            </Link>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-rainbow-indigo via-primary-600 to-rainbow-cyan relative overflow-hidden">
        <div className="absolute inset-0 bg-surface-900/30" />
        <div className="section-container text-center relative z-10">
          <h2 className="text-3xl font-bold text-white mb-4">
            Let&apos;s Build Something Together
          </h2>
          <p className="text-lg text-surface-200 mb-8 max-w-2xl mx-auto">
            Have a project idea or just want to chat about tech? I&apos;d love to hear from you.
          </p>
          <Link
            href="/contact"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-white text-surface-900 font-semibold hover:bg-surface-100 transition-colors shadow-lg"
          >
            Get in Touch
          </Link>
        </div>
      </section>
    </div>
  );
}
