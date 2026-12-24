import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/auth/member";
import { CloseBar } from "@/components/close-bar";
import { db } from "@/db/client";
import { findExpense } from "@/expenses/data";
import { ExpenseForm } from "@/expenses/expense-form";
import { formFromExpense } from "@/expenses/form";
import { expenseIdSchema } from "@/expenses/schemas";
import { listMembers } from "@/groups/data";
import { todayInIndia } from "@/lib/dates";

export const metadata: Metadata = { title: "Edit expense · Splits" };

export default async function EditExpensePage({
  params,
  searchParams,
}: PageProps<"/groups/[groupId]/expenses/[expenseId]">) {
  const { groupId, expenseId } = await params;
  const { user, group } = await requireMember(groupId);
  if (!expenseIdSchema.safeParse(expenseId).success) notFound();
  const expense = await findExpense(db, group.id, expenseId);
  if (!expense) notFound();
  if (group.archivedAt) redirect(`/groups/${group.id}`);
  const members = await listMembers(db, group.id);
  const { notice } = await searchParams;

  return (
    <>
      <CloseBar href={`/groups/${group.id}`} title="Edit expense" context={group.name} />
      <main className="flex flex-1 flex-col">
        {notice === "changed" && (
          <p role="status" className="border-b border-line px-5 py-4">
            Someone else edited this expense. Showing the latest version.
          </p>
        )}
        {/* A new version is a new form: the key throws away what was typed over the old one. */}
        <ExpenseForm
          key={expense.version}
          groupId={group.id}
          members={members}
          youId={user.id}
          today={todayInIndia()}
          initial={formFromExpense(
            expense,
            members.map((member) => member.id),
          )}
          expense={{ id: expense.id, version: expense.version }}
        />
      </main>
    </>
  );
}
