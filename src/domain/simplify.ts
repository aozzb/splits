import { assertBalanced, type Balance } from "./balances";
import { Heap } from "./heap";

export type Payment = { fromUser: string; toUser: string; amountPaise: number };

type Side = { userId: string; amount: number };

// Ties go by user id, so everyone in the group sees the same suggestions.
const largestFirst = (a: Side, b: Side) =>
  a.amount !== b.amount ? a.amount > b.amount : a.userId < b.userId;

/**
 * Suggests payments that bring every balance to zero: whoever owes the most pays whoever is
 * owed the most, again and again. Each payment settles at least one person, and the last one
 * settles two, so n people never need more than n − 1.
 *
 * This is not always the fewest possible. Finding that means looking for subsets that cancel
 * out, which is NP-hard. Here O(n log n) and predictable is worth an occasional extra payment.
 */
export function simplifyDebts(balances: Balance[]): Payment[] {
  assertBalanced(balances);
  const debtors = new Heap(largestFirst);
  const creditors = new Heap(largestFirst);
  for (const { userId, balancePaise } of balances) {
    if (balancePaise < 0) debtors.push({ userId, amount: -balancePaise });
    if (balancePaise > 0) creditors.push({ userId, amount: balancePaise });
  }

  const payments: Payment[] = [];
  // Both sides hold the same total, so they run out together.
  while (debtors.size > 0) {
    const from = debtors.pop()!;
    const to = creditors.pop()!;
    const amountPaise = Math.min(from.amount, to.amount);
    payments.push({ fromUser: from.userId, toUser: to.userId, amountPaise });
    if (from.amount > amountPaise) debtors.push({ ...from, amount: from.amount - amountPaise });
    if (to.amount > amountPaise) creditors.push({ ...to, amount: to.amount - amountPaise });
  }
  return payments;
}

/** The most one person can pay another without paying more than is owed. Zero if nothing is. */
export function largestPayment(balances: Balance[], fromUser: string, toUser: string): number {
  const balanceOf = (id: string) => balances.find((b) => b.userId === id)?.balancePaise ?? 0;
  return Math.max(0, Math.min(-balanceOf(fromUser), balanceOf(toUser)));
}
