# Build notes

One entry per checkpoint, appended at the end of each checkpoint. Format is defined in `CLAUDE.md`.

## CHECKPOINT 0: Setup

**Status:** working locally and live at https://splits-ebon-two.vercel.app/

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
- **Verified (live):** `/health` returned "Connected" on 3 requests in a row: 44 ms for the first,
  then 4 ms and 3 ms. The functions run in Singapore (`sin1`) and the page is not cached.
- **Known gaps (deferred):**
  - Instrument Serif and Instrument Sans have no "₹" character, so browsers borrow it from another
    font. IBM Plex Mono has it. Decide what to do in CP2, where large amounts first appear.
  - `npm audit` lists 4 moderate warnings, all from an old `esbuild` inside `drizzle-kit`. It is a
    development tool and does not ship with the app. The suggested fix is a downgrade, so not applied.
  - ESLint 9 is no longer supported by its maintainers. Upgrade when Next's lint plugins allow 10.
- **Interview questions:**
  1. **Why does the app check `DATABASE_URL` when it starts, instead of letting the first query fail?**
     So a setup mistake shows up straight away, to the person deploying, with a message that names
     the variable. Without the check, the app would start and look healthy, then fail when a visitor
     opened a page that needs the database, with a vaguer connection error. A bad value also stops
     the build, so on Vercel the previous working version stays live. The check only looks at the
     format. It can't tell whether the database is reachable; `/health` does that.
  2. **What would the health page show in production if we removed `await connection()`, and why?**
     The result from build time, frozen until the next deploy. Next saves a page as fixed HTML when
     nothing in it depends on the request, and it can't tell that a database query should be
     repeated. The page could say "Connected, 44 ms" while the database was down. `connection()`
     tells Next to wait for a real request, so the check runs on every visit.
  3. **Why does the app keep a pool of connections and connect through Neon's pooler, and why does
     that lead to `prepare: false`?** They solve two different problems:
     - *The app's pool* saves time. Opening a connection is slow, so each server instance keeps up to
       5 and reuses them. On the live site the first check took 44 ms and the next two 4 ms and 3 ms.
     - *Neon's pooler* protects the database. Vercel can run many instances, each with its own pool,
       and Postgres allows a limited number of connections. The pooler shares a few among them all.
     - *`prepare: false`* follows from that sharing. A prepared statement is a query that Postgres has
       already parsed and remembers on one connection. The pooler can give each transaction a
       different connection, where that statement may not exist. Newer poolers can handle this, but
       turning it off is the safe choice and costs only a little extra work per query.
