import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { db } from "@/db/client";
import { users } from "@/db/schema";

/**
 * The signed-in user, or null. The cookie alone proves only who someone was when they signed
 * in, so this also loads the row: a deleted user is treated as signed out.
 * cache() limits it to one lookup per request.
 */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;

  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, id));
  return user ?? null;
});

/**
 * Call first in every protected page and action. Group pages and actions use requireMember.
 * Pass returnTo to bring the person back to that path after they sign in.
 */
export async function requireUser(returnTo?: string) {
  const user = await getCurrentUser();
  if (!user) redirect(returnTo ? `/signin?next=${encodeURIComponent(returnTo)}` : "/signin");
  return user;
}
