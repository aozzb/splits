import type { Metadata } from "next";
import { requireMember } from "@/auth/member";
import { Avatar } from "@/components/avatar";
import { BalanceAmount } from "@/components/balance-amount";
import { ButtonLink } from "@/components/button";
import { PlusIcon } from "@/components/icons";
import { Link } from "@/components/link";
import { db } from "@/db/client";
import { formatPaise } from "@/domain/money";
import { simplifyDebts } from "@/domain/simplify";
import { countExpenses } from "@/expenses/data";
import { listMembers } from "@/groups/data";
import { GroupHeader } from "@/groups/group-header";
import { paymentCountLabel } from "@/groups/labels";
import { memberName, midSentence, nameLookup } from "@/groups/member-name";
import { formatDay, todayInIndia } from "@/lib/dates";
import { groupBalances, listPayments } from "@/settlements/data";

export const metadata: Metadata = { title: "Balances · Splits" };

const PAGE_SIZE = 20;

const caption = (paise: number) => (paise > 0 ? "gets back" : paise < 0 ? "owes" : "settled up");

export default async function BalancesPage({
  params,
  searchParams,
}: PageProps<"/groups/[groupId]/balances">) {
  const { groupId } = await params;
  const { user, group } = await requireMember(groupId);
  const { show } = await searchParams;
  const limit = Math.max(PAGE_SIZE, /^\d{1,5}$/.test(String(show)) ? Number(show) : 0);

  const members = await listMembers(db, group.id);
  const [balances, expenseCount, found] = await Promise.all([
    groupBalances(
      db,
      group.id,
      members.map((member) => member.id),
    ),
    countExpenses(db, group.id),
    listPayments(db, { groupId: group.id, limit: limit + 1 }),
  ]);
  const payments = found.slice(0, limit);
  const suggestions = simplifyDebts(balances);
  const nameOf = nameLookup(members, user.id);
  const home = `/groups/${group.id}`;

  // You first, then from the most owed to the most owing.
  const paiseOf = new Map(balances.map((b) => [b.userId, b.balancePaise]));
  const rows = members
    .map((member) => ({ member, paise: paiseOf.get(member.id) ?? 0 }))
    .toSorted(
      (a, b) =>
        Number(b.member.id === user.id) - Number(a.member.id === user.id) || b.paise - a.paise,
    );
  const net = balances.reduce((sum, b) => sum + b.balancePaise, 0);

  return (
    <>
      <GroupHeader
        group={group}
        members={members}
        expenseCount={expenseCount}
        you={user}
        tab="balances"
      />
      <main className="flex flex-1 flex-col">
        <section aria-label="Balances" className="border-b border-line px-5 pt-2 pb-5">
          <ul>
            {rows.map(({ member, paise }) => (
              <li
                key={member.id}
                className="flex items-center gap-3 border-b border-line-subtle py-3 last:border-b-0"
              >
                <Avatar person={member} isYou={member.id === user.id} size="row" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium break-words">
                    {memberName(member, user.id)}
                  </span>
                  <span className="block text-caption text-ink-muted">{caption(paise)}</span>
                </span>
                <BalanceAmount paise={paise} />
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-dashed border-line-dashed pt-3 font-mono text-caption text-ink-muted tabular-nums">
            <span>NET</span>
            <span>{formatPaise(net)}</span>
          </p>
        </section>

        <section className="px-5 pt-6 pb-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-small font-semibold tracking-label uppercase">Settle up</h2>
            {suggestions.length > 0 && (
              <span className="text-small text-ink-muted">
                {paymentCountLabel(suggestions.length)}
              </span>
            )}
          </div>
          <p className="mt-1 text-status text-ink-muted">
            {suggestions.length > 0
              ? "These payments clear every balance."
              : expenseCount === 0
                ? "Nothing to settle yet. Add an expense first."
                : "Everyone is settled up."}
          </p>
          <ul className="mt-2">
            {suggestions.map(({ fromUser, toUser, amountPaise }) => (
              <li
                key={`${fromUser}-${toUser}`}
                className="flex items-center justify-between gap-4 border-b border-line-subtle py-3 last:border-b-0"
              >
                <span className="min-w-0">
                  <span className="block break-words">
                    {nameOf(fromUser)}{" "}
                    <span className="text-ink-muted">
                      {nameOf(fromUser) === "You" ? "pay" : "pays"}
                    </span>{" "}
                    {nameOf(toUser)}
                  </span>
                  <span className="block font-mono font-medium tabular-nums">
                    {formatPaise(amountPaise)}
                  </span>
                </span>
                {!group.archivedAt && (
                  <ButtonLink
                    variant="outline"
                    href={`${home}/settle?from=${fromUser}&to=${toUser}`}
                    aria-label={`Record that ${midSentence(nameOf(fromUser))} paid ${midSentence(nameOf(toUser))}`}
                  >
                    Record
                  </ButtonLink>
                )}
              </li>
            ))}
          </ul>
        </section>

        {payments.length > 0 && (
          <section className="border-t border-line px-5 pt-6 pb-4">
            <h2 className="text-small font-semibold tracking-label uppercase">Recorded payments</h2>
            <ul className="mt-2">
              {payments.map((payment) => (
                <li key={payment.id} className="border-b border-line-subtle last:border-b-0">
                  <Link
                    href={`${home}/payments/${payment.id}`}
                    className="-mx-5 flex items-start justify-between gap-4 px-5 py-3 hover:bg-surface-hover"
                  >
                    <span className="min-w-0">
                      <span className="block break-words">
                        {nameOf(payment.fromUser)} paid {midSentence(nameOf(payment.toUser))}
                      </span>
                      <span className="block text-small text-ink-muted">
                        {formatDay(todayInIndia(payment.createdAt))}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono font-medium tabular-nums">
                      {formatPaise(payment.amountPaise)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {found.length > limit && (
              <ButtonLink
                variant="secondary"
                href={`${home}/balances?show=${limit + PAGE_SIZE}`}
                scroll={false}
              >
                Show older payments
              </ButtonLink>
            )}
          </section>
        )}

        {!group.archivedAt && (
          <div className="mt-auto px-5 pt-4 pb-7">
            <ButtonLink variant="primary" href={`${home}/expenses/new`}>
              <PlusIcon />
              Add expense
            </ButtonLink>
          </div>
        )}
      </main>
    </>
  );
}
