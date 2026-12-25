# Resume bullets

Every number has a file behind it. Use two or three bullets, not all of them.

## One line

> **Splits**: an expense-sharing web app (Next.js, TypeScript, Postgres) with exact money handling, safe
> simultaneous edits and a one-tap demo. [Live](https://splits-ebon-two.vercel.app/) ·
> [Code](https://github.com/aozzb/splits)

## Bullets

- **Prevented duplicate and lost updates** with idempotency keys and optimistic locking: 50 identical
  requests at once save 1 expense, and of 50 simultaneous edits exactly 1 is saved.
- **Cut balance calculation from 64 ms to 11 ms** for a 1,000-expense group in a database of 1.1 million
  splits, by measuring with realistic data, finding a full-table read, and fixing it with an index and a
  query change.
- **Verified money code with property-based tests:** 19 rules checked against 19,000 random cases, so
  splits always add up to the exact paisa.
- **Built an automated check pipeline** in GitHub Actions: 236 unit tests, 149 database tests and a
  two-person browser test on every pull request.
- **Tested authorization on every server action:** the suite calls each group action as an outsider and
  fails if a new action has no test.

## Proof

| Number | Where it comes from |
|---|---|
| 50 requests, 1 expense | [1-same-request.json](experiments/1-same-request.json) |
| 50 edits, 1 saved | [2-edits-at-once.json](experiments/2-edits-at-once.json) |
| 64 ms, 1.1 million splits | [3-speed-before-fix.json](experiments/3-speed-before-fix.json), "busySite" |
| 11 ms | [3-speed.json](experiments/3-speed.json), "busySite" |
| 19 rules, 19,000 cases | [4-random-tests.json](experiments/4-random-tests.json) |
| 236 and 149 tests | [NOTES.md](NOTES.md), checkpoint 9. `npm test` and `npm run test:db` print them |

## Before you use them

- **Say "on my laptop" if asked about the times.** The database was on the same machine.
- **Don't say "the fewest payments".** The method sometimes needs one more than the minimum.
- **Don't say "thousands of users"** or anything about traffic. That was never measured.
- **Be ready to explain any bullet for two minutes.** The answers are in
  [interview-questions.md](interview-questions.md).
