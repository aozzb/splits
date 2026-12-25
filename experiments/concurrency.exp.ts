import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { activityLog, expenses, groupMembers, users } from "@/db/schema";
import { countExpenses, createExpense, findExpense, updateExpense } from "@/expenses/data";
import type { ExpenseInput } from "@/expenses/schemas";
import { createGroup } from "@/groups/data";
import { openTestDb, type TestDb } from "@/test/db";
import { record, total } from "./record";

const AT_ONCE = 50;
const ROUNDS = 20;

let db: TestDb;
let close: () => Promise<void>;
let people: string[];

beforeAll(async () => {
  // As many connections as requests, so they really do reach Postgres together.
  ({ db, close } = await openTestDb("experiments", AT_ONCE));
  const rows = await db
    .insert(users)
    .values([1, 2, 3, 4].map((n) => ({ name: `Person ${n}`, email: `p${n}@example.com` })))
    .returning();
  people = rows.map((row) => row.id);
});
afterAll(() => close?.());

async function newGroup() {
  const groupId = await createGroup(db, { name: "Experiment", actorId: people[0]! });
  await db.insert(groupMembers).values(people.slice(1).map((userId) => ({ groupId, userId })));
  return groupId;
}

const input = (amountPaise = 1000_01): ExpenseInput => ({
  description: "Dinner",
  amountPaise,
  paidBy: people[0]!,
  expenseDate: "2026-12-24",
  split: { type: "equal", userIds: people },
});

const together = <T>(run: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: AT_ONCE }, (_, i) => run(i)));

const countBy = (statuses: string[]) =>
  // Sorted, so two rounds with the same counts look the same in the file.
  statuses
    .toSorted()
    .reduce<Record<string, number>>(
      (counts, status) => ({ ...counts, [status]: (counts[status] ?? 0) + 1 }),
      {},
    );

it("saves one expense from identical requests", async () => {
  const submit = async (sameKey: boolean) => {
    const groupId = await newGroup();
    const key = randomUUID();
    const results = await together(() =>
      createExpense(db, {
        groupId,
        actorId: people[0]!,
        idempotencyKey: sameKey ? key : randomUUID(),
        input: input(),
      }),
    );
    return {
      answers: countBy(results.map((result) => result.status)),
      expensesSaved: await countExpenses(db, groupId),
    };
  };
  const sameKey = [];
  for (let round = 0; round < ROUNDS; round++) sameKey.push(await submit(true));
  const differentKeys = await submit(false);

  record(
    "1-same-request",
    `${AT_ONCE} identical "add expense" requests at once with one idempotency key, ${ROUNDS} rounds. Then one round with a different key each, for comparison.`,
    { requestsAtOnce: AT_ONCE, rounds: sameKey, withDifferentKeys: differentKeys },
  );
  expect(sameKey.every((round) => round.expensesSaved === 1)).toBe(true);
  expect(differentKeys.expensesSaved).toBe(AT_ONCE);
});

it("lets one edit win", async () => {
  const rounds = [];
  for (let round = 0; round < ROUNDS; round++) {
    const groupId = await newGroup();
    const created = await createExpense(db, {
      groupId,
      actorId: people[0]!,
      idempotencyKey: randomUUID(),
      input: input(),
    });
    if (created.status !== "created") throw new Error(created.status);
    const { expenseId } = created;
    // Everyone saw version 1, and each sends a different amount.
    const results = await together((i) =>
      updateExpense(db, {
        groupId,
        expenseId,
        version: 1,
        actorId: people[i % people.length]!,
        input: input(2000_00 + i),
      }),
    );
    const winner = results.findIndex((result) => result.status === "saved");
    const saved = (await findExpense(db, groupId, expenseId))!;
    const log = await db.select().from(activityLog).where(eq(activityLog.entityId, expenseId));
    rounds.push({
      answers: countBy(results.map((result) => result.status)),
      versionAfter: saved.version,
      savedTheWinnersAmount: saved.amountPaise === 2000_00 + winner,
      splitsAddUp: total(saved.splits.map((split) => split.amountPaise)) === saved.amountPaise,
      editsLogged: log.filter((row) => row.action === "expense.edited").length,
    });
  }
  record(
    "2-edits-at-once",
    `${AT_ONCE} people save a different edit of the same version of one expense at once, ${ROUNDS} rounds. "conflict" is the answer that makes the page say someone else edited it.`,
    { editsAtOnce: AT_ONCE, rounds },
  );
  expect(new Set(rounds.map((round) => JSON.stringify(round))).size).toBe(1);
  expect(rounds[0]).toMatchObject({ answers: { saved: 1, conflict: AT_ONCE - 1 } });
  expect(await db.$count(expenses)).toBeGreaterThan(ROUNDS);
});
