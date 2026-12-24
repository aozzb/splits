import { randomUUID } from "node:crypto";
import { and, eq, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { activityLog, expenses, expenseSplits, groupMembers, users } from "@/db/schema";
import { createGroup, setGroupArchived } from "@/groups/data";
import { openTestDb, type TestDb } from "@/test/db";
import {
  countExpenses,
  createExpense,
  deleteExpense,
  findExpense,
  listExpenses,
  updateExpense,
} from "./data";
import type { ExpenseInput } from "./schemas";

let db: TestDb;
let close: () => Promise<void>;
let alice: string, bob: string, outsider: string, groupId: string;

async function addUser(name: string) {
  const [row] = await db
    .insert(users)
    .values({ name, email: `${name}@example.com` })
    .returning();
  return row!.id;
}

const input = (changes: Partial<ExpenseInput> = {}): ExpenseInput => ({
  description: "Dinner",
  amountPaise: 100_01,
  paidBy: alice,
  expenseDate: "2026-12-24",
  split: { type: "equal", userIds: [alice, bob] },
  ...changes,
});

const create = (changes: Partial<ExpenseInput> = {}, idempotencyKey: string = randomUUID()) =>
  createExpense(db, { groupId, actorId: alice, idempotencyKey, input: input(changes) });

async function createdId(changes: Partial<ExpenseInput> = {}) {
  const result = await create(changes);
  if (result.status !== "created") throw new Error(`Expected created, got ${result.status}`);
  return result.expenseId;
}

const log = () =>
  db
    .select()
    .from(activityLog)
    .where(and(eq(activityLog.groupId, groupId), like(activityLog.action, "expense.%")))
    .orderBy(activityLog.createdAt);

beforeAll(async () => {
  ({ db, close } = await openTestDb());
  alice = await addUser("alice");
  bob = await addUser("bob");
  outsider = await addUser("outsider");
});
beforeEach(async () => {
  groupId = await createGroup(db, { name: "Goa trip", actorId: alice });
  await db.insert(groupMembers).values({ groupId, userId: bob });
});
afterAll(() => close?.());

describe("creating", () => {
  it("saves the expense, its splits and one activity row", async () => {
    const id = await createdId();
    const saved = (await findExpense(db, groupId, id))!;
    expect(saved).toMatchObject({ description: "Dinner", amountPaise: 100_01, version: 1 });
    expect(saved.splits.map((s) => s.amountPaise).toSorted()).toEqual([50_00, 50_01]);
    expect(await log()).toMatchObject([
      { action: "expense.created", actorId: alice, before: null, after: { amountPaise: 100_01 } },
    ]);
  });

  it("saves and loads all four split types", async () => {
    const two = (a: number, b: number) => [
      { userId: alice, value: a },
      { userId: bob, value: b },
    ];
    const cases: [ExpenseInput["split"], number, number, number | null][] = [
      [{ type: "equal", userIds: [alice] }, 100_01, 0, null],
      [{ type: "exact", entries: two(100_00, 1) }, 100_00, 1, null],
      [{ type: "percent", entries: two(3333, 6667) }, 33_33, 66_68, 3333],
      [{ type: "shares", entries: two(3, 1) }, 75_01, 25_00, 3],
    ];
    for (const [split, aliceGets, bobGets, typed] of cases) {
      const saved = (await findExpense(db, groupId, await createdId({ split })))!;
      const part = (id: string) => saved.splits.find((s) => s.userId === id);
      expect(saved.splitType).toBe(split.type);
      expect(part(alice)).toMatchObject({ amountPaise: aliceGets, splitInput: typed });
      expect(part(bob)?.amountPaise ?? 0).toBe(bobGets);
    }
  });

  it("creates one expense from 10 identical submits at once", async () => {
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 10 }, () => create({}, key)));
    expect(results.filter((r) => r.status === "created")).toHaveLength(1);
    expect(results.filter((r) => r.status === "existing")).toHaveLength(9);
    expect(await countExpenses(db, groupId)).toBe(1);
    expect(await log()).toHaveLength(1);
  });

  it("does not pretend to save different details sent with a used key", async () => {
    const key = randomUUID();
    await create({}, key);
    expect(await create({ amountPaise: 500_00 }, key)).toEqual({ status: "key_reused" });
    expect(await countExpenses(db, groupId)).toBe(1);
  });

  it("does not reveal another group's expense through its key", async () => {
    const key = randomUUID();
    await create({}, key);
    const other = await createGroup(db, { name: "Other", actorId: bob });
    const split = { type: "equal" as const, userIds: [bob] };
    const result = await createExpense(db, {
      groupId: other,
      actorId: bob,
      idempotencyKey: key,
      input: input({ paidBy: bob, split }),
    });
    expect(result).toEqual({ status: "key_reused" });
  });

  it.each<[string, () => Partial<ExpenseInput>, string]>([
    ["a payer outside the group", () => ({ paidBy: outsider }), "not_in_group"],
    [
      "a person outside the group",
      () => ({ split: { type: "equal", userIds: [alice, outsider] } }),
      "not_in_group",
    ],
    [
      "a split that does not add up",
      () => ({ split: { type: "exact", entries: [{ userId: alice, value: 1 }] } }),
      "invalid_split",
    ],
  ])("refuses %s", async (_, changes, status) => {
    expect(await create(changes())).toEqual({ status });
    expect(await countExpenses(db, groupId)).toBe(0);
  });

  it("saves nothing when the last step fails", async () => {
    await db.execute(
      sql`alter table activity_log add constraint fail_on_purpose check (action <> 'expense.created') not valid`,
    );
    try {
      await expect(create()).rejects.toThrow();
    } finally {
      await db.execute(sql`alter table activity_log drop constraint fail_on_purpose`);
    }
    expect(await db.$count(expenses, eq(expenses.groupId, groupId))).toBe(0);
    expect(await db.$count(expenseSplits, eq(expenseSplits.groupId, groupId))).toBe(0);
  });
});

describe("editing", () => {
  const edit = (
    expenseId: string,
    version: number,
    changes: Partial<ExpenseInput>,
    group = groupId,
  ) =>
    updateExpense(db, { groupId: group, expenseId, version, actorId: bob, input: input(changes) });

  it("replaces the splits, raises the version and logs before and after", async () => {
    const id = await createdId();
    const split = { type: "equal" as const, userIds: [bob] };
    expect(await edit(id, 1, { amountPaise: 200_00, split })).toEqual({ status: "saved" });
    expect(await findExpense(db, groupId, id)).toMatchObject({
      version: 2,
      amountPaise: 200_00,
      splits: [{ userId: bob, amountPaise: 200_00 }],
    });
    expect((await log())[1]).toMatchObject({
      action: "expense.edited",
      actorId: bob,
      before: { amountPaise: 100_01 },
      after: { amountPaise: 200_00 },
    });
  });

  it("lets exactly one of 10 edits at once win", async () => {
    const id = await createdId();
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => edit(id, 1, { description: `Edit ${i}` })),
    );
    expect(results.filter((r) => r.status === "saved")).toHaveLength(1);
    expect(results.filter((r) => r.status === "conflict")).toHaveLength(9);
    const winner = results.findIndex((r) => r.status === "saved");
    expect(await findExpense(db, groupId, id)).toMatchObject({
      version: 2,
      description: `Edit ${winner}`,
    });
    expect(await log()).toHaveLength(2);
  });

  it("does nothing when nothing changed", async () => {
    const id = await createdId();
    expect(await edit(id, 1, {})).toEqual({ status: "saved" });
    expect((await findExpense(db, groupId, id))!.version).toBe(1);
    expect(await log()).toHaveLength(1);
  });

  it("can't reach an expense through another group", async () => {
    const id = await createdId();
    const other = await createGroup(db, { name: "Other", actorId: bob });
    expect(await findExpense(db, other, id)).toBeUndefined();
    expect(await edit(id, 1, { description: "Hijacked" }, other)).toEqual({ status: "not_found" });
    expect(
      await deleteExpense(db, { groupId: other, expenseId: id, version: 1, actorId: bob }),
    ).toEqual({
      status: "not_found",
    });
    expect((await findExpense(db, groupId, id))!.description).toBe("Dinner");
  });
});

describe("deleting", () => {
  const remove = (expenseId: string, version: number) =>
    deleteExpense(db, { groupId, expenseId, version, actorId: bob });

  it("hides the expense but keeps the row, and logs what it was", async () => {
    const id = await createdId();
    expect(await remove(id, 1)).toEqual({ status: "saved" });
    expect(await findExpense(db, groupId, id)).toBeUndefined();
    expect(await countExpenses(db, groupId)).toBe(0);
    expect(await db.$count(expenses, eq(expenses.id, id))).toBe(1);
    expect((await log())[1]).toMatchObject({
      action: "expense.deleted",
      before: { description: "Dinner" },
      after: null,
    });
  });

  it("refuses when the expense changed, or is already gone", async () => {
    const id = await createdId();
    await updateExpense(db, {
      groupId,
      expenseId: id,
      version: 1,
      actorId: bob,
      input: input({ description: "Changed" }),
    });
    expect(await remove(id, 1)).toEqual({ status: "conflict" });
    expect(await remove(id, 2)).toEqual({ status: "saved" });
    expect(await remove(id, 3)).toEqual({ status: "deleted" });
    expect(await log()).toHaveLength(3);
  });
});

it("makes an archived group read-only", async () => {
  const id = await createdId();
  await setGroupArchived(db, { groupId, archived: true, actorId: alice });
  const target = { groupId, expenseId: id, version: 1, actorId: alice };
  expect(await create()).toEqual({ status: "archived" });
  expect(await updateExpense(db, { ...target, input: input({ description: "x" }) })).toEqual({
    status: "archived",
  });
  expect(await deleteExpense(db, target)).toEqual({ status: "archived" });
});

it("lists newest first, with this person's share", async () => {
  await createdId({ description: "Old", expenseDate: "2026-12-01" });
  await createdId({ description: "New", split: { type: "equal", userIds: [alice] } });
  const list = (userId: string, limit = 50) => listExpenses(db, { groupId, userId, limit });
  expect(await list(bob)).toMatchObject([
    { description: "New", yourSharePaise: null, payerName: "alice" },
    { description: "Old", yourSharePaise: expect.any(Number) },
  ]);
  expect(await list(bob, 1)).toHaveLength(1);
});
