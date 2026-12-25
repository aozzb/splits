import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { groupMembers, groups, invites, users } from "@/db/schema";
import type { Db } from "@/db/types";
import { logActivity } from "./activity";

// Nothing here checks who is asking. Callers must go through requireMember first; the only
// exceptions are creating a group and using an invite, where the person is not a member yet.

const now = sql`now()`;

// --- Reading

const memberCount = (db: Db) =>
  db.$count(groupMembers, eq(groupMembers.groupId, groups.id)).as("member_count");

export function listGroups(db: Db, userId: string) {
  return db
    .select({
      id: groups.id,
      name: groups.name,
      archivedAt: groups.archivedAt,
      updatedAt: groups.updatedAt,
      memberCount: memberCount(db),
    })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(eq(groupMembers.userId, userId))
    .orderBy(desc(groups.updatedAt));
}

/** The group, or undefined if it does not exist or this user is not in it. */
export async function findGroupAsMember(db: Db, groupId: string, userId: string) {
  const [group] = await db
    .select({ id: groups.id, name: groups.name, archivedAt: groups.archivedAt })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId))
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
  return group;
}

export function listMembers(db: Db, groupId: string) {
  return db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(groupMembers)
    .innerJoin(users, eq(users.id, groupMembers.userId))
    .where(eq(groupMembers.groupId, groupId))
    .orderBy(asc(groupMembers.joinedAt), asc(users.id));
}

export async function findActiveInvite(db: Db, groupId: string) {
  const [invite] = await db
    .select({ token: invites.token, expiresAt: invites.expiresAt })
    .from(invites)
    .where(and(eq(invites.groupId, groupId), gt(invites.expiresAt, now)))
    .orderBy(desc(invites.createdAt))
    .limit(1);
  return invite;
}

/** What a valid invite may reveal to someone outside the group. */
export async function findInvitedGroup(db: Db, token: string) {
  const [group] = await db
    .select({ id: groups.id, name: groups.name, memberCount: memberCount(db) })
    .from(invites)
    .innerJoin(groups, eq(groups.id, invites.groupId))
    .where(and(eq(invites.token, token), gt(invites.expiresAt, now), isNull(groups.archivedAt)));
  return group;
}

// --- Writing. Each change and its activity row share one transaction.

/** Makes changes to the same group take turns, so each one sees the result of the last. */
export async function lockGroup(tx: Db, groupId: string) {
  const [group] = await tx.select().from(groups).where(eq(groups.id, groupId)).for("update");
  if (!group) throw new Error(`Group ${groupId} not found`);
  return group;
}

export function createGroup(db: Db, { name, actorId }: { name: string; actorId: string }) {
  return db.transaction(async (tx) => {
    const [group] = await tx.insert(groups).values({ name, createdBy: actorId }).returning();
    const groupId = group!.id;
    await tx.insert(groupMembers).values({ groupId, userId: actorId });
    await logActivity(tx, {
      groupId,
      actorId,
      action: "group.created",
      entityType: "group",
      entityId: groupId,
      after: { name },
    });
    return groupId;
  });
}

export function renameGroup(
  db: Db,
  { groupId, name, actorId }: { groupId: string; name: string; actorId: string },
) {
  return db.transaction(async (tx) => {
    const group = await lockGroup(tx, groupId);
    if (group.name === name) return;
    await tx.update(groups).set({ name }).where(eq(groups.id, groupId));
    await logActivity(tx, {
      groupId,
      actorId,
      action: "group.renamed",
      entityType: "group",
      entityId: groupId,
      before: { name: group.name },
      after: { name },
    });
  });
}

export function setGroupArchived(
  db: Db,
  { groupId, archived, actorId }: { groupId: string; archived: boolean; actorId: string },
) {
  return db.transaction(async (tx) => {
    const group = await lockGroup(tx, groupId);
    if ((group.archivedAt !== null) === archived) return;
    await tx
      .update(groups)
      .set({ archivedAt: archived ? now : null })
      .where(eq(groups.id, groupId));
    await logActivity(tx, {
      groupId,
      actorId,
      action: archived ? "group.archived" : "group.restored",
      entityType: "group",
      entityId: groupId,
      before: { archived: !archived },
      after: { archived },
    });
  });
}

/** Demo groups are deleted after a day, so nobody else may ever get into one. */
const isDemoUser = async (db: Db, userId: string) =>
  (await db.$count(users, and(eq(users.id, userId), isNotNull(users.demoExpiresAt)))) > 0;

/**
 * Ends any current link and creates a new one. Does nothing if the group is archived, or if
 * it belongs to a demo.
 */
export function replaceInvite(db: Db, { groupId, actorId }: { groupId: string; actorId: string }) {
  return db.transaction(async (tx) => {
    const group = await lockGroup(tx, groupId);
    if (group.archivedAt || (await isDemoUser(tx, actorId))) return;
    await tx
      .update(invites)
      .set({ expiresAt: now })
      .where(and(eq(invites.groupId, groupId), gt(invites.expiresAt, now)));
    const [invite] = await tx
      .insert(invites)
      .values({
        groupId,
        createdBy: actorId,
        token: randomBytes(32).toString("base64url"),
        expiresAt: sql`now() + interval '7 days'`,
      })
      .returning({ id: invites.id, expiresAt: invites.expiresAt });
    // The token is left out: anyone holding it can join, so the log must not contain it.
    await logActivity(tx, {
      groupId,
      actorId,
      action: "invite.created",
      entityType: "invite",
      entityId: invite!.id,
      after: { expiresAt: invite!.expiresAt },
    });
  });
}

/**
 * Returns the group's id, or null if the invite can't be used. Joining twice is harmless.
 * Demo visitors can't join: deleting them later would mean changing a real group.
 */
export function joinWithInvite(db: Db, { token, userId }: { token: string; userId: string }) {
  return db.transaction(async (tx) => {
    const [invite] = await tx
      .select({ groupId: invites.groupId })
      .from(invites)
      .where(eq(invites.token, token));
    if (!invite || (await isDemoUser(tx, userId))) return null;

    // Check the invite only once we hold the lock, in case it was being replaced meanwhile.
    const { groupId } = invite;
    await lockGroup(tx, groupId);
    if (!(await findInvitedGroup(tx, token))) return null;

    const joined = await tx
      .insert(groupMembers)
      .values({ groupId, userId })
      .onConflictDoNothing()
      .returning();
    if (joined.length > 0) {
      await logActivity(tx, {
        groupId,
        actorId: userId,
        action: "member.joined",
        entityType: "member",
        entityId: userId,
      });
    }
    return groupId;
  });
}
