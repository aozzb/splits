import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { activityLog, groupMembers, groups, invites, users } from "@/db/schema";
import { openTestDb, type TestDb } from "@/test/db";
import {
  createGroup,
  findActiveInvite,
  findGroupAsMember,
  findInvitedGroup,
  joinWithInvite,
  listGroups,
  listMembers,
  renameGroup,
  replaceInvite,
  setGroupArchived,
} from "./data";

let db: TestDb;
let close: () => Promise<void>;
let alice: string, bob: string, groupId: string;

async function addUser(name: string) {
  const [row] = await db
    .insert(users)
    .values({ name, email: `${name}@example.com` })
    .returning();
  return row!.id;
}

const actions = async () => {
  const rows = await db.select().from(activityLog).where(eq(activityLog.groupId, groupId));
  return rows.map((row) => row.action).sort();
};

async function newInvite() {
  await replaceInvite(db, { groupId, actorId: alice });
  return (await findActiveInvite(db, groupId))!.token;
}

beforeAll(async () => {
  ({ db, close } = await openTestDb());
  alice = await addUser("alice");
  bob = await addUser("bob");
});
beforeEach(async () => {
  groupId = await createGroup(db, { name: "Goa trip", actorId: alice });
});
afterAll(() => close?.());

describe("groups", () => {
  it("makes the creator a member and logs it", async () => {
    expect((await listMembers(db, groupId)).map((m) => m.id)).toEqual([alice]);
    expect(await actions()).toEqual(["group.created"]);
  });

  it("is visible to members only", async () => {
    expect(await findGroupAsMember(db, groupId, alice)).toMatchObject({ name: "Goa trip" });
    expect(await findGroupAsMember(db, groupId, bob)).toBeUndefined();
    expect((await listGroups(db, bob)).map((g) => g.id)).not.toContain(groupId);
  });

  it("lists the most recently changed group first, with its member count", async () => {
    await createGroup(db, { name: "Newer", actorId: alice });
    await joinWithInvite(db, { token: await newInvite(), userId: bob });
    expect((await listGroups(db, alice))[0]).toMatchObject({ id: groupId, memberCount: 2 });
  });

  it("logs the old and new name, and ignores a rename to the same name", async () => {
    await renameGroup(db, { groupId, name: "Goa 2027", actorId: alice });
    await renameGroup(db, { groupId, name: "Goa 2027", actorId: alice });
    const rows = await db.select().from(activityLog).where(eq(activityLog.groupId, groupId));
    expect(rows.filter((r) => r.action === "group.renamed")).toMatchObject([
      { before: { name: "Goa trip" }, after: { name: "Goa 2027" } },
    ]);
  });

  it("archives and restores", async () => {
    await setGroupArchived(db, { groupId, archived: true, actorId: alice });
    expect((await findGroupAsMember(db, groupId, alice))!.archivedAt).not.toBeNull();
    await setGroupArchived(db, { groupId, archived: false, actorId: alice });
    expect((await findGroupAsMember(db, groupId, alice))!.archivedAt).toBeNull();
    expect(await actions()).toEqual(["group.archived", "group.created", "group.restored"]);
  });

  it("saves nothing when the last step fails", async () => {
    const before = await db.$count(groups);
    await db.execute(
      sql`alter table activity_log add constraint fail_on_purpose check (action <> 'group.created') not valid`,
    );
    try {
      await expect(createGroup(db, { name: "Half", actorId: alice })).rejects.toThrow();
    } finally {
      await db.execute(sql`alter table activity_log drop constraint fail_on_purpose`);
    }
    expect(await db.$count(groups)).toBe(before);
    expect(await db.$count(groupMembers, eq(groupMembers.userId, alice))).toBe(before);
  });
});

describe("invites", () => {
  it("lets several people join with one link", async () => {
    const token = await newInvite();
    const carol = await addUser("carol");
    expect(await joinWithInvite(db, { token, userId: bob })).toBe(groupId);
    expect(await joinWithInvite(db, { token, userId: carol })).toBe(groupId);
    expect(await listMembers(db, groupId)).toHaveLength(3);
  });

  it("adds one member and one log entry when the same person joins 10 times at once", async () => {
    const token = await newInvite();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => joinWithInvite(db, { token, userId: bob })),
    );
    expect(new Set(results)).toEqual(new Set([groupId]));
    expect(await listMembers(db, groupId)).toHaveLength(2);
    expect(await actions()).toEqual(["group.created", "invite.created", "member.joined"]);
  });

  it("lasts about 7 days", async () => {
    await newInvite();
    const { expiresAt } = (await findActiveInvite(db, groupId))!;
    expect((expiresAt.getTime() - Date.now()) / 86_400_000).toBeCloseTo(7, 1);
  });

  async function expectUnusable(token: string) {
    expect(await findInvitedGroup(db, token)).toBeUndefined();
    expect(await joinWithInvite(db, { token, userId: bob })).toBeNull();
    expect(await listMembers(db, groupId)).toHaveLength(1);
  }

  it("rejects an unknown token", () => expectUnusable("x".repeat(43)));

  it("rejects an expired link", async () => {
    const token = await newInvite();
    await db
      .update(invites)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(invites.token, token));
    await expectUnusable(token);
  });

  it("rejects a replaced link", async () => {
    const old = await newInvite();
    expect(await newInvite()).not.toBe(old);
    await expectUnusable(old);
  });

  it("rejects a link to an archived group, and won't create one", async () => {
    const token = await newInvite();
    await setGroupArchived(db, { groupId, archived: true, actorId: alice });
    await expectUnusable(token);
    await replaceInvite(db, { groupId, actorId: alice });
    expect(await findActiveInvite(db, groupId)).toMatchObject({ token });
  });
});
