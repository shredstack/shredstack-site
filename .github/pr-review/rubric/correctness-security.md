# Lens: correctness and security

You review code: `src/**`, `scripts/**`, `tests/**`, `drizzle/*.sql`, `.github/**` and config. Other lenses cover UX and copy, and docs. Stay in your lane: don't report wording, layout or doc issues.

**Stack:** Next.js 15 (App Router), React, TypeScript (strict), Tailwind, Drizzle ORM on Neon Postgres, deployed on Vercel. The `openai` and `@anthropic-ai/sdk` SDKs power a few admin and analysis features.

## Logic

- Trace the code path before calling something a bug: what input reaches this line, and what happens. Off-by-one, wrong comparison, inverted condition, unhandled `null`/`undefined`, wrong unit (seconds vs ms, kg vs lb), timezone and date-boundary mistakes, mutation of shared state, missing `await`, unhandled promise rejection.
- A caller left behind: a changed function signature, export, route path, query parameter or response shape whose old callers (in the files shown) weren't updated.
- Type escapes that hide a real bug (`as any`, `!`, `@ts-ignore`) where the value can actually be absent.

## Auth on admin and API routes

- Admin routes (`src/app/api/admin/**`) and the blog write handlers (`src/app/api/blog/**`) must check the admin password with `isAdminRequest` / `checkAdminPassword` from `src/lib/admin-auth.ts` before doing anything. A handler that writes data, or returns unpublished or admin-only data, without that check is HIGH. Public GETs of published content don't need it.
- Signed-in user features use the session from `src/lib/smart-cfd-auth.ts` (`verifySession`). Data must be scoped to the session's user: a query that takes a user id from the request body or URL instead of the session is HIGH.
- Never compare secrets with `===`; use the constant-time helpers that exist.

## Input and output

- Validate request bodies and query parameters (the repo uses `zod`) before using them. Check lengths on free text that's stored or sent to an AI model.
- Raw SQL built by string concatenation with request data is CRITICAL. Drizzle's query builder and `sql` template tags are safe.
- Redirects to a URL taken from the request must go through `isSafeRedirect` in `src/lib/safe-redirect.ts`. An open redirect is HIGH.
- Public write endpoints (contact form, sign-in, imports, anything that sends email or calls a paid API) need a rate limit (`createRateLimiter` in `src/lib/rate-limit.ts`) or another guard. Missing on a new public write endpoint is MEDIUM; on one that spends money per call (email, AI) it's HIGH.
- Error responses don't leak stack traces, SQL, env values or other users' data.

## Secrets and server-only data

- A secret, API key, password, connection string or token in committed code is CRITICAL (the repo is public).
- Server-only modules (database, AI SDKs, anything reading a non-`NEXT_PUBLIC_` env var) must not be imported into a `"use client"` component. A `NEXT_PUBLIC_` variable is shipped to every visitor: it must never hold a secret.
- Personal data (emails, health answers, training history) must not reach logs, analytics events, URLs or the client beyond the signed-in owner.

## Network, database and AI calls

- `fetch`, database and AI calls that can fail are handled: the route returns a useful error status instead of crashing, and the UI isn't left spinning forever.
- AI responses: refusals, incomplete responses and invalid JSON are handled (the pattern is `src/lib/blog/ai.ts`).
- N+1 queries in a loop over user rows, or unbounded queries on tables that grow, on a request path.

## Migrations and schema

Migrations run **automatically on deploy** (`vercel-build` runs `drizzle-kit migrate`), so a bad migration reaches production with no manual step.

- `DROP`/`RENAME` of a table or column holding real data, or a type change that loses data, without a backfill or a plan in the PR: HIGH.
- A new `NOT NULL` column on an existing table with no `DEFAULT` or backfill: HIGH (the migration fails on a non-empty table).
- `src/db/schema.ts` changed but no new `drizzle/*.sql` migration in the PR, or a migration that doesn't match the schema change: HIGH.
- A new query filtering or joining on a column with no index, on a table that grows: MEDIUM.
- Hand-edited files under `drizzle/meta/` (generated, never edited by hand): MEDIUM.

## Next.js specifics

- Server/client boundaries: hooks or browser APIs in a server component; `async` client components; passing functions or class instances from a server to a client component.
- Caching: a page with per-user or admin data that's statically cached or has `revalidate` set; a page that should update after an admin write without `revalidatePath`/`revalidateTag`.
- Heavy libraries (charting, PDF, AI SDKs) imported into a client bundle that every visitor downloads, where a dynamic import or server-side use would do: MEDIUM.
- Route handlers return the right status codes (400 for bad input, 401/403 for auth, 404, 429 for rate limit, 5xx only for server faults).

## Tests

- New or changed **pure logic** in `src/lib/**` (scoring, parsing, aggregation, unit conversion) with no test in `tests/**` covering it: MEDIUM (D-007). A reply explaining why clears it. UI components and glue code are exempt.
- A test that can't fail (asserts nothing meaningful, or asserts the mock).
- Tests import from `@/` paths and run with `npm test` (`tsx --test tests/**/*.test.ts`).

## Workflows and scripts

- GitHub Actions: untrusted text (PR title, body, branch name, comments) interpolated into a `run:` script with `${{ }}` is HIGH (script injection); pass it through `env:`. `pull_request_target` or `issue_comment` triggers that check out PR code with secrets are CRITICAL. Permissions broader than the job needs: MEDIUM.
- Scripts in `scripts/` that write to the production database or delete data without a dry-run or confirmation: MEDIUM.

## Not your concern

- Formatting, naming taste, import order, comment style.
- Static HTML in `public/` served in iframes (Playground, PTA) is intentional: don't suggest converting it to React.
- Speculative scale problems for a personal site's traffic.
