# Plan: accounts (roadmap item 3)

**Status:** Done (2026-12-11). Every open question is a Proposed decision, D-110 to D-122 in [decisions.md](../decisions.md), built the conservative way. What's true now lives in [data-and-privacy.md](../data-and-privacy.md#accounts) and [product.md](../product.md#results-page-v2-profile); this plan is the record of how it was built. The link card, the consent card and the policy page are **drafts** for Sarah and a privacy lawyer. Migration `0027` is applied to the dev branch only.

## Goal

From [roadmap.md](../roadmap.md#next), item 3: link an anonymous athlete id to a ShredStack email account through the site's existing magic-link sign-in, with fresh consent. A signed-in athlete can then get their saved profile back on any device, and the questionnaire's "save to my account" works ([questionnaire.md](questionnaire.md), §7.4 and its Later list).

What doesn't change:
- anonymous saving (the consent card, `CONSENT_VERSION`, the id as the only proof for anonymous saves and deletes);
- community percentiles (who and what counts);
- v1's signed-in sync (D-080);
- scoring (`MODEL_VERSION`, the goldens).

## Settled before building (each is a Proposed decision)

| # | Question | Built (conservative) | Alternative |
|---|---|---|---|
| D-110 | Linking | One athlete per account and one account per athlete (a unique index on `fitness_athletes.user_id`). Nothing merges automatically. If the account is already linked to a different athlete than the one this browser holds, the athlete chooses: **use the account's profile here** (this browser's own saved copy is deleted through the usual Delete, and its local tool data is replaced by the account's), or **keep this browser's profile** (nothing changes). An athlete linked to another account can't be linked to this one | Merge the two athletes' evidence, or allow several athletes per account |
| D-111 | Proof of ownership | Linking and unlinking need both a valid session and the athlete id the browser holds (the `x-ft-anon` header, v1's `ANON_HEADER`). Restoring needs the session and returns only the athlete linked to that account. Anonymous saves and deletes keep using the id alone, as today | Session alone for unlinking |
| D-112 | Fresh consent | A separate link card, versioned by its own `LINK_CONSENT_VERSION` beside `CONSENT_VERSION` (unchanged). It shows only to a signed-in athlete who already said yes to saving. Acceptance is stored on the athlete row: `link_consent_version` and `linked_at` (new nullable columns). The main card doesn't need a new version: it governs anonymous saving, and the draft policy already said an email is kept only "if you choose to create an account later, which asks again" | Bump `CONSENT_VERSION` and fold linking into the main card |
| D-113 | Sign-out | Sign-out ends the session only. Local data stays on the device, the athlete id stays, and the link stays: later saves from this browser still reach the linked athlete. Deleting is the only way to remove data | Unlink on sign-out |
| D-114 | Unlink | Clears `user_id`, `link_consent_version` and `linked_at`. The athlete stays saved anonymously, as before linking, on every device that holds its id | Unlink deletes the athlete |
| D-115 | Delete while linked | "Delete my data" deletes the athlete, which removes the link with it. The `crossfit_users` row stays: it's the site's account, also used by v1's sync and other tools. Deleting the account itself isn't in this phase. A browser that got the profile through linking or restoring marks it (`was_linked`, local only) and asks the server never to re-create a deleted athlete from it (`existing_only`); on that answer it asks the consent question again | Delete the account too; or let another device re-create the profile on its next save |
| D-116 | Retention | Linked athletes get the same 36 months from `last_active_at` (D-068). Linking, unlinking and restoring count as activity; signing in alone doesn't. `crossfit_users` isn't touched by retention | Keep linked athletes while the account exists |
| D-117 | Community | Linking doesn't change who counts (D-100). Neither `user_id` nor an email reaches a community input row, the build or a table; the leak tests check both | none |
| D-118 | v1 test-week rows | Unchanged (D-080) and not joined to the athlete link. A restore doesn't return them (v1's own signed-in sync does that on the test-week page) | Join account rows into the athlete |
| D-119 | A new device | `POST /api/fitness-profile/account/restore` (session only) returns exactly: the athlete id, "About you" (sex, age group, exact age, bodyweight in the athlete's units, units, the 13-or-older answer where the server implies it, persona, training days, training age), the consent version the athlete agreed to, the manual and questionnaire entries (lifts, benchmarks, movement levels, as `ft.selfReport.v1` entries), and whether an import is saved (a yes/no only: an import's file is never stored, so it can't be rebuilt; the page says to import again) | Return the import's evidence too |
| D-120 | "Save to my account" | On every v2 results page (import, manual entry, the questionnaire) and the manual-entry page, an account box under the saving line: signed out, "Save to my account" emails a sign-in link that returns to the same page; signed in, the link card; linked, "Saved to your account · Unlink". `isSafeRedirect` allows those three pages | Only on the questionnaire |
| D-121 | Endpoints | `GET /api/fitness-profile/account` (link status), `POST` and `DELETE /api/fitness-profile/account/link`, `POST /api/fitness-profile/account/restore`. Same-origin only, session required (status answers signed-out plainly), rate-limited per instance, no email or `user_id` in any response, logs with fixed strings only | One endpoint with actions |
| D-122 | Migration | Additive: two nullable columns and a unique index on `fitness_athletes`. Applied to the dev branch only | Store links in a new table |

## Design

### Link card (draft)

`LINK_COPY` in `src/lib/fitness-profile/athlete/copy.ts`, versioned by `LINK_CONSENT_VERSION` in `consent.ts`.

- **Heading:** "Save your profile to your ShredStack account?"
- **What changes:** your saved answers and results are linked to the email you signed in with, so you can get them back on another device. Answers you save from this browser later are linked too.
- **What doesn't:** your email stays in your account. It's never added to your answers or results, and never to the community percentiles. Linking doesn't change what counts in them.
- **Undo:** unlink any time (your answers stay saved, without your email), or "Delete my data" (deletes them and the link). Signing out keeps everything on this device.
- Two equal buttons: "Yes, link to my account" and "Not now".

### Database

    fitness_athletes
      + link_consent_version varchar(64) NULL   -- LINK_CONSENT_VERSION accepted
      + linked_at timestamptz NULL
      + unique index fitness_athletes_user_idx (user_id)   -- NULLs don't collide

`user_id` (FK to `crossfit_users`, `on delete set null`) already exists.

### Endpoints

| Request | Needs | Returns |
|---|---|---|
| `GET /api/fitness-profile/account` | session (optional); `x-ft-anon` (optional) | `{ signed_in: false }`, or `{ signed_in: true, link: "none" \| "this" \| "other", link_current }` |
| `POST /api/fitness-profile/account/link` `{ link_consent: { version } }` | same origin, session, `x-ft-anon` | `{ linked: true }` |
| `DELETE /api/fitness-profile/account/link` | same origin, session, `x-ft-anon` of the linked athlete | `{ unlinked: true }` |
| `POST /api/fitness-profile/account/restore` | same origin, session | `{ athlete: null }` or the fields in D-119 |

### Code

| Part | Where |
|---|---|
| Link consent | `LINK_CONSENT_VERSION` in `athlete/consent.ts`, `LINK_COPY` in `athlete/copy.ts` |
| Pure linking logic, restore shapes, view states | `src/lib/fitness-profile/account/` |
| Postgres store | `src/lib/fitness-profile/account-store.ts` |
| Route plumbing (same origin, rate limit, session) | `src/lib/fitness-profile/account-route.ts` |
| Routes | `src/app/api/fitness-profile/account/{,link,restore}/route.ts` |
| Redirect allowlist | `src/lib/safe-redirect.ts` (re-exported by `smart-cfd-auth.ts`) |
| Browser | `src/components/tools/fitness-test/account-client.ts`, `Account.tsx` |

## Steps

- **A.** Pure linking logic and link consent, with tests.
- **B.** Schema, migration and store. Migration generated, reviewed, applied to the dev branch only.
- **C.** Endpoints, rate-limited and same-origin, with handler tests (in-memory store, fake clock), and the email leak test.
- **D.** UI: the account box, the link card, restore and the conflict choice, unlink, delete while linked, and the questionnaire's save.
- **E.** Copy: the policy page (draft), data-and-privacy.md, the methodology's privacy section.

## Tests

- Unit tests per stage, synthetic fixtures only, `@example.com` addresses, no database.
- The Half 1, population and community goldens stay byte-identical; `MODEL_VERSION` doesn't change.
- Leak tests: no `user_id` or email in community input or tables; no email in any new endpoint response or log line.
- Browser checks (dev server on the dev branch, 1280 and 375 px): the scenarios listed in the task, cleaned up through the app's own Delete and Unlink.

## Later (with the reason)

- **Deleting the sign-in account itself** (`crossfit_users`): it's shared with v1's sync and other tools, so it needs its own design (D-115). Until then, the contact page.
- **An import's results on a restored device without re-importing:** would need scoring from stored evidence, a second scoring path (D-119).
- **Linking from the test-week page:** v1 keeps its own signed-in sync (D-080, D-118).
- **Telling a signed-out second device about a deletion sooner:** today it learns on its next save (D-115).

## How it went

- **Stages A to E built as planned,** each with tests: 28 new tests (`tests/fitness-profile/account-link.test.ts`, `account-handlers.test.ts`), 332 in all. The Half 1, population and community goldens are byte-identical, and `MODEL_VERSION` didn't change. `CONSENT_VERSION` didn't change either.
- **Migration** `0027_add-fitness-athlete-links` (generated): two nullable columns and a unique index, nothing else. Applied to the dev branch only, after confirming `.env.local` targets it (a hash of the Neon timeline id taken through `.env.local` matched the dev branch's).
- **Found while building:**
  - The account box's status check first sent the athlete id before any yes to saving. It now sends the id only after a yes, so a signed-out athlete who hasn't answered still sends nothing about themselves.
  - Restoring onto a second device made the same id live on two browsers, so "Delete my data" on one could be undone by the next save on the other. Hence `was_linked` and `existing_only` (D-115).
  - `isSafeRedirect` moved to `src/lib/safe-redirect.ts` (re-exported by `smart-cfd-auth.ts`) so it can be tested without the database. It gained the three v2 pages and refuses control characters.
  - React's development double-run of effects ate a one-time "restored" note read from `sessionStorage`; the note now shows for 30 seconds after a restore instead of being removed on read.
- **Browser checks** (headless Chrome over the DevTools protocol, no npm packages; 1280 and 375 px; `next dev` on the dev branch with `RESEND_API_KEY` empty so no email was sent; one synthetic `@example.com` address; magic links taken from the dev server's console): 41 checks passed.
  - Before a yes, nothing reached the athlete endpoints and the status check carried no id.
  - Saving, then signing in from the account box, returned to the same page with the link card, and the database showed nothing linked before "Yes".
  - A fresh second profile restored the id, About you and the answers.
  - The conflict case kept or switched as chosen; switching deleted the browser's own copy first.
  - Unlink kept the data.
  - The questionnaire saved to the account and then deleted it, link included.
  - After sign-out, local data stayed.
  - A profile deleted on one browser wasn't re-created by the other: the other got `profile_deleted` and asked again.
  - Signed out with "No", nothing was sent.
  - No request left localhost. The email went only in the sign-in requests, `x-ft-anon` only to the account status, link and unlink endpoints, and no id appeared in a URL.
- **Clean-up** went through the app's own Delete: dev ended with 0 athletes and 0 links. One synthetic `crossfit_users` row is left, because no app path deletes a sign-in account.
- **Not run:** the production-build check. Loading a production build needs `next start`, which reads `.env.production.local` (a different database). Third-party requests were checked against `next dev` instead, and the analytics exclusion on tool pages (D-077) is unchanged.
