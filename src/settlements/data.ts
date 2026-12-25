import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { expenses, expenseSplits, settlements } from "@/db/schema";
import type { Db } from "@/db/types";
import { netBalances, type Balance } from "@/domain/balances";
import { largestPayment } from "@/domain/simplify";
import { logActivity } from "@/groups/activity";
import { listMembers, lockGroup } from "@/groups/data";
import type { PaymentInput } from "./schemas";

// Nothing here checks who is asking: callers must go through requireMember first. Every query
// also filters by group, so a payment id from another group finds nothing.

// --- Balances. Worked out from expenses and payments every time, and never stored.

/**
 * One row for each time money counted for or against someone, in any of these groups. The
 * splits are filtered by group as well as the expenses: the result is the same, but it lets
 * Postgres use the index on splits instead of reading every group's.
 */
const ledger = (groupIds: string[]) => sql`(
  select ${expenses.groupId} as group_id, ${expenses.paidBy} as user_id,
    ${expenses.amountPaise} as paid, 0 as owed, 0 as sent, 0 as received
  from ${expenses}
  where ${inArray(expenses.groupId, groupIds)} and ${expenses.deletedAt} is null
  union all
  select ${expenses.groupId}, ${expenseSplits.userId}, 0, ${expenseSplits.amountPaise}, 0, 0
  from ${expenseSplits} join ${expenses} on ${expenses.id} = ${expenseSplits.expenseId}
  where ${inArray(expenseSplits.groupId, groupIds)}
    and ${inArray(expenses.groupId, groupIds)} and ${expenses.deletedAt} is null
  union all
  select ${settlements.groupId}, ${settlements.fromUser}, 0, 0, ${settlements.amountPaise}, 0
  from ${settlements}
  where ${inArray(settlements.groupId, groupIds)} and ${settlements.deletedAt} is null
  union all
  select ${settlements.groupId}, ${settlements.toUser}, 0, 0, 0, ${settlements.amountPaise}
  from ${settlements}
  where ${inArray(settlements.groupId, groupIds)} and ${settlements.deletedAt} is null
) as ledger`;

/** Everyone's balance in one group, including members with nothing yet. */
export async function groupBalances(
  db: Db,
  groupId: string,
  userIds: string[],
): Promise<Balance[]> {
  // Postgres returns sums as text, because they can be larger than a JavaScript number holds.
  // netBalances refuses any that are too large to be exact.
  const rows = await db.execute<Record<"user_id" | "paid" | "owed" | "sent" | "received", string>>(
    sql`select user_id, sum(paid) as paid, sum(owed) as owed, sum(sent) as sent,
      sum(received) as received
    from ${ledger([groupId])} group by user_id`,
  );
  const byUser = new Map(rows.map((row) => [row.user_id, row]));
  return netBalances(
    userIds.map((userId) => {
      const row = byUser.get(userId);
      return {
        userId,
        paidPaise: Number(row?.paid ?? 0),
        owedPaise: Number(row?.owed ?? 0),
        sentPaise: Number(row?.sent ?? 0),
        receivedPaise: Number(row?.received ?? 0),
      };
    }),
  );
}

/** One person's balance in each of these groups. */
export async function balancesForUser(db: Db, userId: string, groupIds: string[]) {
  if (groupIds.length === 0) return new Map<string, number>();
  const rows = await db.execute<{ group_id: string; balance: string }>(
    sql`select group_id, sum(paid - owed + sent - received) as balance
    from ${ledger(groupIds)} where user_id = ${userId} group by group_id`,
  );
  return new Map(rows.map((row) => [row.group_id, Number(row.balance)]));
}

// --- Payments

const paymentFields = {
  id: settlements.id,
  fromUser: settlements.fromUser,
  toUser: settlements.toUser,
  amountPaise: settlements.amountPaise,
  createdAt: settlements.createdAt,
};

export function listPayments(db: Db, { groupId, limit }: { groupId: string; limit: number }) {
  return db
    .select(paymentFields)
    .from(settlements)
    .where(and(eq(settlements.groupId, groupId), isNull(settlements.deletedAt)))
    .orderBy(desc(settlements.createdAt))
    .limit(limit);
}

export async function findPayment(db: Db, groupId: string, paymentId: string) {
  const [payment] = await db
    .select(paymentFields)
    .from(settlements)
    .where(
      and(
        eq(settlements.id, paymentId),
        eq(settlements.groupId, groupId),
        isNull(settlements.deletedAt),
      ),
    );
  return payment;
}

type RecordParams = {
  groupId: string;
  actorId: string;
  idempotencyKey: string;
  input: PaymentInput;
};
type RecordResult =
  | { status: "recorded" | "existing" | "key_reused" | "archived" | "not_in_group" }
  | { status: "too_much"; largestPaise: number };

/**
 * Sending the same request again records nothing new. Two people recording the same payment
 * have different keys, so that is caught by refusing to pay more than is still owed.
 */
export function recordPayment(db: Db, params: RecordParams) {
  const { groupId, actorId, idempotencyKey, input } = params;
  const { fromUser, toUser, amountPaise } = input;
  return db.transaction(async (tx): Promise<RecordResult> => {
    // Expenses take the same lock, so the balances can't change before this commits.
    const group = await lockGroup(tx, groupId);

    const [earlier] = await tx
      .select()
      .from(settlements)
      .where(eq(settlements.idempotencyKey, idempotencyKey));
    if (earlier) {
      const isSame =
        earlier.groupId === groupId &&
        earlier.createdBy === actorId &&
        earlier.fromUser === fromUser &&
        earlier.toUser === toUser &&
        earlier.amountPaise === amountPaise &&
        earlier.deletedAt === null;
      return { status: isSame ? "existing" : "key_reused" };
    }
    if (group.archivedAt) return { status: "archived" };

    const userIds = (await listMembers(tx, groupId)).map((member) => member.id);
    if (!userIds.includes(fromUser) || !userIds.includes(toUser)) return { status: "not_in_group" };
    const largestPaise = largestPayment(
      await groupBalances(tx, groupId, userIds),
      fromUser,
      toUser,
    );
    if (amountPaise > largestPaise) return { status: "too_much", largestPaise };

    const after = { fromUser, toUser, amountPaise };
    const [row] = await tx
      .insert(settlements)
      .values({ ...after, groupId, createdBy: actorId, idempotencyKey })
      .onConflictDoNothing({ target: settlements.idempotencyKey })
      .returning({ id: settlements.id });
    if (!row) return { status: "key_reused" };
    await logActivity(tx, {
      groupId,
      actorId,
      action: "payment.recorded",
      entityType: "settlement",
      entityId: row.id,
      after,
    });
    return { status: "recorded" };
  });
}

/** Deleting one that is already gone is fine: the result is what the person wanted. */
export function deletePayment(
  db: Db,
  { groupId, paymentId, actorId }: { groupId: string; paymentId: string; actorId: string },
) {
  return db.transaction(
    async (tx): Promise<{ status: "deleted" | "already_gone" | "archived" }> => {
      const group = await lockGroup(tx, groupId);
      const payment = await findPayment(tx, groupId, paymentId);
      if (!payment) return { status: "already_gone" };
      if (group.archivedAt) return { status: "archived" };
      await tx
        .update(settlements)
        .set({ deletedAt: sql`now()` })
        .where(eq(settlements.id, paymentId));
      const { fromUser, toUser, amountPaise } = payment;
      await logActivity(tx, {
        groupId,
        actorId,
        action: "payment.deleted",
        entityType: "settlement",
        entityId: paymentId,
        before: { fromUser, toUser, amountPaise },
      });
      return { status: "deleted" };
    },
  );
}
