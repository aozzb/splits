import { randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { activityLog, groupMembers, settlements, users } from "@/db/schema";
import { simplifyDebts } from "@/domain/simplify";
import { createExpense, deleteExpense } from "@/expenses/data";
import type { ExpenseInput } from "@/expenses/schemas";
import { createGroup, setGroupArchived } from "@/groups/data";
import { openTestDb, type TestDb } from "@/test/db";
import {
  balancesForUser,
  deletePayment,
  findPayment,
  groupBalances,
  listPayments,
  recordPayment,
} from "./data";

let db: TestDb;
let close: () => Promise<void>;
let asha: string, bala: string, chitra: string, dev: string, outsider: string;
let people: string[], groupId: string;

async function addUser(name: string) {
  const [row] = await db
    .insert(users)
    .values({ name, email: `${name}@example.com` })
    .returning();
  return row!.id;
}

async function spend(paidBy: string, amountPaise: number, split?: ExpenseInput["split"]) {
  const result = await createExpense(db, {
    groupId,
    actorId: asha,
    idempotencyKey: randomUUID(),
    input: {
      description: "Test",
      amountPaise,
      paidBy,
      expenseDate: "2026-12-24",
      split: split ?? { type: "equal", userIds: people },
    },
  });
  if (result.status !== "created") throw new Error(result.status);
  return result.expenseId;
}

const pay = (
  fromUser: string,
  toUser: string,
  amountPaise: number,
  idempotencyKey: string = randomUUID(),
  actorId = asha,
) =>
  recordPayment(db, { groupId, actorId, idempotencyKey, input: { fromUser, toUser, amountPaise } });

const balances = async () =>
  (await groupBalances(db, groupId, people)).map((balance) => balance.balancePaise);
const payments = () => listPayments(db, { groupId, limit: 50 });
const log = async () =>
  (
    await db
      .select()
      .from(activityLog)
      .where(and(eq(activityLog.groupId, groupId), like(activityLog.action, "payment.%")))
      .orderBy(activityLog.createdAt)
  ).map(({ action, before, after }) => ({ action, before, after }));

beforeAll(async () => {
  ({ db, close } = await openTestDb());
  asha = await addUser("asha");
  bala = await addUser("bala");
  chitra = await addUser("chitra");
  dev = await addUser("dev");
  outsider = await addUser("outsider");
  people = [asha, bala, chitra, dev];
});
beforeEach(async () => {
  groupId = await createGroup(db, { name: "Trip", actorId: asha });
  await db.insert(groupMembers).values([bala, chitra, dev].map((userId) => ({ groupId, userId })));
});
afterAll(() => close?.());

describe("balances", () => {
  it("match a trip worked out by hand", async () => {
    await spend(asha, 4_000_00);
    await spend(bala, 1_200_00);
    expect(await balances()).toEqual([2_700_00, -100_00, -1_300_00, -1_300_00]);
    expect(await pay(chitra, asha, 500_00)).toEqual({ status: "recorded" });
    expect(await balances()).toEqual([2_200_00, -100_00, -800_00, -1_300_00]);
  });

  it("are zero for a group with nothing in it", async () => {
    expect(await balances()).toEqual([0, 0, 0, 0]);
  });

  it("ignore deleted expenses and payments, and other groups", async () => {
    const id = await spend(asha, 400_00);
    const other = await createGroup(db, { name: "Other", actorId: asha });
    await pay(bala, asha, 100_00);
    await deletePayment(db, { groupId, paymentId: (await payments())[0]!.id, actorId: asha });
    expect(await balances()).toEqual([300_00, -100_00, -100_00, -100_00]);
    await deleteExpense(db, { groupId, expenseId: id, version: 1, actorId: asha });
    expect(await balances()).toEqual([0, 0, 0, 0]);
    expect(await groupBalances(db, other, [asha])).toEqual([{ userId: asha, balancePaise: 0 }]);
  });

  it("are the same when read for one person across groups", async () => {
    await spend(asha, 100_01);
    await spend(dev, 7_77);
    await pay(chitra, asha, 10_00);
    const all = await balances();
    for (const [i, userId] of people.entries()) {
      expect((await balancesForUser(db, userId, [groupId])).get(groupId)).toBe(all[i]);
    }
    expect((await balancesForUser(db, asha, [])).size).toBe(0);
  });

  it("reach zero after recording every suggestion", async () => {
    await spend(asha, 1_234_57);
    await spend(bala, 99_99, {
      type: "shares",
      entries: [
        { userId: chitra, value: 2 },
        { userId: dev, value: 5 },
      ],
    });
    for (const p of simplifyDebts(await groupBalances(db, groupId, people))) {
      expect(await pay(p.fromUser, p.toUser, p.amountPaise)).toEqual({ status: "recorded" });
    }
    expect(await balances()).toEqual([0, 0, 0, 0]);
  });
});

describe("recording a payment", () => {
  beforeEach(async () => {
    await spend(asha, 400_00); // everyone else owes Asha ₹100
  });

  it("saves one payment and one activity row", async () => {
    await pay(bala, asha, 60_00);
    const after = { fromUser: bala, toUser: asha, amountPaise: 60_00 };
    expect(await payments()).toMatchObject([after]);
    expect(await log()).toEqual([{ action: "payment.recorded", before: null, after }]);
  });

  it("saves one payment from 10 identical requests at once", async () => {
    const key = randomUUID();
    // Half the debt, so only the key can stop a second one.
    const results = await Promise.all(
      Array.from({ length: 10 }, () => pay(bala, asha, 50_00, key)),
    );
    expect(results.filter((r) => r.status === "recorded")).toHaveLength(1);
    expect(results.filter((r) => r.status === "existing")).toHaveLength(9);
    expect(await payments()).toHaveLength(1);
  });

  it("saves one payment when several people record the same debt at once", async () => {
    const results = await Promise.all(
      people.map((actorId) => pay(bala, asha, 100_00, randomUUID(), actorId)),
    );
    expect(results.filter((r) => r.status === "recorded")).toHaveLength(1);
    expect(results.filter((r) => r.status === "too_much")).toHaveLength(3);
    expect(await balances()).toEqual([200_00, 0, -100_00, -100_00]);
  });

  it("refuses more than is owed, in the wrong direction, or between two who both owe", async () => {
    expect(await pay(bala, asha, 100_01)).toEqual({ status: "too_much", largestPaise: 100_00 });
    expect(await pay(asha, bala, 1)).toEqual({ status: "too_much", largestPaise: 0 });
    expect(await pay(bala, dev, 1)).toEqual({ status: "too_much", largestPaise: 0 });
    expect(await payments()).toEqual([]);
  });

  it("does not pretend to save different details sent with a used key", async () => {
    const key = randomUUID();
    await pay(bala, asha, 50_00, key);
    expect(await pay(bala, asha, 40_00, key)).toEqual({ status: "key_reused" });
    expect(await payments()).toHaveLength(1);
  });

  it("refuses someone outside the group", async () => {
    expect(await pay(outsider, asha, 1)).toEqual({ status: "not_in_group" });
  });

  it("is refused in an archived group, and so is deleting", async () => {
    await pay(bala, asha, 50_00);
    const [payment] = await payments();
    await setGroupArchived(db, { groupId, archived: true, actorId: asha });
    expect(await pay(dev, asha, 1)).toEqual({ status: "archived" });
    expect(await deletePayment(db, { groupId, paymentId: payment!.id, actorId: asha })).toEqual({
      status: "archived",
    });
  });
});

describe("deleting a payment", () => {
  it("brings the debt back, keeps the row, and logs once", async () => {
    await spend(asha, 400_00);
    await pay(bala, asha, 100_00);
    const paymentId = (await payments())[0]!.id;
    const remove = () => deletePayment(db, { groupId, paymentId, actorId: bala });
    const results = await Promise.all([remove(), remove()]);
    expect(results.map((r) => r.status).toSorted()).toEqual(["already_gone", "deleted"]);
    expect(await balances()).toEqual([300_00, -100_00, -100_00, -100_00]);
    expect(await db.$count(settlements, eq(settlements.id, paymentId))).toBe(1);
    expect((await log()).map((row) => row.action)).toEqual(["payment.recorded", "payment.deleted"]);
  });

  it("can't reach a payment through another group", async () => {
    await spend(asha, 400_00);
    await pay(bala, asha, 100_00);
    const paymentId = (await payments())[0]!.id;
    const other = await createGroup(db, { name: "Other", actorId: outsider });
    expect(await findPayment(db, other, paymentId)).toBeUndefined();
    expect(await deletePayment(db, { groupId: other, paymentId, actorId: outsider })).toEqual({
      status: "already_gone",
    });
    expect(await payments()).toHaveLength(1);
  });
});
