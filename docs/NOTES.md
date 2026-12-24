# Build notes

One entry per checkpoint, appended at the end of each checkpoint. Format is defined in `CLAUDE.md`.

## CHECKPOINT 0: Setup

**Status:** working locally. The live deployment on Vercel and Neon is not done yet.

- **Built:** a small Next.js app with two pages. The home page shows the wordmark and a link.
  The health page asks the database a trivial question and reports whether it answered. Behind
  them: the design tokens and fonts, checked configuration, a local Postgres in Docker with
  separate dev and test databases, and Drizzle ready for the first tables in CP1.
- **How it works:** what happens when you open `/health`:
  1. When the server started, `src/env.ts` checked that `DATABASE_URL` exists and is a Postgres
     URL. If not, the server would have stopped with a message naming the variable.
  2. Your browser requests `/health`. The page calls `connection()`, which tells Next to run it
     for every request instead of saving one result at build time.
  3. It runs `select 1` through the shared client in `src/db/client.ts`. This needs no tables, so
     it tests only the connection.
  4. If the query succeeds, the page shows "Connected" and the time taken. The first request is
     slower because it also opens the connection; later ones reuse it.
  5. If it fails, the page shows "Not connected" and what to check. The technical error goes to
     the server log, because the page is public.
- **Read the code in this order:**
  1. `src/env.ts`: how configuration is checked, and why the error never prints the value.
  2. `next.config.ts` and `src/instrumentation.ts`: the two places that trigger the check.
  3. `src/db/client.ts`: the one database client, and the reason for each option.
  4. `src/app/health/page.tsx`: the whole request, from query to screen.
  5. `src/app/globals.css`: the design tokens as Tailwind names.
  6. `docker-compose.yml`: the local database.
- **Files:** created the project config files, `docker-compose.yml`, `docker/init/`, `drizzle/`,
  `drizzle.config.ts` and `src/`. Changed `docs/design.md` (named the disabled text colour
  `ink-disabled`).
- **Problems encountered:**
  - The newest TypeScript (7) and ESLint (10) are not supported by Next's lint packages. Pinned
    TypeScript 6.0 and ESLint 9.
  - Port 5432 was already used by another Postgres on this machine. Ours uses 5433.
  - With `DATABASE_URL` missing, checking only in `instrumentation.ts` logged the error but left
    the server running. Also checking in `next.config.ts` makes it exit.
  - `next dev` created an `AGENTS.md` file by itself. Turned off in `next.config.ts`.
- **Verified (locally):**
  - `lint`, `typecheck`, `build` and `test` (8 tests) all pass.
  - `/health` shows "Connected" in dev and production mode. With Postgres stopped it shows
    "Not connected" with no technical details, and it recovers once Postgres is back.
  - `dev`, `build` and `start` each exit with code 1 when `DATABASE_URL` is empty.
  - Both pages checked at 390px and 1280px wide.
- **Known gaps (deferred):**
  - The live URL has not been checked yet.
  - Instrument Serif and Instrument Sans have no "₹" character, so browsers borrow it from another
    font. IBM Plex Mono has it. Decide what to do in CP2, where large amounts first appear.
  - `npm audit` lists 4 moderate warnings, all from an old `esbuild` inside `drizzle-kit`. It is a
    development tool and does not ship with the app. The suggested fix is a downgrade, so not applied.
  - ESLint 9 is no longer supported by its maintainers. Upgrade when Next's lint plugins allow 10.
- **Interview questions:** (answers to be added after we discuss them)
  1. Why does the app check `DATABASE_URL` when it starts, instead of letting the first query fail?
  2. What would the health page show in production if we removed `await connection()`, and why?
  3. Why does the app keep a pool of connections and connect through Neon's pooler, and why does
     that lead to `prepare: false`?
