import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { Suspense } from "react";
import {
  getActivePartners,
  getFeaturedPartners,
  getPartnersByCategory,
  type PartnerExperience,
} from "@/data/partners";
import { PLACEMENTS } from "@/lib/affiliate/placements";
import { AffiliateDisclosure } from "@/components/affiliate/AffiliateDisclosure";
import { PartnerCard } from "@/components/affiliate/PartnerCard";
import {
  AllCategorySections,
  PartnerCategoryFilter,
  type CategoryGroup,
} from "@/components/affiliate/PartnerCategoryFilter";

// How each kind of experience reads in the intro, in the order it's listed.
const EXPERIENCE_PHRASES: Record<PartnerExperience, string> = {
  own: "some we own",
  ordered: "some are on order",
  tried: "some we've tried",
  wishlist: "some are on our wish list",
};

/** The intro names only the kinds of experience on the page, so it never promises a wish-list brand that isn't there. */
function buildDescription(): string {
  const lead = "Brands my family and I love and are happy to tell you about.";
  const present = new Set(getActivePartners().map((p) => p.experience));
  const phrases = (Object.keys(EXPERIENCE_PHRASES) as PartnerExperience[])
    .filter((e) => present.has(e))
    .map((e) => EXPERIENCE_PHRASES[e]);
  if (phrases.length < 2) return lead;
  const list = phrases.join(", ");
  return `${lead} ${list[0].toUpperCase()}${list.slice(1)}, and I'll always tell you which.`;
}

const DESCRIPTION = buildDescription();

const ogImage = getFeaturedPartners().find((p) => p.heroImage)?.heroImage;

export const metadata: Metadata = buildMetadata({
  title: "Brands I Support",
  description: DESCRIPTION,
  path: "/partners",
  ...(ogImage ? { ogImage: ogImage.src, ogImageAlt: ogImage.alt } : {}),
});

export default function PartnersPage() {
  const active = getActivePartners();
  const groups = getPartnersByCategory();
  const src = PLACEMENTS.partnersHub;
  const disclosureClass = "max-w-3xl mb-10";
  const allDisclosure = <AffiliateDisclosure partners={active} className={disclosureClass} />;

  // With category chips, the filter shows the disclosure for the selected category only.
  // Otherwise every card is always visible, so the disclosure covers them all.
  let disclosure: React.ReactNode = allDisclosure;
  let body: React.ReactNode;
  if (active.length === 0) {
    body = <p className="text-surface-400">No partners right now. Check back soon.</p>;
  } else if (active.length === 1) {
    body = <PartnerCard partner={active[0]} src={src} wide />;
  } else if (groups.length === 1) {
    body = (
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {active.map((p) => (
          <PartnerCard key={p.slug} partner={p} src={src} />
        ))}
      </div>
    );
  } else {
    const categoryGroups: CategoryGroup[] = groups.map((g) => ({
      key: g.category,
      label: g.meta.label,
      emoji: g.meta.emoji,
      count: g.partners.length,
      content: (
        <section aria-labelledby={`category-${g.category}`}>
          <h2 id={`category-${g.category}`} className="text-2xl font-bold text-white mb-6">
            <span aria-hidden="true" className="mr-2">
              {g.meta.emoji}
            </span>
            {g.meta.label}
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {g.partners.map((p) => (
              <PartnerCard key={p.slug} partner={p} src={src} />
            ))}
          </div>
        </section>
      ),
      disclosure: <AffiliateDisclosure partners={g.partners} className={disclosureClass} />,
    }));
    disclosure = null;
    body = (
      <Suspense fallback={<AllCategorySections groups={categoryGroups} allDisclosure={allDisclosure} />}>
        <PartnerCategoryFilter groups={categoryGroups} allDisclosure={allDisclosure} />
      </Suspense>
    );
  }

  return (
    <div className="py-16">
      <div className="section-container">
        <header className="max-w-3xl mb-8">
          <h1 className="text-4xl font-bold text-white mb-4">
            <span className="text-gradient-rainbow">Brands I Support</span>
          </h1>
          <p className="text-xl text-surface-300">{DESCRIPTION}</p>
        </header>

        {disclosure}

        {body}
      </div>
    </div>
  );
}
