import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { type AssistPost, getFieldValue, isEditableField } from "@/lib/blog/assist";
import { BlogAiError, fillPlaceholder, reviewPost, rewriteSelection, type RewriteMode } from "@/lib/blog/ai";

export const maxDuration = 120;

const MAX_CONTENT = 200_000;
const MAX_SHORT = 2_000;
const REWRITE_MODES: RewriteMode[] = ["polish", "tighten", "expand", "simplify", "custom"];

const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : null);

function parsePost(raw: unknown): AssistPost | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const content = str(p.content ?? "", MAX_CONTENT);
  const title = str(p.title ?? "", MAX_SHORT);
  const excerpt = str(p.excerpt ?? "", MAX_SHORT);
  const seoTitle = str(p.seoTitle ?? "", MAX_SHORT);
  const description = str(p.description ?? "", MAX_SHORT);
  const tags = Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === "string").slice(0, 30) : [];
  const faq = Array.isArray(p.faq)
    ? p.faq
        .slice(0, 20)
        .map((row) => ({ q: str(row?.q, 300) ?? "", a: str(row?.a, 4000) ?? "" }))
    : [];
  if (content === null || title === null || excerpt === null || seoTitle === null || description === null) return null;
  return { content, title, excerpt, seoTitle, description, tags, faq };
}

// POST /api/admin/blog-ai — AI suggestions for the blog editor (admin only, never writes to the DB).
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const post = parsePost(body.post);
  if (!post) return NextResponse.json({ error: "The post is missing or too long" }, { status: 400 });

  try {
    switch (body.action) {
      case "fill": {
        const t = body.target as Record<string, unknown> | undefined;
        const notes = str(body.notes, 8_000)?.trim();
        if (!t || !isEditableField(t.field) || typeof t.start !== "number" || typeof t.text !== "string" || !notes) {
          return NextResponse.json({ error: "Pick a placeholder and add your notes first" }, { status: 400 });
        }
        const value = getFieldValue(post, t.field);
        if (value.slice(t.start, t.start + t.text.length) !== t.text) {
          return NextResponse.json({ error: "That placeholder moved or changed. Try again." }, { status: 409 });
        }
        return NextResponse.json(await fillPlaceholder(post, { field: t.field, start: t.start, text: t.text }, notes, request.signal));
      }

      case "rewrite": {
        const t = body.target as Record<string, unknown> | undefined;
        const mode = body.mode as RewriteMode;
        const instruction = (str(body.instruction ?? "", MAX_SHORT) ?? "").trim();
        if (!t || !isEditableField(t.field) || typeof t.start !== "number" || typeof t.end !== "number" || !REWRITE_MODES.includes(mode)) {
          return NextResponse.json({ error: "Select some text first" }, { status: 400 });
        }
        if (mode === "custom" && !instruction) {
          return NextResponse.json({ error: "Tell the assistant what to do with the selection" }, { status: 400 });
        }
        const value = getFieldValue(post, t.field);
        if (t.start < 0 || t.end <= t.start || t.end > value.length) {
          return NextResponse.json({ error: "Select some text first" }, { status: 400 });
        }
        return NextResponse.json(
          await rewriteSelection(post, { field: t.field, start: t.start, end: t.end }, mode, instruction, request.signal),
        );
      }

      case "review": {
        if (!post.content.trim()) return NextResponse.json({ error: "Write some content first" }, { status: 400 });
        const focus = (str(body.focus ?? "", MAX_SHORT) ?? "").trim();
        return NextResponse.json(await reviewPost(post, focus, request.signal));
      }

      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof BlogAiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (request.signal.aborted) return NextResponse.json({ error: "Cancelled" }, { status: 499 });
    console.error("Blog AI assistant error:", error);
    return NextResponse.json({ error: "The assistant failed. Check the server logs." }, { status: 500 });
  }
}
