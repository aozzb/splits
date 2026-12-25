# Experiments

Four measurements, each answering one question. Run them with `npm run experiments`. It needs Docker,
and the raw output is replaced in [`docs/experiments/`](experiments/).

**Measured on:** a laptop with an AMD Ryzen 5 7530U and 15 GB of memory, Node 22, and Postgres 17 in
Docker on the same machine. The live site adds network time between the visitor, the app and the
database, so it is slower.

## 1. Does a repeated request save twice?

50 identical "add expense" requests at the same moment, with the same idempotency key. 20 rounds.

| | Expenses saved |
|---|---|
| Same key (every one of the 20 rounds) | **1** |
| A different key each, for comparison | 50 |

The other 49 requests got the expense that was already saved, not an error. The second row shows that it
is the key that prevents the copies.

These requests call the saving code directly, with 50 database connections. Through the website, the
rate limit would refuse one person's requests after 30.

Raw output: [`1-same-request.json`](experiments/1-same-request.json)

## 2. Can two edits overwrite each other?

50 people save different edits of the same version of one expense at the same moment. 20 rounds.

| Every round | |
|---|---|
| Saved | **1** |
| Refused, because someone else changed it | 49 |
| Saved amount is the winner's | Yes |
| Splits still add up to the amount | Yes |
| Edits in the activity log | 1 |

Refused people see a message and the latest version. It is a normal page message, not an HTTP 409.

Raw output: [`2-edits-at-once.json`](experiments/2-edits-at-once.json)

## 3. Is it fast enough to work out balances every time?

Balances are never stored, so every page view adds up all the expenses. This measures that, in a group
of 10 people where everyone shares every expense. "Busy site" means 100 other groups with 1,000 expenses
each are in the same database: 1.1 million splits in all.

### What it found

The first run showed a problem. A group got slower because of **other groups'** data: Postgres often read
every split on the site to find the ones it needed. The fix was an index on the splits' group, and
filtering the splits by group as well.

| Expenses in the group | Before, quiet site | Before, busy site | After, quiet site | After, busy site |
|---|---|---|---|---|
| 100 | 15 ms | 25 ms | 5 ms | **5 ms** |
| 1,000 | 20 ms | 64 ms | 10 ms | **11 ms** |
| 10,000 | 56 ms | 132 ms | 58 ms | **59 ms** |

These are medians of 200 runs. After the fix, on the busy site, 95 of every 100 runs took less than 6,
13 and 76 ms.

- **The size of the rest of the site no longer matters.** Quiet and busy take the same time.
- **Working out the payments takes almost nothing:** the median is under 0.1 ms at every size.
- **10,000 expenses is far more than a group of friends will have.** Storing balances would save a few
  milliseconds and add a second copy that could be wrong.

### What it doesn't show

- It doesn't include drawing the page or any network time.
- Requests ran one at a time. It says nothing about many visitors at once.

Raw output: [`3-speed-before-fix.json`](experiments/3-speed-before-fix.json),
[`3-speed.json`](experiments/3-speed.json)

## 4. How many random cases do the money tests try?

Random tests check a rule, such as "the parts always add up to the total", with made-up amounts. This
counts what fast-check really ran.

| | |
|---|---|
| Rules checked | **19** |
| Random cases | **19,000** (1,000 for each) |
| Failures | 0 |

New random values are used every time, so each run on GitHub tries different ones. Passing many cases is
strong evidence, not a proof.

Raw output: [`4-random-tests.json`](experiments/4-random-tests.json)
