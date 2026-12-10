# Data and privacy

What's stored, where, for how long, and with whose consent. Schema: `src/db/schema.ts`. Research and legal notes: [research.md](research.md) §7 (not legal advice).

## Principles

- **Scoring never needs the server.** Every result is computed in the browser from what the athlete gave us. The scorer makes no network calls besides fetching static reference tables: plain requests for versioned public files that carry nothing about the athlete, and only for the tables their results need.
- **The tool never asks for a name or email.** Exceptions:
  - v1's optional sign-in uses the site's existing CrossFit account (`crossfit_users`).
  - The v1 email report sends results to an address and stores nothing.
- **Never stored server-side:** free text (score comments, workout excerpts, evidence), workout ids, gym names, PushPress ids, IP addresses with entries, raw import files after a claim.
- **No third-party scripts on tool pages.** Analytics are first-party counters with no identifiers (D-007).

## In the browser (localStorage)

| Key | Holds | Written by |
|---|---|---|
| `shredstack:fitness-test:v1` | v1 state: `anonId` (random UUID), units, profile (sex, age, bodyweight, division), `contribute`, results per event | test week |
| `ft.profileImport.v1` | the imported profile untouched, review overrides, `athlete` (sex, age group, bodyweight, units), `contribution_id` (random UUID), `imported_at`, `source` | import |
| `shredstack_exclude_analytics` | set by `?analytics=off`: no funnel counts are sent | site analytics |
| `ft.athlete.v1`, `ft.selfReport.v1` | Proposed (2c): one athlete id and "About you" for every path; self-reported entries | 2c |

**Deleting:**
- **Delete imported profile** clears `ft.profileImport.v1` and deletes any shared contribution.
- Unticking v1's contribute box deletes that browser's shared test-week rows.

## On the server (built)

| Table | Holds | Lifetime |
|---|---|---|
| `fitness_test_events` | test-week events (`crossfit-hfay-2026`) | permanent |
| `fitness_test_submissions` | one per athlete per event: `user_id` or `anon_id`, sex, age, age group, bodyweight, `contribute`, `source` (`user` / `seed:<label>`) | until deleted by the athlete (anonymous: by unticking contribute) |
| `fitness_test_results` | per test: variant key, validated input (loads in lb), score, components, `flagged` | same as its submission |
| `fitness_test_daily_counts` | funnel counts per day and event name: no identifiers | permanent |
| `fitness_profile_imports` | a claim-link import: AES-256-GCM ciphertext under a key derived from the token, `sha256(token)`, `sha256(sender)`, size, library version | deleted on claim, or after 30 minutes (swept on every import and claim, plus a daily cron) |
| `fitness_profile_import_sends` | `sha256(signature)`, `sha256(sender)`, time: replay detection and rate limits | 24 hours |
| `fitness_profile_contributions` | opt-in import sharing: `contribution_id`, sex, age group, bodyweight band, model and library versions | until the athlete deletes it |
| `fitness_profile_contribution_points` | derived points: kind (`movement_level`, `load_lens_b`, `lift_e1rm`, `benchmark`, `open_score`), key, step, value, division, **month**, confidence, evidence count | cascades with its contribution |

**The import link's security** is summarized here; the details are in the [contract](import-endpoint-contract.md).
- Server-to-server only (HMAC-signed, D-020), with a sender pseudonym and rate limits (D-017).
- Encrypted at rest with a key only the link holds (D-021).
- Single use; opening the link doesn't use it up (D-022).
- `noindex` and `Referrer-Policy: no-referrer`; the token stays out of analytics.

## Consent today

The two paths currently disagree:

| Path | Default | Since |
|---|---|---|
| Test week (v1) | **On** (pre-checked, opt-out) | D-003, after the cold start |
| Import (v2) | the file's `consent.contribute_to_community`, **off** unless turned on | D-018 |

Sharing an import requires an age group. Shared imports store derived points only. Manual entries aren't built yet.

## Proposed: one anonymous athlete, saved from every path (Phase 2c)

Status: **Proposed** (D-055, D-056, D-057). The full plan, with tables, endpoints and migration, is in [plans/phase-2c-athlete-data.md](plans/phase-2c-athlete-data.md).

**Goal (Sarah, 2026-12-10).** Save everything an athlete enters except personal identifiers, keyed to one random anonymous id per browser, for analytics and to build ShredStack's own population data. It covers every path (test week, import, manual entry, questionnaire), with no separate tables per path. Accounts (email, name) come later, and only when someone chooses to create one.

**Proposed design:**

- **One id per browser:** v1's existing `anonId` is reused, so a browser's test-week and profile data join up. The import's separate `contribution_id` is retired.
- **Saved:**
  - "About you": sex, age group (and exact age if given), bodyweight, units, and, from the questionnaire, persona, training days and training age;
  - every lift set, benchmark result, movement exposure or self-reported level, and Open score, with its division, confidence and provenance (logged, self-report, tested now);
  - which path it came from, and the model and library versions.
- **Dates are kept as months** (D-057). An exact date plus a score and division can match a member's row on their gym's leaderboard, which shows names.
- **Never saved:** see Principles above. **Health markers** (Phase 5) need their own separate consent.
- **Under 13: nothing is saved** (COPPA). The u18 group asks "Are you 13 or older?" before saving.
- **Consent (D-055, Sarah decides):**
  - (A) save by default with an opt-out, as asked;
  - (B) a required yes/no before the first save, nothing pre-selected, saying exactly what's kept and why (**recommended**);
  - (C) an unticked checkbox.

  Washington's My Health My Data Act and Nevada's SB 370 require opt-in consent *before* collecting consumer health data for anything beyond giving the athlete their own result. They have no small-business exemption, and Washington's allows private lawsuits. Whichever option is chosen applies to v1 too, so the tool is consistent.
- **Deletion:** "Delete my data" removes everything for the browser's id, on every path, and stops future saving. A choice of "No" saves nothing.
- **Retention:** proposed: delete an athlete whose last activity is more than 36 months old (ShredStack judgment, open question).
- **Policy page:** a Consumer Health Data Privacy Policy linked from the site footer: categories, purposes, processors (Vercel, Neon), rights, retention.
- **Accounts later:** linking an id to an email account asks for consent again.

## Rules for changing anything here

- **Any new stored field** updates this doc, the methodology page's privacy section and (once it exists) the privacy policy in the same pull request.
- **Never add** a third-party script, pixel or embed to a tool page.
- **Community percentiles** built from stored data follow `MIN_N` / `EARLY_MIN_N` and never publish a cell from fewer people.
