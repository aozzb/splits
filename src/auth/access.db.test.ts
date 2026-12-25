import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { createExpense, deleteExpense, listExpenses } from "@/expenses/data";
import type { ExpenseInput } from "@/expenses/schemas";
import {
  createGroup,
  findActiveInvite,
  joinWithInvite,
  replaceInvite,
  setGroupArchived,
} from "@/groups/data";
import { listPayments, recordPayment } from "@/settlements/data";
import { openTestDb, type TestDb } from "@/test/db";
import { CHANGES_PER_MINUTE } from "./rate-limit";

// Calls every real server action and group page as someone who should be refused. Only the
// session cookie and Next's cache are replaced; the access checks and database are the real ones.

const state = vi.hoisted(() => ({ userId: null as string | null, db: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/auth", () => ({
  auth: async () => (state.userId ? { user: { id: state.userId } } : null),
}));
vi.mock("@/db/client", () => ({
  get db() {
    return state.db;
  },
}));

let db: TestDb;
let close: () => Promise<void>;
let alice: string, bob: string, outsider: string;
let ids: Awaited<ReturnType<typeof setUp>>;

/** A group of Alice's with one of everything, an archived one, and one of the outsider's. */
async function setUp() {
  const groupId = await createGroup(db, { name: "Goa trip", actorId: alice });
  await replaceInvite(db, { groupId, actorId: alice });
  const { token } = (await findActiveInvite(db, groupId))!;
  await joinWithInvite(db, { token, userId: bob });
  const add = async () => {
    const params = { groupId, actorId: alice, idempotencyKey: randomUUID(), input: expense() };
    const result = await createExpense(db, params);
    if (result.status !== "created") throw new Error(result.status);
    return result.expenseId;
  };
  const expenseId = await add();
  const deletedId = await add();
  await deleteExpense(db, { groupId, actorId: alice, expenseId: deletedId, version: 1 });
  await recordPayment(db, {
    groupId,
    actorId: alice,
    idempotencyKey: randomUUID(),
    input: { fromUser: bob, toUser: alice, amountPaise: 1_00 },
  });
  const paymentId = (await listPayments(db, { groupId, limit: 1 }))[0]!.id;
  const archivedId = await createGroup(db, { name: "Old trip", actorId: alice });
  await setGroupArchived(db, { groupId: archivedId, archived: true, actorId: alice });
  const outsiderGroupId = await createGroup(db, { name: "Elsewhere", actorId: outsider });
  return { groupId, token, expenseId, deletedId, paymentId, archivedId, outsiderGroupId };
}

const expense = (): ExpenseInput => ({
  description: "Dinner",
  amountPaise: 100_00,
  paidBy: alice,
  expenseDate: "2026-12-24",
  split: { type: "equal", userIds: [alice, bob] },
});

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

// --- Every action, with a request that works for a member. An action missing here fails the
// "covers every action" test below.

const groupActions = () => import("@/groups/actions");
const expenseActions = () => import("@/expenses/actions");
const settlementActions = () => import("@/settlements/actions");

/** Need membership of the group they are given. */
const memberActions: Record<string, (groupId: string) => Promise<unknown>> = {
  renameGroupAction: async (groupId) =>
    (await groupActions()).renameGroupAction({}, form({ groupId, name: "Renamed" })),
  archiveGroupAction: async (groupId) =>
    (await groupActions()).archiveGroupAction({}, form({ groupId })),
  restoreGroupAction: async (groupId) =>
    (await groupActions()).restoreGroupAction(
      {},
      form({ groupId: groupId === ids.groupId ? ids.archivedId : groupId }),
    ),
  replaceInviteAction: async (groupId) =>
    (await groupActions()).replaceInviteAction({}, form({ groupId })),
  createExpenseAction: async (groupId) =>
    (await expenseActions()).createExpenseAction(groupId, randomUUID(), expense()),
  updateExpenseAction: async (groupId) =>
    (await expenseActions()).updateExpenseAction(groupId, ids.expenseId, 1, {
      ...expense(),
      amountPaise: 200_00,
    }),
  deleteExpenseAction: async (groupId) =>
    (await expenseActions()).deleteExpenseAction(groupId, ids.expenseId, 1),
  restoreExpenseAction: async (groupId) =>
    (await expenseActions()).restoreExpenseAction(groupId, ids.deletedId, 2),
  recordPaymentAction: async (groupId) =>
    (await settlementActions()).recordPaymentAction(groupId, randomUUID(), {
      fromUser: bob,
      toUser: alice,
      amountPaise: 1_00,
    }),
  deletePaymentAction: async (groupId) =>
    (await settlementActions()).deletePaymentAction(groupId, ids.paymentId),
};

/** Used by people who are not in the group yet, so being signed in is the only requirement. */
const signedInActions: Record<string, () => Promise<unknown>> = {
  createGroupAction: async () =>
    (await groupActions()).createGroupAction({}, form({ name: "New group" })),
  joinGroupAction: async () =>
    (await groupActions()).joinGroupAction({}, form({ token: ids.token })),
};
/** Only turns a pasted link into an address. It changes nothing. */
const openInviteLink = async () =>
  (await groupActions()).openInviteLinkAction({}, form({ link: ids.token }));

// --- Reading results

/** What the browser would get: "404", "redirect <path>", or whatever was returned. */
async function outcome(call: () => Promise<unknown>) {
  try {
    return await call();
  } catch (thrown) {
    const digest = String((thrown as { digest?: string }).digest);
    if (digest === "NEXT_HTTP_ERROR_FALLBACK;404") return "404";
    if (digest.startsWith("NEXT_REDIRECT")) return `redirect ${digest.split(";")[2]}`;
    throw thrown;
  }
}

const tables = Object.values(schema)
  .filter((value) => is(value, PgTable))
  .filter((table) => table !== schema.writeLimits);

/** Every row of every table except the rate limit counts. */
async function everything() {
  const rows = tables.map(async (table) => {
    const [row] = await db.execute<{ all: string }>(
      sql`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), '[]')::text as all from ${table} t`,
    );
    return `${getTableName(table)}: ${row!.all}`;
  });
  return Promise.all(rows);
}

// Setting up takes many writes, so tests share it until one of them may have changed something.
let isFresh = false;

async function expectNoChange(call: () => Promise<void>) {
  isFresh = false;
  const before = await everything();
  await call();
  expect(await everything()).toEqual(before);
  isFresh = true;
}

async function expectChange(call: () => Promise<void>) {
  isFresh = false;
  const before = await everything();
  await call();
  expect(await everything()).not.toEqual(before);
}

beforeAll(async () => {
  ({ db, close } = await openTestDb());
  state.db = db;
  const add = async (name: string) => {
    const values = { name, email: `${name}@example.com` };
    return (await db.insert(schema.users).values(values).returning())[0]!.id;
  };
  [alice, bob, outsider] = [await add("alice"), await add("bob"), await add("outsider")];
});
beforeEach(async () => {
  await db.delete(schema.writeLimits);
  if (!isFresh) ids = await setUp();
  isFresh = true;
  state.userId = null;
});
afterAll(() => close?.());

// --- Tests

describe.each(Object.entries(memberActions))("%s", (_, call) => {
  it("refuses someone outside the group", async () => {
    state.userId = outsider;
    await expectNoChange(async () => {
      expect(await outcome(() => call(ids.groupId))).toBe("404");
    });
  });

  it("sends a signed-out person to sign in", () =>
    expectNoChange(async () => {
      expect(await outcome(() => call(ids.groupId))).toBe("redirect /signin");
    }));

  // Without this, the tests above could pass just because the request was wrong.
  it("works for a member", async () => {
    state.userId = alice;
    await expectChange(async () => {
      expect(await outcome(() => call(ids.groupId))).toMatch(/^redirect \//);
    });
  });
});

it.each([
  "updateExpenseAction",
  "deleteExpenseAction",
  "restoreExpenseAction",
  "deletePaymentAction",
])("%s can't reach another group's row through the outsider's own group", async (name) => {
  state.userId = outsider;
  await expectNoChange(async () => {
    await outcome(() => memberActions[name]!(ids.outsiderGroupId));
  });
});

describe.each(Object.entries(signedInActions))("%s", (_, call) => {
  it("sends a signed-out person to sign in", () =>
    expectNoChange(async () => {
      expect(await outcome(call)).toBe("redirect /signin");
    }));

  it("works for anyone signed in", async () => {
    state.userId = outsider;
    await expectChange(async () => {
      expect(await outcome(call)).toMatch(/^redirect \/groups\//);
    });
  });
});

it("openInviteLinkAction needs a sign-in and changes nothing", () =>
  expectNoChange(async () => {
    expect(await outcome(openInviteLink)).toBe("redirect /signin");
    state.userId = outsider;
    expect(await outcome(openInviteLink)).toBe(`redirect /invite/${ids.token}`);
  }));

it("treats a deleted user's session as signed out", async () => {
  state.userId = randomUUID();
  expect(await outcome(() => memberActions.renameGroupAction!(ids.groupId))).toBe(
    "redirect /signin",
  );
});

it("treats a demo visitor whose time is over as signed out", async () => {
  const demo = async (demoExpiresAt: Date) => {
    const values = { email: `${randomUUID()}@demo.invalid`, demoExpiresAt };
    return (await db.insert(schema.users).values(values).returning())[0]!.id;
  };
  isFresh = false;
  const create = signedInActions.createGroupAction!;
  state.userId = await demo(new Date(Date.now() + 60_000));
  expect(await outcome(create)).toMatch(/^redirect \/groups\//);
  state.userId = await demo(new Date(Date.now() - 60_000));
  expect(await outcome(create)).toBe("redirect /signin");
});

it.each(Object.entries({ ...memberActions, ...signedInActions }))(
  "%s stops at the rate limit",
  async (_, call) => {
    state.userId = alice;
    await db.insert(schema.writeLimits).values({ userId: alice, count: CHANGES_PER_MINUTE });
    await expectNoChange(async () => {
      expect(await outcome(() => call(ids.groupId))).toMatchObject({
        error: expect.stringMatching(/^Too many changes/),
      });
    });
  },
);

describe("group pages", () => {
  const params = () =>
    Promise.resolve({
      groupId: ids.groupId,
      expenseId: ids.expenseId,
      paymentId: ids.paymentId,
    });
  const searchParams = () => Promise.resolve({ from: bob, to: alice });
  const pages = import.meta.glob<{ default: (props: unknown) => Promise<unknown> }>(
    "/src/app/groups/[[]groupId[]]/**/page.tsx",
  );

  it("finds all of them", () => {
    const onDisk = sourceFiles().filter((file) =>
      /^src\/app\/groups\/\[groupId\].*page\.tsx$/.test(file),
    );
    expect(Object.keys(pages).toSorted()).toEqual(onDisk.map((file) => `/${file}`).toSorted());
    expect(onDisk.length).toBeGreaterThan(8);
  });

  it.each(Object.entries(pages))("%s", async (_, load) => {
    const page = (await load()).default;
    const open = () => outcome(() => page({ params: params(), searchParams: searchParams() }));
    expect(await open()).toBe("redirect /signin");
    state.userId = outsider;
    expect(await open()).toBe("404");
  });
});

// --- Nothing is left out

function sourceFiles() {
  return readdirSync("src", { recursive: true, encoding: "utf8" })
    .map((file) => join("src", file).replaceAll("\\", "/"))
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."));
}

describe("the lists above are complete", () => {
  const usesServer = sourceFiles().filter((file) =>
    /^\s*["']use server["'];?\s*$/m.test(readFileSync(file, "utf8")),
  );

  it("covers every action", async () => {
    // Signing in (or starting a demo) and out are the only actions written inside a page. Neither touches a group.
    expect(usesServer.toSorted()).toEqual([
      "src/app/account/page.tsx",
      "src/app/signin/page.tsx",
      "src/expenses/actions.ts",
      "src/groups/actions.ts",
      "src/settlements/actions.ts",
    ]);
    const modules = await Promise.all([groupActions(), expenseActions(), settlementActions()]);
    const tested = [
      ...Object.keys(memberActions),
      ...Object.keys(signedInActions),
      "openInviteLinkAction",
    ];
    expect(tested.toSorted()).toEqual(modules.flatMap((m) => Object.keys(m)).toSorted());
  });

  it("has no route handler besides Auth.js", () => {
    expect(sourceFiles().filter((file) => /\/route\.tsx?$/.test(file))).toEqual([
      "src/app/api/auth/[...nextauth]/route.ts",
    ]);
  });
});

it("the set-up really has an expense to protect", async () => {
  const list = await listExpenses(db, { groupId: ids.groupId, userId: alice, limit: 5 });
  expect(list.map((row) => row.id)).toEqual([ids.expenseId]);
});
