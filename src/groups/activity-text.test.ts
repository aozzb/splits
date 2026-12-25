import { expect, it } from "vitest";
import { describeActivity } from "./activity-text";

const names: Record<string, string> = { a: "You", b: "Bela", c: "Chirag" };
const describe = (action: string, before: unknown, after: unknown, actorId = "a") =>
  describeActivity({ action, actorId, before, after }, (id) => names[id] ?? "Unknown");

const dinner = {
  description: "Dinner",
  amountPaise: 2400_00,
  paidBy: "a",
  expenseDate: "2020-12-24",
  splitType: "equal",
  splits: [
    { userId: "a", amountPaise: 1200_00, splitInput: null },
    { userId: "b", amountPaise: 1200_00, splitInput: null },
  ],
};
const payment = { fromUser: "b", toUser: "a", amountPaise: 500_00 };

it.each([
  ["group.created", null, { name: "Goa" }, "You created the group", undefined],
  ["group.archived", {}, {}, "You archived the group", undefined],
  ["group.restored", {}, {}, "You restored the group", undefined],
  ["member.joined", null, null, "You joined the group", undefined],
  ["invite.created", null, {}, "You created a new invite link", undefined],
  ["expense.created", null, dinner, "You added Dinner", "₹2,400.00, paid by you"],
  ["expense.deleted", dinner, null, "You deleted Dinner", "₹2,400.00, paid by you"],
  ["expense.restored", null, dinner, "You restored Dinner", "₹2,400.00, paid by you"],
  ["payment.recorded", null, payment, "You recorded a payment from Bela", "₹500.00"],
  ["payment.deleted", payment, null, "You deleted the payment from Bela to you", "₹500.00"],
])("%s", (action, before, after, text, detail) => {
  expect(describe(action, before, after)).toEqual({
    text,
    detail,
    changes: [],
    shareChanges: [],
  });
});

it("words a payment by who recorded it", () => {
  const text = (actorId: string) => describe("payment.recorded", null, payment, actorId).text;
  expect(text("b")).toBe("Bela recorded a payment to you");
  expect(text("c")).toBe("Chirag recorded that Bela paid you");
});

it("names someone else", () => {
  expect(describe("group.created", null, {}, "b").text).toBe("Bela created the group");
});

it("shows a rename", () => {
  expect(describe("group.renamed", { name: "Goa" }, { name: "Goa trip" }).changes).toEqual([
    { label: "Name", from: "Goa", to: "Goa trip" },
  ]);
});

it("shows every field and share an edit changed, and nothing else", () => {
  const after = {
    ...dinner,
    description: "Dinner and drinks",
    amountPaise: 2500_00,
    paidBy: "c",
    expenseDate: "2020-12-25",
    splitType: "exact",
    splits: [
      { userId: "a", amountPaise: 1200_00, splitInput: null },
      { userId: "c", amountPaise: 1300_00, splitInput: null },
    ],
  };
  expect(describe("expense.edited", dinner, after)).toEqual({
    text: "You edited Dinner",
    detail: undefined,
    changes: [
      { label: "Description", from: "Dinner", to: "Dinner and drinks" },
      { label: "Amount", from: "₹2,400.00", to: "₹2,500.00" },
      { label: "Paid by", from: "You", to: "Chirag" },
      { label: "Date", from: "24 Dec 2020", to: "25 Dec 2020" },
      { label: "Split", from: "Equal", to: "Exact" },
    ],
    shareChanges: [
      { label: "Bela", from: "₹1,200.00", to: "not included" },
      { label: "Chirag", from: "not included", to: "₹1,300.00" },
    ],
  });
});

it("lists your share first, then the others by name", () => {
  const splits = ["c", "b", "a"].map((userId) => ({ userId, amountPaise: 800_00 }));
  const { shareChanges } = describe("expense.edited", dinner, { ...dinner, splits });
  expect(shareChanges.map((change) => change.label)).toEqual(["You", "Bela", "Chirag"]);
});

it("explains an edit that moved no money", () => {
  const shares = (n: number) => ({
    ...dinner,
    splitType: "shares",
    splits: dinner.splits.map((split) => ({ ...split, splitInput: n })),
  });
  expect(describe("expense.edited", shares(1), shares(2)).detail).toMatch(/No amounts changed/);
});

it.each([
  ["something.new", null, null],
  ["expense.edited", { description: "Half a row" }, null],
  ["expense.created", null, null],
  ["payment.recorded", null, { amountPaise: "12" }],
  ["group.renamed", null, null],
])("still shows a row it can't read: %s", (action, before, after) => {
  expect(describe(action, before, after).text).toBe("You made a change");
});
