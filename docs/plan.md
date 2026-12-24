# Splits: build plan

Scope comes from the portfolio PRD (Part 1, Expense Splitter). Depth comes from
engineering, not features: exact integer-paise money, largest-remainder rounding, greedy
debt simplification, optimistic locking, idempotency, an audit trail, and property-based
tests. UI follows `docs/design.md`.

## Checkpoints

CP0: Setup. Next.js (App Router) + TypeScript strict, ESLint + Prettier, Tailwind with
the design tokens and fonts from `docs/design.md`. Zod-validated env config that fails
fast at startup. `docker-compose.yml` with Postgres (dev DB + separate test DB). Drizzle +
drizzle-kit wired up. `.gitignore` and `.env.example`. A health page showing DB status.
Deploy the app to Vercel and connect the Neon production database.
Done when: `npm run lint`, `typecheck` and `build` are clean, and the live Vercel URL
shows the health page reporting a DB connection.

CP1: Schema and auth. Full schema in one initial migration: users (+ Auth.js tables),
groups, group_members, invites, expenses, expense_splits, settlements, activity_log, with
foreign keys, CHECK constraints (amounts > 0, from_user ≠ to_user), UNIQUE idempotency
keys, a `version` column on expenses, `deleted_at` columns, and indexes for the main
queries. Auth.js with Google sign-in, JWT sessions. Protected app routes.
Done when: I can sign in with Google on the live URL and see my name; all tables and
constraints are visible in the DB.

CP2: Groups and invites. Groups home screen (matches the "Groups" reference screen, with
real data). Create, rename and archive groups. Members list. Invite link with a random
token and an expiry; visiting it while signed in joins the group. Shared
`requireMember(groupId)` helper used by every group-scoped action.
Done when: a second Google account joins via the link on the live site, and a
non-member gets a 404 for the group page and every group action.

CP3: Money domain layer (pure functions, no DB). `money.ts` (parse rupee input → paise,
format paise → "₹1,234.50" with Indian digit grouping), `splits.ts` (equal among selected
members, exact amounts, percentages, shares) using the largest-remainder method with ties
broken by member ID. Unit tests for known cases (₹100 / 3, ₹0.01 / 2, 33.33% splits) and
fast-check property tests: shares always sum exactly to the total, no share is negative,
results are deterministic.
Done when: all tests pass, and `grep` finds no floats or `parseFloat` in money code.

CP4: Expenses. Add, edit and soft-delete expenses with Zod-validated forms for all four
split types (matches the "Add expense" reference screen, including the live
"left to assign" line). Expense + splits + activity row written in one transaction, with a
check that splits sum to the amount. Client idempotency key (double-submit creates one
row). Optimistic locking on edit (stale version → 409 → UI shows the latest version).
Expenses tab on the group screen.
Done when: expenses can be added and edited on the live site; submitting the same
form twice creates one expense; editing in two tabs makes the second save show a
conflict. **The live link is good enough to start cold emails after this checkpoint.**

CP5: Balances and settle-up. `balances.ts`: net balance per member, computed from
expenses + settlements (no stored balance). `simplify.ts`: greedy max-debtor/max-creditor
matching with two heaps (≤ n−1 payments, O(n log n)). Balances tab with the NET line and
the settle-up list (matches the "Group" reference screen); "Record" creates a settlement
(idempotent). Overall "you owe / you are owed" summary on the home screen. Property
tests: balances always sum to zero; applying the suggested settlements makes every
balance zero; number of payments ≤ n−1.
Done when: the property tests pass, and the settle-up numbers on the live site match a
hand calculation for a 4-person example.

CP6: Audit trail and hardening. Activity tab per group (who did what, with
before/after for edits and an "undo delete" for soft-deleted expenses). An authorization
audit: every server action is listed with its membership check, and integration tests
against the test DB prove a non-member is rejected by each one. Basic rate limiting on
write actions.
Done when: the Activity tab shows every change, and the authorization tests pass for every action.

CP7: Demo mode and UX. Seed script with a realistic demo group (4 people, a trip,
~25 expenses using all split types). A "Try demo" button that gives a visitor a demo
session without Google sign-in (decide in the plan: a fresh sandbox group per visitor,
or one shared group reset on a schedule). A UI pass against `docs/design.md` on every
screen at phone and desktop widths: empty states, loading and error states, a friendly 409
conflict message.
Done when: a stranger can open the live link on a phone, tap "Try demo", and understand
the app in 30 seconds.

CP8: Quality gate. GitHub Actions CI: lint, typecheck, unit + property tests,
integration tests against a Postgres service container, build. One Playwright E2E test
of the main flow (create group → add expense → see balance → settle up). Vercel preview
deploys on PRs.
Done when: CI is green on main and on a test PR.

CP9: Measure and document. Experiments with scripts and raw output saved in
`docs/experiments/`: (1) 50 concurrent identical submits with one idempotency key →
1 expense; (2) concurrent edits → exactly one wins, others get 409; (3) balance and
settle-up time for a group with 100, 1,000 and 10,000 expenses (to back the "computed,
not stored" decision with numbers); (4) property-test case counts. Then write
`docs/architecture.md` (Mermaid diagram, request flow for "add expense"),
`docs/interview-questions.md` (40+ questions with plain-English answers, heavy on "what
happens when…"), `docs/demo.md` (runbook to demo it live), `docs/EXPERIMENTS.md`,
`docs/resume-bullets.md` (measured numbers only), and the README (what it is, live link,
screenshot/GIF, architecture, key decisions, getting started, tests, experiments, known
limitations, roadmap). Record a 60-second demo video.
Done when: every number on the resume line is backed by a file in `docs/`.

## Order and pacing

Work strictly in order, CP0 → CP9. Each checkpoint should take one to three working
sessions. If a checkpoint drags on well past that, cut from Stretch, never from tests
or docs. Cold emails start as soon as CP4 is done.

## Stretch (only after CP9)

Dark mode (the tokens are monochrome, so this is cheap). Receipt scanning (photo → draft
expense, user confirms). CSV export. Email notification when added to an expense. Offline
"add expense" queue (safe to replay because of the idempotency keys).

## Out of scope

Multiple currencies, real payments (UPI/Razorpay), native mobile app, real-time
collaborative updates.

## At the end of every checkpoint

1. Summarize what changed and which files
2. Give me exact verification steps (commands, clicks, expected results)
3. Update docs/NOTES.md and docs/decisions.md
4. Ask me 3 interview-style questions about what was just built
5. Stop and wait for my go-ahead before the next checkpoint
