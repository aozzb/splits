import { eq, getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { users } from "@/db/schema";
import { countExpenses, listExpenses, updateExpense } from "@/expenses/data";
import { listActivity } from "@/groups/activity";
import { describeActivity } from "@/groups/activity-text";
import {
  createGroup,
  findActiveInvite,
  findGroupAsMember,
  joinWithInvite,
  listGroups,
  listMembers,
  replaceInvite,
} from "@/groups/data";
import { groupBalances } from "@/settlements/data";
import { openTestDb, type TestDb } from "@/test/db";
import { createDemo, DEMOS_PER_HOUR, findDemoGroup, removeExpiredDemos } from "./data";

let db: TestDb;
let close: () => Promise<void>;
let alice: string;

const start = async () => {
  const visitor = await createDemo(db);
  if (!visitor) throw new Error("The demo is busy");
  return { visitor, groupId: (await findDemoGroup(db, visitor))!.id };
};

/** Makes every demo that exists now look this many hours old. */
const age = (hours: number) =>
  db
    .update(users)
    .set({ demoExpiresAt: sql`${users.demoExpiresAt} - ${hours} * interval '1 hour'` })
    .where(sql`${users.demoExpiresAt} is not null`);

const tables = Object.values(schema).filter((value) => is(value, PgTable));
async function everything() {
  const all: Record<string, string[]> = {};
  for (const table of tables) {
    const rows = await db.execute<{ row: string }>(
      sql`select to_jsonb(t)::text as row from ${table} t order by 1`,
    );
    all[getTableName(table)] = rows.map((r) => r.row);
  }
  return all;
}

beforeAll(async () => {
  ({ db, close } = await openTestDb());
});
beforeEach(async () => {
  await db.execute(sql`truncate users cascade`);
  const [row] = await db.insert(users).values({ email: "alice@example.com" }).returning();
  alice = row!.id;
});
afterAll(() => close?.());

describe("starting a demo", () => {
  it("makes a trip that every tab can show", async () => {
    const { visitor, groupId } = await start();
    const members = await listMembers(db, groupId);
    expect(members.map((m) => m.name)).toEqual([
      "Demo visitor",
      "Priya Shah",
      "Rohan Mehta",
      "Kabir Rao",
    ]);
    expect(await countExpenses(db, groupId)).toBe(25);
    const balances = await groupBalances(
      db,
      groupId,
      members.map((m) => m.id),
    );
    expect(balances.reduce((sum, b) => sum + b.balancePaise, 0)).toBe(0);
    expect(balances.find((b) => b.userId === visitor)!.balancePaise).toBeGreaterThan(0);

    const activity = await listActivity(db, { groupId, limit: 100 });
    const texts = activity.map((entry) => describeActivity(entry, () => "Someone").text);
    // 1 group, 3 joined, 26 added, 1 edited, 1 deleted, 2 payments.
    expect(texts).toHaveLength(34);
    expect(texts.filter((text) => text.includes("made a change"))).toEqual([]);
    expect(activity.filter((entry) => entry.undoVersion !== null)).toHaveLength(1);
  });

  it("makes expenses that can be edited like any other", async () => {
    const { visitor, groupId } = await start();
    const [expense] = await listExpenses(db, { groupId, userId: visitor, limit: 1 });
    const result = await updateExpense(db, {
      groupId,
      expenseId: expense!.id,
      version: 1,
      actorId: visitor,
      input: {
        description: "Changed",
        amountPaise: 1_00,
        paidBy: visitor,
        expenseDate: "2026-12-24",
        split: { type: "equal", userIds: [visitor] },
      },
    });
    expect(result).toEqual({ status: "saved" });
  });

  it("gives each visitor a trip the other can't see", async () => {
    const [one, two] = [await start(), await start()];
    expect(await findGroupAsMember(db, one.groupId, two.visitor)).toBeUndefined();
    expect((await listGroups(db, two.visitor)).map((g) => g.id)).toEqual([two.groupId]);
  });

  it("never allows more than the limit in an hour, even all at once", async () => {
    const results = await Promise.all(
      Array.from({ length: DEMOS_PER_HOUR + 10 }, () => createDemo(db)),
    );
    expect(results.filter(Boolean)).toHaveLength(DEMOS_PER_HOUR);
    await age(1.01);
    expect(await createDemo(db)).not.toBeNull();
  });
});

describe("keeping demos and real groups apart", () => {
  it("doesn't let a demo visitor invite anyone", async () => {
    const { visitor, groupId } = await start();
    await replaceInvite(db, { groupId, actorId: visitor });
    expect(await findActiveInvite(db, groupId)).toBeUndefined();
  });

  it("doesn't let a demo visitor join a real group", async () => {
    const { visitor } = await start();
    const groupId = await createGroup(db, { name: "Real", actorId: alice });
    await replaceInvite(db, { groupId, actorId: alice });
    const { token } = (await findActiveInvite(db, groupId))!;
    expect(await joinWithInvite(db, { token, userId: visitor })).toBeNull();
    expect(await listMembers(db, groupId)).toHaveLength(1);
  });
});

describe("removing expired demos", () => {
  it("removes every trace of them and leaves everything else exactly as it was", async () => {
    const real = await createGroup(db, { name: "Real", actorId: alice });
    await replaceInvite(db, { groupId: real, actorId: alice });
    const before = await everything();

    const old = await start();
    await createGroup(db, { name: "Another by the visitor", actorId: old.visitor });
    await db.insert(schema.writeLimits).values({ userId: old.visitor });
    await age(25);
    await removeExpiredDemos(db, 5);
    expect(await everything()).toEqual(before);
  });

  it("keeps demos that are still running", async () => {
    await start();
    await age(23);
    const before = await everything();
    await removeExpiredDemos(db, 5);
    expect(await everything()).toEqual(before);
  });

  it("happens when someone starts a new demo", async () => {
    const old = await start();
    await age(25);
    await start();
    expect(await db.$count(users, eq(users.id, old.visitor))).toBe(0);
  });

  it("refuses to delete a group that a real person is somehow in", async () => {
    const { groupId } = await start();
    await db.insert(schema.groupMembers).values({ groupId, userId: alice });
    await age(25);
    const before = await everything();
    await removeExpiredDemos(db, 5);
    expect(await everything()).toEqual(before);
  });
});
