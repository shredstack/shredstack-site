"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BlogPost } from "@/db/schema";
import { BlogMarkdown } from "@/components/BlogMarkdown";
import { adminHeaders } from "@/lib/admin-client";
import { countSarahMarkers } from "@/lib/blog/markdown";

interface BlogPostEditorProps {
  post?: BlogPost;
  mode: "create" | "edit";
}

const COLOR_OPTIONS = [
  { value: "rainbow-cyan", label: "Cyan", class: "bg-rainbow-cyan" },
  { value: "rainbow-indigo", label: "Indigo", class: "bg-rainbow-indigo" },
  { value: "rainbow-purple", label: "Purple", class: "bg-rainbow-purple" },
  { value: "rainbow-teal", label: "Teal", class: "bg-rainbow-teal" },
  { value: "rainbow-green", label: "Green", class: "bg-rainbow-green" },
  { value: "primary", label: "Blue", class: "bg-primary-500" },
  { value: "accent", label: "Accent", class: "bg-accent-500" },
];

export default function BlogPostEditor({ post, mode }: BlogPostEditorProps) {
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [tab, setTab] = useState<"write" | "preview">("write");

  const [formData, setFormData] = useState({
    slug: post?.slug || "",
    title: post?.title || "",
    excerpt: post?.excerpt || "",
    content: post?.content || "",
    published: post?.published || false,
    tags: post?.tags?.join(", ") || "",
    color: post?.color || "rainbow-cyan",
    seoTitle: post?.seoTitle || "",
    description: post?.description || "",
    ogImage: post?.ogImage || "",
    videoUrl: post?.videoUrl || "",
  });
  const [faq, setFaq] = useState<{ q: string; a: string }[]>(post?.faq ?? []);

  const sarahMarkers = countSarahMarkers(
    formData.title,
    formData.excerpt,
    formData.content,
    formData.seoTitle,
    formData.description,
    JSON.stringify(faq)
  );

  const generateSlug = (title: string) => {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
  };

  const handleTitleChange = (title: string) => {
    setFormData(prev => ({
      ...prev,
      title,
      slug: mode === "create" && !prev.slug ? generateSlug(title) : prev.slug,
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus("saving");
    setErrorMessage("");

    const tagsArray = formData.tags
      .split(",")
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0);

    const payload = {
      slug: formData.slug,
      title: formData.title,
      excerpt: formData.excerpt,
      content: formData.content,
      published: formData.published,
      tags: tagsArray,
      color: formData.color,
      seoTitle: formData.seoTitle,
      description: formData.description,
      ogImage: formData.ogImage,
      videoUrl: formData.videoUrl,
      faq: faq.filter((row) => row.q.trim() && row.a.trim()),
    };

    try {
      const url = mode === "create" ? "/api/blog" : `/api/blog/${post?.slug}`;
      const method = mode === "create" ? "POST" : "PUT";

      const response = await fetch(url, {
        method,
        headers: adminHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to save post");
      }

      setStatus("success");

      // Redirect after a brief delay to show success state
      setTimeout(() => {
        router.push("/admin/blog");
        router.refresh();
      }, 1000);
    } catch (error) {
      setStatus("error");
      setErrorMessage(error instanceof Error ? error.message : "Something went wrong");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Title & Slug Row */}
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-surface-300 mb-2">
            Title <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            id="title"
            required
            value={formData.title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all"
            placeholder="Post title"
          />
        </div>

        <div>
          <label htmlFor="slug" className="block text-sm font-medium text-surface-300 mb-2">
            URL Slug <span className="text-red-400">*</span>
          </label>
          <div className="flex">
            <span className="inline-flex items-center px-4 py-3 rounded-l-lg bg-surface-700 border border-r-0 border-surface-600 text-surface-400 text-sm">
              /blog/
            </span>
            <input
              type="text"
              id="slug"
              required
              value={formData.slug}
              onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
              className="flex-1 px-4 py-3 rounded-r-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all"
              placeholder="url-friendly-slug"
            />
          </div>
        </div>
      </div>

      {/* Excerpt */}
      <div>
        <label htmlFor="excerpt" className="block text-sm font-medium text-surface-300 mb-2">
          Excerpt <span className="text-red-400">*</span>
          <span className="text-surface-500 font-normal ml-2">— Brief summary for listing pages</span>
        </label>
        <textarea
          id="excerpt"
          rows={2}
          required
          value={formData.excerpt}
          onChange={(e) => setFormData({ ...formData, excerpt: e.target.value })}
          className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all resize-none"
          placeholder="A brief summary of your post..."
        />
      </div>

      {/* Content */}
      <div>
        <div className="flex flex-wrap items-end justify-between gap-2 mb-2">
          <label htmlFor="content" className="block text-sm font-medium text-surface-300">
            Content <span className="text-red-400">*</span>
            <span className="text-surface-500 font-normal ml-2">— Markdown (GFM: lists, tables, images; no raw HTML)</span>
          </label>
          <div role="tablist" aria-label="Editor mode" className="flex rounded-lg border border-surface-600 p-1">
            {(["write", "preview"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`rounded-md px-3 py-1 text-sm font-medium capitalize transition-colors ${
                  tab === t ? "bg-primary-500/20 text-primary-300" : "text-surface-400 hover:text-white"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        {tab === "preview" && (
          <div className="rounded-lg border border-surface-600 bg-surface-900/60 p-6 min-h-[20rem]">
            <p className="mb-4 text-xs uppercase tracking-wider text-surface-500">
              Preview (only you can see this; drafts are not public)
            </p>
            <h1 className="text-3xl font-bold text-white mb-3">{formData.title || "Untitled"}</h1>
            <p className="text-lg text-surface-400 mb-8">{formData.excerpt}</p>
            <BlogMarkdown content={formData.content} postSlug={formData.slug || "preview"} />
          </div>
        )}
        <textarea
          hidden={tab !== "write"}
          id="content"
          rows={15}
          required
          value={formData.content}
          onChange={(e) => setFormData({ ...formData, content: e.target.value })}
          className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all resize-y font-mono text-sm"
          placeholder="Write your post content here...

# Heading 1
## Heading 2
### Heading 3

**bold text**
*italic text*
`inline code`

```javascript
// code block
const example = 'Hello World';
```

[Link text](https://example.com)"
        />
      </div>

      {/* Tags & Color Row */}
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="tags" className="block text-sm font-medium text-surface-300 mb-2">
            Tags
            <span className="text-surface-500 font-normal ml-2">— Comma-separated</span>
          </label>
          <input
            type="text"
            id="tags"
            value={formData.tags}
            onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
            className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all"
            placeholder="nextjs, react, tutorial"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-surface-300 mb-2">
            Accent Color
          </label>
          <div className="flex flex-wrap gap-2">
            {COLOR_OPTIONS.map((color) => (
              <button
                key={color.value}
                type="button"
                onClick={() => setFormData({ ...formData, color: color.value })}
                className={`w-10 h-10 rounded-lg ${color.class} transition-all ${
                  formData.color === color.value
                    ? "ring-2 ring-white ring-offset-2 ring-offset-surface-800 scale-110"
                    : "opacity-60 hover:opacity-100"
                }`}
                title={color.label}
              />
            ))}
          </div>
        </div>
      </div>

      {/* SEO & extras */}
      <fieldset className="space-y-6 rounded-lg border border-surface-700 p-4 md:p-6">
        <legend className="px-2 text-sm font-semibold text-surface-200">Search &amp; sharing (optional)</legend>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="seoTitle" className="block text-sm font-medium text-surface-300 mb-2">
              SEO title <span className="text-surface-500 font-normal">(defaults to the title)</span>
            </label>
            <input id="seoTitle" type="text" maxLength={200} value={formData.seoTitle} onChange={(e) => setFormData({ ...formData, seoTitle: e.target.value })} className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all" />
          </div>
          <div>
            <label htmlFor="ogImage" className="block text-sm font-medium text-surface-300 mb-2">
              Share image <span className="text-surface-500 font-normal">(/path or https URL; blank = generated)</span>
            </label>
            <input id="ogImage" type="text" value={formData.ogImage} onChange={(e) => setFormData({ ...formData, ogImage: e.target.value })} className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all" />
          </div>
        </div>
        <div>
          <label htmlFor="description" className="block text-sm font-medium text-surface-300 mb-2">
            Meta description{" "}
            <span className={`font-normal ${formData.description.length > 160 ? "text-yellow-400" : "text-surface-500"}`}>
              ({formData.description.length}/160; blank = excerpt)
            </span>
          </label>
          <textarea id="description" rows={2} maxLength={320} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all resize-none" />
        </div>
        <div>
          <label htmlFor="videoUrl" className="block text-sm font-medium text-surface-300 mb-2">
            YouTube video <span className="text-surface-500 font-normal">(loads from youtube-nocookie.com only when a reader clicks play)</span>
          </label>
          <input id="videoUrl" type="url" value={formData.videoUrl} onChange={(e) => setFormData({ ...formData, videoUrl: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all" />
        </div>
        <div>
          <p className="block text-sm font-medium text-surface-300 mb-2">FAQ <span className="text-surface-500 font-normal">(shown on the post and as FAQ structured data)</span></p>
          <div className="space-y-3">
            {faq.map((row, i) => (
              <div key={i} className="grid gap-2 rounded-lg border border-surface-700 p-3">
                <input aria-label={`Question ${i + 1}`} value={row.q} placeholder="Question" onChange={(e) => setFaq(faq.map((r, j) => (j === i ? { ...r, q: e.target.value } : r)))} className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all" />
                <textarea aria-label={`Answer ${i + 1}`} rows={2} value={row.a} placeholder="Answer" onChange={(e) => setFaq(faq.map((r, j) => (j === i ? { ...r, a: e.target.value } : r)))} className="w-full px-4 py-3 rounded-lg bg-surface-800 border border-surface-600 text-white placeholder-surface-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 outline-none transition-all resize-y" />
                <div className="flex gap-3 text-sm">
                  <button type="button" disabled={i === 0} onClick={() => setFaq(faq.map((r, j) => (j === i - 1 ? faq[i] : j === i ? faq[i - 1] : r)))} className="text-surface-400 hover:text-white disabled:opacity-30">Move up</button>
                  <button type="button" onClick={() => setFaq(faq.filter((_, j) => j !== i))} className="text-red-400 hover:text-red-300">Remove</button>
                </div>
              </div>
            ))}
            <button type="button" onClick={() => setFaq([...faq, { q: "", a: "" }])} className="btn-secondary text-sm">
              + Add FAQ
            </button>
          </div>
        </div>
      </fieldset>

      {sarahMarkers > 0 && (
        <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg text-sm text-yellow-300">
          This post still has <strong>{sarahMarkers}</strong> <code>[SARAH: ...]</code> placeholder
          {sarahMarkers === 1 ? "" : "s"}. Fill them in before publishing; the server won&apos;t publish a post
          that still has one.
        </div>
      )}

      {/* Published Toggle */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setFormData({ ...formData, published: !formData.published })}
          className={`relative w-12 h-6 rounded-full transition-colors ${
            formData.published ? "bg-green-500" : "bg-surface-600"
          }`}
        >
          <span
            className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${
              formData.published ? "translate-x-7" : "translate-x-1"
            }`}
          />
        </button>
        <span className="text-surface-300">
          {formData.published ? "Published" : "Draft"}
          <span className="text-surface-500 ml-2">
            — {formData.published ? "Visible to everyone" : "Only visible to admins"}
          </span>
        </span>
      </div>

      {/* Error Message */}
      {status === "error" && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg">
          <p className="text-red-400 text-sm">{errorMessage}</p>
        </div>
      )}

      {/* Success Message */}
      {status === "success" && (
        <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-lg">
          <p className="text-green-400 text-sm">
            Post {mode === "create" ? "created" : "updated"} successfully! Redirecting...
          </p>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center gap-4 pt-4 border-t border-surface-700">
        <button
          type="submit"
          disabled={status === "saving" || status === "success"}
          className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {status === "saving" ? (
            <span className="flex items-center gap-2">
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Saving...
            </span>
          ) : mode === "create" ? (
            "Create Post"
          ) : (
            "Save Changes"
          )}
        </button>

        <button
          type="button"
          onClick={() => router.push("/admin/blog")}
          className="btn-secondary"
        >
          Cancel
        </button>

        {mode === "edit" && post?.published && (
          <a
            href={`/blog/${post.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto text-surface-400 hover:text-primary-400 transition-colors flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            View live post
          </a>
        )}
      </div>
    </form>
  );
}
