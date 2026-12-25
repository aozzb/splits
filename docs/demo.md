# Demo guide

## Before you start

1. Open https://splits-ebon-two.vercel.app/health. It should say "Connected". This also wakes the
   database, which can sleep when nobody has used it for a while.
2. Open the site in a **private window**, so you start signed out.
3. Make the window phone-sized, or use your phone.
4. Tap "Try demo" once to check it, then sign out. Each try gives you a fresh trip.

## The 60-second walkthrough

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Show the sign-in page. Tap "Try demo" | "This is Splits. It keeps track of shared expenses. Anyone can try it without an account." |
| 0:08 | Point at the balances | "Four friends went to Goa. This shows who gets money back, who owes, and which payments would settle everything." |
| 0:18 | Tap "Add expense". Type 1000 and "Taxi" | "I'll add a taxi for a thousand rupees." |
| 0:25 | Untick one person, so three are left | "Split three ways, that doesn't divide evenly. One person pays one paisa more, so it still adds up exactly." |
| 0:34 | Save, then open Balances | "The balances update. They're worked out from the expenses every time, so they can't be out of date." |
| 0:41 | Tap "Record" beside a payment, then save | "When someone pays, I record it, and that debt is gone." |
| 0:48 | Open Activity. Scroll to "Priya Shah edited Seafood dinner" | "Every change is logged, with old and new values. Deleted expenses can be restored." |
| 0:55 | Stop scrolling | "If two people edit the same expense, nobody's change is silently lost. The code and tests are on GitHub." |

Practise it twice before an interview. If they ask a question, stop and answer it. You can pick up at
any row.

## Showing it live in an interview

Start with the walkthrough, then show one of these:

- **Two people editing at once.** Use the demo in two tabs of the same private window. Open the same
  expense in both. Save a change in the first, then in the second. The second says "Someone else edited
  this expense. Showing the latest version."
- **Undo.** Delete an expense, look at the balances, then press "Undo" in Activity. They go back to
  exactly what they were.
- **The tests.** Open the Actions tab on GitHub and show the three jobs.
- **The slow query.** Open [EXPERIMENTS.md](EXPERIMENTS.md) and explain the before and after table.

## If something goes wrong

| Problem | Do this |
|---|---|
| "The demo is busy" | 30 demos were started in the last hour. Sign in with Google instead |
| "Page not loaded" | Press "Try again". Then check `/health` |
| `/health` says "Not connected" | Check Neon's dashboard. Meanwhile, use the local copy |
| No internet | Show the GIF in the README. Save a copy on your computer beforehand |

**Local copy, ready as a backup:** start Docker Desktop, then run `docker compose up -d` and
`npm run dev`, and open http://localhost:3000. "Try demo" works there too. Google sign-in needs internet.
