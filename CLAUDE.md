# Splits: instructions for Claude Code

Splits is a Splitwise-style web app: groups record shared expenses, the app tracks
exact balances in rupees and paise, and suggests a short list of payments to settle up.
It is a full-stack portfolio project.

- **Scope and checkpoints:** `docs/plan.md` (source of truth). Work on one checkpoint at a time.
- **UI:** `docs/design.md` and the reference screens in `docs/design/`. All UI follows them.

The owner is not writing the code by hand. They will learn the project from the
docs you write, so documentation quality matters as much as the code.

## Stack (fixed, do not change without asking)

- Next.js (App Router) + TypeScript (strict), deployed on Vercel
- Postgres: local Docker Postgres for dev and tests; Neon for production
- Drizzle ORM + drizzle-kit migrations, using a TCP driver (`postgres` / postgres.js)
  so interactive transactions work (Neon's HTTP driver can't do them)
- Auth.js (NextAuth v5) with Google provider, JWT sessions, Drizzle adapter
- Zod for all input validation (schemas shared by client and server)
- Tailwind CSS with the tokens from `docs/design.md` as CSS variables; fonts via `next/font/google`
- Vitest (unit), fast-check (property tests), Playwright (one E2E flow)
- GitHub Actions for CI

## Non-negotiable rules

1. **Money is integer paise everywhere.** Never use floats or `parseFloat` for money.
   DB columns are `BIGINT` (Drizzle `bigint(..., { mode: 'number' })`). Convert to
   rupees only in display formatting (`src/domain/money.ts`).
2. **Domain logic is pure.** `src/domain/*` (money, splits, balances, simplify) has no
   imports from Next.js, Drizzle or the DB: plain values in, plain values out, fully unit-tested.
3. **Every server action / route handler** must validate input with Zod, get the
   session, and check that the user is a member of the group being touched. No
   exceptions. Use one shared helper (`requireMember(groupId)`).
4. **Multi-row writes happen in one transaction** (e.g. expense + its splits + activity log).
5. **Expenses and settlements** use a client-generated idempotency key (UNIQUE), and
   expenses use optimistic locking (`version` column, `WHERE id = ? AND version = ?`).
6. **Soft delete only** for expenses and settlements (`deleted_at`). Every write also
   writes an `activity_log` row with before/after JSON.
7. **Never edit a migration that has already been applied.** Create a new one.
8. **Never read, print or commit secrets.** `.env*` stays out of git; only `.env.example`
   is committed, with placeholder values.
9. **No new dependency without a one-line reason** in your plan.
10. **UI follows `docs/design.md` exactly.** Use only its tokens (no raw hex values in
    components), and nothing from its banned list. When building a screen that has a
    reference image in `docs/design/`, match it. If the design doc doesn't cover something,
    propose a choice in your plan instead of improvising.
11. Keep it simple. If something in the plan seems over-engineered or wrong, say so
    before building it.

## How to run a checkpoint

When asked to start checkpoint N:

1. Read `docs/plan.md` (checkpoint N), the last entry in `docs/NOTES.md`, `docs/decisions.md`,
   and `docs/design.md` if the checkpoint touches UI.
2. **Plan first, do not code yet.** Reply with: files to create/change, schema changes,
   any new dependency (and why), decisions you need to make, and how we will verify it.
   Wait for approval.
3. Implement. Add comments only where the *why* isn't obvious.
4. Run `npm run lint`, `npm run typecheck`, `npm test` (and the build if config changed).
   Fix failures before reporting.
5. Update docs (formats below): append to `docs/NOTES.md`, add entries to `docs/decisions.md`.
6. Report back with:
   - a short summary and the files changed
   - **exact verification steps** for the owner (commands, plus what to click on localhost
     and, once deployed, on the live URL), with the expected result for each
   - anything the owner must do by hand (accounts, keys, dashboard settings), step by step
   - **3 interview-style questions** about what was just built
7. **Stop.** Wait for the owner's answers and go-ahead. If an answer is wrong or vague,
   explain the correct answer plainly and add the question and answer to the NOTES entry.
8. Suggest a commit message in the form `CP<N>: <what was built>`.

## Documentation formats

### `docs/NOTES.md`: one entry per checkpoint, appended

```md
## CHECKPOINT N: <name>

- **Built:** what now exists, in plain English (3–6 lines).
- **How it works:** a short walkthrough of the main flow, step by step, as if
  explaining to someone who has never seen the code.
- **Read the code in this order:** 3–6 files, one line each on what to look at.
- **Files:** created / changed.
- **Problems encountered:** what broke and how it was fixed (real issues only).
- **Verified:** what was tested and the actual results.
- **Known gaps (deferred):** anything intentionally left for a later checkpoint.
- **Interview questions:** the 3 questions, and once discussed, the short correct answers.
```

### `docs/decisions.md`: running log, grouped by checkpoint

```md
## CP<N> <name>

### <Decision title>
- **What:** the choice.
- **Options considered:** the realistic alternatives.
- **Why:** the reason, specific to this project.
- **Trade-off:** what we give up.
```

### End-of-project docs (CP9 only)

`docs/architecture.md`, `docs/interview-questions.md`, `docs/demo.md`,
`docs/EXPERIMENTS.md`, `docs/resume-bullets.md`, and the `README.md`. See CP9 in the plan.
Resume bullets use **measured numbers only**.

## Commands

- `docker compose up -d`: local Postgres (dev DB + test DB)
- `npm run dev`: app on http://localhost:3000
- `npm run db:generate` / `npm run db:migrate`: drizzle-kit
- `npm run test:db`: database tests (wipes `splits_test`; needs Docker)
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`
- `npm run experiments`: the CP9 measurements (needs Docker; replaces `docs/experiments/`)
