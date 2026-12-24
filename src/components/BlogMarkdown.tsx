import type { ReactNode } from "react";
import Link from "next/link";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { goLinkRel } from "@/data/partners";
import { internalPostSlug } from "@/lib/blog/links";
import { headingId, toAffiliateHref } from "@/lib/blog/markdown";
import { SITE_URL } from "@/lib/site";

/** Plain text of rendered children, for heading ids. */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node) {
    return textOf((node as { props: { children?: ReactNode } }).props.children);
  }
  return "";
}

const linkClass = "text-primary-400 hover:text-primary-300 underline";

function components(postSlug: string, publishedSlugs?: ReadonlySet<string>): Components {
  return {
    h1: ({ children }) => <h2 className="text-3xl font-bold text-white mt-12 mb-6">{children}</h2>,
    h2: ({ children }) => (
      <h2 id={headingId(textOf(children))} className="text-2xl font-bold text-white mt-10 mb-4 scroll-mt-24">
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3 id={headingId(textOf(children))} className="text-xl font-semibold text-white mt-8 mb-4 scroll-mt-24">
        {children}
      </h3>
    ),
    h4: ({ children }) => <h4 className="text-lg font-semibold text-white mt-6 mb-3">{children}</h4>,
    p: ({ children }) => <p className="text-surface-300 leading-relaxed mb-4">{children}</p>,
    strong: ({ children }) => <strong className="text-white">{children}</strong>,
    ul: ({ children }) => <ul className="list-disc pl-6 mb-4 space-y-1 text-surface-300">{children}</ul>,
    ol: ({ children }) => <ol className="list-decimal pl-6 mb-4 space-y-1 text-surface-300">{children}</ol>,
    li: ({ children }) => <li className="leading-relaxed">{children}</li>,
    blockquote: ({ children }) => (
      <blockquote className="border-l-4 border-primary-500/60 pl-4 my-6 text-surface-300 italic">{children}</blockquote>
    ),
    hr: () => <hr className="my-10 border-surface-700" />,
    table: ({ children }) => (
      <div className="my-6 overflow-x-auto">
        <table className="w-full text-sm text-left border-collapse">{children}</table>
      </div>
    ),
    th: ({ children }) => (
      <th className="border-b border-surface-600 px-3 py-2 font-semibold text-white">{children}</th>
    ),
    td: ({ children }) => <td className="border-b border-surface-700/60 px-3 py-2 text-surface-300">{children}</td>,
    pre: ({ children }) => <pre className="bg-surface-800 rounded-lg p-4 my-6 overflow-x-auto">{children}</pre>,
    code: ({ className, children }) =>
      className ? (
        <code className="text-sm text-surface-200 font-mono">{children}</code>
      ) : (
        <code className="bg-surface-800 px-2 py-1 rounded text-primary-400 font-mono text-sm">{children}</code>
      ),
    img: ({ src, alt }) =>
      typeof src === "string" && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt ?? ""} loading="lazy" className="my-6 rounded-lg max-w-full h-auto" />
      ) : null,
    a: ({ href, children }) => {
      if (!href) return <>{children}</>;
      const affiliateHref = toAffiliateHref(href, postSlug);
      if (affiliateHref) {
        const partnerSlug = decodeURIComponent(affiliateHref.split(/[/?#]/)[2] ?? "");
        return (
          <a href={affiliateHref} className={linkClass} target="_blank" rel={goLinkRel(partnerSlug)}>
            {children}
          </a>
        );
      }
      // A link to a post that isn't published yet would send readers (and Googlebot) to a
      // noindexed 404, so it renders as plain text until that post goes live. The href is resolved
      // like a browser would, so absolute, relative and percent-encoded spellings all count.
      const linkedSlug = publishedSlugs ? internalPostSlug(href, postSlug, SITE_URL) : null;
      if (publishedSlugs && linkedSlug && !publishedSlugs.has(linkedSlug)) return <>{children}</>;
      if (href.startsWith("/") || href.startsWith("#")) {
        return (
          <Link href={href} className={linkClass}>
            {children}
          </Link>
        );
      }
      return (
        <a href={href} className={linkClass} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      );
    },
  };
}

/** Keeps the "go:partner" shorthand; every other URL goes through react-markdown's safe default
 * (which drops javascript:, data:, etc.). */
function urlTransform(url: string): string {
  return url.startsWith("go:") ? url : defaultUrlTransform(url);
}

/**
 * Safe markdown for blog posts: GitHub-flavored markdown (lists, tables, images), no raw HTML.
 * Works in server components (post page) and client components (admin preview).
 * Pass `publishedSlugs` on public pages so links to unpublished posts render as plain text;
 * the admin preview leaves it out and keeps every link.
 */
export function BlogMarkdown({
  content,
  postSlug,
  publishedSlugs,
}: {
  content: string;
  postSlug: string;
  publishedSlugs?: ReadonlySet<string>;
}) {
  return (
    <div className="max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={urlTransform}
        components={components(postSlug, publishedSlugs)}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
