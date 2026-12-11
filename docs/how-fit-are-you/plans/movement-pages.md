# Plan: movement pages (Phase C)

**Status:** Done (2026-12-11). Every open question is a Proposed decision, D-123 to D-134 in [decisions.md](../decisions.md), built the conservative way. What's true now lives in [movement-library.md](../movement-library.md#phase-c-the-browsable-pages) and [product.md](../product.md#movement-pages-phase-c); this plan is the record of how it was built. Sarah still confirms the decisions and the page copy, and writes "Why I built it".

## Goal

From [movement-library.md](../movement-library.md#phase-c-the-browsable-pages): a browsable index of the movement library at `/tools/crossfit-movements` and one statically generated page per movement at `/tools/crossfit-movements/[slug]`, in the existing tool-page structure, with an interactive scaling ladder.

What doesn't change:
- the library (source YAML, the published 2026.12 bundle, its schemas) and the fitness-profile contract;
- the reference tables and the community table format;
- scoring (`MODEL_VERSION`, the goldens), `CONSENT_VERSION`, `LINK_CONSENT_VERSION`;
- the database: these pages read bundled files only.

## Settled before building (each is a Proposed decision)

| # | Question | Built (conservative) | Alternative |
|---|---|---|---|
| D-123 | Routes and the registry | Two static route folders beside the shared `/tools/[slug]` template. The library is a registered tool in `src/data/tools.ts` (`customPage`), so it appears on `/tools`, in the sitemap, in `llms.txt` and in related links (D-009 calls it "its own browsable tool"). "Why I built it" and the personal box stay empty until Sarah writes them | Not registered: reachable only from the fitness test |
| D-124 | Where content comes from | Only the published 2026.12 bundle, imported statically. Everything the library doesn't hold (quick answers, FAQ wording, category labels, the next-step sentence) is in one page-copy module, labelled ShredStack judgment, and is never added to the library | Add page copy to the library (a new library version) |
| D-125 | "Ready to try the next step when…" | The library has no per-step criteria. One general sentence (ShredStack judgment, no numbers), a pointer to the movement's sourced prerequisites, and how the fitness profile places you on a step (`CURRENT_STEP_MIN`) | Hand-written criteria per step, which would need sources and a library version |
| D-126 | What's left out, and how | Open frequency, population prevalence and the cue for `pis.heel-wrapped` show as "not yet" lines. The heel-wrapped step stays on the ladder (an athlete's profile can be on it) | Hide the step |
| D-127 | "You are here" | Filled from this browser's own saved profile (the import and the answer store), scored with the same function the results page uses, in a chunk fetched only when one of those stores exists. Read-only: nothing is written and nothing is sent. The static HTML is the same for everyone | Leave it for later |
| D-128 | Scripts and analytics | No third-party script on `/tools/crossfit-movements/*`, as on the fitness test (D-077), because the pages read local profile data. Cost: no Vercel page views for these pages | Keep analytics and drop "You are here" |
| D-129 | Structured data | Index: the standard tool JSON-LD (`SoftwareApplication`, `BreadcrumbList`, `FAQPage`) plus an `ItemList`. Movement page: `Article` with `citation` (the library's source URLs), `BreadcrumbList`, `FAQPage` | `HowTo` (no longer shown by Google) or `ExercisePlan` (a medical type) |
| D-130 | Canonical URLs, sitemap, og images | Each page is its own canonical. The index is in the sitemap through the registry; each movement page gets an entry. Images come from the existing og card code | One og image for all pages |
| D-131 | Search and category filter | In the browser, over the data already in the page: names, aliases, abbreviations and step names. No network, no URL state. Without JavaScript the full list shows | Server-side search with a query string |
| D-132 | The word list and library text | All new copy passes the no-shaming word list. Library text is shown as published; it uses "bottom" and "behind" for positions ("the bottom of every rep"), never about the athlete | Reword the library (a patch version) |
| D-133 | Links | Results: each movement card links to its page (replacing "Movement page coming soon"). The fitness test lists the library under Related. Movement pages link to the fitness test ("Find your step") | Also link from manual entry and the questionnaire pickers |
| D-134 | Difficulty numbers | Shown per step, labelled "ShredStack judgment" with RX = 100, so they match the "readiness" number on the results page | Hide them |

## Where the library is silent

Recorded so nothing gets invented:

- **Quick answer, FAQ, category names:** not in the library. Built from library fields with framing text in the copy module.
- **Next-step criteria per step:** none (D-125).
- **Drills per step:** drills belong to the movement, not to a step. They show once per page; a step's panel links to them.
- **A cue for every step:** `cue` is optional. A step without one shows no cue. In 2026.12 every step has one; `pis.heel-wrapped`'s isn't shown (D-126).
- **Open frequency:** `open_frequency` is absent on every movement in 2026.12. When a library version carries it, the page needs a small addition.
- **Library fields not shown:** `domains` weights, `ambiguous_with`, the tables (lifts, benchmarks, bands, signals).

## Design

### Routes

| Route | What |
|---|---|
| `/tools/crossfit-movements` | Index: quick answer, search, category filter, every published movement, how the ladders work, FAQ, sources, related |
| `/tools/crossfit-movements/[slug]` | One movement: quick answer, RX standard, ladder, prerequisites, drills, "not here yet", FAQ, sources, related |
| `/tools/crossfit-movements/og`, `/[slug]/og` | Share images (`titleCard`) |

Both page routes are static (`generateStaticParams` over the bundle, `dynamicParams = false`); an unknown slug is a 404.

### Code

| What | Where |
|---|---|
| Page data (pure) | `src/lib/movement-pages/view.ts`: index entries, categories, search, the per-movement view; `bundle.ts` (the published bundle); `sitemap.ts` |
| Page copy (ShredStack judgment) | `src/lib/movement-pages/copy.ts` |
| "You are here" (pure) | `src/lib/movement-pages/current-step.ts` |
| Components | `src/components/tools/movements/`: `MovementLadder.tsx`, `LadderWithProfile.tsx`, `local-step.ts`, `MovementIndex.tsx`, `MovementPage.tsx` |
| Routes | `src/app/tools/crossfit-movements/` |
| Tests | `tests/movement-pages/` |

### The ladder

- A list of steps, easiest first. Each step is a button (`aria-expanded`, `aria-controls`) with a visible focus ring; its panel holds the cue, other names for the step, the difficulty number, and the next-step lines.
- The RX step is marked and open by default. Steps after it are marked "Beyond RX". A step shared with another movement's ladder links to that movement.
- `currentStepId` is optional. With it, that step shows "You are here".

### Stages

- **A.** Page-data functions, with tests against the bundled library and synthetic fixtures.
- **B.** The ladder component, with render tests.
- **C.** The index and movement pages: metadata, structured data, og images, sitemap.
- **D.** Links in and out, and "You are here".
- **E.** Docs.

## Later (with the reason)

- **Open frequency on each page:** waits on a library version whose `open_frequency` is checked against games.crossfit.com (movement-library.md, Open items). The page needs a small addition then; until then it says "not added yet".
- **How many athletes do it RX:** waits on Phase 4's Open prevalence data.
- **The `pis.heel-wrapped` cue:** shown once the step is confirmed against a source, or the step is retired, in the next library version (D-126).
- **Next-step criteria per step:** would need sources and a new library version (D-125). Until then, one general sentence labelled judgment.
- **"Why I built it" and the personal box:** Sarah's words; never invented.
- **Links from manual entry's and the questionnaire's ladder pickers** (D-133's alternative): waits on Sarah's call; the pickers are on pages with their own flow.
- **Pages for lifts and loaded movements:** the library's tables hold names, aliases and common RX loads, but no standards, ladders or cues to build a page from.
- **Shareable searches** (`?q=`, D-131's alternative): not needed for 20 movements.
- **A production-build check** that no analytics script loads on these pages: not run (see below). The rule is the same prefix list D-077 was checked against, and a test pins it.
- **Lighthouse mobile:** not measured in this phase.

## How it went

- **Stages A to E built as planned,** each with tests: 29 new tests in `tests/movement-pages/` (page data on the real bundle and a synthetic library, the current-step function, ladder render, every page, the word list), 361 in all. The Half 1, population and community goldens and every published file under `public/data/` and `public/schemas/` are byte-identical; `MODEL_VERSION`, `CONSENT_VERSION` and `LINK_CONSENT_VERSION` didn't change. No database, no library change, no new dependency.
- **Found while building:**
  - The first quick answer said "Each step has one coaching cue", which isn't true for the pistol once the heel-wrapped cue is held back. The sentence now depends on the data, and the registry and og copy say "coaching cues" instead of "a cue per step".
  - The word-list test caught "behind" in the first registry tagline ("the sources behind them"). Library text keeps its own "bottom" and "behind" (body positions); the test removes library strings first (D-132).
  - A shared step's aliases belong to both ladders, so a search for "green band" style aliases can find two movements. That's intended: the step is on both.
  - `ToolPage` now skips "Why I built it" when it's empty, so the index never shows an invented story.
  - The sitemap's movement entries live in `src/lib/movement-pages/sitemap.ts`, so the tests don't import the sitemap module (which loads blog posts from the database).
  - Results already scores everything in the browser, so "You are here" reuses `scoreWithSelfReport` rather than a second rule, and loads it only when local data exists.
- **Browser checks** (headless Chrome over the DevTools protocol, no npm packages, 1280 and 375 px, `next dev`): 74 passed.
  - Every movement page returned 200; an unknown slug 404. The served HTML had the canonical link, `Article` / `BreadcrumbList` / `FAQPage` JSON-LD, the og image, every cue (closed panels included), no "You are here" and no third-party script tags. The index's HTML listed every movement without JavaScript and had its `ItemList`. Both og images rendered.
  - The index listed all 20; "t2b" found toes-to-bar with "1 of 20 movements" announced; no match offered **Clear search**; the Climbing chip showed the two rope climbs.
  - Ladder steps opened by click, by Enter and closed by Space; Tab moved to the next step with a visible ring.
  - With a synthetic answer store (pull-up at the light band, strict HSPU at kipping HSPU), the step was marked and opened, the shared step was marked on the strict HSPU ladder, and a movement without a level had no mark. Reading wrote nothing to localStorage, and no request went to `/api`, used a method other than GET, carried the profile or left localhost.
  - The results page's pull-up card linked to the page, which opened with the mark; "Find your step" opened the fitness test.
  - No movement page or the index overflowed at 375 px; no console errors; no request left localhost.
- **Not run:** a production build. Loading one needs `next start`, which reads `.env.production.local` (a different database). The no-script rule was checked in the served dev HTML and by a test on `NO_SCRIPT_PREFIXES` and `beforeSend`.
