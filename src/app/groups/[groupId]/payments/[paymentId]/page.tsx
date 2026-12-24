import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/auth/member";
import { CloseBar } from "@/components/close-bar";
import { db } from "@/db/client";
import { formatPaise } from "@/domain/money";
import { listMembers } from "@/groups/data";
import { midSentence, nameLookup } from "@/groups/member-name";
import { formatDay, todayInIndia } from "@/lib/dates";
import { findPayment } from "@/settlements/data";
import { DeletePayment } from "@/settlements/delete-payment";
import { paymentIdSchema } from "@/settlements/schemas";

export const metadata: Metadata = { title: "Payment · Splits" };

export default async function PaymentPage({
  params,
}: PageProps<"/groups/[groupId]/payments/[paymentId]">) {
  const { groupId, paymentId } = await params;
  const { user, group } = await requireMember(groupId);
  if (!paymentIdSchema.safeParse(paymentId).success) notFound();
  const payment = await findPayment(db, group.id, paymentId);
  if (!payment) notFound();
  const nameOf = nameLookup(await listMembers(db, group.id), user.id);

  return (
    <>
      <CloseBar href={`/groups/${group.id}/balances`} title="Payment" context={group.name} />
      <main className="flex flex-1 flex-col">
        <div className="border-b border-line px-5 pt-6 pb-7">
          <p className="break-words text-ink-muted">
            {nameOf(payment.fromUser)} paid {midSentence(nameOf(payment.toUser))}
          </p>
          <p className="font-serif text-amount-input">{formatPaise(payment.amountPaise)}</p>
          <p className="text-small text-ink-muted">
            Recorded on {formatDay(todayInIndia(payment.createdAt))}
          </p>
        </div>
        {!group.archivedAt && <DeletePayment groupId={group.id} paymentId={payment.id} />}
      </main>
    </>
  );
}
