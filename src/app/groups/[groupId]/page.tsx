import type { Metadata } from "next";
import { requireMember } from "@/auth/member";
import { Avatar, AvatarStack } from "@/components/avatar";
import { BackBar } from "@/components/back-bar";
import { ButtonLink } from "@/components/button";
import { db } from "@/db/client";
import { listMembers } from "@/groups/data";
import { memberCountLabel } from "@/groups/labels";

export const metadata: Metadata = { title: "Group · Splits" };

export default async function GroupPage({ params }: PageProps<"/groups/[groupId]">) {
  const { groupId } = await params;
  const { user, group } = await requireMember(groupId);
  const members = await listMembers(db, group.id);

  return (
    <>
      <BackBar
        back={{ href: "/", label: "Groups" }}
        action={
          group.archivedAt ? undefined : { href: `/groups/${group.id}/invite`, label: "Invite" }
        }
      />
      <main className="flex flex-1 flex-col">
        <div className="border-b border-line px-5 pt-6 pb-7">
          <h1 className="font-serif text-title leading-[1.2] break-words">{group.name}</h1>
          <div className="mt-2 flex items-center gap-3">
            <AvatarStack people={members} youId={user.id} />
            <span className="text-status text-ink-muted">{memberCountLabel(members.length)}</span>
          </div>
        </div>
        {group.archivedAt && (
          <p className="border-b border-line px-5 py-4 text-ink-muted">
            This group is archived. Restore it from Edit group to use it again.
          </p>
        )}
        <section className="px-5 pt-6">
          <h2 className="text-small font-semibold tracking-label uppercase">Members</h2>
          <ul>
            {members.map((member) => (
              <li
                key={member.id}
                className="flex items-center gap-3 border-b border-line-subtle py-4 last:border-b-0"
              >
                <Avatar person={member} isYou={member.id === user.id} size="row" />
                <span className="min-w-0 font-medium break-words">
                  {member.id === user.id ? "You" : (member.name ?? member.email)}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <div className="mt-auto px-5 pt-4 pb-7">
          <ButtonLink variant="secondary" href={`/groups/${group.id}/edit`}>
            Edit group
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
