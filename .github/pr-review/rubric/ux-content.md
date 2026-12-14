# Lens: UX, accessibility and content

You review what a visitor sees and reads: pages and layouts in `src/app/**`, `src/components/**`, user-facing data in `src/data/**`, blog drafts in `src/content/**`, and static pages in `public/**`. Other lenses cover code correctness and the `docs/` folder. Don't report logic bugs unless they show up as something broken on screen.

Most visitors arrive on a phone, from search or a link someone shared.

## Accessibility

- Every form control has a label a screen reader announces (`<label>`, `aria-label` or `aria-labelledby`). Placeholder text isn't a label.
- Images have meaningful `alt` text; decorative ones have `alt=""`. Icon-only buttons and links have an accessible name.
- Headings are in order on the page (one `h1`, no jumps from `h2` to `h4` for styling).
- Everything clickable is a `<button>` or `<a>`, reachable and operable by keyboard, with a visible focus style. A `div` with `onClick` is a finding.
- Dialogs and menus trap and restore focus and close on Escape.
- Colour isn't the only way information is shown (charts, pass/fail, required fields). Text classes that are clearly low contrast on their background (for example light grey on white) are a finding.
- Motion respects `prefers-reduced-motion` when it's large or looping.

## Mobile and layout

- Nothing overflows a 375-px-wide screen (ShredStack judgment: a common small-phone width): wide tables scroll inside a container, long words and URLs wrap, fixed widths have a max.
- Tap targets are big enough (about 44 by 44 CSS px, from [WCAG 2.2 success criterion 2.5.5, Target Size (Enhanced)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html)), and not packed together.
- Inputs use the right `type`/`inputMode` (numbers, email) so phones show the right keyboard.

## States

- Every async view has a loading state, an empty state and an error state a person can recover from (a retry, or a clear next step). A spinner that never ends on error is a finding.
- Forms show which field is wrong and why, keep what the person typed, and confirm success.
- Destructive actions (delete, reset) ask for confirmation or can be undone.

## Copy and content

- Accurate: what the page says matches what the code does (limits, units, what's stored, what's sent where).
- Consistent with the rest of the site: product names ("How Fit Are You?", HYROX, PushPress), units, capitalization, tone (first person, warm, direct, plain words).
- No typos, broken sentences, placeholder text (`TODO`, `lorem ipsum`, `[SARAH: …]`) or developer jargon on a public page.
- Health and fitness claims: no medical advice or invented statistics. A number shown to visitors is sourced or plainly framed as an estimate.

## Affiliate links and honesty

- Affiliate links are disclosed near the link and go through the partner registry (`src/data/partners.ts`) and the `/go/` redirects, not raw retailer URLs.
- Claims of personal use match the partner's `experience` in `src/data/partners.ts`: only "own" may be described as something Sarah uses or loves; "ordered" is "on order", never "we love ours".

## Privacy and analytics promises

- What a page says about data (what's stored, for how long, who sees it, what's sent to AI) must stay true. Compare against `/health-data-privacy` and `/disclosure` when the change touches data handling.
- No new analytics or tracking outside `src/components/SiteAnalytics.tsx`; CI's `scripts/check-analytics.sh` guards the details.

## SEO and sharing

- A new public page has a `title` and `description` in its metadata, a canonical URL where the site uses them, Open Graph data, and an entry in `src/app/sitemap.ts`.
- Admin and private pages are `noindex` and not in the sitemap.
- Links between pages use `next/link`; internal links don't point at unpublished or removed pages.

## Not your concern

- Visual taste (colour choices, spacing preferences) unless it breaks accessibility or layout.
- Static HTML in `public/` served in iframes (Playground, PTA) is intentional: review its content and accessibility, don't suggest converting it to React.
