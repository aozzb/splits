import { and, desc, eq, sql } from "drizzle-orm";
import { activityLog, expenses, groups } from "@/db/schema";
import type { Db } from "@/db/types";

type Activity = Omit<typeof activityLog.$inferInsert, "id" | "createdAt">;

/** Logs a change and moves the group to the top of the list. Call it inside the transaction. */
export async function logActivity(tx: Db, activity: Activity) {
  // now() is when the transaction started, which can be before it waited for the group lock.
  // The clock at this point gives the order the changes really happened in.
  await tx.insert(activityLog).values({ ...activity, createdAt: sql`clock_timestamp()` });
  await tx
    .update(groups)
    .set({ updatedAt: sql`now()` })
    .where(eq(groups.id, activity.groupId));
}

/**
 * Newest first. `undoVersion` is set on the latest deletion of an expense that is still
 * deleted: it is the version to send to restore it.
 */
export async function listActivity(db: Db, { groupId, limit }: { groupId: string; limit: number }) {
  const rows = await db
    .select({
      id: activityLog.id,
      actorId: activityLog.actorId,
      action: activityLog.action,
      entityId: activityLog.entityId,
      before: activityLog.before,
      after: activityLog.after,
      createdAt: activityLog.createdAt,
      deletedAt: expenses.deletedAt,
      version: expenses.version,
    })
    .from(activityLog)
    .leftJoin(
      expenses,
      and(eq(expenses.id, activityLog.entityId), eq(expenses.groupId, activityLog.groupId)),
    )
    .where(eq(activityLog.groupId, groupId))
    .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
    .limit(limit);

  const seen = new Set<string>();
  return rows.map(({ deletedAt, version, ...row }) => {
    const canUndo = row.action === "expense.deleted" && deletedAt && !seen.has(row.entityId);
    if (canUndo) seen.add(row.entityId);
    return { ...row, undoVersion: canUndo ? version : null };
  });
}
