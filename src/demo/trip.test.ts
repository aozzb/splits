import { describe, expect, it } from "vitest";
import { netBalances } from "@/domain/balances";
import { simplifyDebts } from "@/domain/simplify";
import { todayInIndia } from "@/lib/dates";
import { sampleTrip } from "./trip";

const people: [string, string, string, string] = ["a", "b", "c", "d"];
// 00:30 in India, when the date in UTC is still the day before.
const now = new Date("2026-12-24T19:00:00Z");
const trip = sampleTrip(people, now);
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

const balances = netBalances(
  people.map((userId) => ({
    userId,
    paidPaise: sum(trip.expenses.filter((e) => e.paidBy === userId).map((e) => e.amountPaise)),
    owedPaise: sum(
      trip.expenses
        .flatMap((e) => e.splits)
        .filter((s) => s.userId === userId)
        .map((s) => s.amountPaise),
    ),
    sentPaise: sum(trip.payments.filter((p) => p.fromUser === userId).map((p) => p.amountPaise)),
    receivedPaise: sum(trip.payments.filter((p) => p.toUser === userId).map((p) => p.amountPaise)),
  })),
);

describe("the sample trip", () => {
  it("has 25 expenses that use all four split types", () => {
    expect(trip.expenses).toHaveLength(25);
    expect(new Set(trip.expenses.map((e) => e.splitType))).toEqual(
      new Set(["equal", "exact", "percent", "shares"]),
    );
  });

  it("has splits that add up, in whole paise", () => {
    for (const { amountPaise, splits } of [...trip.expenses, trip.edited.before]) {
      expect(Number.isInteger(amountPaise)).toBe(true);
      expect(sum(splits.map((s) => s.amountPaise))).toBe(amountPaise);
    }
  });

  it("leaves the visitor with money to get back, and someone to record a payment from", () => {
    expect(balances.find((b) => b.userId === "a")!.balancePaise).toBeGreaterThan(0);
    const payments = simplifyDebts(balances);
    expect(payments.some((p) => p.toUser === "a")).toBe(true);
    expect(payments.length).toBeGreaterThan(1);
  });

  it("only has payments that were smaller than the debt", () => {
    for (const { fromUser, toUser } of trip.payments) {
      expect(balances.find((b) => b.userId === fromUser)!.balancePaise).toBeLessThanOrEqual(0);
      expect(balances.find((b) => b.userId === toUser)!.balancePaise).toBeGreaterThanOrEqual(0);
    }
  });

  it("never has a date in the future", () => {
    const { expenses, payments, edited, deleted } = trip;
    const moments = [...expenses, ...payments].map((row) => row.createdAt);
    for (const moment of [...moments, edited.at, deleted.at]) {
      expect(moment.getTime()).toBeLessThan(now.getTime());
    }
    expect(expenses.every((e) => e.expenseDate < todayInIndia(now))).toBe(true);
  });
});
