import type { ReactNode } from "react";

/**
 * A visible [SARAH: ...] reminder for a fact only Sarah can supply. Rendered in development
 * (and in the admin preview) so it can't be missed; never rendered in production builds,
 * so visitors don't see placeholders. Every marker is also listed in the PR report.
 */
export function SarahTodo({ children, className = "" }: { children: ReactNode; className?: string }) {
  if (process.env.NODE_ENV === "production") return null;
  return (
    <div
      role="note"
      className={`rounded-lg border border-dashed border-yellow-400/60 bg-yellow-500/10 px-4 py-3 text-sm text-yellow-200 ${className}`}
    >
      {children}
    </div>
  );
}
