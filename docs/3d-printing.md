# 3D printing (`/3d-printing`)

A page about the toys I design and print at home with my kids, for Toybox creators and parents who click through from there. It shows real toys, says who I am, and links to the files.

| Piece | Where |
|---|---|
| Page | [`src/app/3d-printing/page.tsx`](../src/app/3d-printing/page.tsx) |
| Data: which toys, fetching, parsing | [`src/lib/toy-stack.ts`](../src/lib/toy-stack.ts) |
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
| "See it on Toybox" link | `toybox_url`, when it's filled in. Must be an `https` link. Blank is fine |

Pictures are each toy's `finished.jpg` (1200 x 900), loaded through `next/image`. Only `raw.githubusercontent.com/sarahdorich/toy-stack/main/**` is allowed in `next.config.ts`. The share image is the repo's `docs/all-toys.jpg`. The pictures are renders for now, and the page says so. When real photos go into toy-stack, change that line in the page.

The Toybox profile button shows only when `TOYBOX_PROFILE_URL` in `src/lib/toy-stack.ts` isn't empty.

## Freshness and failures

- Fetches are cached for `TOY_STACK_REVALIDATE_SECONDS`, and the page has the same `revalidate`. A change in toy-stack shows up within about an hour, with no deploy here.
- **On the live site,** any failed fetch or invalid `toy.yml` throws. Next.js keeps serving the last good page instead of one with a hole in it, and tries again on a later visit.
- **During `next build`** (`NEXT_PHASE === "phase-production-build"`) there is no last good page, and throwing would stop the whole site from deploying. So `getToys` logs the error and returns `null`. The page ships without the grid, with one line in its place that links to GitHub, and fills itself in at the first visit after the revalidate window.
- A broken `toy.yml` in toy-stack therefore never shows on the site. It just keeps the old page live until it's fixed.

## Adding, removing or reordering toys

1. Make sure the toy's folder in toy-stack is on `main` with a `toy.yml` (with `name`, `description`, `alt`, `printed`, `paid`) and a `finished.jpg`.
2. Edit `TOY_IDS` in `src/lib/toy-stack.ts`. The order there is the order on the page.
3. Nothing else changes here. To change a toy's text, status, picture or Toybox link, edit toy-stack, not this repo.

## Copy rules

First person, plain words. No kids' names, ages or faces. Don't call a toy printed or tested unless its `toy.yml` says so, and don't say the toys are "on Toybox" until they are ("designed for the Toybox" is fine). Anything only I know goes in a `<SarahTodo>`, which production hides.
