import Link from "next/link";
import type { Partner } from "@/data/partners";
import { disclosureText } from "@/lib/affiliate/disclosure";

interface AffiliateDisclosureProps {
  /** Every partner linked in the block this disclosure covers. Only the ones that pay me are named as paid. */
  partners: Partner[];
  className?: string;
}

/**
 * FTC disclosure. Must render ABOVE the first paid partner link on any page that
 * has one, in readable body-size text (not a footer-only or click-to-see note).
 * Renders nothing when none of the partners pay me.
 */
export function AffiliateDisclosure({ partners, className = "" }: AffiliateDisclosureProps) {
  const text = disclosureText(partners);
  if (!text) return null;

  return (
    <aside
      aria-label="Affiliate disclosure"
      className={`rounded-lg border border-surface-600 bg-surface-800/70 px-4 py-3 text-sm leading-relaxed text-surface-300 ${className}`}
    >
      <strong className="font-semibold text-white">Heads up:</strong> {text}{" "}
      <Link href="/disclosure" className="text-accent-400 underline hover:text-accent-300">
        Full disclosure
      </Link>
    </aside>
  );
}
