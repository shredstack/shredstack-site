# Partners ("Brands I Support", `/partners`)

Brands my family and I love and help market. Some pay me a commission when someone buys through my link. Others are there only because we love them. Each active brand with a written story has its own page with my story, an honest badge saying whether we own it, and a link to the brand. (In development, brands without a story get a draft page too; production hides them.)

| Piece | Where |
|---|---|
| Every brand and category (the only code to edit when adding one) | [`src/data/partners.ts`](../src/data/partners.ts) |
| Sitemap date for the partner pages (bump `PARTNERS_LAST_MODIFIED` whenever `partners.ts` changes) | [`src/data/pages.ts`](../src/data/pages.ts) |
| Hub page and brand pages | [`src/app/partners/`](../src/app/partners/) |
| Redirect and click count (`/go/<slug>`) | [`src/app/go/[partner]/[[...product]]/route.ts`](../src/app/go/[partner]/[[...product]]/route.ts) |
| Disclosure text | [`src/lib/affiliate/disclosure.ts`](../src/lib/affiliate/disclosure.ts), shown by [`AffiliateDisclosure`](../src/components/affiliate/AffiliateDisclosure.tsx) |
| Policy page | [`src/app/disclosure/page.tsx`](../src/app/disclosure/page.tsx) |
| Tests | [`tests/partners/disclosure.test.ts`](../tests/partners/disclosure.test.ts) |

The original design notes (FTC research, click logging, placements) are in a local spec that isn't committed. This page records what's true now.

## Paid and unpaid partners

`relationship` in `partners.ts` says how a brand and I are connected:

| `relationship` | Pays me? | Has `affiliateUrl`? | `/go/<slug>` goes to | `rel` on its links |
|---|---|---|---|---|
| `affiliate`, `ambassador`, `sponsored`, `gifted` | Yes (commission, payment or free product) | Yes, exactly as the program issued it | `affiliateUrl` | `sponsored noopener` |
| `unpaid` | No | No | `websiteUrl` | `noopener` |

When a partnership ends (`status: "ended"`), its old `/go/<slug>` links keep working but redirect to the brand's plain `websiteUrl`, never the affiliate link. Unpaid partners always go to `websiteUrl` too, even for a product link (`/go/<slug>/<product>`).

`earnsCommission` in `partners.ts` is the one check for "pays me". A test fails if a paid partner has no `affiliateUrl`, or an unpaid one has one on the brand or any of its products.

The links to each brand itself (the "Shop <brand>" buttons, product links and blog links) goes through `/go/<slug>`, paid or not, so its clicks are counted the same way. The extra `links` to my own pages and profiles (like my Toybox creator profile, also linked from `/3d-printing`) are direct and aren't counted. The admin click page (`/admin/affiliates`, titled "Partner Link Clicks") counts every partner's clicks, and lists affiliate dashboards only for paid partners.

## Disclosure

The FTC requires a clear disclosure next to paid links (see the [FTC's Endorsement Guides FAQ](https://www.ftc.gov/business-guidance/resources/ftcs-endorsement-guides-what-people-are-asking)). Every block of partner links (homepage spotlight, hub page, a brand's page, `/links`, blog posts, the board-size tool) shows a "Heads up" box above its first link. `disclosureText` writes it from the partners in that block:

- one or two sentences for each brand that pays me, worded for its `relationship` (an `affiliate` gets one; `ambassador`, `sponsored` and `gifted` get one for the relationship and one for the possible commission);
- then one sentence naming the brands in the block that don't pay me, if there are any;
- nothing at all if no brand in the block pays me. An unpaid brand's own page has no box. Its "No commission" badge says it.

On the hub, the box follows the category filter: picking a category shows the box for that category's brands only, so a category with only unpaid brands shows none.

The footer note and `/disclosure` stay site-wide. `/disclosure` lists every current partner with its relationship.

## Copy rules

- `experience` must match reality. Only `own` may say "we use" or "we love ours". `ordered` may say "we chose" or "we're getting one".
- The story and highlights are my words, never the brand's product copy.
- Brand-supplied pictures need permission and `credit: "Photo: <Brand>"`. My own pictures (like the toy renders on Toybox's card) need no credit, but a caption should say what they are.
- `links` are my own pages and profiles tied to a brand, like my Toybox creator profile. They're never affiliate links.

## Decisions

Newest at the bottom. Entries are never rewritten, only superseded. See [the docs rules](README.md#rules).

### D-001: Partners can be unpaid

- **Status:** Decided (Sarah, 2026-12-24)
- **Decision:** The Partners page is brands I support because I love them, not just brands that pay me. A partner with `relationship: "unpaid"` has no affiliate link. The disclosure names only the brands that pay me, and says which ones in the block don't, instead of calling me "an affiliate for the brands on this page". Toybox is the first unpaid partner.
- **Why:** The old hub text said I was an affiliate for every brand on the page, which would be false for Toybox, and it set an affiliate-first tone I don't want. The disclosure can't go away entirely: RIDGE Ramps links still pay a commission, and the FTC requires saying so next to those links.
- **Alternatives:** Dropping the disclosure (not allowed while any paid link is on the page), or keeping unpaid brands off the Partners page (but supporting them is the point of the page).
- **Applies to:** `src/data/partners.ts`, `src/lib/affiliate/disclosure.ts`, `src/components/affiliate/`, `/go`, `/links`, `/disclosure`.
