import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { netBalances, type Balance, type Totals } from "./balances";
import { Heap } from "./heap";
import { MAX_AMOUNT_PAISE } from "./money";
import { largestPayment, simplifyDebts } from "./simplify";
import { splitExpense } from "./splits";

const RUNS = { numRuns: 1000 };

/** Applies payments the way a recorded payment changes balances. */
function pay(balances: Balance[], payments: ReturnType<typeof simplifyDebts>) {
  const after = new Map(balances.map((b) => [b.userId, b.balancePaise]));
  for (const { fromUser, toUser, amountPaise } of payments) {
    after.set(fromUser, after.get(fromUser)! + amountPaise);
    after.set(toUser, after.get(toUser)! - amountPaise);
  }
  return [...after.values()];
}
const list = (values: Record<string, number>): Balance[] =>
  Object.entries(values).map(([userId, balancePaise]) => ({ userId, balancePaise }));

describe("known cases", () => {
  it("matches the reference screen: 4 people, 3 payments", () => {
    const balances = list({ aj: 245_000, an: 118_050, kb: -80_000, ro: -283_050 });
    expect(simplifyDebts(balances)).toEqual([
      { fromUser: "ro", toUser: "aj", amountPaise: 245_000 },
      { fromUser: "kb", toUser: "an", amountPaise: 80_000 },
      { fromUser: "ro", toUser: "an", amountPaise: 38_050 },
    ]);
  });

  it("matches a trip worked out by hand", () => {
    // Asha paid ₹4,000 and Bala ₹1,200, both split equally between four: ₹1,300 each.
    // Then Chitra paid Asha ₹500.
    const row = (userId: string, paidPaise: number, sentPaise = 0, receivedPaise = 0): Totals => ({
      userId,
      paidPaise,
      owedPaise: 1_300_00,
      sentPaise,
      receivedPaise,
    });
    const balances = netBalances([
      row("asha", 4_000_00, 0, 500_00),
      row("bala", 1_200_00),
      row("chitra", 0, 500_00),
      row("dev", 0),
    ]);
    expect(balances).toEqual(
      list({ asha: 2_200_00, bala: -100_00, chitra: -800_00, dev: -1_300_00 }),
    );
    expect(simplifyDebts(balances)).toEqual([
      { fromUser: "dev", toUser: "asha", amountPaise: 1_300_00 },
      { fromUser: "chitra", toUser: "asha", amountPaise: 800_00 },
      { fromUser: "bala", toUser: "asha", amountPaise: 100_00 },
    ]);
  });

  it("suggests nothing when everyone is settled", () => {
    expect(simplifyDebts([])).toEqual([]);
    expect(simplifyDebts(list({ a: 0, b: 0 }))).toEqual([]);
  });

  it("does not always find the fewest payments (a known limit)", () => {
    // b and c cancel out, and d can be paid by a and e: 3 payments. This method finds 4.
    const balances = list({ a: -300, b: 400, c: -400, d: 600, e: -300 });
    expect(simplifyDebts(balances)).toHaveLength(4);
  });

  it("refuses balances that do not add up to zero, or are not whole paise", () => {
    expect(() => simplifyDebts(list({ a: 1 }))).toThrow(RangeError);
    expect(() => simplifyDebts(list({ a: 0.5, b: -0.5 }))).toThrow(RangeError);
  });

  it.each([
    ["ro", "aj", 100],
    ["ro", "an", 50],
    ["aj", "ro", 0],
    ["an", "aj", 0],
    ["ro", "nobody", 0],
  ])("%s can pay %s at most %i", (from, to, expected) => {
    expect(largestPayment(list({ aj: 200, an: 50, kb: -150, ro: -100 }), from, to)).toBe(expected);
  });
});

describe("rules that hold for any group", () => {
  const ids = fc.uniqueArray(fc.uuid(), { minLength: 2, maxLength: 15 });

  // Small amounts make ties and exact matches common; large ones test the range.
  const balances = fc
    .tuple(ids, fc.constantFrom(5, 1_000, MAX_AMOUNT_PAISE))
    .chain(([userIds, max]) =>
      fc
        .array(fc.integer({ min: -max, max }), {
          minLength: userIds.length - 1,
          maxLength: userIds.length - 1,
        })
        .map((values) => {
          const all = [...values, 0 - values.reduce((a, b) => a + b, 0)];
          return userIds.map((userId, i) => ({ userId, balancePaise: all[i]! }));
        }),
    );

  it("paying the suggestions brings every balance to zero", async () => {
    await fc.assert(
      fc.property(balances, (group) => {
        expect(pay(group, simplifyDebts(group)).every((balance) => balance === 0)).toBe(true);
      }),
      RUNS,
    );
  });

  it("needs at most n − 1 payments, all positive and from a debtor to a creditor", async () => {
    await fc.assert(
      fc.property(balances, (group) => {
        const payments = simplifyDebts(group);
        const unsettled = group.filter((b) => b.balancePaise !== 0).length;
        expect(payments.length).toBeLessThanOrEqual(Math.max(0, unsettled - 1));
        for (const { fromUser, toUser, amountPaise } of payments) {
          expect(amountPaise).toBeGreaterThan(0);
          expect(amountPaise).toBeLessThanOrEqual(largestPayment(group, fromUser, toUser));
        }
      }),
      RUNS,
    );
  });

  it("suggests the same payments in any order of members", async () => {
    await fc.assert(
      fc.property(balances, (group) => {
        expect(simplifyDebts(group.toReversed())).toEqual(simplifyDebts(group));
      }),
      RUNS,
    );
  });

  it("any mix of expenses and payments leaves balances that add up to zero", async () => {
    const index = fc.nat({ max: 14 });
    const amount = fc.integer({ min: 1, max: MAX_AMOUNT_PAISE });
    const history = fc.record({
      userIds: ids,
      expenses: fc.array(fc.tuple(index, amount, fc.uniqueArray(index, { minLength: 1 }))),
      payments: fc.array(fc.tuple(index, index, amount)),
    });
    await fc.assert(
      fc.property(history, ({ userIds, expenses, payments }) => {
        const totals = userIds.map((userId) => ({
          userId,
          paidPaise: 0,
          owedPaise: 0,
          sentPaise: 0,
          receivedPaise: 0,
        }));
        const member = (i: number) => totals[i % totals.length]!;
        for (const [payer, total, people] of expenses) {
          member(payer).paidPaise += total;
          const chosen = [...new Set(people.map((i) => member(i).userId))];
          const result = splitExpense(total, { type: "equal", userIds: chosen });
          if (!result.ok) throw new Error(result.reason);
          for (const split of result.splits) {
            totals.find((t) => t.userId === split.userId)!.owedPaise += split.amountPaise;
          }
        }
        for (const [from, to, amountPaise] of payments) {
          member(from).sentPaise += amountPaise;
          member(to).receivedPaise += amountPaise;
        }
        const sum = netBalances(totals).reduce((a, b) => a + b.balancePaise, 0);
        expect(sum).toBe(0);
      }),
      RUNS,
    );
  });

  it("the heap always gives items back in order", async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer()), (numbers) => {
        const heap = new Heap<number>((a, b) => a > b);
        numbers.forEach((n) => heap.push(n));
        const out = numbers.map(() => heap.pop());
        expect(out).toEqual(numbers.toSorted((a, b) => b - a));
        expect(heap.pop()).toBeUndefined();
      }),
      RUNS,
    );
  });
});
