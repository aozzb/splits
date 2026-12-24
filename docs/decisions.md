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
