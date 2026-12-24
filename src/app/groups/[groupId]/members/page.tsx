import type { Metadata } from "next";
import { requireMember } from "@/auth/member";
import { Avatar } from "@/components/avatar";
import { BackBar } from "@/components/back-bar";
import { ButtonLink } from "@/components/button";
import { db } from "@/db/client";
import { listMembers } from "@/groups/data";

export const metadata: Metadata = { title: "Members · Splits" };

export default async function MembersPage({ params }: PageProps<"/groups/[groupId]/members">) {
  const { groupId } = await params;
  const { user, group } = await requireMember(groupId);
  const members = await listMembers(db, group.id);

  return (
    <>
      <BackBar
        back={{ href: `/groups/${group.id}`, label: "Group" }}
        action={
          group.archivedAt ? undefined : { href: `/groups/${group.id}/invite`, label: "Invite" }
        }
      />
      <main className="flex flex-1 flex-col">
        <h1 className="border-b border-line px-5 py-7 font-serif text-title">Members</h1>
        <ul className="px-5">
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
        <div className="mt-auto px-5 pt-4 pb-7">
          <ButtonLink variant="secondary" href={`/groups/${group.id}/edit`}>
            Edit group
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
