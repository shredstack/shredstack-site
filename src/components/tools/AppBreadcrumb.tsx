import Link from "next/link";

/** Thin bar above a /playground app that leads back to its /tools landing page. */
export function AppBreadcrumb({ toolSlug, toolName }: { toolSlug: string; toolName: string }) {
  return (
    <nav aria-label="Breadcrumb" className="bg-surface-900 border-b border-surface-700 px-4 py-3 text-sm">
      <ol className="flex flex-wrap items-center gap-2">
        <li>
          <Link href="/tools" className="text-surface-400 hover:text-accent-400 transition-colors">Tools</Link>
        </li>
        <li aria-hidden="true" className="text-surface-600">/</li>
        <li>
          <Link href={`/tools/${toolSlug}`} className="text-surface-400 hover:text-accent-400 transition-colors">
            {toolName}
          </Link>
        </li>
        <li aria-hidden="true" className="text-surface-600">/</li>
        <li className="text-white font-medium">App</li>
      </ol>
    </nav>
  );
}
