import { z } from "zod";
import { formatPaise } from "@/domain/money";
import { formatDay } from "@/lib/dates";
import { midSentence } from "./member-name";

// Turns a row of the activity log into words. The log keeps ids and paise, so names are
// always current and the wording can change without touching old rows.

export type Entry = { action: string; actorId: string; before: unknown; after: unknown };
export type Change = { label: string; from: string; to: string };
export type Description = {
  text: string;
  detail?: string;
  changes: Change[];
  shareChanges: Change[];
};

const groupSchema = z.object({ name: z.string() });
const paymentSchema = z.object({ fromUser: z.string(), toUser: z.string(), amountPaise: z.int() });
const expenseSchema = z.object({
  description: z.string(),
  amountPaise: z.int(),
  paidBy: z.string(),
  expenseDate: z.string(),
  splitType: z.enum(["equal", "exact", "percent", "shares"]),
  splits: z.array(z.object({ userId: z.string(), amountPaise: z.int() })),
});
type Expense = z.infer<typeof expenseSchema>;

const SPLIT_NAMES = { equal: "Equal", exact: "Exact", percent: "Percent", shares: "Shares" };

export function describeActivity(
  { action, actorId, before, after }: Entry,
  nameOf: (id: string) => string,
): Description {
  const say = (words: string, more: Partial<Description> = {}): Description => ({
    text: `${nameOf(actorId)} ${words}`,
    changes: [],
    shareChanges: [],
    ...more,
  });
  // A row this version can't read should still show up, not break the whole page.
  const unknown = say("made a change");
  const middle = (id: string) => midSentence(nameOf(id));

  switch (action) {
    case "group.created":
      return say("created the group");
    case "group.archived":
      return say("archived the group");
    case "group.restored":
      return say("restored the group");
    case "group.renamed": {
      const [from, to] = [groupSchema.safeParse(before), groupSchema.safeParse(after)];
      if (!from.success || !to.success) return unknown;
      return say("renamed the group", {
        changes: [{ label: "Name", from: from.data.name, to: to.data.name }],
      });
    }
    case "member.joined":
      return say("joined the group");
    case "invite.created":
      return say("created a new invite link");

    case "expense.created":
    case "expense.deleted":
    case "expense.restored": {
      const expense = expenseSchema.safeParse(action === "expense.deleted" ? before : after);
      if (!expense.success) return unknown;
      const { description, amountPaise, paidBy } = expense.data;
      const verb = { "expense.created": "added", "expense.deleted": "deleted" }[action as string];
      return say(`${verb ?? "restored"} ${description}`, {
        detail: `${formatPaise(amountPaise)}, paid by ${middle(paidBy)}`,
      });
    }
    case "expense.edited": {
      const [from, to] = [expenseSchema.safeParse(before), expenseSchema.safeParse(after)];
      if (!from.success || !to.success) return unknown;
      const changes = expenseChanges(from.data, to.data, nameOf);
      const shareChanges = splitChanges(from.data, to.data, nameOf);
      const sameAmounts = changes.length === 0 && shareChanges.length === 0;
      return say(`edited ${from.data.description}`, {
        changes,
        shareChanges,
        // For example 1 and 1 shares changed to 2 and 2.
        detail: sameAmounts ? "The split was entered differently. No amounts changed." : undefined,
      });
    }

    case "payment.recorded":
    case "payment.deleted": {
      const payment = paymentSchema.safeParse(action === "payment.deleted" ? before : after);
      if (!payment.success) return unknown;
      const { fromUser, toUser, amountPaise } = payment.data;
      const words =
        action === "payment.deleted"
          ? `deleted the payment from ${middle(fromUser)} to ${middle(toUser)}`
          : actorId === fromUser
            ? `recorded a payment to ${middle(toUser)}`
            : actorId === toUser
              ? `recorded a payment from ${middle(fromUser)}`
              : `recorded that ${middle(fromUser)} paid ${middle(toUser)}`;
      return say(words, { detail: formatPaise(amountPaise) });
    }
    default:
      return unknown;
  }
}

function expenseChanges(from: Expense, to: Expense, nameOf: (id: string) => string): Change[] {
  const show = (label: string, text: (expense: Expense) => string) => ({
    label,
    from: text(from),
    to: text(to),
  });
  return [
    show("Description", (e) => e.description),
    show("Amount", (e) => formatPaise(e.amountPaise)),
    show("Paid by", (e) => nameOf(e.paidBy)),
    show("Date", (e) => formatDay(e.expenseDate)),
    show("Split", (e) => SPLIT_NAMES[e.splitType]),
  ].filter((change) => change.from !== change.to);
}

function splitChanges(from: Expense, to: Expense, nameOf: (id: string) => string): Change[] {
  const shareOf = (expense: Expense, userId: string) => {
    const split = expense.splits.find((s) => s.userId === userId);
    return split ? formatPaise(split.amountPaise) : "not included";
  };
  const people = new Set([...from.splits, ...to.splits].map((split) => split.userId));
  return [...people]
    .map((id) => ({ label: nameOf(id), from: shareOf(from, id), to: shareOf(to, id) }))
    .filter((change) => change.from !== change.to)
    .toSorted(
      (a, b) =>
        Number(b.label === "You") - Number(a.label === "You") || a.label.localeCompare(b.label),
    );
}
