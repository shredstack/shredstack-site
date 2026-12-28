# Games (`/games`)

ShredStack's page about the browser games our family makes, for search engines and visitors. The games themselves live on their own site, **Game Stack** ([games.shredstack.net](https://games.shredstack.net)), and every card on this page opens one there.

| Piece | Where |
|---|---|
| Page | [`src/app/games/page.tsx`](../src/app/games/page.tsx) |
| Cover picture, with its placeholder | [`src/app/games/GameCover.tsx`](../src/app/games/GameCover.tsx) |
| Data: fetching and checking the list | [`src/lib/game-stack.ts`](../src/lib/game-stack.ts) |
| Tests | [`tests/game-stack/parse.test.ts`](../tests/game-stack/parse.test.ts) |
| Allowed picture host | `images.remotePatterns` in [`next.config.ts`](../next.config.ts) |
| Links to it | Top menu, footer, the "I'm a parent / PTA" card on the homepage, `/links`, `llms.txt` and the sitemap |

It works like [the 3D-printing page](3d-printing.md), with one difference: this repo keeps no list of what to show. A new game appears here by itself.

## Where the data comes from

Game Stack publishes [`games.json`](https://games.shredstack.net/games.json). It's made from a small file in each game's folder in the private `game-stack` repo, and it's the only copy of each game's title, description, number of players and picture.

`parseGames` checks the list with a zod schema:

- `version` has to be `1`. Game Stack raises it if the shape ever changes in a way that would break this page.
- Every game needs `id`, `title`, `description`, `players`, `url` and `cover`. Fields added later are ignored.
- `url` and `cover` have to be `https` links on `games.shredstack.net`, so a mistake there can't send a visitor anywhere else.

One bad game makes the whole list invalid, which keeps the last good page (below). The cards appear in Game Stack's order. The first game's cover is also the page's share picture.

## Freshness and failures

- **A change on Game Stack shows up here within about an hour or two, with no deploy.** The list is reused for `GAME_STACK_REVALIDATE_SECONDS` (`src/lib/game-stack.ts`), and the page's `revalidate` is the same. After that, a visit starts a refresh in the background, and later visits see the change.
- **On the live site,** if Game Stack is down or its list is invalid, `getGames` throws and Next.js keeps serving the last good page. Visitors never wait for Game Stack.
- **During `next build`** there's no earlier page, so `getGames` logs the error and returns `null`. The page ships with a link to Game Stack where the cards would be, and the cards appear after a later refresh works. A ShredStack deploy never fails because of Game Stack.
- **The timeout protects builds.** `GAME_STACK_FETCH_TIMEOUT_MS` stops a stalled request before it can fail the deploy. Next.js 15.5 leaves timeouts out of background refreshes, so on the live site a stalled refresh ends when the server gives up on it. The old page stays up meanwhile.
- **Pictures load separately,** through `next/image`. If one fails, its card shows a plain placeholder and keeps its text and link.

## Copy rules

First person, plain words. **No kids' names, ages or faces.** Say "invented by kids in our family and neighborhood". The games credit their inventors by first name, but this site has my full name and town on it, so `games.json` leaves the credits out, and the cover pictures don't show them.

## Decisions

Newest at the bottom. Entries are never rewritten, only superseded. See [the docs rules](README.md#rules).

### D-001: List the games here, play them on Game Stack

- **Status:** Decided (Sarah, 2026-12-28)
- **Decision:** `/games` lists the games and links to them. The games, their code and their saved progress live on `games.shredstack.net`.
- **Why:** Visits to a subdomain don't count as visits to this site, so ShredStack needs its own page for people to find. The games stay apart because children play them, and this site has affiliate links, analytics and an admin login.
- **Applies to:** `src/app/games/page.tsx`.

### D-002: Read the games live, and never let Game Stack break this site

- **Status:** Decided (Sarah, 2026-12-28)
- **Decision:** The page reads `games.json`, checks it, and handles failures the way `/3d-printing` does ([3d-printing.md D-002](3d-printing.md#d-002-throw-at-runtime-fall-back-at-build-time)): keep the last good page on the live site, and ship without the cards during a build.
- **Why:** One copy of each game's details can't drift apart, a new game needs no change here, and the two sites can deploy without waiting for each other.
- **Applies to:** `getGames` in `src/lib/game-stack.ts`.
