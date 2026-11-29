"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import BlogPostEditor from "@/components/BlogPostEditor";
import type { BlogPost } from "@/db/schema";
import { adminHeaders, signOutAndReload } from "@/lib/admin-client";

/**
 * Loads the post through the admin-authenticated API instead of reading the database during
 * server render, so a draft's content never ships to a browser that hasn't signed in.
 */
export default function EditBlogPostPage() {
  const { slug } = useParams<{ slug: string }>();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "not-found" | "unauthorized" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/blog/${encodeURIComponent(slug)}`, {
          headers: adminHeaders(),
          cache: "no-store",
        });
        if (cancelled) return;
        if (response.status === 401) return setState("unauthorized");
        if (response.status === 404) return setState("not-found");
        if (!response.ok) return setState("error");
        setPost(await response.json());
        setState("ready");
      } catch {
        if (!cancelled) setState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <div className="py-8">
      <div className="section-container">
        <div className="max-w-4xl mx-auto">
          {/* Breadcrumb */}
          <nav className="mb-6">
            <ol className="flex items-center gap-2 text-sm text-surface-400">
              <li>
                <Link href="/admin/blog" className="hover:text-primary-400 transition-colors">
                  Blog Posts
                </Link>
              </li>
              <li>/</li>
              <li className="text-white truncate max-w-[200px]">{post?.title ?? slug}</li>
            </ol>
          </nav>

          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-white">Edit Post</h1>
            <p className="text-surface-400 mt-1">
              Update your blog post content and settings
            </p>
          </div>

          {state === "loading" && (
            <div className="flex justify-center py-16">
              <div className="animate-spin h-8 w-8 border-2 border-primary-500 border-t-transparent rounded-full" />
            </div>
          )}
          {state === "not-found" && <p className="text-surface-400">No post with that slug.</p>}
          {state === "error" && <p className="text-red-400">Couldn&apos;t load the post. Check the server logs.</p>}
          {state === "unauthorized" && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">
              The server rejected this session.{" "}
              <button type="button" onClick={signOutAndReload} className="underline hover:text-red-200">
                Sign in again
              </button>
            </div>
          )}

          {state === "ready" && post && (
            <div className="card p-6 md:p-8 relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rainbow-indigo via-rainbow-cyan to-rainbow-teal" />
              <BlogPostEditor mode="edit" post={post} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
