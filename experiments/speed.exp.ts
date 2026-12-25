import { inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { expenseSplits, groupMembers, users } from "@/db/schema";
import { simplifyDebts } from "@/domain/simplify";
import { createGroup } from "@/groups/data";
import { groupBalances } from "@/settlements/data";
import { openTestDb, type TestDb } from "@/test/db";
import { record } from "./record";

const SIZES = [100, 1_000, 10_000];
const MEMBERS = 10;
const WARM_UP = 30;
const RUNS = 200;
const OTHER_GROUPS = 100;

let db: TestDb;
let close: () => Promise<void>;
let people: string[];

beforeAll(async () => {
  ({ db, close } = await openTestDb("experiments"));
  const rows = await db
    .insert(users)
    .values(Array.from({ length: MEMBERS }, (_, n) => ({ email: `p${n}@example.com` })))
    .returning();
  people = rows.map((row) => row.id);
});
afterAll(() => close?.());

/**
 * Adds groups with this many expenses each, and returns their ids. Every expense is split
 * between all members, so 10,000 expenses means 100,000 splits.
 */
async function addGroups(count: number, expensesEach: number) {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    ids.push(await createGroup(db, { name: `Group ${i}`, actorId: people[0]! }));
  }
  await db
    .insert(groupMembers)
    .values(ids.flatMap((groupId) => people.slice(1).map((userId) => ({ groupId, userId }))));
  // Written straight to the tables: saving them one by one would take minutes and isn't measured.
  // Amounts are whole multiples of the number of members, so the splits are exact.
  await db.transaction(async (tx) => {
    // Skips foreign key checks, which is safe here because every id comes from the query itself.
    await tx.execute(sql`set local session_replication_role = replica`);
    await tx.execute(sql`
      with member as (
        select group_id, user_id,
          row_number() over (partition by group_id order by user_id) - 1 as n
        from group_members where ${inArray(groupMembers.groupId, ids)}
      ), added as (
        insert into expenses (group_id, description, amount_paise, paid_by, expense_date,
          split_type, idempotency_key, created_by)
        select member.group_id, 'Expense ' || i, (100 + (i * 7919) % 50000) * ${MEMBERS}::int,
          member.user_id, date '2026-01-01' + i % 300, 'equal', gen_random_uuid(), member.user_id
        from generate_series(1, ${expensesEach}::int) i
        join member on member.n = (i * i) % ${MEMBERS}::int
        returning id, group_id, amount_paise
      )
      insert into expense_splits (expense_id, group_id, user_id, amount_paise)
      select added.id, added.group_id, member.user_id, added.amount_paise / ${MEMBERS}::int
      from added join member using (group_id)`);
  });
  return ids;
}

const round = (ms: number) => Math.round(ms * 100) / 100;
function summary(times: number[]) {
  const sorted = times.toSorted((a, b) => a - b);
  const at = (part: number) => round(sorted[Math.ceil(sorted.length * part) - 1]!);
  return { medianMs: at(0.5), p95Ms: at(0.95), slowestMs: at(1) };
}

async function time(run: () => unknown) {
  const times: number[] = [];
  for (let i = 0; i < WARM_UP + RUNS; i++) {
    const start = performance.now();
    await run();
    if (i >= WARM_UP) times.push(performance.now() - start);
  }
  return summary(times);
}

it("works out balances and settle-up", async () => {
  const groups: { size: number; groupId: string }[] = [];
  for (const size of SIZES) groups.push({ size, groupId: (await addGroups(1, size))[0]! });

  async function measure() {
    await db.execute(sql`vacuum analyze`);
    const rows = [];
    for (const { size, groupId } of groups) {
      const balances = await groupBalances(db, groupId, people);
      const payments = simplifyDebts(balances).length;
      expect(payments).toBeGreaterThan(0);
      expect(payments).toBeLessThan(MEMBERS);
      rows.push({
        expenses: size,
        balances: await time(() => groupBalances(db, groupId, people)),
        settleUp: await time(() => simplifyDebts(balances)),
        paymentsSuggested: payments,
      });
    }
    return { splitsInDatabase: await db.$count(expenseSplits), groups: rows };
  }

  const emptyQuery = await time(() => db.execute(sql`select 1`));
  const quietSite = await measure();
  await addGroups(OTHER_GROUPS, 1_000);
  const busySite = await measure();

  record(
    "3-speed",
    `Time to work out every balance (one query, then the sums) and the settle-up payments, in a group of ${MEMBERS}. "Quiet": only these three groups exist. "Busy": ${OTHER_GROUPS} other groups with 1,000 expenses each as well. ${RUNS} runs of each after ${WARM_UP} to warm up, one at a time. No internet delay and no page drawing. "emptyQuery" is the least any query can take here.`,
    { emptyQuery, quietSite, busySite },
  );
});
