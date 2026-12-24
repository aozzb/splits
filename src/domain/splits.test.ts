import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FULL_PERCENT, MAX_AMOUNT_PAISE, MAX_SHARES } from "./money";
import { splitExpense, type SplitInput } from "./splits";

const RUNS = { numRuns: 1000 };

/** Lists values for members a, b, c… in order. */
const entries = (...values: number[]) =>
  values.map((value, i) => ({ userId: String.fromCharCode(97 + i), value }));

function amounts(total: number, input: SplitInput) {
  const result = splitExpense(total, input);
  if (!result.ok) throw new Error(`Expected a valid split, got ${result.reason}`);
  return result.splits.map((split) => split.amountPaise);
}

describe("known cases", () => {
  it.each<[string, number, SplitInput, number[]]>([
    ["₹100 / 3", 10_000, { type: "equal", userIds: ["a", "b", "c"] }, [3334, 3333, 3333]],
    ["₹0.01 / 2", 1, { type: "equal", userIds: ["a", "b"] }, [1, 0]],
    ["₹0.02 / 3", 2, { type: "equal", userIds: ["a", "b", "c"] }, [1, 1, 0]],
    ["one person", 999, { type: "equal", userIds: ["a"] }, [999]],
    ["exact", 10_000, { type: "exact", entries: entries(6000, 4000, 0) }, [6000, 4000, 0]],
    [
      "33.33% + 33.33% + 33.34%",
      10_000,
      { type: "percent", entries: entries(3333, 3333, 3334) },
      [3333, 3333, 3334],
    ],
    // Exact parts are 33.33, 33.33 and 33.34 paise: the leftover goes to the largest fraction.
    ["33.33% of ₹1", 100, { type: "percent", entries: entries(3333, 3333, 3334) }, [33, 33, 34]],
    ["shares 2:1", 10_000, { type: "shares", entries: entries(2, 1) }, [6667, 3333]],
    ["shares 1:0:1", 101, { type: "shares", entries: entries(1, 0, 1) }, [51, 0, 50]],
    [
      "largest amount and shares",
      MAX_AMOUNT_PAISE,
      { type: "shares", entries: entries(MAX_SHARES, MAX_SHARES, MAX_SHARES) },
      [3_333_333_334, 3_333_333_333, 3_333_333_333],
    ],
  ])("%s", (_, total, input, expected) => {
    expect(amounts(total, input)).toEqual(expected);
  });

  it("gives a tied leftover paisa to the lowest id, whatever the order", () => {
    expect(amounts(1, { type: "equal", userIds: ["b", "a"] })).toEqual([0, 1]);
  });

  it("keeps percent and share inputs for the edit form, and nothing for the others", () => {
    const inputs = (input: SplitInput) => {
      const result = splitExpense(100, input);
      return result.ok && result.splits.map((split) => split.splitInput);
    };
    expect(inputs({ type: "percent", entries: entries(2500, 7500) })).toEqual([2500, 7500]);
    expect(inputs({ type: "shares", entries: entries(3, 1) })).toEqual([3, 1]);
    expect(inputs({ type: "exact", entries: entries(60, 40) })).toEqual([null, null]);
    expect(inputs({ type: "equal", userIds: ["a", "b"] })).toEqual([null, null]);
  });
});

describe("mistakes a person can make", () => {
  it.each<[string, SplitInput, object]>([
    ["nobody selected", { type: "equal", userIds: [] }, { reason: "no_members" }],
    [
      "₹150 left",
      { type: "exact", entries: entries(60_000, 60_000, 60_000, 45_000) },
      { reason: "does_not_add_up", left: 15_000 },
    ],
    [
      "₹50 over",
      { type: "exact", entries: entries(245_000) },
      { reason: "does_not_add_up", left: -5_000 },
    ],
    [
      "3 × 33.33%",
      { type: "percent", entries: entries(3333, 3333, 3333) },
      { reason: "does_not_add_up", left: 1 },
    ],
    ["all shares zero", { type: "shares", entries: entries(0, 0) }, { reason: "no_shares" }],
  ])("%s", (_, input, expected) => {
    expect(splitExpense(240_000, input)).toEqual({ ok: false, ...expected });
  });
});

describe("input that should never get this far", () => {
  const equal: SplitInput = { type: "equal", userIds: ["a"] };

  it.each([0, -1, 0.5, NaN, MAX_AMOUNT_PAISE + 1])("throws for a total of %d", (total) => {
    expect(() => splitExpense(total, equal)).toThrow(RangeError);
  });

  it.each([-1, 0.5, NaN])("throws for a split value of %d", (value) => {
    expect(() => splitExpense(100, { type: "shares", entries: entries(value, 1) })).toThrow(
      RangeError,
    );
  });

  it("throws when a member appears twice", () => {
    expect(() => splitExpense(100, { type: "equal", userIds: ["a", "a"] })).toThrow(RangeError);
  });
});

describe("rules that hold for any split", () => {
  const total = fc.oneof(
    fc.integer({ min: 1, max: 100 }), // small totals, where rounding matters most
    fc.integer({ min: 1, max: MAX_AMOUNT_PAISE }),
  );
  const ids = fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 12 });

  /** Random whole parts, zeros included, that add up to `sum`: cut a line in random places. */
  const partsOf = (sum: number, count: number) =>
    fc
      .array(fc.integer({ min: 0, max: sum }), { minLength: count - 1, maxLength: count - 1 })
      .map((cuts) => {
        const points = [0, ...cuts.toSorted((a, b) => a - b), sum];
        return points.slice(1).map((point, i) => point - points[i]!);
      });

  const withIds = (userIds: string[], values: number[]) =>
    userIds.map((userId, i) => ({ userId, value: values[i]! }));

  const equal = fc.tuple(total, ids).map(([sum, userIds]) => ({
    total: sum,
    input: { type: "equal", userIds } as SplitInput,
  }));
  const exact = fc.tuple(total, ids).chain(([sum, userIds]) =>
    partsOf(sum, userIds.length).map((values) => ({
      total: sum,
      input: { type: "exact", entries: withIds(userIds, values) } as SplitInput,
    })),
  );
  const percent = fc.tuple(total, ids).chain(([sum, userIds]) =>
    partsOf(FULL_PERCENT, userIds.length).map((values) => ({
      total: sum,
      input: { type: "percent", entries: withIds(userIds, values) } as SplitInput,
    })),
  );
  const shares = fc.tuple(total, ids).chain(([sum, userIds]) =>
    fc
      .array(fc.integer({ min: 0, max: MAX_SHARES }), {
        minLength: userIds.length,
        maxLength: userIds.length,
      })
      .filter((values) => values.some((value) => value > 0))
      .map((values) => ({
        total: sum,
        input: { type: "shares", entries: withIds(userIds, values) } as SplitInput,
      })),
  );

  const weightsOf = (input: SplitInput) =>
    input.type === "equal" ? input.userIds.map(() => 1) : input.entries.map((e) => e.value);

  describe.each([
    ["equal", equal],
    ["exact", exact],
    ["percent", percent],
    ["shares", shares],
  ])("%s", (_, cases) => {
    it("adds up to exactly the total, with no negative or fractional part", async () => {
      await fc.assert(
        fc.property(cases, ({ total, input }) => {
          const parts = amounts(total, input);
          expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
          expect(parts.every((part) => Number.isSafeInteger(part) && part >= 0)).toBe(true);
        }),
        RUNS,
      );
    });

    it("gives the same result again, and in any order of members", async () => {
      const byId = (sum: number, input: SplitInput) => {
        const result = splitExpense(sum, input);
        return result.ok && result.splits.toSorted((a, b) => (a.userId < b.userId ? -1 : 1));
      };
      const reversed = (input: SplitInput): SplitInput =>
        input.type === "equal"
          ? { ...input, userIds: input.userIds.toReversed() }
          : { ...input, entries: input.entries.toReversed() };
      await fc.assert(
        fc.property(cases, ({ total, input }) => {
          expect(byId(total, input)).toEqual(byId(total, input));
          expect(byId(total, reversed(input))).toEqual(byId(total, input));
        }),
        RUNS,
      );
    });
  });

  it.each([
    ["equal", equal],
    ["percent", percent],
    ["shares", shares],
  ])(
    "%s: each part is within a paisa, and leftovers go to the largest remainders",
    async (_, cases) => {
      await fc.assert(
        fc.property(cases, ({ total, input }) => {
          const weights = weightsOf(input).map(BigInt);
          const sum = weights.reduce((a, b) => a + b, 0n);
          // How far each part is above its exact value, times `sum` to stay in whole numbers.
          const above = amounts(total, input).map(
            (part, i) => BigInt(part) * sum - BigInt(total) * weights[i]!,
          );
          expect(above.every((d) => d > -sum && d < sum)).toBe(true);

          // Rounding up a part with remainder r puts it sum − r above its exact value, so the
          // smallest step up must belong to the largest remainder.
          const remainders = weights.map((weight) => (BigInt(total) * weight) % sum);
          const up = remainders.filter((_, i) => above[i]! > 0n);
          const down = remainders.filter((_, i) => above[i]! <= 0n);
          expect(up.every((u) => down.every((d) => u >= d))).toBe(true);
        }),
        RUNS,
      );
    },
  );

  it.each([
    ["percent", percent],
    ["shares", shares],
  ])("%s: someone with nothing assigned pays nothing", async (_, cases) => {
    await fc.assert(
      fc.property(cases, ({ total, input }) => {
        const parts = amounts(total, input);
        expect(weightsOf(input).every((weight, i) => weight > 0 || parts[i] === 0)).toBe(true);
      }),
      RUNS,
    );
  });
});
