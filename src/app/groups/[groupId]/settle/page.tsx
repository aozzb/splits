import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/auth/member";
import { CloseBar } from "@/components/close-bar";
import { db } from "@/db/client";
import { largestPayment, simplifyDebts } from "@/domain/simplify";
import { listMembers } from "@/groups/data";
import { midSentence, nameLookup } from "@/groups/member-name";
import { groupBalances } from "@/settlements/data";
import { PaymentForm } from "@/settlements/payment-form";

export const metadata: Metadata = { title: "Record payment · Splits" };

export default async function SettlePage({
  params,
  searchParams,
}: PageProps<"/groups/[groupId]/settle">) {
  const { groupId } = await params;
  const { user, group } = await requireMember(groupId);
  const from = String((await searchParams).from);
  const to = String((await searchParams).to);

  const members = await listMembers(db, group.id);
  const balances = await groupBalances(
    db,
    group.id,
    members.map((member) => member.id),
  );
  // Also zero when either id is not a member, or when this was settled in the meantime.
  const largest = largestPayment(balances, from, to);
  const balancesPage = `/groups/${group.id}/balances`;
  if (group.archivedAt || largest === 0) redirect(balancesPage);

  const suggestion = simplifyDebts(balances).find((p) => p.fromUser === from && p.toUser === to);
  const nameOf = nameLookup(members, user.id);

  return (
    <>
      <CloseBar href={balancesPage} title="Record payment" context={group.name} />
      <main className="flex flex-1 flex-col">
        <PaymentForm
          groupId={group.id}
          fromUser={from}
          toUser={to}
          sentence={`${nameOf(from)} paid ${midSentence(nameOf(to))}`}
          suggestedPaise={suggestion?.amountPaise ?? largest}
          largestPaise={largest}
        />
      </main>
    </>
  );
}
