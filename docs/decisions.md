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

## CP2 Groups and invites

### A 404 for everyone outside the group
- **What:** a missing group, a badly formed ID and someone else's group all give the same 404.
- **Options considered:** "403 access denied" for groups that exist.
- **Why:** a 403 would confirm that a group exists.
- **Trade-off:** someone who opens a group link before joining sees a less specific message.

### Every action checks access itself
- **What:** each group action starts with `requireMember`, even though its page already did.
- **Options considered:** rely on the page's check.
- **Why:** an action can be called directly over HTTP without ever opening the page.
- **Trade-off:** one small extra query per action.

### Joining needs a button press
- **What:** opening an invite link shows the group. Pressing "Join group" joins it.
- **Options considered:** join as soon as the link is opened, as the plan first said.
- **Why:** browsers and chat apps load links by themselves, and loading a page should not change data.
- **Trade-off:** one extra tap.

### Reusable invite links that last 7 days
- **What:** one working link per group. Several people can use it, and "Replace link" ends it.
- **Options considered:** single-use links; invites tied to an email address.
- **Why:** one link pasted in a group chat is how people will really share it.
- **Trade-off:** anyone it is forwarded to can join until it expires or is replaced.

### No roles inside a group
- **What:** any member can invite, rename, archive and restore.
- **Options considered:** an owner or admin role.
- **Why:** groups are friends who trust each other. Every change is logged and can be undone.
- **Trade-off:** we would need a migration to add roles later.

### Lock the group while changing it
- **What:** rename, archive, join and replace-link first lock the group's row.
- **Options considered:** no lock, relying only on database constraints.
- **Why:** changes to one group take turns, so nobody can join with a link that was just replaced,
  and the log's "before" value is always right.
- **Trade-off:** simultaneous changes to the same group wait briefly for each other.

### "₹" from Source Serif 4
- **What:** large serif amounts will take only the "₹" from Source Serif 4, starting in CP4.
- **Options considered:** the browser's fallback; Noto Serif Display; Playfair Display; Plex Mono.
- **Why:** Instrument Serif has no "₹". Source Serif 4 is a serif and stays solid at large sizes.
- **Trade-off:** one more small font to load.

## CP3 Money domain layer

### Largest-remainder rounding
- **What:** round every part down, then give leftover paise to whoever lost the most in rounding.
  Ties go by member ID.
- **Options considered:** round each part normally; give all the leftover to the payer or last person.
- **Why:** normal rounding can add up to more or less than the total. This method is always exact and
  keeps everyone within one paisa of their true part.
- **Trade-off:** the same member tends to be charged the extra paisa, at most one per expense.

### Percentages must add up to exactly 100%
- **What:** 33.33% three times is rejected, with 0.01% left to assign.
- **Options considered:** accept totals close to 100% and adjust them.
- **Why:** adjusting would charge someone more than they typed. "Equal" covers a fair split.
- **Trade-off:** the person has to fix the last 0.01% themselves.

### Reject unclear amounts
- **What:** misplaced commas, minus signs and more than two decimals are errors.
- **Options considered:** strip out anything that is not a digit; round extra decimals.
- **Why:** "1,50" could mean ₹1.50 or ₹150. A wrong guess about money is worse than an error.
- **Trade-off:** the form is a little stricter to use.

### A limit of ₹10 crore per amount
- **What:** larger amounts are rejected.
- **Options considered:** no limit.
- **Why:** it catches typing mistakes and keeps sums within the range JavaScript holds exactly.
  Multiplication inside the split uses BigInt, so it is exact as well.
- **Trade-off:** very large expenses can't be recorded.

### Mistakes are results, bugs are errors
- **What:** a split that doesn't add up returns `ok: false` with the amount left. Input that the form
  should already have stopped, such as half a paisa, throws.
- **Options considered:** throw for everything.
- **Why:** an unfinished split is normal while someone is typing, and the form needs the amount left.
- **Trade-off:** callers must check `ok` before using the result.

### Lint enforces the money rules
- **What:** `parseFloat` and `toFixed` are banned in `src`, and domain code can't import other parts of
  the app or any package.
- **Options considered:** rely on code review.
- **Why:** these rules are easy to break by accident and hard to spot afterwards.
- **Trade-off:** a genuine exception would need an explicit lint comment.

## CP4 Expenses

### The server works out the split again
- **What:** the browser sends what was typed (percentages, shares), and the server calculates amounts.
- **Options considered:** trust the amounts the browser shows.
- **Why:** anyone can send a request with any numbers. Both sides use the same CP3 code, so the saved
  amounts match what the form showed.
- **Trade-off:** the calculation runs twice, which costs almost nothing.

### Idempotency key per opened form
- **What:** each form sends a random key. The same key with the same details returns the first expense.
  The same key with different details is refused.
- **Options considered:** only disable the button; treat any repeat of a key as success.
- **Why:** a disabled button can't help when the reply is lost after saving. Calling changed details a
  success would hide that they were never saved.
- **Trade-off:** in that rare case the person has to open the saved expense and edit it.

### Optimistic locking for edits
- **What:** every edit sends the version it started from, and is refused if there is a newer one.
- **Options considered:** last save wins; locking an expense while someone has it open.
- **Why:** last-save-wins silently loses someone's change. A lock would get stuck when a person closes
  their laptop.
- **Trade-off:** the second person must make their change again.

### Conflicts are a normal result, not HTTP 409
- **What:** server actions show conflicts as a message on the page.
- **Options considered:** separate API routes that return a 409 status.
- **Why:** server actions have no simple way to set that status, and separate routes would need their
  own access checks.
- **Trade-off:** tools that watch status codes can't count conflicts.

### Lock the group, and check the version too
- **What:** saves lock the group's row, and edits also check the version.
- **Options considered:** only one of the two.
- **Why:** they cover different gaps. The lock orders saves that arrive together. The version covers the
  minutes between opening a form and pressing Save.
- **Trade-off:** two saves in the same group can't run at exactly the same time.

### Expense dates are days, up to today in India
- **What:** dates are stored without a time, and "today" uses Indian time.
- **Options considered:** the server's clock, which is UTC; allowing future dates.
- **Why:** in UTC, "today" would be wrong in India until 5:30 am. A future date is nearly always a typo.
- **Trade-off:** someone in a time zone ahead of India may briefly be unable to pick their own today.

## CP5 Balances and settle-up

### Work out balances, don't store them
- **What:** balances come from expenses and payments every time they are shown.
- **Options considered:** a balance column updated with every change.
- **Why:** a stored balance can drift from the expenses after a bug or a missed update, and nobody
  would know which is right. This way there is only one source of truth.
- **Trade-off:** more work on every page view. CP9 measures how much.

### Largest debtor pays largest creditor
- **What:** a greedy method with two heaps. It takes O(n log n) and at most n − 1 payments.
- **Options considered:** finding the true minimum; showing who owes whom for each expense.
- **Why:** finding the true minimum is NP-hard, so it gets very slow as groups grow. This is fast,
  predictable, and usually gives the minimum anyway.
- **Trade-off:** sometimes one payment more than needed. In a quick test with small round balances,
  that happened about 4% of the time for 5 people and 20% for 10.

### A payment can't be more than is owed
- **What:** the server works out the balances again and refuses anything larger.
- **Options considered:** allow any amount.
- **Why:** when two people record the same payment, each has their own idempotency key. By the second
  one the debt is gone, so this check stops it.
- **Trade-off:** two part payments of the same debt are both accepted if they fit. The app can't tell
  whether that was a mistake. Paying in advance can't be recorded.

### Payments can be deleted but not edited
- **What:** a wrong payment is deleted and recorded again.
- **Options considered:** an edit form; no way to undo.
- **Why:** a payment is only two people and an amount, so an edit form adds little. Having no way to
  undo would make a mistake permanent.
- **Trade-off:** correcting an amount takes two steps.

### A test database per worker
- **What:** each Vitest worker creates and wipes its own database, such as `splits_1_test`.
- **Options considered:** run test files one after another; roll back a transaction after each test.
- **Why:** files can run side by side. Rolling back would not work for tests that save at the same
  moment from several connections.
- **Trade-off:** a few extra databases in the local container.

## CP6 Audit trail and hardening

### Keep the rate limit in Postgres
- **What:** one row per person counts their changes: 30 a minute, across all groups. One SQL
  statement both adds to the count and reads it.
- **Options considered:** counting in memory; Redis (such as Upstash); counting activity rows.
- **Why:** Vercel can run several copies of the app, and they don't share memory. Redis is one more
  service for a small job. Activity rows would miss refused requests.
- **Trade-off:** one more query per change. The count restarts each minute, so someone could send 30
  at the end of one minute and 30 at the start of the next.

### Any member can undo a deletion
- **What:** "Undo" shows on the latest deletion while the expense is still deleted. It uses the
  version number, like an edit, and is logged as its own change.
- **Options considered:** only the person who deleted it; a time limit.
- **Why:** any member can already delete, so any member can put it back. Nothing is erased, so there
  is no reason for a time limit.
- **Trade-off:** two members who disagree can delete and restore in turn. The log shows who did.

### Tests that fail when an action is forgotten
- **What:** the access tests compare their list with the actions that exist in the code.
- **Options considered:** a written checklist; testing only the important actions.
- **Why:** the likely mistake is adding an action later and forgetting its check. A checklist doesn't
  notice that.
- **Trade-off:** every new action needs a test entry, even a trivial one.

### Store facts in the log, write the sentence later
- **What:** the log stores ids, paise and before/after values. The words are made when the page loads.
- **Options considered:** storing finished sentences.
- **Why:** names stay current, "You" is right for each reader, and wording can change without
  touching old rows.
- **Trade-off:** the code must keep understanding old rows. One it can't read shows "made a change".

### Log the time of the change, not of the transaction
- **What:** activity rows use `clock_timestamp()` instead of the default `now()`.
- **Options considered:** `now()`; a counter for each group.
- **Why:** `now()` is when a transaction started. One that waited for the group lock would look older
  than the change it waited for.
- **Trade-off:** none that matters here.

## CP7 Demo mode and UX

### A private sample trip for each demo visitor
- **What:** "Try demo" makes a new user, three made-up friends and a copy of the sample trip. It lasts
  24 hours.
- **Options considered:** one shared group, reset on a schedule.
- **Why:** in a shared group, strangers would see each other's changes, and a reset could wipe
  someone's work while they look around.
- **Trade-off:** more rows in the database, and old copies have to be removed.

### Really delete expired demos
- **What:** the one exception to "soft delete only". It takes only groups made by an expired demo user
  in which every member is a demo user. Each new demo removes up to 5 old ones.
- **Options considered:** keep them forever; a scheduled job.
- **Why:** nobody needs a stranger's old test data, and it would fill the free database. A scheduled job
  needs a public address and a secret to protect it.
- **Trade-off:** if nobody starts a demo, the last few expired ones stay until someone does.

### Limit demos for the whole site, not per person
- **What:** 30 new demos an hour in total.
- **Options considered:** a limit for each IP address; a captcha.
- **Why:** it caps how much data demos can create, without storing anything about visitors.
- **Trade-off:** one person can use up the hour, and others are then told the demo is busy.

### Keep demo and real groups apart
- **What:** demo visitors can't create invites or join groups. The database code refuses, not just the
  page.
- **Options considered:** allow both.
- **Why:** if a real person joined a demo group, deleting it would delete their data too.
- **Trade-off:** visitors can't try inviting. The page explains what it does instead.

### No separate seed script
- **What:** `npm run db:seed` from the plan was dropped.
- **Options considered:** a script that fills the local database.
- **Why:** "Try demo" makes the same data, locally too. Two ways to do one job can drift apart.
- **Trade-off:** no sample data without pressing the button.

### A loading line instead of loading pages
- **What:** a thin line at the top while the next page loads.
- **Options considered:** Next.js `loading.tsx` files.
- **Why:** with those, Next starts replying before the page has checked access. "Not a member" pages
  would answer 200 instead of 404.
- **Trade-off:** the old page stays visible until the new one is ready.

## CP8 Quality gate

### The browser test makes its own session cookie
- **What:** the test creates two users in its own database and signs the cookie Auth.js would have set.
- **Options considered:** signing in through Google; a hidden test login in the app; the demo button.
- **Why:** Google blocks automated sign-ins. A test login would be a way in if it ever reached the live
  site. Demo visitors can't invite anyone, so they can't complete the main flow. The cookie only works
  because the test server uses a secret written in the test.
- **Trade-off:** Google sign-in itself is not covered and stays a manual check.

### A separate database for previews
- **What:** Vercel's preview sites use their own empty database and their own `AUTH_SECRET`.
- **Options considered:** share the live database; a new Neon branch for every pull request.
- **Why:** a preview runs code nobody has approved yet, so it must not touch real data. With a shared
  secret, a session cookie from a preview would also be accepted by the live site.
- **Trade-off:** new migrations have to be run on it too. All previews share one database.

### Three jobs side by side
- **What:** "Code", "Database" and "Browser" each start on a clean machine at the same time.
- **Options considered:** one long job.
- **Why:** the result comes sooner, and the name of the red job already says where to look.
- **Trade-off:** each one installs the packages again.

### Checks report, but don't block
- **What:** a red check doesn't stop a push to main or a Vercel deploy.
- **Options considered:** require a pull request with green checks before anything reaches main.
- **Why:** one person works on this and pushes straight to main.
- **Trade-off:** broken code can still go live if a red check is ignored.

### Fail when a migration is missing
- **What:** GitHub generates migrations again. If that creates a file, the check fails.
- **Options considered:** remember to do it.
- **Why:** if the schema changes without a migration, everything looks fine until the live site asks for
  a column that isn't there.
- **Trade-off:** it can't tell whether the migration was run on Neon.

## CP9 Measure and document

### An index on splits by group
- **What:** a new index on `expense_splits.group_id`, and the balance query now filters the splits by
  group as well as the expenses.
- **Options considered:** leave it; store balances; add only the index.
- **Why:** the measurements showed Postgres reading every group's splits to find one group's. In a
  database with 1.1 million splits, a group with 1,000 expenses went from 64 ms to 11 ms. The index alone
  didn't help: Postgres kept reading everything until the query filtered the splits too.
- **Trade-off:** a little more space, and slightly more work each time an expense is saved.

### Keep working out balances every time
- **What:** balances are still not stored, now that the cost is measured.
- **Options considered:** a balances table updated with each change; a cache.
- **Why:** 10,000 expenses take 59 ms, and a group of friends will have far fewer. A stored copy could
  disagree with the expenses.
- **Trade-off:** the time grows with the number of expenses in the group.

### Experiments call the saving code directly
- **What:** the first two experiments skip the website and call the same functions the actions use.
- **Options considered:** send 50 requests through the running site.
- **Why:** the question is whether the database protections hold. The rate limit would stop one person's
  requests after 30, so it would hide the answer.
- **Trade-off:** they don't measure the web layer. Database tests and the browser test cover it instead.

### Experiments don't run on GitHub
- **What:** `npm run experiments` is run by hand, and its raw output is committed.
- **Options considered:** run them on every push.
- **Why:** GitHub's machines are shared, so their times change from run to run. What the experiments
  prove about safety is already covered by the database tests that do run there.
- **Trade-off:** the numbers describe the day they were measured. They must be run again after a change to
  the balance query.

### No demo video
- **What:** the README has a GIF and a link to the live demo, but no video.
- **Options considered:** the 60-second video in the plan.
- **Why:** anyone can try the real app in one tap, and the GIF shows the main steps. A rough video would
  make the project look worse, not better.
- **Trade-off:** nobody hears the reasoning explained. The demo guide keeps it for interviews.

## Dark mode (after CP9)

### A button in the app, starting in light mode
- **What:** a sun and moon button in the header switches between light and dark. Everyone starts in light
  mode, whatever their device is set to.
- **Options considered:** follow the device's setting (built first, then replaced); follow the device until
  someone presses the button.
- **Why:** the owner wants people to choose for themselves. One rule is also easier to understand than two.
- **Trade-off:** someone whose device is dark has to press the button once in each browser.

### Remember the choice in a cookie
- **What:** the button saves `theme` in a cookie, and the root layout reads it.
- **Options considered:** `localStorage`; a column on the user.
- **Why:** the server sees a cookie before it sends the page, so the page arrives dark. With
  `localStorage`, it would arrive white and then change, unless an extra script ran first. A column
  wouldn't work before signing in.
- **Trade-off:** the choice doesn't follow you to another device. Safari can forget it after 7 days of
  not using the site.

### Let the browser fade the page
- **What:** the View Transitions feature fades the whole page over 0.4 seconds, while the icon turns.
- **Options considered:** a colour transition on every element; an animation library.
- **Why:** everything fades together, with a few lines and no new package.
- **Trade-off:** older browsers change at once, without the fade.

### Change the colour values, not the components
- **What:** each named colour has a second value for dark mode, in `globals.css`.
- **Options considered:** a separate dark style on each component.
- **Why:** components only use names such as `ink`, so changing the 13 values changes every screen. A new
  screen gets dark mode without extra work.
- **Trade-off:** a component can't easily have its own special dark colour. None needs one.
