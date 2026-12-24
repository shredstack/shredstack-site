# 3D printing (`/3d-printing`)

A page about the toys I design and print at home with my kids, for Toybox creators and parents who click through from there. It shows real toys, says who I am, and links to the files.

| Piece | Where |
|---|---|
| Page | [`src/app/3d-printing/page.tsx`](../src/app/3d-printing/page.tsx) |
| Toy picture, with its placeholder | [`src/app/3d-printing/ToyImage.tsx`](../src/app/3d-printing/ToyImage.tsx) |
| Data: which toys, fetching, parsing | [`src/lib/toy-stack.ts`](../src/lib/toy-stack.ts) |
| Shared links: toy-stack repo, share picture, Toybox site and my creator profile | [`src/lib/toy-links.ts`](../src/lib/toy-links.ts) |
| Toybox's partner page (`/partners/toybox`) | the `toybox` entry in [`src/data/partners.ts`](../src/data/partners.ts), see [partners.md](partners.md) |
| Tests | [`tests/toy-stack/parse.test.ts`](../tests/toy-stack/parse.test.ts) |
| Allowed picture host | `images.remotePatterns` in [`next.config.ts`](../next.config.ts) |

## Where the data comes from

The public [`sarahdorich/toy-stack`](https://github.com/sarahdorich/toy-stack) repo is the only copy of each toy's name, description, status and pictures. **None of it is copied into this repo.** This site keeps one thing: `TOY_IDS` in `src/lib/toy-stack.ts`, the toy-stack folder names to show, in order.

For each id the page fetches `toys/<id>/toy.yml` from `raw.githubusercontent.com` and checks it with a zod schema (`parseToyYml`). It uses only these fields and ignores the rest:

| On the page | From `toy.yml` |
|---|---|
| Heading (`h3`) | `name` |
| Text under it | `description` |
| Picture alt text | `alt` |
| Status | `printed` and `paid`, see `toyStatus`: printed and shared is "Ready to print", printed but held back is "Printed at home", not printed is "In progress" |
| Link text | `paid: false` is "Get the files", `paid: true` is "See the toy" (files aren't shared yet). Both go to the toy's folder in the repo |
| "See it on Toybox" link | `toybox_url`, when it's filled in. Must be an `https` link to `toybox.com` or `make.toys` (Toybox's catalog), with or without `www` (`TOYBOX_HOSTNAME`). Anything else makes the file invalid. Blank is fine |

Pictures are each toy's `finished.jpg` (1200 x 900), loaded through `next/image` by `ToyImage`. If one fails to load, its card shows a "Picture didn't load" placeholder (with the alt text for screen readers) and keeps its name, text and links. Only `raw.githubusercontent.com/sarahdorich/toy-stack/main/**` is allowed in `next.config.ts`. The share image is the repo's `docs/all-toys.jpg` (`ALL_TOYS_IMAGE_URL` in `src/lib/toy-links.ts`). The Toybox partner card uses it too. The pictures are renders for now, and the page says so. When real photos go into toy-stack, change that line in the page.

The "My Toybox creator profile" button links to `TOYBOX_PROFILE_URL` in `src/lib/toy-links.ts`. The intro's "Toybox" and the line at the bottom of the page link to Toybox's partner page, `/partners/toybox`. That page links back here and to the creator profile, and it's featured on the homepage, so the homepage reaches this page through its card.

`toy-links.ts` has no imports on purpose. `src/data/partners.ts` imports it, and that file ends up in client components, so it can't pull in the `yaml` and `zod` code that `toy-stack.ts` uses.

## Freshness and failures

There are two separate things to keep fresh: the page, built from each `toy.yml`, and the pictures, which the browser loads on its own.

- **The page.** Each `toy.yml` fetch is cached for `TOY_STACK_REVALIDATE_SECONDS` in `src/lib/toy-stack.ts`, and the page's `revalidate` in `src/app/3d-printing/page.tsx` is the same. Once that window has passed, the next visit still gets the old page but makes Next.js regenerate it in the background. Visits after the regeneration succeeds see the change. No deploy is needed here.
- **Each request has a timeout,** `TOY_STACK_FETCH_TIMEOUT_MS`, covering the headers and the body. A GitHub request that stalls counts as a failed fetch, below, instead of hanging the render.
- **On the live site,** a failed fetch, a timeout or an invalid `toy.yml` throws. Next.js keeps serving the last page it generated successfully and tries again on a later visit.
- **During `next build`** (`NEXT_PHASE === "phase-production-build"`) there's no earlier page, and throwing would stop the whole site from deploying. So `getToys` logs the error and returns `null`. The page ships without the grid, with one line in its place that links to GitHub. The first visit after the revalidate window triggers a regeneration, and the grid shows from then on, once a regeneration succeeds.
- **So a broken `toy.yml` never shows on the site.** It keeps the last successfully generated page live until it's fixed. That page is the one with the grid, unless the build itself couldn't load the toys: then it's the no-grid fallback until the first successful regeneration.
- **Pictures are outside that guarantee.** `getToys` only reads `toy.yml`. A missing `finished.jpg` doesn't stop the grid from rendering. Its card shows the placeholder instead. And `next/image` keeps its own cache, one entry per picture and size, so replacing a `finished.jpg` at the same path has nothing to do with the page regenerating. A size that hasn't been requested yet shows the new picture right away. For a size that's already cached, the first request after its entry expires can still get the old picture while Next.js fetches the new one. Requests after that see it. Browsers can also keep their own copy for a while.

## Adding, removing or reordering toys

1. Make sure the toy's folder in toy-stack is on `main` with a `toy.yml` (with `name`, `description`, `alt`, `printed`, `paid`) and a `finished.jpg`.
2. Edit `TOY_IDS` in `src/lib/toy-stack.ts`. The order there is the order on the page.
3. Nothing else changes here. To change a toy's text, status, picture or Toybox link, edit toy-stack, not this repo.

## Copy rules

First person, plain words. No kids' names, ages or faces. Don't call a toy printed or tested unless its `toy.yml` says so, and don't say a toy is "on Toybox" until its `toybox_url` is filled in ("designed for the Toybox" and "my Toybox creator profile" are fine). Toybox doesn't pay me, so the page says "Not affiliated with Toybox, and they don't pay me". Anything only I know goes in a `<SarahTodo>`, which production hides.

## Decisions

Newest at the bottom. Entries are never rewritten, only superseded. See [the docs rules](README.md#rules).

### D-001: Read the toys live from toy-stack, don't copy them

- **Status:** Decided (Sarah, 2026-12-23, in the page's spec)
- **Decision:** The page fetches each toy's `toy.yml` and picture from the public `toy-stack` repo at runtime. This repo keeps only `TOY_IDS`.
- **Why:** `toy-stack` stays the only copy of names, descriptions, statuses and pictures, so they can't drift apart, and a change there reaches the site with no deploy here.
- **Alternatives:** Copying the toy data into this repo, or syncing it with a script. Either means two copies to keep in step.
- **Applies to:** `src/lib/toy-stack.ts`, [Where the data comes from](#where-the-data-comes-from).

### D-002: Throw at runtime, fall back at build time

- **Status:** Decided (Sarah, 2026-12-23, in the page's spec, tested on Next.js 15.5)
- **Decision:** On the live site any failure throws, so Next.js keeps the last good page. During `next build` failures are logged and the page ships without its grid.
- **Why:** At runtime a page with missing toys is worse than a slightly old one. At build time there's no old page, and throwing would block every deploy of the site whenever GitHub has a bad moment.
- **Applies to:** `getToys` in `src/lib/toy-stack.ts`, [Freshness and failures](#freshness-and-failures).

### D-003: One doc, no folder or plan

- **Status:** Decided (Sarah, 2026-12-23, in the page's spec)
- **Decision:** The feature is documented in this one file. Its decisions live in this section, not a separate `decisions.md`. The spec it was built from was a local draft and isn't committed as a plan.
- **Why:** It's a small, finished page. [The docs rules](README.md#how-a-features-docs-are-organized) allow a single `docs/<feature>.md`. Move it into a `docs/3d-printing/` folder if it ever needs a plan or a second topic doc.
- **Applies to:** this file.

### D-004: Time out GitHub requests and limit the Toybox link to Toybox

- **Status:** Decided (Claude, 2026-12-23, fixing the PR review of the first version)
- **Decision:** Each `toy.yml` request gives up after `TOY_STACK_FETCH_TIMEOUT_MS`. `toybox_url` has to be on `toybox.com` or `make.toys`, otherwise the file is invalid. A picture that fails to load shows a placeholder.
- **Why:** A stalled request could outlast Next.js's static generation limit (`staticPageGenerationTimeout`, 60 seconds by default in Next.js 15.5, not changed in `next.config.ts`) and fail the deploy before the build fallback in D-002 runs. The value of `TOY_STACK_FETCH_TIMEOUT_MS` is ShredStack judgment, kept well under that limit. The button says "See it on Toybox", so a link to another site would be mislabelled. Pictures load outside D-002's guarantee, so a missing one needs its own fallback.
- **Applies to:** `src/lib/toy-stack.ts`, `src/app/3d-printing/ToyImage.tsx`.

### D-005: Toybox is an unpaid partner, and the creator profile link is live

- **Status:** Decided (Sarah, 2026-12-24)
- **Decision:** Toybox is listed on `/partners` as a featured partner with no commission ([partners.md D-001](partners.md#d-001-partners-can-be-unpaid)). Its page links to this page and to my Toybox creator profile. `TOYBOX_PROFILE_URL` is now set, so the profile button always shows. Its label says "My Toybox creator profile", not "See them on Toybox", because no toy has a `toybox_url` yet.
- **Why:** The homepage only reached this page through small links (the parent card, the "Beyond the Code" tiles and the footer). A featured partner card puts it in the homepage's partner spotlight, and supporting Toybox is the point anyway.
- **Applies to:** `src/lib/toy-links.ts`, `src/app/3d-printing/page.tsx`, the `toybox` entry in `src/data/partners.ts`.
