# Build notes

One entry per checkpoint, appended at the end of each checkpoint. Format is defined in `CLAUDE.md`.

## CHECKPOINT 0: Setup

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
- **Verified:**
  - `lint`, `typecheck`, `build` and `test` (8 tests) all pass.
  - `/health` shows "Connected" in dev and production mode. With Postgres stopped it shows
    "Not connected" with no technical details, and it recovers once Postgres is back.
  - `dev`, `build` and `start` each exit with code 1 when `DATABASE_URL` is empty.
  - Both pages checked at 390px and 1280px wide.
  - Live at https://splits-ebon-two.vercel.app/: `/health` returned "Connected" on 3 requests in a row: 44 ms for the first,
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

## CHECKPOINT 1: Schema and auth

- **Built:** all 9 database tables in one migration, and Google sign-in. Signed-out visitors are
  sent to `/signin`. Signed-in users see their name on the home page and can open `/account` from
  the initials button to see their details and sign out. `/health` is still public.
- **How it works:** what happens when you sign in:
  1. You open `/`. The page calls `requireUser()`, finds no session, and redirects to `/signin`.
  2. "Continue with Google" sends you to Google with our client ID and a return address.
  3. Google sends you back to `/api/auth/callback/google` with a one-time code. Auth.js exchanges
     the code for your verified name and email.
  4. On your first visit, the adapter adds a row to `users` and one to `accounts`, which links your
     Google ID to our user ID. Later visits find the existing rows.
  5. Auth.js sets an encrypted cookie holding your user ID. This is the JWT session: there is no
     sessions table.
  6. You return to `/`. `requireUser()` decrypts the cookie, loads your row, and the page shows
     your name.
- **Read the code in this order:**
  1. `src/db/schema.ts`: the whole data model. Look at the `check` and `foreignKey` rules.
  2. `src/auth.ts`: the Google and session setup.
  3. `src/auth/session.ts`: `requireUser()`, which every protected page calls.
  4. `src/app/signin/page.tsx`: the form and its error messages.
  5. `src/db/schema.db.test.ts`: each database rule, shown by trying to break it.
- **Files:** created `src/auth.ts`, `src/auth/`, `src/components/`, `src/lib/initials.ts`,
  `src/test/db.ts`, the `/signin` and `/account` pages, the Auth.js route, the database tests and
  the first migration. Changed the schema, env checks, home and health pages, layout, Vitest config,
  `.env.example` and the command list in `CLAUDE.md`.
- **Problems encountered:**
  - Drizzle builds descending indexes with `NULLS LAST`, but its queries sort with plain `DESC`,
    which means `NULLS FIRST`. Postgres can't use such an index for sorting. Fixed with
    `.nullsFirst()` before the migration was applied anywhere.
- **Verified:**
  - `lint`, `typecheck`, `build`, 18 unit tests and 17 database tests pass.
  - Signed out, `/` and `/account` redirect to `/signin`. A tampered cookie does the same.
  - With a test user, `/` and `/account` show the right name and email. After deleting that user,
    the same cookie no longer works.
  - The sign-in endpoint redirects to Google with the correct return address.
  - `test:db` refused to run against the dev database.
  - Live: signed-out visits to `/` and `/account` redirect to `/signin`. The owner signed in with
    Google and saw the right name, including with an account not on Google's test user list. That
    is expected: the list only applies until the Google app is published.
- **Known gaps (deferred):**
  - Google sign-in does not work on Vercel preview URLs, because Google needs each return address
    registered in advance.
  - After signing in you always land on `/`. CP2 needs to return people to their invite link.
- **Interview questions:**
  1. **We use JWT sessions, so why does `requireUser()` still look the user up in the database?**
     The cookie only proves who someone was when they signed in. It stays valid until it expires,
     even if that user has since been deleted. Looking up the row catches this and treats them as
     signed out; we tested it by deleting a user and reusing the cookie. It also means the name on
     screen comes from the database, not an old copy. The cost is one small query per request. The
     JWT still saves us a sessions table to store and clean up.
  2. **The app will check group membership in code. Why should the database also reject an expense
     whose payer is not in the group?** Code can have bugs, and there will be many actions, each of
     which must remember the check. The database rule covers every write, including scripts and
     future code. Without it, one mistake could put a stranger into a group's balances. The two
     checks do different jobs: the code decides whether *you* may touch this group and shows a
     clear response, while the database makes sure the saved data makes sense. The database does
     not know who is signed in, so it can't replace the check in code.
  3. **Why can't a CHECK constraint enforce that an expense's splits add up to its total, and what
     will we do instead?** A CHECK looks only at the one row being saved. The total is in
     `expenses` and the splits are several rows in `expense_splits`, so no single row can show
     whether the sum is right. In CP4 the code will add up the splits and compare them with the
     total, then save the expense, its splits and the activity entry in one transaction. If
     anything fails, nothing is saved. A database trigger could also do this, but it would hide
     money rules in the database, away from the tested code in `src/domain`.

## CHECKPOINT 2: Groups and invites

- **Built:** you can create, rename, archive and restore groups, see who is in them, and invite
  people with a link that lasts 7 days. The home page lists your groups, with archived ones at the
  bottom. Only members can see or change a group; everyone else gets a 404. Balances and expenses
  are not on these screens yet.
- **How it works:** what happens when a friend uses your invite link:
  1. You press "Create link". `replaceInvite` ends any older link and saves a new random token that
     expires in 7 days.
  2. Your friend opens `/invite/<token>`. If they are signed out, they go to
     `/signin?next=/invite/<token>` and come back after Google. `safePath` only allows return paths
     inside Splits.
  3. The page looks up the token and shows the group's name and member count. Opening it changes
     nothing.
  4. They press "Join group", which calls `joinGroupAction`. In one transaction it locks the group,
     checks that the link is still valid, adds the member and writes the activity log.
  5. They land on the group page. It calls `requireMember`, which now finds them in the group.
- **Read the code in this order:**
  1. `src/auth/member.ts`: `requireMember`, the check that protects every group page and action.
  2. `src/groups/actions.ts`: what each form calls. Notice that each action checks access first.
  3. `src/groups/data.ts`: the queries and transactions. Look at `joinWithInvite`.
  4. `src/groups/schemas.ts`: the input rules.
  5. `src/app/groups/[groupId]/page.tsx`: how a page uses all of this.
  6. `src/groups/data.db.test.ts`: the rules shown as tests.
- **Files:** created `src/groups/`, `src/auth/member.ts`, `src/db/types.ts`, the group, invite, join
  and not-found pages, form, avatar, icon and back-bar components, and `src/lib/time.ts` and
  `src/lib/safe-path.ts`. Changed the home, sign-in and account pages, layout, button,
  `src/auth/session.ts` and `docs/design.md` (the "₹" note).
- **Problems encountered:** none in the app. The first version of the access test expected a 404
  everywhere, but Next itself answers 409 when an action is sent to a page that doesn't use it.
- **Verified:**
  - `lint`, `typecheck`, `build`, 60 unit tests and 30 database tests pass.
  - On the running app, a non-member got a 404 from all three group pages, and from the rename,
    archive, restore, create-link and replace-link actions. A signed-out person was sent to sign
    in. The database was unchanged after every attempt, and the same requests worked for a member.
  - Joining 10 times at once adds one member and one log entry.
  - Expired, replaced and made-up links, and links to archived groups, are refused.
  - Screens compared with the reference images at 390px and 1280px wide.
  - Live: the owner ran the full checklist with two Google accounts, and everything worked: create,
    copy the link, join, rename and archive, and "Not found" for a non-member.
- **Known gaps (deferred):**
  - Nobody can leave a group or be removed from one. The plan doesn't include it.
  - The non-member checks above were run from a temporary script. CP6 adds them as permanent tests.
  - Balances (CP5) and the expenses, balances and activity tabs (CP4 to CP6) are left out.
- **Interview questions:**
  1. **The edit page already returns a 404 to non-members. Why must the rename action check
     membership again?** An action is its own web address. Anyone can send it a request with any
     group ID, without ever opening the page, so the page's check never runs. Someone could also
     have opened the page while they still had access.
  2. **Why does opening an invite link show a "Join" button instead of joining straight away?**
     Opening a link should only read data. Browsers and chat apps load links by themselves, for
     previews or speed, so a person could be added to a group without choosing to be.
  3. **Two people press "Join" and "Replace link" at the same moment. What could go wrong, and how
     does the code prevent it?** Join could see a valid link, then Replace could end that link, and
     then Join would still add the person using a dead link. To prevent this, both lock the group's
     row first, so one waits for the other. Join checks the link only after it has the lock.

## CHECKPOINT 3: Money domain layer

- **Built:** the money calculations, with no screens yet. One file turns typed text into whole paise
  and shows paise as rupees. The other splits an expense in four ways (equal, exact, percent,
  shares) so the parts always add up to exactly the total. CP4's expense form will use both.
- **How it works:** what happens when ₹100 is split equally between three people:
  1. `parseRupees("100")` reads the text digit by digit and returns 10000 paise. It never becomes a
     decimal number.
  2. `splitExpense` gives each person a weight of 1, so each exact part is 3333⅓ paise.
  3. Everyone is rounded down to 3333. That adds up to 9999, so 1 paisa is left over.
  4. Leftover paise go one at a time to whoever lost the most in the rounding. Here everyone lost
     the same, so the lowest member ID gets it: 3334, 3333, 3333.
  5. `formatPaise(3334)` shows "₹33.34".
  - Percent and shares work the same way with different weights. Exact amounts need no rounding, only
    a check that they add up.
- **Read the code in this order:**
  1. `src/domain/money.ts`: `parseRupees` and `formatPaise`.
  2. `src/domain/splits.ts`: `splitExpense`, then `largestRemainder` for the rounding.
  3. `src/domain/splits.test.ts`: the known cases first, then the rules checked with random input.
  4. `eslint.config.mjs`: the lint rules that protect all this.
- **Files:** created `src/domain/money.ts`, `src/domain/splits.ts` and a test file for each. Changed
  `eslint.config.mjs` and `package.json` (added fast-check).
- **Problems encountered:**
  - The random tests first passed without checking anything. In fast-check 5, `fc.assert` returns a
    promise, and we had not awaited it, so failures were ignored. We noticed because deliberately
    broken code failed only the known cases. Fixed with `await`, and a lint rule now requires it.
- **Verified:**
  - `lint`, `typecheck`, `build`, 166 unit tests and 30 database tests pass.
  - 14 of the unit tests check a rule against 1,000 random cases each.
  - Nine deliberately broken versions of the code were all caught by the tests, such as skipping
    leftover paise, using decimal arithmetic, and accepting 99.99%.
  - A search of `src/domain` for `parseFloat`, `toFixed` and `Math.round` finds nothing.
- **Known gaps (deferred):**
  - Nothing on the site uses this code until CP4.
  - Ties always go to the lowest member ID, so in a group the same person tends to be charged the
    extra paisa. It is at most one paisa per expense.
- **Interview questions:**
  1. **Why store money as whole paise instead of a decimal number of rupees?** Computers store most
     decimals only approximately, so small errors creep in: in JavaScript, `4.35 * 100` gives
     `434.99999999999994`. Whole numbers are exact, so adding and comparing amounts is always right.
     Paise don't make division come out evenly, though: 10000 / 3 still leaves 1 paisa over, which
     is why we need a rounding rule.
  2. **₹100 is split equally between three people. Who gets the extra paisa, and why not choose
     someone at random?** Two people get ₹33.33 and one gets ₹33.34. All three lost the same in
     rounding, so the tie goes to the lowest member ID. That person is charged one paisa more. With a
     random choice, the amounts in the form could differ from the saved ones, editing an expense could
     move the paisa to someone else, and tests could not expect a fixed answer.
  3. **What do the random (property-based) tests give us that the known cases don't, and how do we
     know that they really work?** Known cases check only the examples we thought of. Random tests
     check a rule, such as "the parts add up to the total", against 1,000 generated cases, and shrink
     any failure to a simple example. We know they work because we broke the code on purpose in nine
     ways and the tests caught each one. That is also how we found that they first checked nothing,
     because of a missing `await`.

## CHECKPOINT 4: Expenses

- **Built:** you can add, edit and delete expenses in a group, split equally, by exact amounts, by
  percentage or by shares. The form shows how much is left to assign as you type. The group page
  lists expenses with the total and your share. Submitting twice saves one expense, and nobody can
  overwrite someone else's edit without knowing. The member list moved to its own page.
- **How it works:** what happens when you add an expense:
  1. As you type, `evaluate` in `src/expenses/form.ts` turns the text into paise and runs the same
     `splitExpense` code from CP3. "Save expense" stays disabled until it adds up.
  2. Save calls `createExpenseAction` with the details and a random key made when you first press it.
  3. The action calls `requireMember`, checks the input with Zod, and passes it to `createExpense`.
  4. `createExpense` opens a transaction and locks the group. It works out the split again itself,
     and checks that everyone in it is a member.
  5. If the key was already used for the same details, it returns that expense and saves nothing new.
  6. Otherwise it saves the expense, its splits and an activity row, and checks that the saved splits
     equal the total. If any step fails, nothing is kept.
  - Editing works the same way but sends the version you were looking at. If the version in the
    database is newer, nothing is saved and you see the latest one.
- **Read the code in this order:**
  1. `src/expenses/data.ts`: the heart of this checkpoint. Read `createExpense`, then `updateExpense`.
  2. `src/expenses/actions.ts`: access checks, input checks and error messages.
  3. `src/expenses/form.ts`: what the form works out while you type, without any React.
  4. `src/expenses/expense-form.tsx`: the form itself. Look at `run` and `save`.
  5. `src/expenses/data.db.test.ts`: double submits, competing edits and failures as tests.
- **Files:** created `src/expenses/`, the expense and members pages, the tabs, checkbox, segmented
  control and close-bar components, `src/lib/dates.ts` and `src/lib/navigation.ts`. Changed the group
  page, fonts, `src/groups/` and `src/domain/money.ts` (added `formatPercent`).
- **Problems encountered:** none that needed a redesign. Next's automatic fallback font would have
  supplied its own "₹" before Source Serif 4, so it is turned off for Instrument Serif.
- **Verified:**
  - `lint`, `typecheck`, `build`, 194 unit tests and 47 database tests pass.
  - Database tests: 10 identical submits at once create one expense. Of 10 edits at once, one is saved
    and 9 are told about the conflict. A failed save leaves nothing behind.
  - In a real browser: a double submit sent two requests and created one expense. When the reply was
    lost after saving, pressing Save again did not duplicate it. In two tabs, the second save showed
    the conflict and the latest values.
  - Non-members got a 404 from every expense page and action, also when using their own group's ID
    with someone else's expense. Bad input changed nothing.
  - Screens compared with the reference images at 390px and 1280px wide.
  - Live: the owner ran the full checklist with two Google accounts, and everything worked: equal and
    exact splits, the "left to assign" line, a double-clicked Save, a conflicting edit and a delete.
- **Known gaps (deferred):**
  - A conflict discards what the second person typed.
  - Deleted expenses can't be restored until CP6 adds undo.
  - iPhones may zoom in when a field is tapped, because the design's text size is under 16px. Check
    this on a real phone in CP7.
  - The browser and access checks were temporary scripts. CP6 and CP8 add permanent ones.
- **Interview questions:**
  1. **The browser already works out each person's share. Why does the server work it out again?**
     Because the server can't trust the browser. Anyone can send a request with made-up numbers,
     without using our form. The browser's calculation is only there to show the result while someone
     types; the server's is the one that counts. Both run the same CP3 code, so they agree.
  2. **You press Save, the expense is saved, but the reply is lost, so you press Save again. What
     stops it being saved twice, and what if you changed the amount in between?** The idempotency key:
     a random ID the form sends with every attempt. The server sees that the key was already used and
     returns the first expense. If the amount changed, the details no longer match, so the server
     refuses and says so. Reporting success would hide that the new amount was never saved.
  3. **Two people open the same expense and both save. What happens to the second one, and why not
     just let the last save win?** Each edit sends the version number it started from. The first save
     moves the expense from version 1 to 2. The second still says version 1, so it is refused, and that
     person sees the latest version. If the last save won, the first person's change would disappear
     without anyone noticing.
     - *Not the same as question 2:* the idempotency key stops one request from being saved twice. The
       version stops two different edits from overwriting each other.

## CHECKPOINT 5: Balances and settle-up

- **Built:** a Balances tab shows who gets money back and who owes, with a list of payments that
  would clear everything. "Record" saves a payment, in full or in part, and a mistaken one can be
  deleted. The home page shows what you are owed or owe overall and in each group.
- **How it works:** what happens when you open Balances and record a payment:
  1. `groupBalances` asks the database what each person paid, owes, sent and received. Deleted
     expenses and payments are left out.
  2. `netBalances` turns that into one balance each: paid − owed + sent − received. It stops with an
     error if they don't total zero.
  3. `simplifyDebts` puts people who owe in one heap and people who are owed in another. The largest
     of each make a payment, and whoever still has something left goes back in, until both are empty.
  4. "Record" opens a page with the amount filled in. Saving calls `recordPaymentAction`, which calls
     `requireMember` and checks the input.
  5. `recordPayment` locks the group, looks for the idempotency key, and works out the balances again.
     It refuses more than is still owed. Otherwise it saves the payment and an activity row together.
  6. The Balances page works everything out again, now including the payment.
- **Read the code in this order:**
  1. `src/domain/balances.ts`: the one formula everything depends on.
  2. `src/domain/simplify.ts`: the settle-up method, with its limit explained. `heap.ts` supports it.
  3. `src/settlements/data.ts`: the `ledger` query, then `recordPayment`.
  4. `src/app/groups/[groupId]/balances/page.tsx`: how the page puts it together.
  5. `src/domain/balances.test.ts`: the hand-worked trip and the random tests.
- **Files:** created `src/domain/balances.ts`, `heap.ts` and `simplify.ts`, `src/settlements/`, the
  balances, settle and payment pages, `src/groups/group-header.tsx`, `member-name.ts` and
  `activity.ts`, and shared amount and balance components. Changed the home, group and members pages,
  the expense form, the test database setup and `docs/design.md`.
- **Problems encountered:**
  - The design said "the fewest payments", but the method doesn't always find the fewest. The text now
    says "These payments clear every balance."
  - Database test files took turns on one database and were getting slow. Each test worker now has its
    own, which cut the time from about 19 to 13 seconds when run beside the other checks.
- **Verified:**
  - `lint`, `typecheck`, `build`, 209 unit tests and 61 database tests pass.
  - Random tests, 1,000 cases each: balances total zero, the suggested payments clear every balance,
    there are at most n − 1 of them, and the order of members doesn't matter.
  - Eight deliberately broken versions of the code were all caught.
  - 10 identical requests at once saved one payment. Four people recording the same debt at once also
    saved one.
  - In a real browser with the reference screen's numbers: the same balances and the same 3 payments.
    Part payments, a double submit, two people recording one debt, and deleting all worked.
  - Non-members got a 404 from every new page and action. Bad input changed nothing.
  - The CP4 browser checks were run again, because parts of the expense form are now shared.
  - Screens compared with the reference images at 390px and 1280px wide.
  - Live: the owner ran the live checklist, built around a hand-worked example, and it all worked.
- **Known gaps (deferred):**
  - The suggestions sometimes need one payment more than the true minimum.
  - Deleted payments can't be restored. They can be recorded again.
  - Speed with thousands of expenses is measured in CP9.
- **Interview questions:**
  1. **Why do we work out balances every time instead of storing each person's balance?** A stored
     balance is a second copy of the truth. If one update is missed, it no longer matches the expenses,
     and nobody knows which is right. Working it out from the expenses and payments always gives the
     right answer. The cost is a little more work on each page view.
  2. **How does the settle-up method work, and does it always give the fewest payments?** The person
     who owes the most pays the person who is owed the most, as much as possible. At least one of them
     is now settled. Repeat until everyone is at zero. It never needs more than one payment fewer than
     the number of people, but it isn't always the fewest: finding that is NP-hard, so it gets very
     slow for large groups.
  3. **Two people record the same ₹500 payment at the same moment. Why doesn't the idempotency key
     catch it, and what does?** Each person's form makes its own key, so they look like two different
     payments. The debt check catches it. Locking the group makes the two saves take turns. The first
     clears the ₹500. The second then works out the balances again, finds nothing is owed, and is
     refused.
     - *Three protections, three problems:* the idempotency key stops one request being saved twice. The
       version stops two edits overwriting each other. The debt check stops paying more than is owed.

## CHECKPOINT 6: Audit trail and hardening

- **Built:** an Activity tab shows who did what in a group, with old and new values for edits. A
  deleted expense can be restored with "Undo". Each person can send 30 changes a minute. Permanent
  tests prove that outsiders are refused by every action and every group page.
- **How it works:** what happens when you delete an expense and press "Undo":
  1. Deleting only sets `deleted_at`. The expense and its splits stay in the database, and a log row
     is saved in the same transaction.
  2. The Activity page loads the log, newest first. `describeActivity` turns each row into words.
  3. `listActivity` marks the latest deletion of an expense that is still deleted. That row gets the
     "Undo" button, which carries the expense's version number.
  4. Pressing it calls `restoreExpenseAction`: `requireMember` checks access, `limitChanges` counts
     the change, and Zod checks the input.
  5. `restoreExpense` locks the group. If the expense is already back, it does nothing. If the version
     is old, it refuses. Otherwise it clears `deleted_at` and logs "restored".
  6. Balances are worked out from expenses every time, so they are right again with no extra work.
- **Read the code in this order:**
  1. `docs/authorization.md`: every action and its check.
  2. `src/auth/access.db.test.ts`: the lists of actions, then the tests below them.
  3. `src/auth/rate-limit.ts`: the whole limiter is one SQL statement.
  4. `src/groups/activity.ts`: writing and reading the log.
  5. `src/groups/activity-text.ts`: turning a log row into words.
  6. `restoreExpense` at the end of `src/expenses/data.ts`.
- **Files:** created the activity page, `src/auth/rate-limit.ts`, `src/groups/activity-text.ts`,
  `src/expenses/undo-delete.tsx`, `src/components/action-form.tsx`, `docs/authorization.md`, the
  migration `drizzle/0001_write_limits.sql` and four test files. Changed the schema, the three action
  files, the group and expense data files, the group header, the edit, invite and join pages, the
  date helpers and `docs/design.md`.
- **Problems encountered:**
  - New invite links were never logged. They are now, without the link itself, because anyone holding
    it can join.
  - The log could show two changes made at the same moment in the wrong order. It used the time a
    transaction started, not when the change was made.
  - The first test for that order passed even with the bug put back. It was rewritten and now fails
    without the fix.
- **Verified:**
  - `lint`, `typecheck`, `build`, 230 unit tests and 138 database tests pass.
  - All 10 group actions refuse an outsider and a signed-out person, and change nothing. The same
    requests work for a member. All 10 group pages refuse them too.
  - 50 changes at once: exactly 30 were allowed, and another person was not affected.
  - 10 people pressing Undo at once restored the expense once. Splits and balances were exactly what
    they were before the deletion.
  - 12 deliberately broken versions of the code were all caught, after the test fix above.
  - In a real browser: before and after values, a double tap on Undo, an out-of-date Undo, the limit
    message, an archived group and older activity. The CP4 and CP5 browser checks passed again.
  - Screens checked at 390px and 1280px wide. There is no reference image for this one.
  - Live: the owner checked the deployed app and confirmed that it works.
- **Known gaps (deferred):**
  - Deleted payments can't be restored. They can be recorded again.
  - Invite links created before CP6 are not in the log.
  - The limit counts changes only, not page views or sign-in attempts.
- **Interview questions:**
  1. **Someone calls our "delete expense" action directly, without using our pages. What stops them,
     and how do we know every action is protected?** The action checks access itself, on the server.
     `requireMember` sends signed-out people to sign in and gives everyone outside the group a 404,
     before anything changes. We know every action is protected because a test calls each one as an
     outsider and checks that the database didn't change. If someone adds an action without a test,
     the tests fail.
  2. **Why is the rate limit counted in the database instead of in the app's memory?** Vercel can run
     several copies of the app, and they don't share memory. Each copy would keep its own count, so
     someone could go over the limit, and a restart would reset it. All copies share one database, so
     there is one count.
  3. **We never really delete an expense. How does that make "Undo" simple, and why are the balances
     correct straight after?** Deleting only fills in `deleted_at`, so the expense and its splits are
     still there. Undo clears it. Balances are never stored: they are worked out from the expenses that
     aren't deleted, so the restored one counts again on the next page load.

## CHECKPOINT 7: Demo mode and UX

- **Built:** a "Try demo" button that needs no account. Each visitor gets a private sample trip to Goa
  with three made-up friends, 25 expenses and two payments. It is deleted after 24 hours. Every screen
  was checked at phone and desktop width, and there is now a loading line, an error page and a browser
  tab icon.
- **How it works:** what happens when a stranger taps "Try demo":
  1. `tryDemo` on the sign-in page asks Auth.js to sign in with our "demo" provider. It takes no input.
  2. The provider calls `createDemo`. It takes a lock, so visitors go one at a time, removes up to 5
     expired demos, and stops if 30 were started in the last hour.
  3. It makes four users with an end time, `demo_expires_at`, 24 hours from now.
  4. `sampleTrip` works out the trip, with dates counted back from today and the same `splitExpense`
     as real expenses. Everything is saved in one transaction.
  5. Auth.js sets the normal session cookie, and `/demo` sends the visitor to the trip's Balances tab.
  6. From then on they are a normal user, with the same access checks and rate limit. After 24 hours
     `getCurrentUser` treats them as signed out.
- **Read the code in this order:**
  1. `src/demo/trip.ts`: the sample trip, one line per expense.
  2. `src/demo/data.ts`: `createDemo`, then `removeExpiredDemos`.
  3. `src/auth.ts`: the "demo" provider.
  4. `src/auth/session.ts`: how a demo ends.
  5. `src/components/link.tsx`: the loading line, and why there is no `loading.tsx`.
- **Files:** created `src/demo/`, the `/demo` page, `src/app/error.tsx`, `src/app/icon.svg`,
  `src/components/link.tsx`, the migration `drizzle/0002_demo_users.sql` and two test files. Changed the
  schema, sign-in and session code, the group data file, the home, sign-in, account, invite, join and
  group pages, the form fields, `docs/design.md`, `docs/authorization.md` and `CLAUDE.md`.
- **Problems encountered:**
  - A very fast double tap on "Try demo" made two demos. The second replaced the first one's sign-in,
    so the visitor landed on "Not found". Someone already signed in now goes to the demo they have.
  - With real-looking data, the Activity tab said "Kabir Rao recorded that Kabir Rao paid Priya Shah".
    It now says "Kabir Rao recorded a payment to Priya Shah".
- **Verified:**
  - `lint`, `typecheck`, `build`, 236 unit tests and 149 database tests pass.
  - 40 demos started at once: exactly 30 were made.
  - Removing an expired demo left the whole database exactly as it was before that demo. Running demos
    and a group with a real member in it were not touched.
  - A demo visitor and a real user could not open each other's groups. Invites were refused.
  - Seven deliberately broken versions of the code were all caught.
  - In a real browser: the demo from first tap to recording a payment, the busy and expired messages,
    the loading line on a slow connection, and the error page with the database cut off and brought
    back. The CP4, CP5 and CP6 browser checks passed again.
  - The main screens were looked at in 390px and 1280px screenshots, with no sideways scrolling.
  - Live: the owner checked the deployed app and confirmed that it works.
- **Known gaps (deferred):**
  - The iPhone zoom fix follows Apple's known 16px rule, but was not tested on a real iPhone.
  - One person can use up the 30 demos in an hour.
  - An edit conflict still discards what the second person typed.
- **Interview questions:**
  1. **Why does each demo visitor get their own copy of the trip instead of sharing one?** In a shared
     trip, strangers would see each other's changes, and a reset could wipe someone's work while they
     look around. With their own copy, everyone starts with a clean trip. The cost is more rows, and
     old copies have to be removed.
  2. **Our rule is to never really delete expenses. Why do we break it for demos, and how do we make
     sure a real person's data is never deleted?** Real expenses are kept because people may need the
     history. Nobody needs a stranger's old test data, and it would fill the database. The clean-up only
     takes groups made by an expired demo user in which every member is a demo user. Demo visitors also
     can't invite people or join groups, so the two never mix. Tests check that real data stays exactly
     the same.
  3. **Someone writes a script that starts demos over and over. What happens?** After 30 in an hour, no
     more are made, and visitors are told the demo is busy. A lock makes requests take turns, so many at
     once can't get past the limit. The downside is that real visitors can't start a demo either until
     the hour passes. The rest of the app keeps working.

## CHECKPOINT 8: Quality gate

- **Built:** GitHub now runs every check on each push to main and each pull request. There is one
  permanent browser test of the main flow, with two people. Vercel's preview sites get their own
  database, so they can't touch live data.
- **How it works:** what happens when you open a pull request:
  1. GitHub reads `.github/workflows/ci.yml` and starts three clean Linux machines.
  2. "Code" checks formatting, lint and types, runs the unit and random tests, and checks that no
     migration was forgotten.
  3. "Database" starts an empty Postgres 17 beside it and runs the database tests.
  4. "Browser" builds the app the way Vercel does, starts it, and runs the browser test.
  5. In that test, Asha creates a group and an invite link, and Ravi joins. Asha adds an expense, both
     see the balances, Ravi records the payment, and both are settled up.
  6. Each job turns green or red on the pull request. Vercel adds a link to a preview site.
- **Read the code in this order:**
  1. `e2e/main-flow.spec.ts`: the browser test. It reads like instructions for a person.
  2. `e2e/sign-in.ts`: how the test signs in without Google.
  3. `playwright.config.ts`: how the app is started for the test.
  4. `.github/workflows/ci.yml`: the three jobs.
- **Files:** created `.github/workflows/ci.yml`, `playwright.config.ts` and `e2e/`. Changed
  `package.json`, `src/test/db.ts`, `.gitignore` and `.prettierignore`.
- **Problems encountered:**
  - None in the app. Previews could have used the live database, so they were given their own.
- **Verified:**
  - `lint`, `typecheck`, `build`, 236 unit tests, 149 database tests and the browser test pass.
  - The workflow's commands were run in a clean Linux container with an empty database and no
    `.env.local`. All passed. The migration check failed, as it should, after a schema change without a
    migration.
  - The browser test passed 8 times out of 8 in a row.
  - It failed, as it should, with payments left out of the balances and with joining broken.
  - On GitHub: the owner confirmed that all checks are green.
- **Known gaps (deferred):**
  - Google sign-in is not covered by any automatic test.
  - A red check doesn't stop a deploy.
  - The browser test uses one browser, Chromium. Safari is not covered.
- **Interview questions:**
  1. **We already have 236 unit tests and 149 database tests. What can the browser test catch that they
     can't, and why do we have only one?** It uses the app like a person would, so it catches parts that
     work alone but not together: a button that calls nothing, a wrong link, or a page that doesn't show
     the new balance. We have only one because browser tests are slower and break more easily. The many
     small cases belong in the faster tests.
  2. **Why must a preview site not use the live database?** A preview runs code nobody has approved yet.
     A bug in it could change or delete real people's data. With its own database, the worst it can do is
     damage test data. It also has its own `AUTH_SECRET`, so a preview's session cookie doesn't work on
     the live site.
  3. **The test signs in without a password or Google. Why isn't that a security hole in the app?** The
     app has no test login. The test makes a session cookie itself, signed with a secret that only the
     test server uses. The live site has a different secret, so it would reject that cookie. If the live
     secret ever leaked, anyone could do the same there, which is why it stays out of git.

## CHECKPOINT 9: Measure and document

- **Built:** four experiments that measure what the app claims, run with one command. They found a slow
  query, which is fixed. The project now has a README with screenshots, an architecture document, a demo
  guide with a 60-second walkthrough, 51 interview questions with answers, and resume bullets whose numbers all
  link to a result.
- **How it works:** what happens when you run `npm run experiments`:
  1. It makes a separate database, `splits_experiments_test`, so your own data isn't touched.
  2. It sends 50 identical requests at once, 20 times, and counts what was saved.
  3. It sends 50 different edits of the same version at once, 20 times, and checks what is left.
  4. It fills the database with up to 1.1 million splits and times the balances 200 times for each size.
  5. It runs the random tests of the money code and counts every case.
  6. It writes the raw output to `docs/experiments/`. `docs/EXPERIMENTS.md` explains it.
- **Read the code in this order:**
  1. `docs/EXPERIMENTS.md`: the questions and the answers.
  2. `experiments/concurrency.exp.ts`: many requests at the same moment.
  3. `experiments/speed.exp.ts`: how the data is made and timed.
  4. `src/settlements/data.ts`: `ledger`, the query that was fixed.
  5. `drizzle/0003_splits_group_index.sql`: the new index.
- **Files:** created `README.md`, `experiments/`, `docs/architecture.md`, `docs/EXPERIMENTS.md`,
  `docs/interview-questions.md`, `docs/demo.md`, `docs/resume-bullets.md`, `docs/experiments/`,
  `docs/images/` and migration `0003`. Changed `src/settlements/data.ts`, `src/db/schema.ts`,
  `src/test/db.ts`, `vitest.config.mts`, `package.json` and `CLAUDE.md`.
- **Problems encountered:**
  - Balances got slower as other groups added expenses, because Postgres read every group's splits. Fixed
    with an index and a filter: 64 ms became 11 ms for 1,000 expenses on a busy site.
  - `CLAUDE.md` said the app suggests "the fewest payments". That isn't always true, so it now says "a
    short list of payments".
- **Verified:**
  - `lint`, `typecheck`, formatting, `build`, 236 unit tests, 149 database tests and the browser test pass
    after the fix. The browser checks from checkpoints 4 to 7 pass too.
  - The experiments were run twice after the fix, with close results.
  - Leaving out the filter and keeping the index was measured: about 95 ms instead of 4 to 6 for that part
    of the query. Both are needed.
  - The README's setup steps were followed on a clean copy with an empty database, and the app started.
  - Every step of the walkthrough, and the two-tab edit, was done in a real browser. The messages match.
  - Every local link in the documents works, and all three diagrams draw.
  - On the live site and GitHub: the owner confirmed that the site works and the README looks right.
- **Known gaps (deferred):**
  - Times were measured on a laptop with the database beside the app. The live site adds network time.
  - Nothing measures many visitors at once.
  - There is no demo video. The live demo and the GIF do that job.
- **Interview questions:**
  1. **You measured 11 ms on your laptop. Can you say the live site takes 11 ms? Why?** No. On the laptop
     the database is on the same machine, and only the balance calculation was timed. The live site adds
     network time and drawing the page, and runs on different machines. What does carry over is the
     comparison: the same test went from 64 ms to 11 ms.
  2. **Balances were slow because of other groups' data. What was the database doing, and what does the
     index change?** It read every group's splits to find one group's, so it slowed down as the whole site
     grew. The index lets it go straight to that group's splits. The query also had to filter the splits
     by group, or Postgres didn't use the index.
  3. **19,000 random cases passed. Does that prove the money code has no bugs?** No. It is strong evidence,
     not proof. The tests only check the 19 rules we wrote, with the values that were tried. A rule we
     didn't think of could still be broken.

## AFTER CP9: Dark mode

- **Built:** a button in the header switches between light and dark, with a smooth fade. Splits starts in
  light mode and remembers your choice. The button is on every page except the ones with a close button,
  such as "Add expense".
- **How it works:** what happens when you press the button:
  1. It saves `theme=dark` in a cookie.
  2. It sets `data-theme="dark"` on the page. The browser fades from the old look to the new one, and the
     moon turns into a sun.
  3. Components never contain a colour. They use names, such as `ink` for text. `globals.css` has a second
     value for each name, so all of them change at once.
  4. `color-scheme` tells the browser to draw its own parts to match, such as the date picker.
  5. On the next visit, the root layout reads the cookie, so the page arrives dark, with no white flash.
- **Read the code in this order:**
  1. `src/app/globals.css`: both sets of colours, and the animation.
  2. `src/components/theme-button.tsx`: what a press does.
  3. `src/app/layout.tsx`: how the server reads the choice.
- **Files:** created `src/components/theme-button.tsx` and `src/lib/theme.ts`. Changed
  `src/app/globals.css`, `src/app/layout.tsx`, `top-bar.tsx`, `back-bar.tsx`, `icons.tsx`,
  `docs/design.md` and `README.md`.
- **Problems encountered:** the first version followed the device's setting. After trying it, the owner
  asked for a button instead, so that was replaced.
- **Verified:**
  - In a real browser, the choice stays after a reload, on other pages and after saving an expense. The
    button works from the keyboard and when pressed quickly.
  - The server already sends the dark page, so there is no white flash.
  - With reduced motion, or in a browser without the fade, it changes at once.
  - Every screen was viewed in dark mode, at phone and desktop size. So were an error message, the delete
    question and a hovered row.
  - Text people need to read has a contrast of at least 4.5 to 1 in dark mode.
  - The owner confirmed that the first version's dark colours work on localhost.
  - `lint`, `typecheck`, formatting, `build`, 236 unit tests, 149 database tests, the browser test and the
    browser checks from checkpoints 4 to 7 pass.
- **Known gaps (deferred):**
  - The button has not been checked on the live site or on a real phone.
  - Safari can forget the choice after 7 days of not using the site.
  - The README's pictures show light mode only.
- **Interview questions:**
  1. **Dark mode didn't change any colours inside the components. What made that possible?** Components use
     names, such as `ink`, and never a real colour. Each name's value is in one file, so a second set of
     values changes every screen at once.
  2. **Why does the app have its own switch instead of following the device? What do we give up?** People can
     choose for Splits without changing their whole device. We give up the automatic part: someone with a
     dark device sees light mode first, and we have to remember their choice.
  3. **Why couldn't we keep the same green and red in dark mode?** They were chosen for a white page. On a
     nearly black one they are too dark to read easily. The lighter versions have enough contrast and still
     mean the same thing.
