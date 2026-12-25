"use server";

import { redirect } from "next/navigation";
import { requireMember } from "@/auth/member";
import { limitChanges } from "@/auth/rate-limit";
import { requireUser } from "@/auth/session";
import type { FormState } from "@/components/single-field-form";
import { db } from "@/db/client";
import { refreshAndGo } from "@/lib/navigation";
import { createGroup, joinWithInvite, renameGroup, replaceInvite, setGroupArchived } from "./data";
import { groupNameSchema, inviteLinkSchema, inviteTokenSchema } from "./schemas";

// Anyone can call these directly over HTTP, with any input. Each one must check the session
// and the input itself, whatever the page that shows the form already checked.

const invalid = (error: { issues: { message: string }[] }, value: unknown): FormState => ({
  error: error.issues[0]?.message,
  value: typeof value === "string" ? value : "",
});

export async function createGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return { ...tooFast, value: String(form.get("name") ?? "") };
  const name = groupNameSchema.safeParse(form.get("name"));
  if (!name.success) return invalid(name.error, form.get("name"));

  const groupId = await createGroup(db, { name: name.data, actorId: user.id });
  refreshAndGo(`/groups/${groupId}`);
}

export async function renameGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const { user, group } = await requireMember(form.get("groupId"));
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return { ...tooFast, value: String(form.get("name") ?? "") };
  const name = groupNameSchema.safeParse(form.get("name"));
  if (!name.success) return invalid(name.error, form.get("name"));

  await renameGroup(db, { groupId: group.id, name: name.data, actorId: user.id });
  refreshAndGo(`/groups/${group.id}`);
}

export async function archiveGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const { user, group } = await requireMember(form.get("groupId"));
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  await setGroupArchived(db, { groupId: group.id, archived: true, actorId: user.id });
  refreshAndGo("/");
}

export async function restoreGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const { user, group } = await requireMember(form.get("groupId"));
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  await setGroupArchived(db, { groupId: group.id, archived: false, actorId: user.id });
  refreshAndGo(`/groups/${group.id}`);
}

export async function replaceInviteAction(_: FormState, form: FormData): Promise<FormState> {
  const { user, group } = await requireMember(form.get("groupId"));
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  await replaceInvite(db, { groupId: group.id, actorId: user.id });
  refreshAndGo(`/groups/${group.id}/invite`);
}

/** No requireMember: holding a valid invite is what allows someone in. */
export async function joinGroupAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  const token = inviteTokenSchema.safeParse(form.get("token"));
  if (!token.success) redirect("/join");

  const groupId = await joinWithInvite(db, { token: token.data, userId: user.id });
  // If the link stopped working after the page loaded, reloading that page explains it.
  refreshAndGo(groupId ? `/groups/${groupId}` : `/invite/${token.data}`);
}

export async function openInviteLinkAction(_: FormState, form: FormData): Promise<FormState> {
  await requireUser();
  const token = inviteLinkSchema.safeParse(form.get("link"));
  if (!token.success) return invalid(token.error, form.get("link"));
  redirect(`/invite/${token.data}`);
}
