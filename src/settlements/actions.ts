"use server";

import { notFound } from "next/navigation";
import { requireMember } from "@/auth/member";
import { limitChanges } from "@/auth/rate-limit";
import { db } from "@/db/client";
import { formatPaise } from "@/domain/money";
import { idempotencyKeySchema } from "@/expenses/schemas";
import { refreshAndGo } from "@/lib/navigation";
import { deletePayment, recordPayment } from "./data";
import { paymentIdSchema, paymentInputSchema } from "./schemas";

// The parameters are `unknown` on purpose: anyone can call these with anything. On success
// they redirect, so they only ever return an error.

const BAD_REQUEST = "This form is out of date. Reload the page and try again.";
const ARCHIVED = "This group is archived. Restore it to change payments.";

export async function recordPaymentAction(
  groupId: unknown,
  idempotencyKey: unknown,
  input: unknown,
): Promise<{ error: string }> {
  const { user, group } = await requireMember(groupId);
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  const key = idempotencyKeySchema.safeParse(idempotencyKey);
  const parsed = paymentInputSchema.safeParse(input);
  if (!key.success || !parsed.success) return { error: BAD_REQUEST };

  const result = await recordPayment(db, {
    groupId: group.id,
    actorId: user.id,
    idempotencyKey: key.data,
    input: parsed.data,
  });
  switch (result.status) {
    case "recorded":
    case "existing":
      return refreshAndGo(`/groups/${group.id}/balances`);
    case "too_much":
      return {
        error:
          result.largestPaise === 0
            ? "Nothing is owed between these two any more. Someone may have recorded it already. Go back to see the latest balances."
            : `Only ${formatPaise(result.largestPaise)} can be paid between these two. Enter that or less.`,
      };
    case "key_reused":
      return {
        error: "This payment was already saved with a different amount. Go back to see it.",
      };
    case "archived":
      return { error: ARCHIVED };
    case "not_in_group":
      return { error: BAD_REQUEST };
  }
}

export async function deletePaymentAction(
  groupId: unknown,
  paymentId: unknown,
): Promise<{ error: string }> {
  const { user, group } = await requireMember(groupId);
  const tooFast = await limitChanges(db, user.id);
  if (tooFast) return tooFast;
  const id = paymentIdSchema.safeParse(paymentId);
  if (!id.success) notFound();

  const { status } = await deletePayment(db, {
    groupId: group.id,
    paymentId: id.data,
    actorId: user.id,
  });
  if (status === "archived") return { error: ARCHIVED };
  refreshAndGo(`/groups/${group.id}/balances`);
}
