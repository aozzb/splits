import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/auth/member";
import { ButtonLink } from "@/components/button";
import { PlusIcon } from "@/components/icons";
import { db } from "@/db/client";
import { formatPaise } from "@/domain/money";
import { countExpenses, listExpenses } from "@/expenses/data";
import { listMembers } from "@/groups/data";
import { GroupHeader } from "@/groups/group-header";
import { formatDay } from "@/lib/dates";

export const metadata: Metadata = { title: "Group · Splits" };

const PAGE_SIZE = 50;

export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[groupId]">) {
  const { groupId } = await params;
  const { user, group } = await requireMember(groupId);
  const { show, notice } = await searchParams;
  const requested = /^\d{1,5}$/.test(String(show)) ? Number(show) : 0;
  const limit = Math.max(PAGE_SIZE, requested);
  const [members, total, expenses] = await Promise.all([
    listMembers(db, group.id),
    countExpenses(db, group.id),
    listExpenses(db, { groupId: group.id, userId: user.id, limit }),
  ]);
  const home = `/groups/${group.id}`;

  return (
    <>
      <GroupHeader
        group={group}
        members={members}
        expenseCount={total}
        youId={user.id}
        tab="expenses"
      />
      <main className="flex flex-1 flex-col">
        {notice === "deleted" && (
          <p role="status" className="border-b border-line px-5 py-4">
            Someone deleted that expense, so your change was not saved.
          </p>
        )}
        {expenses.length === 0 ? (
          <p className="px-5 py-7 text-ink-muted">
            {group.archivedAt ? "No expenses." : "No expenses yet. Add the first one."}
          </p>
        ) : (
          <ul className="px-5">
            {expenses.map((expense) => {
              const payer =
                expense.paidBy === user.id ? "You" : (expense.payerName ?? expense.payerEmail);
              const row = (
                <>
                  <span className="min-w-0">
                    <span className="block text-row font-medium break-words">
                      {expense.description}
                    </span>
                    <span className="block text-small break-words text-ink-muted">
                      {payer} paid · {formatDay(expense.expenseDate)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-mono font-medium tabular-nums">
                      {formatPaise(expense.amountPaise)}
                    </span>
                    <span className="block text-caption text-ink-muted tabular-nums">
                      {expense.yourSharePaise === null
                        ? "not included"
                        : `your share ${formatPaise(expense.yourSharePaise)}`}
                    </span>
                  </span>
                </>
              );
              const layout = "-mx-5 flex items-start justify-between gap-4 px-5 py-4";
              return (
                <li key={expense.id} className="border-b border-line-subtle last:border-b-0">
                  {group.archivedAt ? (
                    <div className={layout}>{row}</div>
                  ) : (
                    <Link
                      href={`${home}/expenses/${expense.id}`}
                      className={`${layout} hover:bg-surface-hover`}
                    >
                      {row}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-auto flex flex-col gap-3 px-5 pt-4 pb-7">
          {total > limit && (
            <ButtonLink
              variant="secondary"
              href={`${home}?show=${limit + PAGE_SIZE}`}
              scroll={false}
            >
              Show older expenses
            </ButtonLink>
          )}
          {!group.archivedAt && (
            <ButtonLink variant="primary" href={`${home}/expenses/new`}>
              <PlusIcon />
              Add expense
            </ButtonLink>
          )}
        </div>
      </main>
    </>
  );
}
