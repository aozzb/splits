import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import { expenses, expenseSplits, groupMembers, users } from "@/db/schema";
import type { Db } from "@/db/types";
import { splitExpense, type Split } from "@/domain/splits";
import { logActivity } from "@/groups/activity";
import { lockGroup } from "@/groups/data";
import type { ExpenseInput } from "./schemas";

// Nothing here checks who is asking: callers must go through requireMember first. Every query
// also filters by group, so an expense id from another group finds nothing.

const now = sql`now()`;

// --- Reading

export function listExpenses(
  db: Db,
  { groupId, userId, limit }: { groupId: string; userId: string; limit: number },
) {
  return db
    .select({
      id: expenses.id,
      description: expenses.description,
      amountPaise: expenses.amountPaise,
      expenseDate: expenses.expenseDate,
      paidBy: expenses.paidBy,
      payerName: users.name,
      payerEmail: users.email,
      /** Null when this user is not part of the expense. */
      yourSharePaise: expenseSplits.amountPaise,
    })
    .from(expenses)
    .innerJoin(users, eq(users.id, expenses.paidBy))
    .leftJoin(
      expenseSplits,
      and(eq(expenseSplits.expenseId, expenses.id), eq(expenseSplits.userId, userId)),
    )
    .where(and(eq(expenses.groupId, groupId), isNull(expenses.deletedAt)))
    .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
    .limit(limit);
}

export async function countExpenses(db: Db, groupId: string) {
  const [row] = await db
    .select({ total: count() })
    .from(expenses)
    .where(and(eq(expenses.groupId, groupId), isNull(expenses.deletedAt)));
  return row!.total;
}

async function loadExpense(db: Db, groupId: string, expenseId: string) {
  const [expense] = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.groupId, groupId)));
  if (!expense) return undefined;
  const splits = await db
    .select({
      userId: expenseSplits.userId,
      amountPaise: expenseSplits.amountPaise,
      splitInput: expenseSplits.splitInput,
    })
    .from(expenseSplits)
    .where(eq(expenseSplits.expenseId, expenseId))
    .orderBy(asc(expenseSplits.userId));
  return { ...expense, splits };
}

export async function findExpense(db: Db, groupId: string, expenseId: string) {
  const expense = await loadExpense(db, groupId, expenseId);
  return expense?.deletedAt ? undefined : expense;
}

// --- Writing. The expense, its splits and the activity row share one transaction.

type Snapshot = Omit<ExpenseInput, "split"> & {
  splitType: ExpenseInput["split"]["type"];
  splits: Split[];
};

/** The part of an expense people can change, in a fixed order so two can be compared. */
export const snapshot = (e: Snapshot): Snapshot => ({
  description: e.description,
  amountPaise: e.amountPaise,
  paidBy: e.paidBy,
  expenseDate: e.expenseDate,
  splitType: e.splitType,
  splits: e.splits
    .map(({ userId, amountPaise, splitInput }) => ({ userId, amountPaise, splitInput }))
    .toSorted((a, b) => (a.userId < b.userId ? -1 : 1)),
});
/** The snapshot without its splits, which live in their own table. */
const columns = ({ description, amountPaise, paidBy, expenseDate, splitType }: Snapshot) => ({
  description,
  amountPaise,
  paidBy,
  expenseDate,
  splitType,
});
const isSame = (a: Snapshot, b: Snapshot) =>
  JSON.stringify(snapshot(a)) === JSON.stringify(snapshot(b));

type Refusal = { status: "archived" | "invalid_split" | "not_in_group" };

/** Works out the split here, on the server. Amounts per person are never taken from outside. */
async function prepare(
  tx: Db,
  groupId: string,
  input: ExpenseInput,
): Promise<{ status: "ready"; next: Snapshot } | Refusal> {
  const { split, ...fields } = input;
  const result = splitExpense(input.amountPaise, split);
  if (!result.ok) return { status: "invalid_split" };

  const rows = await tx
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId));
  const members = new Set(rows.map((row) => row.userId));
  const people = [input.paidBy, ...result.splits.map((s) => s.userId)];
  if (!people.every((id) => members.has(id))) return { status: "not_in_group" };

  return {
    status: "ready",
    next: snapshot({ ...fields, splitType: split.type, splits: result.splits }),
  };
}

async function insertSplits(tx: Db, groupId: string, expenseId: string, next: Snapshot) {
  const saved = await tx
    .insert(expenseSplits)
    .values(next.splits.map((split) => ({ ...split, expenseId, groupId })))
    .returning({ amountPaise: expenseSplits.amountPaise });
  // The database can't check this across rows, so check what it stored before committing.
  const sum = saved.reduce((total, split) => total + split.amountPaise, 0);
  if (sum !== next.amountPaise) {
    throw new Error(`Splits add up to ${sum}, not ${next.amountPaise}`);
  }
}

type ExpenseChange = {
  groupId: string;
  actorId: string;
  expenseId: string;
  action: "expense.created" | "expense.edited" | "expense.deleted" | "expense.restored";
  before?: Snapshot;
  after?: Snapshot;
};

const logChange = (tx: Db, { expenseId, ...change }: ExpenseChange) =>
  logActivity(tx, { ...change, entityType: "expense", entityId: expenseId });

type CreateParams = {
  groupId: string;
  actorId: string;
  idempotencyKey: string;
  input: ExpenseInput;
};

/**
 * Sending the same request again returns the first expense. `key_reused` means the key was
 * already used for something else, so the new details have not been saved.
 */
export function createExpense(db: Db, { groupId, actorId, idempotencyKey, input }: CreateParams) {
  return db.transaction(
    async (
      tx,
    ): Promise<
      { status: "created" | "existing"; expenseId: string } | { status: "key_reused" } | Refusal
    > => {
      const group = await lockGroup(tx, groupId);
      const prepared = await prepare(tx, groupId, input);
      if (prepared.status !== "ready") return prepared;
      const { next } = prepared;

      const [earlier] = await tx
        .select({ id: expenses.id, createdBy: expenses.createdBy })
        .from(expenses)
        .where(eq(expenses.idempotencyKey, idempotencyKey));
      if (earlier) {
        const saved = await findExpense(tx, groupId, earlier.id);
        return saved && earlier.createdBy === actorId && isSame(saved, next)
          ? { status: "existing", expenseId: saved.id }
          : { status: "key_reused" };
      }
      if (group.archivedAt) return { status: "archived" };

      // The group lock already makes repeats wait. If one ever got past it, for example by
      // using the key in two groups at once, the UNIQUE constraint stops it here.
      const [row] = await tx
        .insert(expenses)
        .values({ ...columns(next), groupId, createdBy: actorId, idempotencyKey })
        .onConflictDoNothing({ target: expenses.idempotencyKey })
        .returning({ id: expenses.id });
      if (!row) return { status: "key_reused" };

      await insertSplits(tx, groupId, row.id, next);
      await logChange(tx, {
        groupId,
        actorId,
        expenseId: row.id,
        action: "expense.created",
        after: next,
      });
      return { status: "created", expenseId: row.id };
    },
  );
}

type ChangeParams = { groupId: string; expenseId: string; version: number; actorId: string };
type ChangeRefusal = { status: "conflict" | "deleted" | "not_found" | "archived" };

/** Shared by edit and delete: refuses unless the caller saw the current version. */
async function loadForChange(tx: Db, { groupId, expenseId, version }: ChangeParams) {
  const group = await lockGroup(tx, groupId);
  const expense = await loadExpense(tx, groupId, expenseId);
  const refuse = (status: ChangeRefusal["status"]): ChangeRefusal => ({ status });
  if (!expense) return refuse("not_found");
  if (expense.deletedAt) return refuse("deleted");
  if (group.archivedAt) return refuse("archived");
  if (expense.version !== version) return refuse("conflict");
  return { status: "ready" as const, expense };
}

/** Changes the row only if it is still at `version`, and moves it to the next one. */
async function changeRow(
  tx: Db,
  { expenseId, version }: ChangeParams,
  values: Partial<typeof expenses.$inferInsert> | { deletedAt: typeof now },
) {
  const rows = await tx
    .update(expenses)
    .set({ ...values, version: sql`${expenses.version} + 1`, updatedAt: now })
    .where(
      and(eq(expenses.id, expenseId), eq(expenses.version, version), isNull(expenses.deletedAt)),
    )
    .returning({ id: expenses.id });
  return rows.length === 1;
}

export function updateExpense(db: Db, params: ChangeParams & { input: ExpenseInput }) {
  return db.transaction(async (tx): Promise<{ status: "saved" } | ChangeRefusal | Refusal> => {
    const { groupId, expenseId, actorId } = params;
    const loaded = await loadForChange(tx, params);
    if (loaded.status !== "ready") return loaded;
    const prepared = await prepare(tx, groupId, params.input);
    if (prepared.status !== "ready") return prepared;

    const before = snapshot(loaded.expense);
    const { next } = prepared;
    if (isSame(before, next)) return { status: "saved" };

    if (!(await changeRow(tx, params, columns(next)))) return { status: "conflict" };
    // Old splits are kept in the activity row below, so replacing them loses nothing.
    await tx.delete(expenseSplits).where(eq(expenseSplits.expenseId, expenseId));
    await insertSplits(tx, groupId, expenseId, next);
    await logChange(tx, {
      groupId,
      actorId,
      expenseId,
      action: "expense.edited",
      before,
      after: next,
    });
    return { status: "saved" };
  });
}

export function deleteExpense(db: Db, params: ChangeParams) {
  return db.transaction(async (tx): Promise<{ status: "saved" } | ChangeRefusal> => {
    const loaded = await loadForChange(tx, params);
    if (loaded.status !== "ready") return loaded;
    if (!(await changeRow(tx, params, { deletedAt: now }))) return { status: "conflict" };
    await logChange(tx, {
      groupId: params.groupId,
      actorId: params.actorId,
      expenseId: params.expenseId,
      action: "expense.deleted",
      before: snapshot(loaded.expense),
    });
    return { status: "saved" };
  });
}

/**
 * Brings a deleted expense back with the splits it had, which deleting left in place. Restoring
 * one that is already back is fine: the result is what the person wanted.
 */
export function restoreExpense(db: Db, params: ChangeParams) {
  const { groupId, expenseId, version, actorId } = params;
  return db.transaction(
    async (
      tx,
    ): Promise<{ status: "restored" | "already_back" | "conflict" | "not_found" | "archived" }> => {
      const group = await lockGroup(tx, groupId);
      const expense = await loadExpense(tx, groupId, expenseId);
      if (!expense) return { status: "not_found" };
      if (!expense.deletedAt) return { status: "already_back" };
      if (group.archivedAt) return { status: "archived" };
      const rows = await tx
        .update(expenses)
        .set({ deletedAt: null, version: sql`${expenses.version} + 1`, updatedAt: now })
        .where(and(eq(expenses.id, expenseId), eq(expenses.version, version)))
        .returning({ id: expenses.id });
      if (rows.length === 0) return { status: "conflict" };
      await logChange(tx, {
        groupId,
        actorId,
        expenseId,
        action: "expense.restored",
        after: snapshot(expense),
      });
      return { status: "restored" };
    },
  );
}
