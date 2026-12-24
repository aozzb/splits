import { FULL_PERCENT, MAX_AMOUNT_PAISE } from "./money";

type Entry = { userId: string; value: number };

export type SplitInput =
  | { type: "equal"; userIds: string[] }
  /** value: paise */
  | { type: "exact"; entries: Entry[] }
  /** value: hundredths of a percent */
  | { type: "percent"; entries: Entry[] }
  /** value: number of shares */
  | { type: "shares"; entries: Entry[] };

/** `splitInput` is what to store so the edit form can show the original percent or shares. */
export type Split = { userId: string; amountPaise: number; splitInput: number | null };

export type SplitResult =
  | { ok: true; splits: Split[] }
  | { ok: false; reason: "no_members" | "no_shares" }
  /** `left` is in the unit of the entries. Negative means too much was assigned. */
  | { ok: false; reason: "does_not_add_up"; left: number };

/**
 * Divides an expense between members so that the parts add up to exactly the total.
 * Mistakes a person can make come back as `ok: false`. Input that the form checks should
 * already have stopped, such as a fraction of a paisa, throws.
 */
export function splitExpense(totalPaise: number, input: SplitInput): SplitResult {
  const entries =
    input.type === "equal" ? input.userIds.map((userId) => ({ userId, value: 1 })) : input.entries;
  assertValid(totalPaise, entries);
  if (entries.length === 0) return { ok: false, reason: "no_members" };

  const sum = entries.reduce((total, entry) => total + entry.value, 0);

  switch (input.type) {
    case "exact": {
      if (sum !== totalPaise) return doesNotAddUp(totalPaise - sum);
      const splits = entries.map(({ userId, value }) => ({
        userId,
        amountPaise: value,
        splitInput: null,
      }));
      return { ok: true, splits };
    }
    case "percent":
      if (sum !== FULL_PERCENT) return doesNotAddUp(FULL_PERCENT - sum);
      break;
    case "shares":
      if (sum === 0) return { ok: false, reason: "no_shares" };
      break;
  }

  const amounts = largestRemainder(totalPaise, entries, sum);
  const splits = entries.map(({ userId, value }, i) => ({
    userId,
    amountPaise: amounts[i]!,
    splitInput: input.type === "equal" ? null : value,
  }));
  return { ok: true, splits };
}

const doesNotAddUp = (left: number): SplitResult => ({
  ok: false,
  reason: "does_not_add_up",
  left,
});

/**
 * Rounds every part down, then gives the leftover paise, one each, to whoever lost the most
 * in the rounding. Ties go by user id, so the order of the list never changes the result.
 * Someone with a weight of 0 loses nothing in the rounding, so never gets a leftover paisa.
 */
function largestRemainder(totalPaise: number, entries: Entry[], weightSum: number): number[] {
  // BigInt, because total × weight could pass the largest integer a number holds exactly.
  const total = BigInt(totalPaise);
  const sum = BigInt(weightSum);
  const parts = entries.map(({ userId, value }, index) => {
    const product = total * BigInt(value);
    return { index, userId, amount: Number(product / sum), remainder: product % sum };
  });

  const leftover = totalPaise - parts.reduce((assigned, part) => assigned + part.amount, 0);
  const amounts = parts.map((part) => part.amount);
  parts
    .toSorted((a, b) => {
      if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
      return a.userId < b.userId ? -1 : 1;
    })
    .slice(0, leftover)
    .forEach((part) => {
      amounts[part.index]! += 1;
    });
  return amounts;
}

function assertValid(totalPaise: number, entries: Entry[]) {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0 || totalPaise > MAX_AMOUNT_PAISE) {
    throw new RangeError(`Invalid total: ${totalPaise}`);
  }
  for (const { value } of entries) {
    if (!Number.isSafeInteger(value) || value < 0 || value > MAX_AMOUNT_PAISE) {
      throw new RangeError(`Invalid split value: ${value}`);
    }
  }
  if (new Set(entries.map((entry) => entry.userId)).size !== entries.length) {
    throw new RangeError("The same member appears twice");
  }
}
