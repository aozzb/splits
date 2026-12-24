import { describe, expect, it } from "vitest";
import { emptyForm, evaluate, formFromExpense, tidyAmount, type FormValues } from "./form";

const base = emptyForm(["a", "b", "c", "d"], "a", "2026-12-24");
const form = (changes: Partial<FormValues>): FormValues => ({
  ...base,
  description: "Scuba diving deposit",
  amount: "2,400.00",
  ...changes,
});
const typed = (type: "exact" | "percent" | "shares", values: Record<string, string>) => ({
  splitType: type,
  typed: { ...base.typed, [type]: values },
});

describe("evaluate", () => {
  it("matches the reference screen: ₹150 left to assign", () => {
    const result = evaluate(form(typed("exact", { a: "600", b: "600", c: "600", d: "450" })));
    expect(result.status).toEqual({
      ok: false,
      text: "₹150.00 left to assign",
      detail: "Assigned ₹2,250.00 of ₹2,400.00",
    });
    expect(result.input).toBeNull();
  });

  it("shows when too much is assigned", () => {
    const { status } = evaluate(form(typed("exact", { a: "2450" })));
    expect(status).toMatchObject({
      text: "₹50.00 over",
      detail: "Assigned ₹2,450.00 of ₹2,400.00",
    });
  });

  it("counts percentages in percent", () => {
    const { status } = evaluate(
      form({
        included: ["a", "b", "c"],
        ...typed("percent", { a: "33.33", b: "33.33", c: "33.33" }),
      }),
    );
    expect(status).toMatchObject({
      text: "0.01% left to assign",
      detail: "Assigned 99.99% of 100%",
    });
  });

  it("is ready to send once everything adds up", () => {
    const result = evaluate(form({ included: ["a", "b", "c"] }));
    expect(result.status).toMatchObject({ ok: true, text: "Adds up ✓" });
    expect(result.parts).toEqual({ a: 80_000, b: 80_000, c: 80_000 });
    expect(result.input).toEqual({
      description: "Scuba diving deposit",
      amountPaise: 240_000,
      paidBy: "a",
      expenseDate: "2026-12-24",
      split: { type: "equal", userIds: ["a", "b", "c"] },
    });
  });

  it("ignores what was typed for someone who is not included", () => {
    const result = evaluate(form({ included: ["a"], ...typed("exact", { a: "2400", b: "abc" }) }));
    expect(result.input?.split).toEqual({
      type: "exact",
      entries: [{ userId: "a", value: 240_000 }],
    });
  });

  it.each<[string, Partial<FormValues>]>([
    ["no description", { description: "  " }],
    ["no date", { expenseDate: "" }],
    ["no amount", { amount: "" }],
    ["a zero amount", { amount: "0" }],
    ["an unreadable amount", { amount: "1,50" }],
    ["nobody included", { included: [] }],
    ["an unreadable part", typed("exact", { a: "2400", b: "x" })],
    ["no shares", typed("shares", { a: "0" })],
  ])("can't be saved with %s", (_, changes) => {
    expect(evaluate(form(changes)).input).toBeNull();
  });

  it("explains a bad amount but stays quiet about an empty one", () => {
    expect(evaluate(form({ amount: "" })).amountError).toBeUndefined();
    expect(evaluate(form({ amount: "1.234" })).amountError).toBe("Use at most two decimals.");
    expect(evaluate(form({ amount: "0" })).amountError).toBe("Enter an amount above zero.");
  });

  it("marks the field that can't be read", () => {
    expect(evaluate(form(typed("shares", { a: "1", b: "1.5" }))).invalidIds).toEqual(["b"]);
  });
});

describe("formFromExpense", () => {
  const saved = {
    description: "Dinner",
    amountPaise: 100_00,
    paidBy: "b",
    expenseDate: "2026-12-01",
  };
  const split = (userId: string, amountPaise: number, splitInput: number | null) => ({
    userId,
    amountPaise,
    splitInput,
  });

  it.each([
    {
      ...saved,
      splitType: "equal" as const,
      splits: [split("a", 5000, null), split("b", 5000, null)],
    },
    {
      ...saved,
      splitType: "exact" as const,
      splits: [split("a", 10_000, null), split("b", 0, null)],
    },
    {
      ...saved,
      splitType: "percent" as const,
      splits: [split("a", 3333, 3333), split("b", 6667, 6667)],
    },
    { ...saved, splitType: "shares" as const, splits: [split("a", 6667, 2), split("b", 3333, 1)] },
  ])("opens and re-saves a $splitType split without changing it", (expense) => {
    const { input, parts } = evaluate(formFromExpense(expense, ["a", "b", "c"]));
    expect(input).toMatchObject({ ...saved, split: { type: expense.splitType } });
    expect(parts).toEqual(Object.fromEntries(expense.splits.map((s) => [s.userId, s.amountPaise])));
  });
});

it("tidies amounts it can read", () => {
  expect(tidyAmount("2400")).toBe("2,400.00");
  expect(tidyAmount("abc")).toBe("abc");
  expect(tidyAmount("")).toBe("");
});
