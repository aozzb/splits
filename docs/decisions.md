# Design decisions

A running log of choices: what we picked, the options, why, and the trade-off.
Grouped by checkpoint. Format is defined in `CLAUDE.md`.

## CP0 Setup

### Check configuration at startup
- **What:** a Zod schema in `src/env.ts`, run from both `next.config.ts` and `instrumentation.ts`.
- **Options considered:** read `process.env` where needed; check only in `instrumentation.ts`;
  check in both places.
- **Why:** a missing variable should stop the app with a clear message, not appear later as a
  confusing query error. We tested `instrumentation.ts` alone and the server kept running.
  `next.config.ts` makes it exit, but Vercel's functions don't run that file, so we need both.
- **Trade-off:** `build` and `typecheck` also need `DATABASE_URL`, so CI must supply a dummy value.

### TCP database driver with prepared statements off
- **What:** postgres.js with a pool of at most 5 connections and `prepare: false`.
- **Options considered:** Neon's HTTP driver; postgres.js with prepared statements.
- **Why:** saving an expense and its splits needs an interactive transaction, which the HTTP driver
  can't do. Neon's pooler may use a different server connection for each transaction, so relying on
  statements prepared earlier is risky.
- **Trade-off:** Postgres plans each query again, and a new server instance must open a connection.

### Pooled URL for the app, direct URL for migrations
- **What:** the app uses `DATABASE_URL`. drizzle-kit prefers `DATABASE_URL_UNPOOLED` when it is set.
- **Options considered:** one URL for everything.
- **Why:** Vercel can start many server instances, and the pooler lets them share a few database
  connections. Migrations are a single long session, which suits a direct connection.
- **Trade-off:** two values to manage in production.

### Local Postgres in Docker on port 5433
- **What:** one Postgres 17 container holding two databases, `splits` and `splits_test`.
- **Options considered:** the Postgres already on this machine; a Neon branch; two containers.
- **Why:** anyone can recreate it with one command, it works offline, and tests can never wipe dev
  data. Port 5433 avoids the Postgres already using 5432.
- **Trade-off:** Docker must be running, and the port is not the usual one.

### Only our design tokens exist in Tailwind
- **What:** `globals.css` clears Tailwind's default theme before defining the tokens.
- **Options considered:** add our tokens beside the defaults.
- **Why:** classes like `bg-blue-500` or `shadow-md` produce nothing, so the design rules are hard to
  break by accident.
- **Trade-off:** a mistyped or missing class fails silently, so screens need a visual check.

### TypeScript 6 and ESLint 9 instead of the latest
- **What:** pinned one major version behind.
- **Options considered:** force-install the latest; replace Next's lint rules.
- **Why:** Next's lint packages don't support the newer versions yet.
- **Trade-off:** ESLint 9 no longer gets updates, so we need to upgrade once the plugins catch up.

### Functions and database both in Singapore
- **What:** `vercel.json` sets region `sin1`, to match a Neon database in AWS Singapore.
- **Options considered:** Vercel's default US region.
- **Why:** one page can run several queries, so the distance between app and database is paid
  several times per request.
- **Trade-off:** visitors far from Singapore wait longer for each page.

## CP1 Schema and auth

### The database checks group membership too
- **What:** payers, split members and both sides of a settlement reference `group_members` by
  (group, user), not just `users`.
- **Options considered:** plain references to `users`, with membership checked only in app code.
- **Why:** a bug in one action can't put a stranger into a group's balances.
- **Trade-off:** `expense_splits` repeats `group_id`, and a member with expenses can't be deleted.

### Splits may be zero
- **What:** expenses and settlements must be above 0, but a split may be 0.
- **Options considered:** require every amount to be above 0, as the plan first said.
- **Why:** ₹0.01 split between two people leaves one of them with ₹0.00.
- **Trade-off:** code that reads splits must expect zeros.

### Store what the person typed for a split
- **What:** `split_input` keeps the percentage (in hundredths of a percent) or share count.
- **Options considered:** store only the final paise amounts.
- **Why:** rounding loses the original, so the edit form could not show "33.33%" again.
- **Trade-off:** one extra column that is empty for equal and exact splits.

### JWT session plus one user lookup
- **What:** the cookie holds the user ID, and `requireUser()` loads that user once per request.
- **Options considered:** trust the cookie alone; store sessions in the database.
- **Why:** a cookie stays valid after its user is deleted. The lookup catches that and always shows
  the current name.
- **Trade-off:** one small query per request, and we can't sign out a single device remotely.

### Check sign-in in every page
- **What:** each protected page and action calls `requireUser()`.
- **Options considered:** check once in a layout; check in a proxy that runs before every page.
- **Why:** layouts don't re-run on every navigation, and a proxy is far from the data it protects.
- **Trade-off:** it is possible to forget the call, so CP6 tests every action.

### Leave out what sign-in doesn't need
- **What:** no `sessions` or `verification_tokens` tables, and Google's tokens are not saved.
- **Options considered:** the full set of Auth.js tables with its default token storage.
- **Why:** JWT sessions with Google never use those tables, and tokens we don't keep can't leak.
- **Trade-off:** adding email sign-in or calling a Google API later needs more work.

### Run production migrations by hand
- **What:** the owner runs `npm run db:migrate` against Neon before pushing code that needs it.
- **Options considered:** run migrations during each Vercel build.
- **Why:** preview deployments build too, and could change the live database from an unmerged branch.
- **Trade-off:** a manual step that can be forgotten.

### Pin the Auth.js v5 beta
- **What:** `next-auth` is fixed at exactly 5.0.0-beta.32.
- **Options considered:** v4, the stable release; a version range.
- **Why:** v5 is built for the App Router and is our chosen stack. Betas can break between versions.
- **Trade-off:** we have to update it, including security fixes, on purpose.
