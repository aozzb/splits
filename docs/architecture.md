# Architecture

## The big picture

```mermaid
flowchart TD
    browser["Browser"]
    subgraph vercel["Vercel, Singapore"]
        pages["Pages<br/>src/app"]
        actions["Server actions<br/>expenses, groups, settlements"]
        access["Access checks and rate limit<br/>src/auth"]
        data["Database code<br/>data.ts in each feature"]
        domain["Money rules<br/>src/domain"]
    end
    google["Google sign-in"]
    neon[("Postgres on Neon,<br/>Singapore")]

    browser -->|opens a page| pages
    browser -->|sends a change| actions
    browser <-->|signs in| google
    pages --> access
    actions --> access
    pages --> data
    actions --> data
    data --> domain
    pages --> domain
    access --> neon
    data --> neon
```

Pages read, server actions write, and both check access first. There is no separate API.

| Part | Job | Rule |
|---|---|---|
| `src/domain` | Money, splits, balances, settle-up | No database and no Next.js. Lint enforces it |
| `src/auth` | Who you are, and whether you are in the group | Every page and action calls it first |
| `actions.ts` | Checks the request and picks the reply | Trusts nothing the browser sends |
| `data.ts` | Reads and writes | One transaction for each change |
| `src/app` | Pages | Only show data |

## What happens when you add an expense

```mermaid
sequenceDiagram
    actor You
    participant Form as Form (browser)
    participant Action as createExpenseAction
    participant Data as createExpense
    participant DB as Postgres

    You->>Form: Type the amount and choose a split
    Form->>Form: Show each share, using src/domain
    You->>Form: Save
    Form->>Action: Group, idempotency key, what you typed
    Action->>DB: Signed in? In this group?
    Action->>DB: Under 30 changes this minute?
    Action->>Action: Check the input with Zod
    Action->>Data: Save it
    Data->>DB: Start a transaction and lock the group
    Data->>Data: Work out the split again
    Data->>DB: Is everyone in the split a member?
    Data->>DB: Has this key been used?
    Data->>DB: Save the expense, splits and log row
    Data->>DB: Commit
    Action-->>Form: Go back to the group
    Form-->>You: The new expense in the list
```

Why each step is there:

1. **The server works out the split again** because anyone can send a request with any numbers. The
   browser's version is only for show. Both use the same code, so they agree.
2. **The group is locked** so that changes to one group take turns. Other groups are not affected.
3. **The key is looked up** so that a double tap, or trying again after a lost reply, returns the first
   expense instead of adding another.
4. **One transaction** means that the expense, its splits and the log row are all saved, or none are.

## Three protections, three problems

| Protection | Stops | Where |
|---|---|---|
| Idempotency key | The same request being saved twice | Adding expenses, recording payments |
| Version number | Two edits overwriting each other | Editing, deleting and restoring expenses |
| Debt check | Paying more than is owed | Recording payments |

## The data

```mermaid
erDiagram
    users ||--o{ group_members : "is in"
    groups ||--o{ group_members : "has"
    groups ||--o{ invites : "has"
    groups ||--o{ expenses : "has"
    expenses ||--|{ expense_splits : "is split into"
    groups ||--o{ settlements : "has"
    groups ||--o{ activity_log : "has"
```

- **Money is `BIGINT` paise.** ₹12.50 is stored as 1250.
- **Balances are not in the diagram** because they are not stored. For each person, a balance is
  paid − owed + sent − received.
- **The database checks the rules too:** amounts above zero, unique keys, and that everyone in an expense
  is a member of its group.
- **Expenses and payments are never really deleted,** only marked. The one exception is expired demos.
- Two more tables: `accounts` links Google sign-ins, and `write_limits` counts recent changes.

## Where to read more

- [Decisions](decisions.md): the alternatives, and what each choice costs
- [Authorization](authorization.md): every action and its check
- [Experiments](EXPERIMENTS.md): the measurements
- [Build notes](NOTES.md): how each part was built, and what went wrong
