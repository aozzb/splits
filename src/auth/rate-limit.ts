import { sql } from "drizzle-orm";
import { writeLimits } from "@/db/schema";
import type { Db } from "@/db/types";

export const CHANGES_PER_MINUTE = 30;

const TOO_FAST = "Too many changes at once. Wait a minute and try again.";

/**
 * Counts one change by this person and returns an error if they are over the limit. Call it
 * in every action that writes, straight after the access check. It must not be inside the
 * change's own transaction: a rollback there would undo the counting too.
 */
export async function limitChanges(db: Db, userId: string): Promise<{ error: string } | undefined> {
  const isOver = sql`${writeLimits.windowStartedAt} <= now() - interval '1 minute'`;
  // One statement, so requests at the same moment can't both read the same count.
  const [row] = await db
    .insert(writeLimits)
    .values({ userId })
    .onConflictDoUpdate({
      target: writeLimits.userId,
      set: {
        count: sql`case when ${isOver} then 1 else ${writeLimits.count} + 1 end`,
        windowStartedAt: sql`case when ${isOver} then now() else ${writeLimits.windowStartedAt} end`,
      },
    })
    .returning({ count: writeLimits.count });
  return row!.count > CHANGES_PER_MINUTE ? { error: TOO_FAST } : undefined;
}
