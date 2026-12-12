# Data and privacy

What's stored, where, for how long, and with whose consent. Schema: `src/db/schema.ts`. Research and legal notes: [research.md](research.md) §7 (not legal advice).

**The consent card's wording, the account link card, the health card and the Consumer Health Data Privacy Policy page are drafts** for Sarah and a privacy lawyer to review before launch (D-055, D-112, D-167). They're marked as drafts in the code (`src/lib/fitness-profile/athlete/copy.ts`, `HEALTH_CONSENT_COPY` in `src/lib/fitness-profile/health/copy.ts`, `src/app/health-data-privacy/page.tsx`) and on the policy page itself. Saving health answers is also behind a server switch that is off unless set ([Health and habits](#health-and-habits)).

## Principles

- **Scoring never needs the server.** Every result is computed in the browser from what the athlete gave us. The scorer makes no network calls besides fetching static reference tables and the community table: plain requests for whole tables that carry nothing about the athlete (no parameters, no cookies, no referrer for the community one), and only for the tables their results need.
- **Nothing is saved without a yes** (D-055). Saving is a separate purpose from showing someone their result, so it waits for the consent card. "No" sends nothing at all.
- **The tool never asks for a name or email.** Exceptions:
  - The optional sign-in uses the site's existing CrossFit account (`crossfit_users`): on the test week it syncs results (D-080); on the other paths it lets the athlete link their saved profile ([Accounts](#accounts)).
  - The v1 email report sends results to an address and stores nothing.
- **Emails live only in `crossfit_users`:** never in a fitness table, a community table, a log line or an endpoint response other than the signed-in user's own session (D-117, D-121).
- **Never stored server-side:** names, emails (outside a v1 account), free text (score comments, workout excerpts, evidence notes, typed benchmark names, gym notes), workout ids, gym names, PushPress ids, pain or struggle signals, exact dates (months only, D-057), IP addresses, raw import files after a claim.
- **Nothing from anyone under 13** (D-056, COPPA).
- **No third-party scripts on tool pages.** `/tools/fitness-test/*` and `/tools/crossfit-movements/*` (D-128) render no analytics script at all (D-077); the tool's funnel uses first-party counters with no identifiers (D-007). Checked against a production build.

## Consent

**Built** (D-055 option B, applied to every path including the v1 test week). Code: `src/lib/fitness-profile/athlete/consent.ts` (the model), `src/components/tools/fitness-test/Consent.tsx` (the card and the saving line), copy in `athlete/copy.ts`.

- **The card** asks "Can we save your answers?" and says what's kept (answers and results, including how you train if you tell us, without name or email), why (fairer comparisons for everyone), what isn't kept (comments, exact dates, anything identifying), that it can be deleted any time, and links the policy. Two equal buttons, neither pre-selected.
- **Where it appears** (D-078): in the test week, above "The five tests" once the profile is saved (the profile form says the question comes next); on the import, manual-entry and questionnaire results, at the top. One answer covers the browser on every path.
- **Version:** `CONSENT_VERSION`. A new version shows the card again to everyone who said yes; a "no" stays a no. It was bumped for the questionnaire (D-095), because it saves three more "About you" fields and the policy page promises to ask again when what's kept changes.
- **The questionnaire** shows the same card on its results (D-091), with the same under-13 rule.
- **Under 13:** an exact age under 13 never sees the card and nothing is saved. The u18 age group without an exact age is asked "Are you 13 or older?" first; "No" saves nothing (D-083). The server refuses both cases too.
- **Earlier sharers are asked again** (D-070): neither v1's pre-ticked box (D-003) nor the import's old toggle (D-018) was this card. Their existing rows stay until they answer. A v1 sharer who answers "No" has their v1 rows deleted.
- **Signed-in v1 athletes** still sync test-week results to their own account whatever the card says (D-080, Proposed); the card governs anonymous saving.
- **"Saving: on · Delete my data"** (or "Saving: off · Turn on") sits in "Data & confidence" on the v2 results and in v1's "Save & privacy" (D-079). Delete removes everything saved for the browser's id and sets the answer to "No"; results stay on the device.

## In the browser (localStorage)

| Key | Holds | Written by |
|---|---|---|
| `ft.athlete.v1` | `athlete_id` (one random UUID per browser, D-056), "About you" (sex, age group, exact age if given, bodyweight, units, the 13-or-older answer, and from the questionnaire: persona, training days, training age), the consent answer (`save`, `version`, `decided_at`), `retired_ids`, and `was_linked` (this id has been linked to an account or restored from one, D-115) | every path |
| `ft.selfReport.v1` | the one answer store (D-091): lifts (lift, reps 1/3/5, load, unit, month, max effort), benchmarks (slug, Rx/Scaled, score, month), movement levels (step, RX frequency, month); each may carry `origin` (`manual` or `questionnaire`), which stays on the device. Since Phase 5 PR C, `tests`: the quick tests' results (test, value, month; one per test), **on the device only** (D-202): never sent, never saved to the server or the account, never evidence, and ignored when deciding whether the store has anything to save | manual entry, the questionnaire |
| `ft.questionnaire.v1` | the questionnaire's flow: item ids and their status (`answered`, `dont_know`, `never_tried`, `skipped`), gate picks, opened modules, visit order, gap-fill list, and the quick tests' readiness check as `clear` or `stop` only (never which item applied, D-202). No values, never sent | the questionnaire |
| `shredstack:fitness-test:v1` | v1 state: `anonId` (= `athlete_id`), units, profile (sex, age, bodyweight, division), `contribute` (follows the consent answer), results per event | test week |
| `ft.profileImport.v1` | the imported profile untouched, review overrides, the review's `athlete` answers, `imported_at`, `source` | import |
| `ft.health.v1` | Health and habits (D-165, D-166): whether the section is open, the answers (every one may be `"unknown"`; height lives here, not in About you), the health card's answer (`save`, `version`, `decided_at`, `model_opt_in`), `updated_at`. Never read by scoring, analytics or the community build | the results pages ([Health and habits](#health-and-habits)) |
| `shredstack_exclude_analytics` | set by `?analytics=off`: no funnel counts are sent | site analytics |

**Read by the movement pages** (`/tools/crossfit-movements/[slug]`, D-127): `ft.profileImport.v1`, `ft.selfReport.v1` and `ft.athlete.v1`'s "About you", read-only, to mark "You are here" on the ladder. They're read only when the import or answer store exists; nothing is written (no migration) and nothing is sent.

`sessionStorage` (this tab only): `ft.account.restored` holds the time of a restore and whether the account has a saved import, so the page can say so after it reloads. Nothing about the athlete.

**First load after 2c** (`migrateLocal` in `src/lib/fitness-profile/athlete/local.ts`, run by `athlete-client.ts`):
- The athlete id is v1's `anonId` if there is one, else the import's old `contribution_id`, else a new random UUID. v1's state is rewritten to carry it.
- If both ids existed, the `contribution_id` goes into `retired_ids`; its server copy (the athlete migration `0024` made under that id) is deleted after the next save, or by Delete (D-069). This still works after the old tables were dropped (D-087).
- The import store's `contribution_id` and `contribute` are removed. "About you" comes from the import's athlete block, else v1's profile.
- Consent starts unanswered (D-070).

**Deleting on the device:**
- **Delete imported profile** clears `ft.profileImport.v1`; with saving on, its server copy is removed too (D-074).
- **Clear all entries** (manual entry) empties `ft.selfReport.v1`; with saving on, its server copy is removed too.
- **Start over** (the questionnaire) clears the questionnaire's own entries, the quick tests' results and its flow state; manual entries and "About you" stay. With saving on, the `manual` source is re-saved without them.
- v1's **Clear my data** clears v1's state and its server rows, but keeps the athlete id, so anything saved can still be deleted.
- **Clear my health answers on this device** empties `ft.health.v1`, with the switch on or off; if a health copy was saved, it's deleted too.

## On the server

| Table | Holds | Lifetime |
|---|---|---|
| `fitness_athletes` | `athlete_id`, sex, age group, exact age, exact bodyweight in lb (D-067), units, questionnaire context (persona, training days, training age; collected by the questionnaire, D-095), `consent_version`, `consented_at`, the account link (`user_id`, `link_consent_version`, `linked_at`; [Accounts](#accounts)), `created_at`, `updated_at`, `last_active_at` | until deleted by the athlete, or after 36 months with no activity ([Retention](#retention)) |
| `fitness_athlete_sources` | one row per athlete per path (`import`, `manual`, which also carries questionnaire answers: one store, one source, D-091; `test_week` and `questionnaire` reserved): generator label (D-073), contract schema version, model and library versions, window as months | with its athlete |
| `fitness_athlete_evidence` | the athlete's inputs: kind, key (slug or Open id), step, value, unit, reps, division, **month**, confidence, provenance (`logged`, `self_report`, `tested_now`), quality, `flags` (a closed set of booleans, never text) | with its source |
| `fitness_athlete_health` | one row per athlete, only after the health card's yes: `athlete_id` (the key, and a foreign key to `fitness_athletes` that cascades), `health_consent_version`, `consented_at`, `model_opt_in`, `answers` (JSON: numbers and fixed choices only, never free text), `answers_version`, `created_at`, `updated_at` (migration `0028`) | with its athlete, or until the health card is withdrawn or the answers are cleared |
| `fitness_test_events` | test-week events (`crossfit-hfay-2026`) | permanent |
| `fitness_test_submissions` | one per athlete per event: `user_id` or `anon_id` (= `athlete_id`), sex, age, age group, bodyweight, `contribute`, `source` (`user` / `seed:<label>`) | until deleted by the athlete; anonymous rows go with their athlete, or after 36 months without an update when there's no athlete row ([Retention](#retention)) |
| `fitness_test_results` | per test: variant key, validated input (loads in lb), score, components, `flagged` | same as its submission |
| `fitness_test_daily_counts` | funnel counts per day and event name: no identifiers | permanent |
| `fitness_profile_imports` | a claim-link import: AES-256-GCM ciphertext under a key derived from the token, `sha256(token)`, `sha256(sender)`, size, library version | deleted on claim, or after 30 minutes (swept on every import and claim, plus a daily cron) |
| `fitness_profile_import_sends` | `sha256(signature)`, `sha256(sender)`, time: replay detection and rate limits | 24 hours |
| `fitness_community_snapshots` | each nightly community table: version, build date, counts (athletes counted, rows), sha256, and the published table (aggregates only, or NULL when nothing is publishable) | the newest `COMMUNITY_KEEP_SNAPSHOTS`; older ones are deleted by the next build |

**What an import saves** (D-081, `evidenceFromImport` in `athlete/evidence.ts`): what counted after the review: lift sets (with their source as `quality` and `made` / `max_effort` flags), benchmark results matched to a library slug, every usable movement exposure (its step or load, division and confidence), and Open scores with a known rep total. Anything left out on the review screen, pain-flagged results, unmatched names and notes are not saved.

**What manual entry and the questionnaire save:** every lift, benchmark and level in `ft.selfReport.v1`, provenance `self_report`, as the `manual` source. The quick tests' results are never saved (D-202), and restoring a profile from an account leaves them empty on that device. "I don't know", "Never tried" and "Skip" write nothing, so nothing about them is saved. The flow state is never sent.

**The test week** keeps its own tables and percentile engine. Its rows use the athlete id as `anon_id`, so they join. Mirroring test-week results into the evidence table can come later if analytics need one table.

### Endpoints

Thin routes (`src/app/api/fitness-profile/athlete/`) over pure handlers (`src/lib/fitness-profile/athlete/handlers.ts`), with the Postgres side in `athlete-store.ts`:

| Request | Does |
|---|---|
| `POST /api/fitness-profile/athlete` `{ athlete_id, about, consent, existing_only? }` | upserts "About you"; refused unless consent is a current "yes" and the athlete is 13 or older. With `existing_only` (sent by a browser whose profile was linked or restored) it only updates: a deleted profile answers `profile_deleted` and isn't re-created (D-115) |
| `POST /api/fitness-profile/athlete/source` `{ athlete_id, kind, versions, window, evidence[] }` | replaces that path's evidence; refused until the athlete row exists. No evidence removes the source (D-074) |
| `DELETE /api/fitness-profile/athlete` `{ athlete_id }` | deletes the athlete, its sources and evidence, and the v1 rows with that `anon_id` (and with them any account link, D-115) |

- Ids travel in the body, never the URL. Responses never echo what was sent.
- Strict schemas, known slugs and steps from the library, plausibility bounds (`PLAUSIBLE` in `src/lib/fitness-profile/athlete/plausible.ts`, `HARD_LIMITS` in `src/lib/fitness-test/config.ts`), at most `MAX_EVIDENCE` rows.
- An in-memory speed bump per serverless instance (`src/lib/fitness-profile/athlete-route.ts`). The IP is only the in-memory key: it's never stored or logged.
- Anyone holding the random id can write and delete, like v1.
- The old opt-in import sharing (`fitness_profile_contributions` and `…_contribution_points`, and `/api/fitness-profile/contributions`) is gone: migration `0024` copied every row into the athlete tables (D-071), and `0025` dropped the old tables along with the route (D-087). A browser that still holds an old id reaches its copy through `retired_ids` and the `DELETE` above.

**The import link's security** is summarized here; the details are in the [contract](import-endpoint-contract.md).
- Server-to-server only (HMAC-signed, D-020), with a sender pseudonym and rate limits (D-017).
- Encrypted at rest with a key only the link holds (D-021).
- Single use; opening the link doesn't use it up (D-022).
- `noindex` and `Referrer-Policy: no-referrer`; the token stays out of analytics.

## Community percentiles

**Built** (D-100 to D-109). How the table is built: [reference-data.md](reference-data.md#the-community-source-shredstack-community).

- **What feeds it:** only athletes with a current "yes" (the current consent card), a sex, and no age under 13; only their logged results from an import, never self-reports. The card already names this purpose ("to build fairer comparisons for everyone, from real athletes") and the draft policy already says percentiles are published only for groups of at least `EARLY_MIN_N`, so `CONSENT_VERSION` didn't change (D-107). Earlier sharers who haven't answered the card, signed-in v1 rows and seed rows don't feed it (D-100).
- **What's published:** group quantiles only. Never athlete ids, names, free text, workout ids, gym details or exact dates (the build date is the only date). No cell from fewer than `EARLY_MIN_N` people, and no stored value with fewer than `TAIL_K` people beyond it. A leak test checks it (`tests/community/aggregate.test.ts`).
- **Deletion:** a deleted or expired athlete is left out of the next night's build (retention runs first). Older snapshots kept for rollback hold aggregates only and are never served (D-104, D-107).
- **Serving:** `GET /api/fitness-profile/community` returns the whole newest table, publicly cached. It reads nothing from the request but `If-None-Match`, and stores or logs nothing about it. It's the only network call community percentiles add.
- **Logs:** the cron logs counts only ("built 2026.12.3 (… athletes counted, … rows, …)"); failures log only that they failed.
- **Known limits (D-109):** anyone holding an id can save plausible values, and daily tables could in principle be compared; mitigations are above, and outlier screening is on the plan's Later list.

## Retention

**Built** (Phase 2d). Code: `src/lib/fitness-profile/athlete/retention.ts` (pure cutoff and selectors, `runRetention`), the Postgres store `postgresRetentionStore` in `athlete-store.ts`. Tests: `tests/fitness-profile/athlete-retention.test.ts` (in-memory store, fake clock).

- Saved data stays until the athlete deletes it, or until the id has had no activity for `RETENTION_MONTHS` (D-068, ShredStack judgment).
- **Athletes:** deleted when `last_active_at` is more than that many calendar months before the run (exactly 36 months is kept). `last_active_at` is updated on every save: "About you", any source, and the test week's once-a-visit re-save (D-078), and on linking, unlinking and restoring (D-116). A linked athlete expires the same way, and its link goes with it.
- **Each deletion is the athlete's own Delete** (`deleteAthlete`): the athlete, its sources and evidence, its health row (the foreign key cascades), and the v1 submissions and results with that `anon_id`.
- **Saving health answers** counts as activity: it updates `last_active_at`.
- **v1 rows with no athlete row** (a v1 sharer who hasn't answered the consent card, D-070) expire on their own: when the newest `updated_at` among that `anon_id`'s submissions passes the same cutoff (D-089). Rows tied to a signed-in account (`user_id`) and seed rows aren't touched by retention.
- **When:** once a day, as part of the existing cron `src/app/api/cron/fitness-profile-sweep` (D-088), at most `RETENTION_MAX_DELETES_PER_RUN` ids per run, oldest first; anything over the cap waits for the next run.
- **Logs** say how many were deleted, never which ids.

## Policy page

`/health-data-privacy` (**draft**, linked from the site footer next to the affiliate disclosure, from the consent card and from the saving line): categories, purposes (including the nightly community percentiles: logged imports only, group percentiles only), linking to a ShredStack account (optional, its own yes, the email stays in the account), processors (Vercel, Neon), rights (including Unlink), retention (a deleted id is out of the next night's percentiles; a linked profile follows the same rule), the under-13 rule, and a separate draft section for health and habit answers (on the device by default, their own yes, the third opt-in, never in percentiles, analytics or ads; since PR B-2 it also says the answers never change CrossFitter results, and that with no run time the browser shows a rough cardio estimate from them that isn't saved or sent). Written from research.md §7. It isn't in force until Sarah and a lawyer have reviewed it.

## Accounts

**Built** (D-110 to D-122; [plan](plans/accounts.md)). An athlete can link their saved, anonymous profile to a ShredStack email account through the site's existing magic-link sign-in, after a separate yes, and get it back on any device. Code: `src/lib/fitness-profile/account/` (pure logic and handlers), `account-store.ts`, `account-route.ts`; browser `src/components/tools/fitness-test/Account.tsx`, `account-client.ts`.

- **Sign-in** is the existing magic link (`/api/smart-cfd/auth/*`, the `smart-cfd-session` cookie: httpOnly, SameSite=Lax, 30 days). No password and no new auth service. A sign-in from the account box returns to the same page (`isSafeRedirect` in `src/lib/safe-redirect.ts` allows `/tools/fitness-test/{import,manual,questions}`, never an import's token link).
- **The link card** (a draft, `LINK_COPY`) is a separate consent with its own version, `LINK_CONSENT_VERSION`, beside `CONSENT_VERSION`, which didn't change (D-112). It shows only to a signed-in athlete whose saving is on. It says the saved answers are linked to the signed-in email so they can be restored elsewhere, that later saves from this browser are linked too, that the email never reaches answers, results or the community percentiles, and how to unlink, delete or sign out. Two equal buttons, neither pre-selected. A yes stores `link_consent_version` and `linked_at` on the athlete row.
- **One athlete per account, one account per athlete** (a unique index on `user_id`). Nothing merges: when the account already has a different profile than the one this browser holds, the athlete chooses between using the account's profile here (this browser's own saved copy is deleted through the usual Delete, and its local tool data is replaced) and keeping this browser's (nothing changes) (D-110).
- **Proof of ownership:** linking and unlinking need the session and this browser's athlete id (the `x-ft-anon` header, never a cookie or the URL); restoring needs the session and returns only the account's own linked athlete. Anonymous saves and deletes still need only the id (D-111).
- **Before a yes to saving,** the account box's status check carries no athlete id; it carries only the session cookie, if there is one.
- **A new device** (D-119) gets back: the athlete id, "About you", the consent version agreed to, the manual and questionnaire entries, whether an import is saved, and the saved health answers and opt-in, only when they were saved under the current `HEALTH_CONSENT_VERSION` (D-185). An import's file is never stored, so its results need importing again. Test-week rows stay with v1's own signed-in sync (D-118).
- **Sign-out** ends the session only. Local data, the athlete id and the link stay (D-113).
- **Unlink** clears the link; the answers stay saved anonymously (D-114), health answers included.
- **Delete my data** deletes the athlete and its link. The `crossfit_users` row (the site's sign-in account, shared with other tools) stays; deleting the account itself isn't built (D-115). A browser that got the profile by linking or restoring sends `existing_only` with its saves, so another device never re-creates a deleted profile; it asks the consent question again instead.
- **Retention** is unchanged: 36 months from `last_active_at`. Linking, unlinking and restoring count as activity; signing in alone doesn't (D-116).
- **Community percentiles** don't change: linking doesn't change who counts, and neither `user_id` nor an email reaches a community input row or table (D-117; leak tests in `tests/fitness-profile/account-handlers.test.ts`).

| Request | Needs | Returns |
|---|---|---|
| `GET /api/fitness-profile/account` | the session (optional); `x-ft-anon` only after a yes | `{ signed_in: false }`, or `{ signed_in, link: none \| this \| other, link_current }` |
| `POST /api/fitness-profile/account/link` `{ link_consent: { version } }` | same origin, session, `x-ft-anon` of a saved athlete with a current yes | `{ linked: true }` |
| `DELETE /api/fitness-profile/account/link` | same origin, session, `x-ft-anon` of the linked athlete | `{ unlinked: true }` |
| `POST /api/fitness-profile/account/restore` `{ link_consent? }` | same origin, session | `{ athlete: null }` or the D-119 fields |

Every account endpoint is `no-store` and rate-limited per instance (`ACCOUNT_RATE_LIMIT`, `ACCOUNT_STATUS_RATE_LIMIT` in `account/route-core.ts`). Same origin means `Sec-Fetch-Site: same-origin`, or else an `Origin` that names the host. Responses never carry an email or `user_id`, and logs are fixed strings.

**Known limits:** a signed-out second device holding a restored profile learns about a deletion only when it next saves; its v1 test-week sharing is switched off then too. The dev fallback of the existing login route prints the magic link and the address to the dev server's console when `RESEND_API_KEY` is empty (development only; unchanged).

## Health and habits

**Built, saving switched off** (Phase 5 PR B; D-164 to D-167, D-180 to D-189). Code: `src/lib/fitness-profile/health/` (answers, comparisons, summary, consent, handlers, copy), `health-store.ts`, `health-route.ts`, the route `src/app/api/fitness-profile/health/`; browser `src/components/tools/fitness-test/health/`. How answers are compared: [scoring-model.md](scoring-model.md#health-and-habits).

- **On the device by default.** The section works with the answers in `ft.health.v1` and sends nothing. Comparisons run in the browser; the only request is the static resting-heart-rate table, fetched only when a resting heart rate is entered.
- **Not shown under 18** (`MIN_AGE_FOR_HEALTH`, D-182), and the server refuses a save for an athlete under 18.
- **The server switch** (D-188): saving needs `HEALTH_SAVING_ENV` set to `HEALTH_SAVING_ON` on the server (`src/lib/fitness-profile/health/config.ts`). Unset, there's no health card and `POST` answers `not_available`. The route reads it on every request; the results pages read it when they're built, so changing it takes effect on the next deploy. `DELETE` always works, so a copy saved while it was on can still be removed.
- **The health card** (`HEALTH_CONSENT_COPY`, a draft, version `HEALTH_CONSENT_VERSION`): separate from the main card, which didn't change. It shows only with the switch on, a current main yes (D-184) and at least one answer. It says what's kept (the section's answers, numbers and choices only, with the browser's profile id), why (they come back on other devices after sign-in), that they're "not linked to your name or email", never in community percentiles, analytics or ads, never sold, and how to delete them. Two equal buttons, neither pre-selected. "No" sends nothing, and later changes send nothing.
- **The model opt-in:** after a yes, a third, separate tick box, never pre-ticked, records whether the answers may be used, not linked to name or email, to improve how fitness is estimated. Nothing reads it yet (D-167). Saying no to the card clears it.
- **What's saved:** after a yes, each change is saved (debounced) as one row in `fitness_athlete_health`. Loading the page sends nothing.
- **Withdrawing** (the card's Withdraw) deletes the server copy and keeps the answers on the device. **Clear my health answers** deletes both. **Delete my data** deletes the athlete row, and the health row with it (cascade); the health card then asks again. Retention does the same after 36 months without activity.
- **The cardio estimate from answers** (PR B-2, D-197): with no run time, the browser turns the exercise and body answers (with age and sex from About you) into a rough VO2max estimate on the "Among everyone your age" card ([scoring-model.md](scoring-model.md#among-everyone-your-age-from-your-answers)). It's **computed on the device and never saved or sent**: not in `ft.health.v1`, the health save, the athlete save, the community build or analytics. The only requests it adds are the static Mandsager and resting-heart-rate tables, whole and carrying nothing about the athlete. No new answer, so no migration, and `HEALTH_CONSENT_VERSION` and `CONSENT_VERSION` didn't change. Leak tests: `tests/fitness-profile/health-hunt.test.ts`.
- **Save as PDF** (D-214): the PDF is made by the browser on the device and nothing is sent. Health answers go in it only when the athlete ticks **Include health and habits**, which isn't stored and starts unticked on every visit ([product.md](product.md#save-as-pdf)).
- **Never:** in the community build, the population tables, analytics or the funnel counters, or the account status and link responses. Health answers never change a CrossFitter score (D-164, as narrowed by D-195). Leak tests: `tests/fitness-profile/health-saving.test.ts`.

| Request | Needs | Returns |
|---|---|---|
| `POST /api/fitness-profile/health` `{ health_consent: { save, version }, model_opt_in, answers }` | the switch on, same origin, `x-ft-anon` of a saved athlete with a current main yes, aged 18 or over; a current health yes | `{ saved: true }` |
| `DELETE /api/fitness-profile/health` | same origin, `x-ft-anon` | `{ deleted }` |

Both are `no-store`, rate-limited per instance (`HEALTH_RATE_LIMIT`) and capped at `MAX_HEALTH_BODY` (`src/lib/fitness-profile/health/route-core.ts`). Strict schemas and `BOUNDS`; the id travels only in the header. Error responses name the field paths, never the values. Logs are fixed strings.

## Rules for changing anything here

- **Any new stored field** updates this doc, the methodology page's privacy section and the privacy policy page in the same pull request. A change to what someone agrees to bumps `CONSENT_VERSION`, or `LINK_CONSENT_VERSION` for the link card, or `HEALTH_CONSENT_VERSION` for the health card.
- **Never add** a third-party script, pixel or embed to a tool page.
- **Community percentiles** built from stored data follow `MIN_N` / `EARLY_MIN_N` and never publish a cell from fewer people; anything that would change who or what feeds them updates [Community percentiles](#community-percentiles), the methodology's `#community-profile` and the policy page. Health answers never feed them.
