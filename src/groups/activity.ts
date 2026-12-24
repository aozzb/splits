import { eq, sql } from "drizzle-orm";
import { activityLog, groups } from "@/db/schema";
import type { Db } from "@/db/types";

type Activity = Omit<typeof activityLog.$inferInsert, "id" | "createdAt">;

/** Logs a change and moves the group to the top of the list. Call it inside the transaction. */
export async function logActivity(tx: Db, activity: Activity) {
  await tx.insert(activityLog).values(activity);
  await tx
    .update(groups)
    .set({ updatedAt: sql`now()` })
    .where(eq(groups.id, activity.groupId));
}
