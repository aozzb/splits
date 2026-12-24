import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { db } from "@/db/client";
import { findGroupAsMember } from "@/groups/data";
import { groupIdSchema } from "@/groups/schemas";
import { requireUser } from "./session";

/**
 * Call first in every page and action that touches a group. Takes unknown because the id
 * comes straight from a URL or a form. A bad id, a missing group and someone else's group
 * all give the same 404, so an outsider can't tell which groups exist.
 */
export const requireMember = cache(async (groupId: unknown) => {
  const user = await requireUser();
  const id = groupIdSchema.safeParse(groupId);
  if (!id.success) notFound();
  const group = await findGroupAsMember(db, id.data, user.id);
  if (!group) notFound();
  return { user, group };
});
