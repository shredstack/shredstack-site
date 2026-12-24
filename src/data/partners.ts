/**
 * Partners ("Brands I Support"): the single place to add or edit a brand OR a category.
 * A partner is a brand I love and help market. Some pay me a commission, some don't
 * (`relationship: "unpaid"`). See docs/partners.md.
 *
 * Adding a brand: append an entry to `partners` below and drop its photos in
 * /public/partners/<slug>/. Adding a category: add one line to
 * PARTNER_CATEGORIES. No component code changes needed for either. Bump
 * PARTNERS_LAST_MODIFIED in src/data/pages.ts so the sitemap shows the change.
 *
 * Honesty rules (see docs/partners.md):
 * - `experience` must reflect reality. Only "own" may say "we use / we love ours".
 * - `story`/`highlights` are my words, never the brand's product copy.
 * - Brand-supplied images need permission and `credit: "Photo: <Brand>"`.
 * - `affiliateUrl` is the EXACT link the program issued, and only paid partners have one.
 *   This file is the only place affiliate URLs live; everything else links through /go/<slug>.
 */

import {
  ALL_TOYS_IMAGE_ALT,
  ALL_TOYS_IMAGE_URL,
  TOYBOX_PROFILE_URL,
  TOYBOX_WEBSITE_URL,
} from "@/lib/toy-links";

export interface CategoryMeta {
  label: string;
  emoji: string;
  order: number;
}

export const PARTNER_CATEGORIES = {
  "family-backyard": { label: "Family & Backyard", emoji: "🏡", order: 10 },
  "kids-making":     { label: "Kids & Making",     emoji: "🧸", order: 15 },
  "training":        { label: "Training",          emoji: "🏋️", order: 20 },
  "recovery":        { label: "Recovery",          emoji: "🧊", order: 30 },
  "water-sports":    { label: "Water Sports",      emoji: "🏄‍♀️", order: 40 },
  "outdoors":        { label: "Outdoors",          emoji: "🏔️", order: 50 },
  "food-nutrition":  { label: "Food & Nutrition",  emoji: "🥗", order: 60 },
  "home":            { label: "Home",              emoji: "🛋️", order: 70 },
  "tech":            { label: "Tech",              emoji: "💻", order: 80 },
  "other":           { label: "Other Favorites",   emoji: "⭐", order: 999 },
} as const satisfies Record<string, CategoryMeta>;

export type PartnerCategory = keyof typeof PARTNER_CATEGORIES;
/** "unpaid": I support them because I love them. No commission, no affiliate link. */
export type PartnerRelationship = "affiliate" | "ambassador" | "sponsored" | "gifted" | "unpaid";
export type PartnerStatus = "active" | "paused" | "ended";
/** Honest statement of our first-hand experience. Drives badges + copy (§4.4). */
/** "ordered": we've committed to buying it but haven't used it yet. May say
 * "we chose / we're getting one", never "we use / we love ours". */
export type PartnerExperience = "own" | "ordered" | "tried" | "wishlist";

export const EXPERIENCE_LABELS: Record<PartnerExperience, { badge: string; highlightsHeading: string }> = {
  own:      { badge: "We own this",       highlightsHeading: "How we use it" },
  ordered:  { badge: "Ours is on order",  highlightsHeading: "Why we chose them" },
  tried:    { badge: "We've tried it",    highlightsHeading: "What stood out" },
  wishlist: { badge: "On our wish list",  highlightsHeading: "Why it's on our list" },
};

export const RELATIONSHIP_LABELS: Record<PartnerRelationship, string> = {
  affiliate: "Affiliate",
  ambassador: "Ambassador",
  sponsored: "Sponsored",
  gifted: "Gifted",
  unpaid: "No commission",
};

/** True when the brand pays me (commission, sponsorship or free product), so links need a disclosure. */
export function earnsCommission(partner: Partner): boolean {
  return partner.relationship !== "unpaid";
}

export interface PartnerLink {
  label: string;
  /** A ShredStack path ("/3d-printing") or a full https URL, which opens in a new tab. */
  href: string;
}

export interface PartnerImage {
  src: string;        // under /public/partners/<slug>/..., or a host allowed in next.config.ts (my own toy-stack pictures)
  alt: string;        // descriptive, required
  caption?: string;
  credit?: string;    // e.g. "Photo: RIDGE Ramps". REQUIRED for brand-supplied images, rendered under the image
}

export interface PartnerProduct {
  key: string;                // url-safe, used in /go/[partner]/[product]
  name: string;
  description: string;        // my words, not the brand's product copy
  label?: string;             // e.g. "The one we're eyeing"
  affiliateUrl?: string;      // product deep link incl. ref param. Only set once verified (§10). Else falls back to partner link
  image?: PartnerImage;
  priceNote?: string;         // e.g. "From $3,095 (Nov 2026)". Always dated; omit if unsure
}

export interface Partner {
  slug: string;               // "ridge-ramps": used in /partners/[slug] and /go/[slug]
  name: string;               // "RIDGE Ramps"
  tagline: string;            // one-liner for cards
  emoji: string;              // fallback visual when no logo/hero
  category: PartnerCategory;
  relationship: PartnerRelationship;
  experience: PartnerExperience;
  status: PartnerStatus;      // "ended" → /go redirects to websiteUrl (no ref), hidden from /partners
  featured: boolean;          // shown on homepage + top of /links
  affiliateUrl?: string;      // EXACT link from the affiliate program. Required unless relationship is "unpaid"
  websiteUrl: string;         // plain brand URL: where /go sends unpaid and ended partners
  dashboardUrl?: string;      // affiliate dashboard, admin page only
  discount?: { code: string; description: string; expires?: string }; // only if the brand gives me one
  logo?: PartnerImage;
  heroImage?: PartnerImage;
  gallery?: PartnerImage[];
  story: string[];            // paragraphs, first person, honest, consistent with `experience`
  highlights?: string[];      // bullets; heading comes from EXPERIENCE_LABELS
  goodFor?: string[];
  products?: PartnerProduct[];
  links?: PartnerLink[];      // my own pages/profiles tied to this brand (not affiliate links), shown on its card and page
  closingCta?: { heading: string; body?: string }; // default: { heading: `Check out ${name}` }
  usingSince?: string;        // "2025-06". Only when experience === "own"
  gradient: string;           // tailwind gradient classes (full literal names), matches ProjectCard look
  appendUtm?: boolean;        // default false; see spec §7
}

export const partners: Partner[] = [
  {
    slug: "ridge-ramps",
    name: "RIDGE Ramps",
    tagline: "Skate ramps built in Utah to stand up to Utah weather, from an owner who truly cares.",
    emoji: "🛹",
    category: "family-backyard",
    relationship: "affiliate",
    // Ordered for Christmas 2026, installed by the owner. Flip to "own" (+ usingSince,
    // our own photos, rewritten story) once it's built and the kids are skating it.
    experience: "ordered",
    status: "active",
    featured: true,
    affiliateUrl: "https://ridgeramps.com?ref=2BgM2",
    websiteUrl: "https://ridgeramps.com",
    heroImage: {
      src: "/partners/ridge-ramps/hero.png",
      alt: "A plywood mini half pipe inside a bright, open room, with a skull logo in the center of the ramp and a skateboard resting on the deck",
      credit: "Photo: RIDGE Ramps",
    },
    story: [
      "My kids tried a RIDGE Ramps half pipe at a friend's house and fell in love. They haven't stopped talking about it since, so this Christmas we're making it happen: we're getting one of our own.",
      "Before we bought, I got in touch with the owner, and we had such a nice conversation. He told me why he started RIDGE Ramps here in Utah: other ramp companies had cut costs to the point where their ramps simply don't hold up to Utah weather. He wanted to build ramps that do, ramps that last and hold their value, at a price that's still great for families.",
      "What stood out most is how much he cares about his Utah customers. He's even installing ours himself. We'll take the kids out for a couple of hours, and when we get back it'll be a finished ramp, ready to be their Christmas present. That's a generous guy.",
      "We haven't skated ours yet, so this isn't a review. It's why I'm proud to make RIDGE Ramps my first partner: a local owner who builds quality ramps and treats his customers like neighbors. Once ours is built, I'll share photos of the install and the kids' first runs here.",
    ],
    highlights: [
      "Started in Utah, built to stand up to Utah weather",
      "Made to last and hold their value instead of cutting corners on cost",
      "An owner who personally takes care of his Utah customers (he's installing ours himself)",
      "Sizes from a 12\" kicker up to full half pipes",
    ],
    goodFor: [
      "Kids who are hooked on skating",
      "Utah families who want a ramp that holds up to Utah weather",
      "A big surprise gift, like a Christmas present",
    ],
    products: [
      {
        key: "half-pipe",
        name: "Half Pipe Ramp Kits",
        label: "The one we're getting",
        description: "The half pipe is the one my kids fell for at our friend's house. Ours is going in as their Christmas present.",
        priceNote: "36\" Half Pipe from $3,095 (Nov 2026)",
        // no affiliateUrl until product deep links are verified (§10); falls back to partner link
      },
    ],
    closingCta: { heading: "Have a skater at home?", body: "See RIDGE Ramps' full lineup of Utah-built ramps." },
    gradient: "from-rainbow-orange to-rainbow-yellow",
    appendUtm: false,
  },
  {
    slug: "toybox",
    name: "Toybox",
    tagline: "The small, kid-friendly 3D printer my kids and I design and print toys with.",
    emoji: "🧸",
    category: "kids-making",
    // No commission or affiliate link: I support Toybox because we love ours. /go/toybox goes to websiteUrl.
    relationship: "unpaid",
    experience: "own",
    status: "active",
    featured: true,
    websiteUrl: TOYBOX_WEBSITE_URL,
    heroImage: {
      src: ALL_TOYS_IMAGE_URL,
      alt: ALL_TOYS_IMAGE_ALT,
      caption: "Toys I designed for our Toybox (3D renders)",
    },
    story: [
      "Toybox is the small 3D printer we have at home. It's made for kids, and it's how my kids and I make toys together.",
      "I design treasure boxes, puzzle boxes and building kits sized for our Toybox, then we print and test them at home. When a lid doesn't fit, I print a small test ring, change one number and try again.",
      "Toybox doesn't pay me anything. I'm sharing it because we love ours. I'm also a creator on Toybox now, as ShredStack Toys, so you can find me there too.",
    ],
    highlights: [
      "Every toy I design is sized to fit its print bed",
      "I design them to print with no supports",
      "It's made for kids, so printing is something we do together",
    ],
    goodFor: [
      "Kids who like to make their own toys",
      "Families who are curious about 3D printing",
    ],
    links: [
      { label: "My Toybox creator profile", href: TOYBOX_PROFILE_URL },
      { label: "My 3D-printable toys", href: "/3d-printing" },
    ],
    closingCta: { heading: "Want to print toys with your kids?", body: "See what Toybox makes, then try one of my designs." },
    gradient: "from-rainbow-cyan to-rainbow-indigo",
    appendUtm: false,
  },
];

const isProduction = process.env.NODE_ENV === "production";

/** A partner whose page is ready to show. In development, storyless partners are
 * shown (with a TODO box) so pages can be drafted; in production they're hidden. */
function isPublishable(partner: Partner): boolean {
  return partner.status === "active" && (partner.story.length > 0 || !isProduction);
}

export function getActivePartners(): Partner[] {
  return partners.filter(isPublishable);
}

/** Featured partners with a written story (homepage + top of /links). */
export function getFeaturedPartners(): Partner[] {
  return getActivePartners().filter((p) => p.featured && p.story.length > 0);
}

/** Any partner by slug, regardless of status. /go uses this so old links keep working. */
export function getPartner(slug: string): Partner | undefined {
  return partners.find((p) => p.slug === slug);
}

/** Active partners grouped by category, sorted by `order`; empty categories omitted. */
export function getPartnersByCategory(): {
  category: PartnerCategory;
  meta: CategoryMeta;
  partners: Partner[];
}[] {
  const active = getActivePartners();
  return (Object.keys(PARTNER_CATEGORIES) as PartnerCategory[])
    .map((category) => ({
      category,
      meta: PARTNER_CATEGORIES[category] as CategoryMeta,
      partners: active.filter((p) => p.category === category),
    }))
    .filter((group) => group.partners.length > 0)
    .sort((a, b) => a.meta.order - b.meta.order);
}

/**
 * `rel` for a /go/<slug> link. "sponsored" tells search engines the link is paid, so it's left off
 * only for partners known not to pay me (an unknown slug keeps it, to be safe).
 */
export function goLinkRel(slug: string): string {
  const partner = getPartner(slug);
  return partner && !earnsCommission(partner) ? "noopener" : "sponsored noopener";
}

/** Partnerships that are current (not ended), for the /disclosure page. */
export function getCurrentRelationships(): Partner[] {
  return partners.filter((p) => p.status !== "ended");
}
