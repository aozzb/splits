import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { users, writeLimits } from "@/db/schema";
import { openTestDb, type TestDb } from "@/test/db";
import { CHANGES_PER_MINUTE, limitChanges } from "./rate-limit";

let db: TestDb;
let close: () => Promise<void>;
let alice: string, bob: string;

const send = (userId: string, times: number) =>
  Promise.all(Array.from({ length: times }, () => limitChanges(db, userId)));
const allowed = async (userId: string, times: number) =>
  (await send(userId, times)).filter((refused) => !refused).length;
const age = (seconds: number) =>
  db
    .update(writeLimits)
    .set({ windowStartedAt: sql`now() - ${seconds} * interval '1 second'` })
    .where(eq(writeLimits.userId, alice));

beforeAll(async () => {
  ({ db, close } = await openTestDb());
  const rows = await db
    .insert(users)
    .values([{ email: "alice@example.com" }, { email: "bob@example.com" }])
    .returning();
  [alice, bob] = rows.map((row) => row.id) as [string, string];
});
beforeEach(() => db.delete(writeLimits));
afterAll(() => close?.());

it("allows exactly the limit when 50 changes arrive at once", async () => {
  expect(await allowed(alice, 50)).toBe(CHANGES_PER_MINUTE);
});

it("counts each person separately", async () => {
  await send(alice, 50);
  expect(await allowed(bob, 1)).toBe(1);
});

it("starts again after a minute, and not before", async () => {
  await send(alice, 50);
  await age(50);
  expect(await allowed(alice, 1)).toBe(0);
  await age(61);
  expect(await allowed(alice, 50)).toBe(CHANGES_PER_MINUTE);
});
