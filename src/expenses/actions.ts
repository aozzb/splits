"use server";

import { notFound } from "next/navigation";
import { requireMember } from "@/auth/member";
import { limitChanges } from "@/auth/rate-limit";
import { db } from "@/db/client";
import { refreshAndGo } from "@/lib/navigation";
import { createExpense, deleteExpense, restoreExpense, updateExpense } from "./data";
import {
  expenseIdSchema,
  expenseInputSchema,
  idempotencyKeySchema,
  versionSchema,
} from "./schemas";

// The parameters are `unknown` on purpose: whatever the form sends, anyone can send
// something else. On success these redirect, so they only ever return an error.

type ActionError = { error: string };

const BAD_REQUEST = "This form is out of date. Reload the page and try again.";

const MESSAGES = {
  archived: "This group is archived. Restore it to change expenses.",
  invalid_split: "The split does not add up to the amount. Check each person's part.",
  not_in_group: "Someone in this split is not in the group. Reload the page and try again.",
  key_reused:
    "This expense was already saved with different details. Go back to the group and edit it there.",
};

const firstMessage = (error: { issues: { code: string; message: string }[] }) => {
  // Only our own messages make sense to a person. Zod's defaults mean a bad request.
  const message = error.issues[0]?.message ?? "";
  return /^(Enter|Use|Choose) /.test(message) ? message : BAD_REQUEST;
};

export async function createExpenseAction(
  groupId: unknown,
  idempotencyKey: unknown,
  input: unknown,
): Promise<ActionError> {
  const { user, group } = await requireMember(groupId);
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  const key = idempotencyKeySchema.safeParse(idempotencyKey);
  const parsed = expenseInputSchema.safeParse(input);
  if (!key.success) return { error: BAD_REQUEST };
  if (!parsed.success) return { error: firstMessage(parsed.error) };

  const result = await createExpense(db, {
    groupId: group.id,
    actorId: user.id,
    idempotencyKey: key.data,
    input: parsed.data,
  });
  if (result.status !== "created" && result.status !== "existing") {
    return { error: MESSAGES[result.status] };
  }
  refreshAndGo(`/groups/${group.id}`);
}

export async function updateExpenseAction(
  groupId: unknown,
  expenseId: unknown,
  version: unknown,
  input: unknown,
): Promise<ActionError> {
  const { user, group } = await requireMember(groupId);
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  const id = expenseIdSchema.safeParse(expenseId);
  const seen = versionSchema.safeParse(version);
  const parsed = expenseInputSchema.safeParse(input);
  if (!id.success) notFound();
  if (!seen.success) return { error: BAD_REQUEST };
  if (!parsed.success) return { error: firstMessage(parsed.error) };

  const result = await updateExpense(db, {
    groupId: group.id,
    actorId: user.id,
    expenseId: id.data,
    version: seen.data,
    input: parsed.data,
  });
  return finishChange(result.status, group.id, id.data);
}

export async function deleteExpenseAction(
  groupId: unknown,
  expenseId: unknown,
  version: unknown,
): Promise<ActionError> {
  const { user, group } = await requireMember(groupId);
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  const id = expenseIdSchema.safeParse(expenseId);
  const seen = versionSchema.safeParse(version);
  if (!id.success) notFound();
  if (!seen.success) return { error: BAD_REQUEST };

  const result = await deleteExpense(db, {
    groupId: group.id,
    actorId: user.id,
    expenseId: id.data,
    version: seen.data,
  });
  return finishChange(result.status, group.id, id.data);
}

export async function restoreExpenseAction(
  groupId: unknown,
  expenseId: unknown,
  version: unknown,
): Promise<ActionError> {
  const { user, group } = await requireMember(groupId);
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  const id = expenseIdSchema.safeParse(expenseId);
  const seen = versionSchema.safeParse(version);
  if (!id.success) notFound();
  if (!seen.success) return { error: BAD_REQUEST };

  const { status } = await restoreExpense(db, {
    groupId: group.id,
    actorId: user.id,
    expenseId: id.data,
    version: seen.data,
  });
  switch (status) {
    case "restored":
    case "already_back":
      return refreshAndGo(`/groups/${group.id}/activity`);
    case "conflict":
      return {
        error:
          "This expense was restored and deleted again after you opened this page. Reload to see the latest.",
      };
    case "not_found":
      return notFound();
    case "archived":
      return { error: MESSAGES.archived };
  }
}

function finishChange(
  status:
    "saved" | "conflict" | "deleted" | "not_found" | "archived" | "invalid_split" | "not_in_group",
  groupId: string,
  expenseId: string,
): ActionError {
  switch (status) {
    case "saved":
      return refreshAndGo(`/groups/${groupId}`);
    case "conflict":
      return refreshAndGo(`/groups/${groupId}/expenses/${expenseId}?notice=changed`);
    case "deleted":
      return refreshAndGo(`/groups/${groupId}?notice=deleted`);
    case "not_found":
      return notFound();
    default:
      return { error: MESSAGES[status] };
  }
}
