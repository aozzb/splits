# Splits

A web app for sharing expenses with friends. Record who paid, see who owes whom, and settle up.

**[Try it live](https://splits-ebon-two.vercel.app/)**: tap "Try demo". No account is needed, and you
get your own sample trip.

<img src="docs/images/demo.gif" alt="Starting the demo, adding an expense split by shares, recording a payment, and viewing the activity log" width="300">

## What it does

- Groups with invite links
- Expenses split equally, by exact amounts, by percentages or by shares
- Balances, and a short list of payments that clears them
- An activity log with old and new values, and undo for deleted expenses
- Light and dark mode

<p>
  <img src="docs/images/balances.png" alt="Balances and suggested payments" width="250">
  <img src="docs/images/add-expense.png" alt="Adding an expense split by shares" width="250">
  <img src="docs/images/activity.png" alt="Activity log showing an edited amount" width="250">
</p>

## The interesting part

The features are ordinary. The work went into never getting the money wrong:

- **Exact amounts.** Money is whole paise, never decimals. When an amount doesn't divide evenly, the
  leftover paise are handed out so that the parts always add up to the total.
- **A double tap saves once.** Each form sends a unique key. 50 identical requests at the same moment
  save 1 expense.
- **No lost edits.** When 50 people save an edit of the same version at once, 1 wins. The other 49 are
  told that someone else changed it.
- **Balances are worked out, never stored,** so they can't disagree with the expenses.
- **Every change is logged** in the same transaction as the change itself.
- **Access is tested, not assumed.** A test calls every group action as an outsider, and fails if a new
  action is missing from its list.

## Measured, not guessed

| Question | Result |
|---|---|
| 50 identical requests at once, 20 rounds | 1 expense saved every time |
| 50 edits of one version at once, 20 rounds | 1 saved and 49 refused every time |
| Random tests of the money code | 19 rules, 19,000 random cases, 0 failures |
| Balances for a group with 1,000 expenses | 11 ms (it was 64 ms before a fix this test led to) |
| Balances for a group with 10,000 expenses | 59 ms |

Times are medians on a laptop, with the database on the same machine and 1.1 million splits in it.
The live site adds network time. [Experiments](docs/EXPERIMENTS.md) explains each one and links to the
raw output.

## How it is built

Next.js (App Router) and TypeScript, Postgres with Drizzle, Auth.js with Google sign-in, Zod and
Tailwind CSS. It runs on Vercel and Neon.

```mermaid
flowchart LR
    browser["Browser"] --> app["Next.js on Vercel<br/>pages and server actions"]
    app --> access["Access checks<br/>and rate limit"]
    access --> rules["Money rules<br/>plain functions"]
    access --> db[("Postgres<br/>on Neon")]
```

Every group page and every change to a group passes the access checks first. The money rules never touch
the database, so they can be tested on their own.

```
src/domain/       money, splits, balances and settle-up: plain functions, no database
src/expenses/     each feature: database code, server actions and forms
src/groups/
src/settlements/
src/auth/         who you are, which groups you are in, and the rate limit
src/app/          the pages
```

[Architecture](docs/architecture.md) has the detailed diagrams and follows one "add expense" from tap to database.

## Key decisions

- **Optimistic locking instead of "last save wins",** which silently loses someone's change.
- **A fast settle-up method that isn't always minimal.** It never needs more than one payment fewer
  than the number of people. Finding the true minimum gets very slow for large groups.
- **404 for outsiders,** so nobody can find out which groups exist.
- **The rate limit lives in Postgres,** because the copies of the app on Vercel don't share memory.

[All decisions](docs/decisions.md), with the alternatives and what each one costs.

## Run it yourself

You need Node 22.13 or newer, and Docker.

```bash
git clone https://github.com/aozzb/splits.git
cd splits
npm install
cp .env.example .env.local
docker compose up -d --wait
npm run db:migrate
npm run dev
```

Open http://localhost:3000 and tap "Try demo". Google sign-in also needs your own OAuth client, whose
ID and secret go in `.env.local`.

## Tests

| Command | What it runs |
|---|---|
| `npm test` | 236 unit tests, including the random tests |
| `npm run test:db` | 149 tests against a real Postgres |
| `npm run build`, then `npm run test:e2e` | Two people sharing an expense in a real browser. Run `npx playwright install chromium` once first |
| `npm run experiments` | The measurements above |

GitHub Actions runs everything except the experiments on each push to main and each pull request.

## Known limitations

- The suggested payments are sometimes one more than the minimum.
- Nobody can leave a group or be removed from one.
- If two people edit an expense, the second has to type their change again.
- Deleted payments can't be restored, only recorded again.
- One currency, and no real payments: it only records them.

## Next

CSV export, reading an expense from a photo of a receipt, and adding expenses offline.
