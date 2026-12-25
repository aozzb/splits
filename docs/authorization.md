# Who can do what

Anyone can call a server action directly over HTTP, without using our pages. So each action
checks access itself. `src/auth/access.db.test.ts` calls every one of them as an outsider and
signed out, and fails if an action is missing from its list.

There are no roles: every member of a group can do everything in it.

| Action | Check | Rate limited |
|---|---|---|
| `renameGroupAction` | `requireMember` | Yes |
| `archiveGroupAction` | `requireMember` | Yes |
| `restoreGroupAction` | `requireMember` | Yes |
| `replaceInviteAction` | `requireMember` | Yes |
| `createExpenseAction` | `requireMember` | Yes |
| `updateExpenseAction` | `requireMember` | Yes |
| `deleteExpenseAction` | `requireMember` | Yes |
| `restoreExpenseAction` | `requireMember` | Yes |
| `recordPaymentAction` | `requireMember` | Yes |
| `deletePaymentAction` | `requireMember` | Yes |
| `createGroupAction` | `requireUser`: there is no group yet | Yes |
| `joinGroupAction` | `requireUser` and a working invite link | Yes |
| `openInviteLinkAction` | `requireUser` | No, it changes nothing |
| Try demo | None needed: it only makes a new demo user | 30 an hour, for the whole site |
| Sign in, sign out | None needed: they touch no group | No |

- **`requireUser`** sends signed-out people to the sign-in page.
- **`requireMember`** does that too, then answers 404 to anyone outside the group. A group that
  doesn't exist gives the same 404, so an outsider can't find out which groups are real.
- **Expense and payment ids** are always looked up together with the group id. Sending your own
  group's id with someone else's expense id finds nothing.
- **Group pages** all call `requireMember` too, and the same test file checks them.
- **Route handlers:** the only one is Auth.js's own, for signing in.

## Demo visitors

- A demo visitor is a normal user with an end time (`demo_expires_at`). The same checks apply, so
  one visitor can't open another's trip or a real group.
- They can't create invite links or join groups, so no group ever mixes demo and real people.
- After 24 hours `getCurrentUser` treats them as signed out, even before their data is deleted.

## Adding an action

1. Call `requireMember(groupId)` first, then `limitChanges`, then check the input with Zod.
2. Add it to `memberActions` in `src/auth/access.db.test.ts`. The tests fail until you do.
3. Add a row to the table above.
