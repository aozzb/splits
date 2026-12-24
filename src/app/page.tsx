import Link from "next/link";
import { requireUser } from "@/auth/session";
import { ButtonLink } from "@/components/button";
import { PlusIcon } from "@/components/icons";
import { TopBar } from "@/components/top-bar";
import { db } from "@/db/client";
import { listGroups } from "@/groups/data";
import { memberCountLabel } from "@/groups/labels";
import { timeAgo } from "@/lib/time";

type Group = Awaited<ReturnType<typeof listGroups>>[number];

function GroupRows({ groups }: { groups: Group[] }) {
  return (
    <ul>
      {groups.map((group) => (
        <li key={group.id} className="border-b border-line">
          <Link href={`/groups/${group.id}`} className="block px-5 py-4 hover:bg-surface-hover">
            <span
              className={`block text-row font-medium break-words ${group.archivedAt ? "text-ink-muted" : ""}`}
            >
              {group.name}
            </span>
            <span className="block text-small text-ink-muted">
              {memberCountLabel(group.memberCount)} · updated {timeAgo(group.updatedAt)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function HomePage() {
  const user = await requireUser();
  const groups = await listGroups(db, user.id);
  const active = groups.filter((group) => !group.archivedAt);
  const archived = groups.filter((group) => group.archivedAt);

  return (
    <>
      <TopBar user={user} />
      <main className="flex flex-1 flex-col">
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
          <ButtonLink variant="secondary" href="/join">
            Join with an invite link
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
