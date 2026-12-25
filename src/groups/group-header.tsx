import { AvatarStack } from "@/components/avatar";
import { BackBar } from "@/components/back-bar";
import { Link } from "@/components/link";
import { Tabs } from "@/components/tabs";
import { DemoNotice } from "@/demo/demo-notice";
import { expenseCountLabel, memberCountLabel } from "./labels";
import type { Member } from "./member-name";

type GroupHeaderProps = {
  group: { id: string; name: string; archivedAt: Date | null };
  members: Member[];
  expenseCount: number;
  you: { id: string; isDemo: boolean };
  tab: "expenses" | "balances" | "activity";
};

/** The top of every tab of a group. */
export function GroupHeader({ group, members, expenseCount, you, tab }: GroupHeaderProps) {
  const home = `/groups/${group.id}`;
  return (
    <>
      <BackBar
        back={{ href: "/", label: "Groups" }}
        action={group.archivedAt ? undefined : { href: `${home}/invite`, label: "Invite" }}
      />
      {you.isDemo && <DemoNotice />}
      <div className="px-5 pt-6 pb-4">
        <h1 className="font-serif text-title leading-[1.2] break-words">{group.name}</h1>
        <Link href={`${home}/members`} className="mt-1 flex min-h-11 items-center gap-3">
          <AvatarStack people={members} youId={you.id} />
          <span className="text-status text-ink-muted">
            {memberCountLabel(members.length)} · {expenseCountLabel(expenseCount)}
          </span>
        </Link>
      </div>
      <Tabs
        label="Group"
        tabs={[
          { href: home, label: "Expenses", active: tab === "expenses" },
          { href: `${home}/balances`, label: "Balances", active: tab === "balances" },
          { href: `${home}/activity`, label: "Activity", active: tab === "activity" },
        ]}
      />
      {group.archivedAt && (
        <p className="border-b border-line px-5 py-4 text-ink-muted">
          This group is archived. To change it, tap the members above, then Edit group.
        </p>
      )}
    </>
  );
}
