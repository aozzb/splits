import { randomUUID } from "node:crypto";
import { and, asc, count, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import {
  activityLog,
  expenses,
  expenseSplits,
  groupMembers,
  groups,
  invites,
  settlements,
  users,
} from "@/db/schema";
import type { Db } from "@/db/types";
import { snapshot } from "@/expenses/data";
import { FRIENDS, sampleTrip } from "./trip";

export const DEMOS_PER_HOUR = 30;
/** How many old demos each new one removes. More than one, so a backlog always shrinks. */
const REMOVED_PER_DEMO = 5;

const PEOPLE = 1 + FRIENDS.length;

/**
 * Makes a new visitor with their own friends and their own copy of the sample trip, and
 * returns the visitor's user id. Returns null when too many demos were started recently.
 */
export function createDemo(db: Db, now: Date = new Date()) {
  return db.transaction(async (tx) => {
    // Visitors take turns, so two can't both take the last place in the hour.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('splits-demo'))`);
    await removeExpiredDemos(tx, REMOVED_PER_DEMO);
    // A demo lasts 24 hours, so one with over 23 left started within the last hour.
    const [recent] = await tx
      .select({ people: count() })
      .from(users)
      .where(gt(users.demoExpiresAt, sql`now() + interval '23 hours'`));
    if (recent!.people >= DEMOS_PER_HOUR * PEOPLE) return null;

    const people = ["Demo visitor", ...FRIENDS].map((name) => ({
      id: randomUUID(),
      name,
      // Every user needs a unique address. ".invalid" can never be a real one.
      email: `${randomUUID()}@demo.invalid`,
      demoExpiresAt: sql`now() + interval '24 hours'`,
    }));
    await tx.insert(users).values(people);
    const ids = people.map((person) => person.id) as [string, string, string, string];
    await insertTrip(tx, ids, now);
    return ids[0];
  });
}

/** Written in bulk: saving 26 expenses one by one would take well over 100 queries. */
async function insertTrip(tx: Db, ids: [string, string, string, string], now: Date) {
  const [you] = ids;
  const trip = sampleTrip(ids, now);
  const { edited, deleted, payments } = trip;
  const groupId = randomUUID();
  const lastChange = payments.at(-1)!.createdAt;

  await tx.insert(groups).values({
    id: groupId,
    name: "Goa trip",
    createdBy: you,
    createdAt: trip.startedAt,
    updatedAt: lastChange,
  });
  await tx.insert(groupMembers).values(
    ids.map((userId, i) => ({
      groupId,
      userId,
      joinedAt: new Date(trip.startedAt.getTime() + i * 60_000),
    })),
  );

  const all = [...trip.expenses, deleted.expense];
  await tx.insert(expenses).values(
    all.map((expense) => {
      const isEdited = expense.id === edited.after.id;
      const isDeleted = expense.id === deleted.expense.id;
      return {
        id: expense.id,
        groupId,
        description: expense.description,
        amountPaise: expense.amountPaise,
        paidBy: expense.paidBy,
        expenseDate: expense.expenseDate,
        splitType: expense.splitType,
        createdAt: expense.createdAt,
        createdBy: expense.paidBy,
        idempotencyKey: randomUUID(),
        version: isEdited || isDeleted ? 2 : 1,
        updatedAt: isEdited ? edited.at : isDeleted ? deleted.at : expense.createdAt,
        deletedAt: isDeleted ? deleted.at : null,
      };
    }),
  );
  await tx
    .insert(expenseSplits)
    .values(all.flatMap(({ id, splits }) => splits.map((s) => ({ ...s, expenseId: id, groupId }))));
  await tx
    .insert(settlements)
    .values(
      payments.map((p) => ({ ...p, groupId, createdBy: p.fromUser, idempotencyKey: randomUUID() })),
    );

  // The same rows logActivity would have written, with the dates of the trip.
  const row = (
    [entityType, action]: [string, string],
    entityId: string,
    actorId: string,
    createdAt: Date,
    changes: { before?: unknown; after?: unknown } = {},
  ) => ({ groupId, entityType, action, entityId, actorId, createdAt, ...changes });
  await tx.insert(activityLog).values([
    row(["group", "group.created"], groupId, you, trip.startedAt, { after: { name: "Goa trip" } }),
    ...ids.slice(1).map((id, i) => {
      const joinedAt = new Date(trip.startedAt.getTime() + (i + 1) * 60_000);
      return row(["member", "member.joined"], id, id, joinedAt);
    }),
    ...all.map((expense) =>
      row(["expense", "expense.created"], expense.id, expense.paidBy, expense.createdAt, {
        after: snapshot(expense.id === edited.after.id ? edited.before : expense),
      }),
    ),
    row(["expense", "expense.edited"], edited.after.id, edited.by, edited.at, {
      before: snapshot(edited.before),
      after: snapshot(edited.after),
    }),
    row(["expense", "expense.deleted"], deleted.expense.id, deleted.by, deleted.at, {
      before: snapshot(deleted.expense),
    }),
    ...payments.map(({ id, fromUser, toUser, amountPaise, createdAt }) =>
      row(["settlement", "payment.recorded"], id, fromUser, createdAt, {
        after: { fromUser, toUser, amountPaise },
      }),
    ),
  ]);
}

/**
 * Permanently deletes expired demos. This is the one place that really deletes money rows, so
 * it only takes groups made by an expired demo user in which every member is a demo user.
 */
export async function removeExpiredDemos(tx: Db, limit: number) {
  const visitors = await tx.execute<{ id: string }>(sql`
    select u.id from users u
    where u.demo_expires_at < now()
      and exists (select 1 from groups g where g.created_by = u.id)
      and not exists (
        select 1 from groups g
        join group_members m on m.group_id = g.id
        join users member on member.id = m.user_id
        where g.created_by = u.id and member.demo_expires_at is null
      )
    order by u.demo_expires_at limit ${limit}`);
  if (visitors.length === 0) return;

  const visitorIds = visitors.map((row) => row.id);
  const found = await tx
    .select({ groupId: groups.id, userId: groupMembers.userId })
    .from(groups)
    .innerJoin(groupMembers, eq(groupMembers.groupId, groups.id))
    .where(inArray(groups.createdBy, visitorIds));
  const groupIds = [...new Set(found.map((row) => row.groupId))];
  const userIds = [...new Set(found.map((row) => row.userId))];

  // Children before parents, because of the foreign keys.
  for (const table of [activityLog, settlements, expenseSplits, expenses, invites, groupMembers]) {
    await tx.delete(table).where(inArray(table.groupId, groupIds));
  }
  await tx.delete(groups).where(inArray(groups.id, groupIds));
  await tx.delete(users).where(and(inArray(users.id, userIds), isNotNull(users.demoExpiresAt)));
}

/** The visitor's sample trip: the first group they have. */
export async function findDemoGroup(db: Db, userId: string) {
  const [group] = await db
    .select({ id: groups.id })
    .from(groups)
    .where(eq(groups.createdBy, userId))
    .orderBy(asc(groups.createdAt))
    .limit(1);
  return group;
}
