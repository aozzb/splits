import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/auth/member";
import { CloseBar } from "@/components/close-bar";
import { db } from "@/db/client";
import { ExpenseForm } from "@/expenses/expense-form";
import { emptyForm } from "@/expenses/form";
import { listMembers } from "@/groups/data";
import { todayInIndia } from "@/lib/dates";

export const metadata: Metadata = { title: "Add expense · Splits" };

export default async function NewExpensePage({
  params,
}: PageProps<"/groups/[groupId]/expenses/new">) {
  const { groupId } = await params;
  const { user, group } = await requireMember(groupId);
  if (group.archivedAt) redirect(`/groups/${group.id}`);
  const members = await listMembers(db, group.id);
  const today = todayInIndia();

  return (
    <>
      <CloseBar href={`/groups/${group.id}`} title="Add expense" context={group.name} />
      <main className="flex flex-1 flex-col">
        <ExpenseForm
          groupId={group.id}
          members={members}
          youId={user.id}
          today={today}
          initial={emptyForm(
            members.map((member) => member.id),
            user.id,
            today,
          )}
        />
      </main>
    </>
  );
}
