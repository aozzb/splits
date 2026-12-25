import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireMember } from "@/auth/member";
import { ActionForm } from "@/components/action-form";
import { BackBar } from "@/components/back-bar";
import { ButtonLink } from "@/components/button";
import { CopyLink } from "@/components/copy-link";
import { SubmitButton } from "@/components/submit-button";
import { db } from "@/db/client";
import { replaceInviteAction } from "@/groups/actions";
import { findActiveInvite } from "@/groups/data";
import { timeLeft } from "@/lib/time";

export const metadata: Metadata = { title: "Invite · Splits" };

/** The address this page was opened on, so links work locally, on previews and in production. */
async function siteOrigin() {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  return `${list.get("x-forwarded-proto") ?? "http"}://${host}`;
}

export default async function InvitePeoplePage({ params }: PageProps<"/groups/[groupId]/invite">) {
  const { groupId } = await params;
  const { user, group } = await requireMember(groupId);
  if (group.archivedAt) redirect(`/groups/${group.id}`);
  if (user.isDemo) return <NoInvitesInDemo groupId={group.id} />;
  const invite = await findActiveInvite(db, group.id);

  return (
    <>
      <BackBar back={{ href: `/groups/${group.id}`, label: "Group" }} />
      <main>
        <div className="border-b border-line px-5 py-7">
          <h1 className="font-serif text-title">Invite people</h1>
          <p className="break-words text-ink-muted">
            Anyone with the link can join {group.name}. A link lasts 7 days.
          </p>
        </div>
        {invite && (
          <div className="border-b border-line px-5 pt-5 pb-7">
            <CopyLink key={invite.token} url={`${await siteOrigin()}/invite/${invite.token}`} />
          </div>
        )}
        <ActionForm
          action={replaceInviteAction}
          fields={{ groupId: group.id }}
          className="px-5 pt-5 pb-7"
        >
          {invite ? (
            <>
              <p className="mb-4 text-small text-ink-muted">
                This link works for {timeLeft(invite.expiresAt)}. Replacing it stops it working now.
              </p>
              <SubmitButton variant="secondary">Replace link</SubmitButton>
            </>
          ) : (
            <SubmitButton variant="primary">Create link</SubmitButton>
          )}
        </ActionForm>
      </main>
    </>
  );
}

function NoInvitesInDemo({ groupId }: { groupId: string }) {
  return (
    <>
      <BackBar back={{ href: `/groups/${groupId}`, label: "Group" }} />
      <main>
        <div className="border-b border-line px-5 py-7">
          <h1 className="font-serif text-title">Invite people</h1>
          <p className="text-ink-muted">
            In a real group, you get a link here to send to your friends. Inviting is off in the
            demo, so nobody else can see it.
          </p>
        </div>
        <div className="px-5 pt-4 pb-7">
          <ButtonLink variant="secondary" href={`/groups/${groupId}`}>
            Go back to the group
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
