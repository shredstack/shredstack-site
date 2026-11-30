"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { adminHeaders } from "@/lib/admin-client";
import {
  type AssistPost,
  type DiffPart,
  type EditableField,
  fieldLabel,
  findMarkers,
  getFieldValue,
  type MarkerHit,
  type MetaField,
  wordDiff,
} from "@/lib/blog/assist";

type Tab = "placeholders" | "selection" | "review";
type RewriteMode = "polish" | "tighten" | "expand" | "simplify" | "custom";

interface TextResult {
  replacement: string;
  note: string;
}
interface ReviewResult {
  overview: string;
  edits: { original: string; replacement: string; reason: string }[];
  meta: { field: MetaField; suggestion: string; reason: string }[];
}

export interface TextSelection {
  field: EditableField;
  start: number;
  end: number;
}

interface BlogAiAssistantProps {
  post: AssistPost;
  /** Used to remember placeholder notes in this browser between visits. */
  storageKey: string;
  selection: TextSelection | null;
  /** Replace `original` with `replacement` in a field. Returns false when the original is gone. */
  onApply: (field: EditableField, original: string, replacement: string, start?: number) => boolean;
  onReveal: (field: EditableField, start: number, length: number) => void;
  onSelectAllContent: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onClose: () => void;
}

const REWRITE_PRESETS: { mode: Exclude<RewriteMode, "custom">; label: string; hint: string }[] = [
  { mode: "polish", label: "Polish", hint: "Fix grammar and flow, keep my voice" },
  { mode: "tighten", label: "Tighten", hint: "Shorter, same facts" },
  { mode: "simplify", label: "Simplify", hint: "Plainer words, easier to skim" },
  { mode: "expand", label: "Expand", hint: "More detail; facts it lacks become [SARAH] markers" },
];

class AssistError extends Error {}

/** Copy of `obj` without `key`. */
function omit<T>(obj: Record<string, T>, key: string): Record<string, T> {
  const copy = { ...obj };
  delete copy[key];
  return copy;
}

async function callAssistant<T>(body: object, signal: AbortSignal): Promise<T> {
  const response = await fetch("/api/admin/blog-ai", {
    method: "POST",
    headers: adminHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) throw new AssistError("Your admin session expired. Sign in again.");
    throw new AssistError(data.error || "The assistant failed. Try again.");
  }
  return data as T;
}

// ---------------------------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------------------------

function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />;
}

function DiffView({ before, after }: { before: string; after: string }) {
  const parts: DiffPart[] = useMemo(() => wordDiff(before, after), [before, after]);
  return (
    <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-surface-700 bg-surface-900/70 p-3 text-sm leading-relaxed text-surface-200">
      {parts.map((p, i) =>
        p.type === "same" ? (
          <span key={i}>{p.text}</span>
        ) : p.type === "del" ? (
          <del key={i} className="rounded bg-red-500/15 text-red-300 decoration-red-400/70">
            {p.text}
          </del>
        ) : (
          <ins key={i} className="rounded bg-green-500/15 text-green-300 no-underline">
            {p.text}
          </ins>
        ),
      )}
    </div>
  );
}

function ErrorNote({ message }: { message: string }) {
  return <p className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{message}</p>;
}

function SuggestionActions({
  onAccept,
  onRetry,
  onDiscard,
  acceptLabel = "Accept",
  busy,
}: {
  onAccept: () => void;
  onRetry?: () => void;
  onDiscard: () => void;
  acceptLabel?: string;
  busy?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onAccept}
        disabled={busy}
        className="rounded-lg bg-green-500/20 px-3 py-1.5 text-sm font-semibold text-green-300 hover:bg-green-500/30 disabled:opacity-50"
      >
        ✓ {acceptLabel}
      </button>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={busy}
          className="rounded-lg px-3 py-1.5 text-sm text-surface-300 hover:bg-surface-700 hover:text-white disabled:opacity-50"
        >
          ↻ Try again
        </button>
      )}
      <button
        type="button"
        onClick={onDiscard}
        disabled={busy}
        className="rounded-lg px-3 py-1.5 text-sm text-surface-400 hover:bg-surface-700 hover:text-white disabled:opacity-50"
      >
        Discard
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Main panel
// ---------------------------------------------------------------------------------------------

export function BlogAiAssistant({
  post,
  storageKey,
  selection,
  onApply,
  onReveal,
  onSelectAllContent,
  canUndo,
  onUndo,
  onClose,
}: BlogAiAssistantProps) {
  const markers = useMemo(() => findMarkers(post), [post]);
  const [tab, setTab] = useState<Tab>(markers.length > 0 ? "placeholders" : "selection");
  const [busy, setBusy] = useState<string | null>(null); // what's running, e.g. "fill:<key>", "rewrite", "review"
  const [flash, setFlash] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Placeholder state, keyed by MarkerHit.key. Notes are kept in localStorage per post.
  const notesKey = `blog_ai_notes:${storageKey}`;
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [fills, setFills] = useState<Record<string, { result?: TextResult; error?: string; target: MarkerHit }>>({});
  useEffect(() => {
    try {
      setNotes(JSON.parse(localStorage.getItem(notesKey) ?? "{}"));
    } catch {
      /* ignore bad storage */
    }
  }, [notesKey]);
  useEffect(() => {
    const kept = Object.fromEntries(Object.entries(notes).filter(([, v]) => v.trim()));
    if (Object.keys(kept).length) localStorage.setItem(notesKey, JSON.stringify(kept));
    else localStorage.removeItem(notesKey);
  }, [notes, notesKey]);

  // Selection rewrite state.
  const [instruction, setInstruction] = useState("");
  const [rewrite, setRewrite] = useState<{
    target: TextSelection;
    original: string;
    mode: RewriteMode;
    instruction: string;
    result?: TextResult;
    error?: string;
  } | null>(null);

  // Review state.
  const [focus, setFocus] = useState("");
  const [review, setReview] = useState<{ result?: ReviewResult; error?: string; done: Set<string> } | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const showFlash = (message: string) => {
    setFlash(message);
    window.setTimeout(() => setFlash((f) => (f === message ? null : f)), 4000);
  };

  async function runRequest<T>(key: string, body: object): Promise<T> {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(key);
    try {
      return await callAssistant<T>({ ...body, post }, controller.signal);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(null);
      }
    }
  }

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(null);
  };

  const errorText = (e: unknown) =>
    e instanceof DOMException && e.name === "AbortError" ? null : e instanceof Error ? e.message : "Something went wrong";

  // --- Placeholders -----------------------------------------------------------------------------

  const fillMarker = async (m: MarkerHit) => {
    const note = notes[m.key]?.trim();
    if (!note) return;
    setFills((f) => ({ ...f, [m.key]: { target: m } }));
    try {
      const result = await runRequest<TextResult>(`fill:${m.key}`, {
        action: "fill",
        target: { field: m.field, start: m.start, text: m.text },
        notes: note,
      });
      setFills((f) => ({ ...f, [m.key]: { target: m, result } }));
    } catch (e) {
      const error = errorText(e);
      setFills((f) => (error ? { ...f, [m.key]: { target: m, error } } : { ...f, [m.key]: { target: m } }));
    }
  };

  const applyFill = (m: MarkerHit, text: string) => {
    if (!onApply(m.field, m.text, text, m.start)) {
      setFills((f) => ({ ...f, [m.key]: { target: m, error: "That placeholder isn't in the post any more." } }));
      return;
    }
    setFills((f) => omit(f, m.key));
    setNotes((n) => omit(n, m.key));
    showFlash(`Filled a placeholder in ${fieldLabel(m.field)}.`);
  };

  // --- Selection --------------------------------------------------------------------------------

  const selectedText = selection ? getFieldValue(post, selection.field).slice(selection.start, selection.end) : "";
  const selectedWords = selectedText.split(/\s+/).filter(Boolean).length;

  const runRewrite = async (mode: RewriteMode, extra: string, target = selection) => {
    if (!target) return;
    const original = getFieldValue(post, target.field).slice(target.start, target.end);
    if (!original.trim()) return;
    setRewrite({ target, original, mode, instruction: extra });
    try {
      const result = await runRequest<TextResult>("rewrite", { action: "rewrite", target, mode, instruction: extra });
      setRewrite({ target, original, mode, instruction: extra, result });
    } catch (e) {
      const error = errorText(e);
      setRewrite(error ? { target, original, mode, instruction: extra, error } : null);
    }
  };

  const applyRewrite = () => {
    if (!rewrite?.result) return;
    if (!onApply(rewrite.target.field, rewrite.original, rewrite.result.replacement, rewrite.target.start)) {
      setRewrite({ ...rewrite, error: "The selected text changed since you asked. Select it again." });
      return;
    }
    setRewrite(null);
    setInstruction("");
    showFlash("Rewrite applied.");
  };

  // --- Review -----------------------------------------------------------------------------------

  const runReview = async () => {
    setReview({ done: new Set() });
    try {
      const result = await runRequest<ReviewResult>("review", { action: "review", focus });
      setReview({ result, done: new Set() });
    } catch (e) {
      const error = errorText(e);
      setReview(error ? { error, done: new Set() } : null);
    }
  };

  const markReviewItem = (id: string) =>
    setReview((r) => (r ? { ...r, done: new Set(r.done).add(id) } : r));

  const contentHas = (text: string) => text.length > 0 && post.content.includes(text);

  // ---------------------------------------------------------------------------------------------

  const tabs: { id: Tab; label: string; badge?: string }[] = [
    { id: "placeholders", label: "Placeholders", badge: markers.length ? String(markers.length) : undefined },
    { id: "selection", label: "Edit selection", badge: selection ? "•" : undefined },
    { id: "review", label: "Review" },
  ];

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-surface-700 px-4 py-3">
        <div>
          <h2 className="font-semibold text-white">✨ Writing assistant</h2>
          <p className="text-xs text-surface-500">Suggestions only. You review every change.</p>
        </div>
        <div className="flex items-center gap-1">
          {canUndo && (
            <button
              type="button"
              onClick={() => {
                onUndo();
                setFlash(null);
              }}
              className="rounded-lg px-2 py-1 text-sm text-surface-300 hover:bg-surface-700 hover:text-white"
              title="Undo the last change the assistant made"
            >
              ↶ Undo
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-surface-400 hover:bg-surface-700 hover:text-white"
            aria-label="Close the assistant"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label="Assistant tools" className="flex gap-1 border-b border-surface-700 px-2 pt-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? "bg-surface-700/60 text-white" : "text-surface-400 hover:text-white"
            }`}
          >
            {t.label}
            {t.badge && (
              <span
                className={`rounded-full px-1.5 text-xs ${
                  t.id === "placeholders" ? "bg-yellow-500/20 text-yellow-300" : "text-accent-400"
                }`}
              >
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {flash && (
        <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-lg border border-green-500/20 bg-green-500/10 px-3 py-2 text-sm text-green-300" role="status">
          <span>{flash}</span>
          {canUndo && (
            <button type="button" onClick={() => { onUndo(); setFlash(null); }} className="font-semibold underline hover:text-green-200">
              Undo
            </button>
          )}
        </div>
      )}

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* ---------------- Placeholders ---------------- */}
        {tab === "placeholders" && (
          <>
            {markers.length === 0 ? (
              <div className="py-8 text-center text-sm text-surface-400">
                <p className="mb-1 text-2xl">🎉</p>
                No <code className="text-surface-300">[SARAH: ...]</code> placeholders left.
                <br />
                Try <button type="button" className="text-primary-400 underline" onClick={() => setTab("review")}>Review</button> for a final pass.
              </div>
            ) : (
              <>
                <p className="text-sm text-surface-400">
                  Jot down the facts in your own words (rough notes or bullets are fine). The assistant writes them up in the
                  post&apos;s voice and never adds facts you didn&apos;t give it.
                </p>
                {markers.map((m, i) => {
                  const fill = fills[m.key];
                  const running = busy === `fill:${m.key}`;
                  const note = notes[m.key] ?? "";
                  return (
                    <div key={m.key} className="space-y-3 rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium uppercase tracking-wider text-yellow-400/80">
                            {i + 1}. {fieldLabel(m.field)}
                          </p>
                          <p className="mt-1 text-sm text-surface-200">{m.ask}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onReveal(m.field, m.start, m.text.length)}
                          className="shrink-0 rounded px-2 py-1 text-xs text-primary-400 hover:bg-primary-500/10"
                          title="Show this placeholder in the editor"
                        >
                          Show ↗
                        </button>
                      </div>

                      {!fill?.result && (
                        <>
                          <textarea
                            aria-label={`Your notes for placeholder ${i + 1}`}
                            rows={3}
                            value={note}
                            onChange={(e) => setNotes((n) => ({ ...n, [m.key]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                                e.preventDefault();
                                fillMarker(m);
                              }
                            }}
                            placeholder="Your notes…"
                            className="w-full resize-y rounded-lg border border-surface-600 bg-surface-800 px-3 py-2 text-sm text-white placeholder-surface-500 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            {running ? (
                              <>
                                <span className="flex items-center gap-2 text-sm text-surface-300">
                                  <Spinner /> Writing…
                                </span>
                                <button type="button" onClick={cancel} className="text-sm text-surface-400 underline hover:text-white">
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => fillMarker(m)}
                                  disabled={!note.trim() || busy !== null}
                                  className="rounded-lg bg-primary-500/20 px-3 py-1.5 text-sm font-semibold text-primary-300 hover:bg-primary-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                                  title="⌘/Ctrl + Enter"
                                >
                                  ✨ Write it up
                                </button>
                                <button
                                  type="button"
                                  onClick={() => applyFill(m, note.trim())}
                                  disabled={busy !== null}
                                  className="rounded-lg px-3 py-1.5 text-sm text-surface-300 hover:bg-surface-700 hover:text-white disabled:opacity-40"
                                  title={note.trim() ? "Replace the placeholder with your notes exactly as typed" : "Delete this placeholder"}
                                >
                                  {note.trim() ? "Use my words as-is" : "Remove placeholder"}
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}

                      {fill?.error && <ErrorNote message={fill.error} />}

                      {fill?.result && (
                        <div className="space-y-2">
                          <p className="text-xs uppercase tracking-wider text-surface-500">Suggested text</p>
                          <DiffView before={m.text} after={fill.result.replacement} />
                          {fill.result.note && <p className="text-sm text-surface-400">💡 {fill.result.note}</p>}
                          <SuggestionActions
                            busy={busy !== null}
                            acceptLabel="Insert"
                            onAccept={() => applyFill(m, fill.result!.replacement)}
                            onRetry={() => fillMarker(m)}
                            onDiscard={() => setFills((f) => omit(f, m.key))}
                          />
                          <button
                            type="button"
                            onClick={() => setFills((f) => omit(f, m.key))}
                            className="text-xs text-surface-500 underline hover:text-surface-300"
                          >
                            Edit my notes
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </>
        )}

        {/* ---------------- Edit selection ---------------- */}
        {tab === "selection" && (
          <>
            {!rewrite && (
              <>
                {selection && selectedText.trim() ? (
                  <div className="space-y-1">
                    <p className="text-xs uppercase tracking-wider text-surface-500">
                      Selected in {fieldLabel(selection.field)} · {selectedWords} word{selectedWords === 1 ? "" : "s"}
                    </p>
                    <p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-accent-500/20 bg-accent-500/5 p-3 text-sm text-surface-300">
                      {selectedText}
                    </p>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-surface-600 p-4 text-sm text-surface-400">
                    Highlight a sentence, paragraph or section in the <strong className="text-surface-200">Content</strong> box
                    (Write tab), then pick what to do with it.
                    <button type="button" onClick={onSelectAllContent} className="mt-2 block text-primary-400 underline hover:text-primary-300">
                      Or select the whole post
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {REWRITE_PRESETS.map((p) => (
                    <button
                      key={p.mode}
                      type="button"
                      disabled={!selection || !selectedText.trim() || busy !== null}
                      onClick={() => runRewrite(p.mode, instruction.trim())}
                      title={p.hint}
                      className="rounded-lg border border-surface-600 px-3 py-2 text-left text-sm hover:border-primary-500/60 hover:bg-primary-500/5 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="block font-medium text-white">{p.label}</span>
                      <span className="block text-xs text-surface-500">{p.hint}</span>
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (instruction.trim()) runRewrite("custom", instruction.trim());
                  }}
                  className="space-y-2"
                >
                  <label htmlFor="ai-instruction" className="block text-sm text-surface-300">
                    Or tell it what to do
                  </label>
                  <textarea
                    id="ai-instruction"
                    rows={2}
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && instruction.trim()) {
                        e.preventDefault();
                        runRewrite("custom", instruction.trim());
                      }
                    }}
                    placeholder='e.g. "turn this into a bulleted list" or "make the intro punchier"'
                    className="w-full resize-y rounded-lg border border-surface-600 bg-surface-800 px-3 py-2 text-sm text-white placeholder-surface-500 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
                  />
                  <button
                    type="submit"
                    disabled={!selection || !selectedText.trim() || !instruction.trim() || busy !== null}
                    className="rounded-lg bg-primary-500/20 px-3 py-1.5 text-sm font-semibold text-primary-300 hover:bg-primary-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                    title="⌘/Ctrl + Enter"
                  >
                    ✨ Rewrite selection
                  </button>
                </form>
              </>
            )}

            {rewrite && (
              <div className="space-y-3">
                <p className="text-xs uppercase tracking-wider text-surface-500">
                  {rewrite.mode === "custom" ? `“${rewrite.instruction}”` : REWRITE_PRESETS.find((p) => p.mode === rewrite.mode)?.label}
                  {" · "}
                  {fieldLabel(rewrite.target.field)}
                </p>
                {busy === "rewrite" && (
                  <div className="flex items-center gap-3 text-sm text-surface-300">
                    <Spinner /> Rewriting…
                    <button type="button" onClick={cancel} className="text-surface-400 underline hover:text-white">
                      Cancel
                    </button>
                  </div>
                )}
                {rewrite.error && <ErrorNote message={rewrite.error} />}
                {rewrite.result && (
                  <>
                    <DiffView before={rewrite.original} after={rewrite.result.replacement} />
                    {rewrite.result.note && <p className="text-sm text-surface-400">💡 {rewrite.result.note}</p>}
                    <SuggestionActions
                      busy={busy !== null}
                      onAccept={applyRewrite}
                      onRetry={() => runRewrite(rewrite.mode, rewrite.instruction, rewrite.target)}
                      onDiscard={() => setRewrite(null)}
                    />
                  </>
                )}
                {rewrite.error && (
                  <button type="button" onClick={() => setRewrite(null)} className="text-sm text-surface-400 underline hover:text-white">
                    Back
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {/* ---------------- Review ---------------- */}
        {tab === "review" && (
          <>
            {!review?.result && busy !== "review" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runReview();
                }}
                className="space-y-3"
              >
                <p className="text-sm text-surface-400">
                  An editor&apos;s read of the whole post: an overview plus specific edits and SEO fields you can apply one at a
                  time.
                </p>
                <input
                  type="text"
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                  aria-label="Focus for the review (optional)"
                  placeholder="Focus on… (optional, e.g. “the intro” or “SEO”)"
                  className="w-full rounded-lg border border-surface-600 bg-surface-800 px-3 py-2 text-sm text-white placeholder-surface-500 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
                />
                <button
                  type="submit"
                  disabled={busy !== null || !post.content.trim()}
                  className="rounded-lg bg-primary-500/20 px-3 py-1.5 text-sm font-semibold text-primary-300 hover:bg-primary-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ✨ Review this draft
                </button>
                {review?.error && <ErrorNote message={review.error} />}
              </form>
            )}

            {busy === "review" && (
              <div className="flex items-center gap-3 py-6 text-sm text-surface-300">
                <Spinner /> Reading the whole post… this can take 20–40 seconds.
                <button type="button" onClick={cancel} className="text-surface-400 underline hover:text-white">
                  Cancel
                </button>
              </div>
            )}

            {review?.result && (
              <div className="space-y-4">
                <div className="rounded-lg border border-primary-500/20 bg-primary-500/5 p-3 text-sm text-surface-200">
                  {review.result.overview}
                </div>

                {review.result.meta.map((m, i) => {
                  const id = `meta:${i}`;
                  if (review.done.has(id)) return null;
                  const current = getFieldValue(post, m.field);
                  return (
                    <div key={id} className="space-y-2 rounded-lg border border-surface-700 p-3">
                      <p className="text-xs font-medium uppercase tracking-wider text-surface-400">{fieldLabel(m.field)}</p>
                      <DiffView before={current} after={m.suggestion} />
                      <p className="text-sm text-surface-400">{m.reason}</p>
                      <SuggestionActions
                        busy={busy !== null}
                        onAccept={() => {
                          onApply(m.field, current, m.suggestion, 0);
                          markReviewItem(id);
                          showFlash(`Updated the ${fieldLabel(m.field).toLowerCase()}.`);
                        }}
                        onDiscard={() => markReviewItem(id)}
                      />
                    </div>
                  );
                })}

                {review.result.edits.map((edit, i) => {
                  const id = `edit:${i}`;
                  if (review.done.has(id)) return null;
                  const found = contentHas(edit.original);
                  return (
                    <div key={id} className="space-y-2 rounded-lg border border-surface-700 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium uppercase tracking-wider text-surface-400">Content edit</p>
                        {found && (
                          <button
                            type="button"
                            onClick={() => onReveal("content", post.content.indexOf(edit.original), edit.original.length)}
                            className="rounded px-2 py-1 text-xs text-primary-400 hover:bg-primary-500/10"
                          >
                            Show ↗
                          </button>
                        )}
                      </div>
                      <DiffView before={edit.original} after={edit.replacement} />
                      <p className="text-sm text-surface-400">{edit.reason}</p>
                      {found ? (
                        <SuggestionActions
                          busy={busy !== null}
                          onAccept={() => {
                            if (onApply("content", edit.original, edit.replacement)) {
                              markReviewItem(id);
                              showFlash("Edit applied.");
                            }
                          }}
                          onDiscard={() => markReviewItem(id)}
                        />
                      ) : (
                        <div className="flex items-center gap-3 text-sm text-yellow-300/80">
                          Can&apos;t find this text in the post any more (it may have changed).
                          <button type="button" onClick={() => markReviewItem(id)} className="text-surface-400 underline hover:text-white">
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {review.result.edits.length + review.result.meta.length === 0 && (
                  <p className="text-sm text-surface-400">No specific edits suggested.</p>
                )}

                <button type="button" onClick={() => setReview(null)} className="text-sm text-surface-400 underline hover:text-white">
                  Run a new review
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <p className="border-t border-surface-700 px-4 py-2 text-xs text-surface-500">
        Sends this post&apos;s text to OpenAI. Accepted changes go into the editor; nothing is saved until you click Save.
      </p>
    </div>
  );
}
