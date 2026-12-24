import { randomUUID } from "node:crypto";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openTestDb, type TestDb } from "@/test/db";
import {
  accounts,
  expenses,
  expenseSplits,
  groupMembers,
  groups,
  invites,
  settlements,
  users,
} from "./schema";

let db: TestDb;
let close: () => Promise<void>;
let alice: string, bob: string, outsider: string, group: string, otherGroup: string;

async function addUser(name: string) {
  const [row] = await db
    .insert(users)
    .values({ name, email: `${name}@example.com` })
    .returning();
  return row!.id;
}

async function addGroup(name: string, members: string[]) {
  const [row] = await db.insert(groups).values({ name, createdBy: members[0]! }).returning();
  await db.insert(groupMembers).values(members.map((userId) => ({ groupId: row!.id, userId })));
  return row!.id;
}

const expense = (overrides: Partial<typeof expenses.$inferInsert> = {}) => ({
  groupId: group,
  description: "Dinner",
  amountPaise: 100_00,
  paidBy: alice,
  expenseDate: "2026-12-24",
  splitType: "equal" as const,
  idempotencyKey: randomUUID(),
  createdBy: alice,
  ...overrides,
});

const settlement = (overrides: Partial<typeof settlements.$inferInsert> = {}) => ({
  groupId: group,
  fromUser: bob,
  toUser: alice,
  amountPaise: 50_00,
  idempotencyKey: randomUUID(),
  createdBy: bob,
  ...overrides,
});

async function addExpense() {
  const [row] = await db.insert(expenses).values(expense()).returning();
  return row!;
}

/** Checks which constraint fired, so a test can't pass because of some unrelated error. */
async function expectViolation(query: PromiseLike<unknown>, constraint: string) {
  const error = await Promise.resolve(query).then(
    () => null,
    (e: Error) => e,
  );
  expect(error, "expected the database to reject this").not.toBeNull();
  expect(error!.cause).toMatchObject({ constraint_name: constraint });
}

beforeAll(async () => {
  ({ db, close } = await openTestDb());
  alice = await addUser("alice");
  bob = await addUser("bob");
  outsider = await addUser("outsider");
  group = await addGroup("Goa trip", [alice, bob]);
  otherGroup = await addGroup("Other", [outsider]);
});

afterAll(() => close?.());

describe("expenses", () => {
  it("accepts a valid expense, with version 1 and exact large amounts", async () => {
    const [row] = await db
      .insert(expenses)
      .values(expense({ amountPaise: 9_007_199_254_740_991 }))
      .returning();
    expect(row).toMatchObject({
      version: 1,
      deletedAt: null,
      amountPaise: 9_007_199_254_740_991,
      expenseDate: "2026-12-24",
    });
  });

  it.each([0, -1])("rejects an amount of %i", async (amountPaise) => {
    await expectViolation(
      db.insert(expenses).values(expense({ amountPaise })),
      "expenses_amount_positive",
    );
  });

  it("rejects a payer who is not in the group", async () => {
    await expectViolation(
      db.insert(expenses).values(expense({ paidBy: outsider })),
      "expenses_paid_by_member_fk",
    );
  });

  it("rejects a repeated idempotency key", async () => {
    const { idempotencyKey } = await addExpense();
    await expectViolation(
      db.insert(expenses).values(expense({ idempotencyKey })),
      "expenses_idempotency_key_unique",
    );
  });
});

describe("expense_splits", () => {
  it("accepts a zero split", async () => {
    const { id } = await addExpense();
    await db.insert(expenseSplits).values([
      { expenseId: id, groupId: group, userId: alice, amountPaise: 1 },
      { expenseId: id, groupId: group, userId: bob, amountPaise: 0 },
    ]);
    const rows = await db.select().from(expenseSplits).where(eq(expenseSplits.expenseId, id));
    expect(rows).toHaveLength(2);
  });

  it("rejects a negative split", async () => {
    const { id } = await addExpense();
    await expectViolation(
      db
        .insert(expenseSplits)
        .values({ expenseId: id, groupId: group, userId: bob, amountPaise: -1 }),
      "expense_splits_amount_not_negative",
    );
  });

  it("rejects a person who is not in the group", async () => {
    const { id } = await addExpense();
    await expectViolation(
      db
        .insert(expenseSplits)
        .values({ expenseId: id, groupId: group, userId: outsider, amountPaise: 1 }),
      "expense_splits_member_fk",
    );
  });

  it("rejects a group that differs from the expense's group", async () => {
    const { id } = await addExpense();
    await expectViolation(
      db
        .insert(expenseSplits)
        .values({ expenseId: id, groupId: otherGroup, userId: outsider, amountPaise: 1 }),
      "expense_splits_expense_fk",
    );
  });
});

describe("settlements", () => {
  it("accepts a valid settlement", async () => {
    await db.insert(settlements).values(settlement());
  });

  it("rejects paying yourself", async () => {
    await expectViolation(
      db.insert(settlements).values(settlement({ toUser: bob })),
      "settlements_different_users",
    );
  });

  it("rejects an amount of zero", async () => {
    await expectViolation(
      db.insert(settlements).values(settlement({ amountPaise: 0 })),
      "settlements_amount_positive",
    );
  });

  it("rejects a non-member on either side", async () => {
    await expectViolation(
      db.insert(settlements).values(settlement({ fromUser: outsider })),
      "settlements_from_member_fk",
    );
    await expectViolation(
      db.insert(settlements).values(settlement({ toUser: outsider })),
      "settlements_to_member_fk",
    );
  });

  it("rejects a repeated idempotency key", async () => {
    const values = settlement();
    await db.insert(settlements).values(values);
    await expectViolation(
      db.insert(settlements).values(values),
      "settlements_idempotency_key_unique",
    );
  });
});

describe("groups", () => {
  it("rejects joining the same group twice", async () => {
    await expectViolation(
      db.insert(groupMembers).values({ groupId: group, userId: bob }),
      "group_members_group_id_user_id_pk",
    );
  });

  it("rejects a repeated invite token", async () => {
    const values = { groupId: group, token: "t", createdBy: alice, expiresAt: new Date() };
    await db.insert(invites).values(values);
    await expectViolation(db.insert(invites).values(values), "invites_token_unique");
  });
});

describe("Auth.js adapter", () => {
  it("creates a user, links Google, and finds them again", async () => {
    const adapter = DrizzleAdapter(db, { usersTable: users, accountsTable: accounts });
    const created = await adapter.createUser!({
      id: "ignored-because-the-database-generates-it",
      name: "Kabir",
      email: "kabir@example.com",
      emailVerified: null,
    });
    await adapter.linkAccount!({
      userId: created.id,
      type: "oidc",
      provider: "google",
      providerAccountId: "google-123",
    });

    const found = await adapter.getUserByAccount!({
      provider: "google",
      providerAccountId: "google-123",
    });
    expect(found).toMatchObject({ id: created.id, name: "Kabir" });
  });
});
