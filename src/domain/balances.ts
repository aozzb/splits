export type Totals = {
  userId: string;
  /** What this person paid for expenses. */
  paidPaise: number;
  /** Their part of all expenses. */
  owedPaise: number;
  /** Payments they made to other members. */
  sentPaise: number;
  /** Payments they got from other members. */
  receivedPaise: number;
};

/** Positive: the group owes them. Negative: they owe the group. */
export type Balance = { userId: string; balancePaise: number };

export function netBalances(totals: Totals[]): Balance[] {
  const balances = totals.map((t) => ({
    userId: t.userId,
    balancePaise: t.paidPaise - t.owedPaise + t.sentPaise - t.receivedPaise,
  }));
  assertBalanced(balances);
  return balances;
}

/** Every paisa one person is owed is a paisa someone else owes. Anything else is a bug. */
export function assertBalanced(balances: Balance[]) {
  let sum = 0;
  for (const { balancePaise } of balances) {
    if (!Number.isSafeInteger(balancePaise)) {
      throw new RangeError(`Not a whole number of paise: ${balancePaise}`);
    }
    sum += balancePaise;
  }
  if (sum !== 0) throw new RangeError(`Balances add up to ${sum}, not 0`);
}
