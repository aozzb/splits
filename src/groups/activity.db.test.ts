import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { expenses, groupMembers, users } from "@/db/schema";
import {
  createExpense,
  deleteExpense,
  findExpense,
  restoreExpense,
  updateExpense,
} from "@/expenses/data";
import type { ExpenseInput } from "@/expenses/schemas";
import { groupBalances } from "@/settlements/data";
import { openTestDb, type TestDb } from "@/test/db";
import { listActivity } from "./activity";
import {
  createGroup,
  findActiveInvite,
  renameGroup,
  replaceInvite,
  setGroupArchived,
} from "./data";

let db: TestDb;
let close: () => Promise<void>;
let alice: string, bob: string, groupId: string, expenseId: string;

const list = (limit = 50) => listActivity(db, { groupId, limit });
const actions = async () => (await list()).map((row) => row.action);
const change = (version: number) => ({ groupId, expenseId, version, actorId: bob });
const input = (description: string): ExpenseInput => ({
  description,
  amountPaise: 100_01,
  paidBy: alice,
  expenseDate: "2026-12-24",
  split: {
    type: "shares",
    entries: [
      { userId: alice, value: 1 },
      { userId: bob, value: 2 },
    ],
  },
});

beforeAll(async () => {
  ({ db, close } = await openTestDb());
  const rows = await db
    .insert(users)
    .values([{ email: "alice@example.com" }, { email: "bob@example.com" }])
    .returning();
  [alice, bob] = rows.map((row) => row.id) as [string, string];
});
beforeEach(async () => {
  groupId = await createGroup(db, { name: "Goa trip", actorId: alice });
  await db.insert(groupMembers).values({ groupId, userId: bob });
  const params = { groupId, actorId: alice, idempotencyKey: randomUUID(), input: input("Dinner") };
  const result = await createExpense(db, params);
  if (result.status !== "created") throw new Error(result.status);
  expenseId = result.expenseId;
});
afterAll(() => close?.());

describe("the list", () => {
  it("is newest first, and stops at the limit", async () => {
    await renameGroup(db, { groupId, name: "Goa", actorId: bob });
    expect(await actions()).toEqual(["group.renamed", "expense.created", "group.created"]);
    expect((await list(1)).map((row) => row.action)).toEqual(["group.renamed"]);
  });

  it("never includes another group's activity", async () => {
    await createGroup(db, { name: "Other", actorId: alice });
    expect(await actions()).toEqual(["expense.created", "group.created"]);
  });

  it("goes by when a change was made, not when its transaction started", async () => {
    await db.transaction(async (tx) => {
      await tx.execute(sql`select 1`); // Starts the transaction, and with it now().
      await renameGroup(db, { groupId, name: "First", actorId: alice });
      await renameGroup(tx, { groupId, name: "Second", actorId: bob });
    });
    const names = (await list(2)).map((row) => (row.after as { name: string }).name);
    expect(names).toEqual(["Second", "First"]);
  });

  it("records a new invite link without the link itself", async () => {
    await replaceInvite(db, { groupId, actorId: bob });
    const { token } = (await findActiveInvite(db, groupId))!;
    const [row] = await list(1);
    expect(row).toMatchObject({ action: "invite.created", actorId: bob });
    expect(JSON.stringify(row)).not.toContain(token);
  });
});

describe("undoing a deletion", () => {
  const balances = () => groupBalances(db, groupId, [alice, bob]);

  it("brings back the same expense, splits and balances, and logs it", async () => {
    const [before, owed] = [await findExpense(db, groupId, expenseId), await balances()];
    await deleteExpense(db, change(1));
    expect(await balances()).not.toEqual(owed);

    expect(await restoreExpense(db, change(2))).toEqual({ status: "restored" });
    expect(await findExpense(db, groupId, expenseId)).toEqual({
      ...before,
      version: 3,
      updatedAt: expect.any(Date),
    });
    expect(await balances()).toEqual(owed);
    const [row] = await list(1);
    expect(row).toMatchObject({
      action: "expense.restored",
      actorId: bob,
      after: { description: "Dinner", amountPaise: 100_01 },
    });
  });

  it("restores once when 10 people press it together", async () => {
    await deleteExpense(db, change(1));
    const results = await Promise.all(
      Array.from({ length: 10 }, () => restoreExpense(db, change(2))),
    );
    expect(results.filter((r) => r.status === "restored")).toHaveLength(1);
    expect(results.filter((r) => r.status === "already_back")).toHaveLength(9);
    expect((await actions()).filter((action) => action === "expense.restored")).toHaveLength(1);
  });

  it("refuses an out-of-date page, another group and an archived group", async () => {
    await deleteExpense(db, change(1));
    expect(await restoreExpense(db, change(1))).toEqual({ status: "conflict" });
    const other = await createGroup(db, { name: "Other", actorId: bob });
    expect(await restoreExpense(db, { ...change(2), groupId: other })).toEqual({
      status: "not_found",
    });
    await setGroupArchived(db, { groupId, archived: true, actorId: alice });
    expect(await restoreExpense(db, change(2))).toEqual({ status: "archived" });
    const [row] = await db.select().from(expenses).where(eq(expenses.id, expenseId));
    expect(row!.deletedAt).not.toBeNull();
  });

  it("is offered only on the latest deletion, while the expense is deleted", async () => {
    const offers = async () => (await list()).map((row) => row.undoVersion);
    expect(await offers()).toEqual([null, null]);
    await deleteExpense(db, change(1));
    expect(await offers()).toEqual([2, null, null]);
    await restoreExpense(db, change(2));
    expect(await offers()).toEqual([null, null, null, null]);
    await updateExpense(db, { ...change(3), input: input("Lunch") });
    await deleteExpense(db, change(4));
    expect(await offers()).toEqual([5, null, null, null, null, null]);
  });
});
