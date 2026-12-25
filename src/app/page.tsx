import { requireUser } from "@/auth/session";
import { BalanceAmount } from "@/components/balance-amount";
import { ButtonLink } from "@/components/button";
import { PlusIcon } from "@/components/icons";
import { TopBar } from "@/components/top-bar";
import { Link } from "@/components/link";
import { db } from "@/db/client";
import { DemoNotice } from "@/demo/demo-notice";
import { formatPaise } from "@/domain/money";
import { listGroups } from "@/groups/data";
import { memberCountLabel } from "@/groups/labels";
import { timeAgo } from "@/lib/time";
import { balancesForUser } from "@/settlements/data";

type Group = Awaited<ReturnType<typeof listGroups>>[number] & { balancePaise: number };

const caption = (paise: number) =>
  paise > 0 ? "you're owed" : paise < 0 ? "you owe" : "settled up";

function GroupRows({ groups }: { groups: Group[] }) {
  return (
    <ul>
      {groups.map((group) => (
        <li key={group.id} className="border-b border-line">
          <Link
            href={`/groups/${group.id}`}
            className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-surface-hover"
          >
            <span className="min-w-0">
              <span
                className={`block text-row font-medium break-words ${group.archivedAt || group.balancePaise === 0 ? "text-ink-muted" : ""}`}
              >
                {group.name}
              </span>
              <span className="block text-small text-ink-muted">
                {memberCountLabel(group.memberCount)} · updated {timeAgo(group.updatedAt)}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block">
                <BalanceAmount paise={group.balancePaise} />
              </span>
              <span className="block text-caption text-ink-muted">
                {caption(group.balancePaise)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Archived groups count too: archiving a group does not cancel a debt. */
function Summary({ balances }: { balances: number[] }) {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const owedToYou = sum(balances.filter((paise) => paise > 0));
  const youOwe = sum(balances.filter((paise) => paise < 0));
  const overall = owedToYou + youOwe;
  return (
    <section aria-label="Overall" className="border-b border-line px-5 pt-7 pb-6">
      <p className="text-small text-ink-muted">
        {overall > 0
          ? "Overall, you are owed"
          : overall < 0
            ? "Overall, you owe"
            : "Overall, you are settled up"}
      </p>
      <p className="font-serif text-display">{formatPaise(Math.abs(overall))}</p>
      <div className="mt-6 grid grid-cols-2 border-t border-dashed border-line-dashed">
        <p className="pt-3 text-small text-ink-muted">
          Owed to you
          <span className="block text-body">
            <BalanceAmount paise={owedToYou} signed={false} />
          </span>
        </p>
        <p className="border-l border-dashed border-line-dashed pt-3 pl-4 text-small text-ink-muted">
          You owe
          <span className="block text-body">
            <BalanceAmount paise={youOwe} signed={false} />
          </span>
        </p>
      </div>
    </section>
  );
}

export default async function HomePage() {
  const user = await requireUser();
  const found = await listGroups(db, user.id);
  const balances = await balancesForUser(
    db,
    user.id,
    found.map((group) => group.id),
  );
  const groups = found.map((group) => ({ ...group, balancePaise: balances.get(group.id) ?? 0 }));
  const active = groups.filter((group) => !group.archivedAt);
  const archived = groups.filter((group) => group.archivedAt);

  return (
    <>
      <TopBar user={user} />
      {user.isDemo && <DemoNotice />}
      <main className="flex flex-1 flex-col">
        {groups.length > 0 && <Summary balances={groups.map((group) => group.balancePaise)} />}
        <div className="flex items-baseline justify-between border-b border-line px-5 pt-6 pb-3">
          <h1 className="text-small font-semibold tracking-label uppercase">Groups</h1>
          {active.length > 1 && (
            <span className="text-small text-ink-muted">Most recent first</span>
          )}
        </div>
        {active.length > 0 ? (
          <GroupRows groups={active} />
        ) : (
          <p className="border-b border-line px-5 py-7 text-ink-muted">
            No groups yet. Create one, or join with an invite link.
          </p>
        )}
        {archived.length > 0 && (
          <section>
            <h2 className="border-b border-line px-5 pt-6 pb-3 text-small font-semibold tracking-label uppercase">
              Archived
            </h2>
            <GroupRows groups={archived} />
          </section>
        )}
        <div className="mt-auto flex flex-col gap-3 px-5 pt-4 pb-7">
          <ButtonLink variant="primary" href="/groups/new">
            <PlusIcon />
            New group
          </ButtonLink>
          {!user.isDemo && (
            <ButtonLink variant="secondary" href="/join">
              Join with an invite link
            </ButtonLink>
          )}
        </div>
      </main>
    </>
  );
}
