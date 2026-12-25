import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import { ActionForm } from "@/components/action-form";
import { ButtonLink } from "@/components/button";
import { SubmitButton } from "@/components/submit-button";
import { TopBar } from "@/components/top-bar";
import { db } from "@/db/client";
import { joinGroupAction } from "@/groups/actions";
import { findGroupAsMember, findInvitedGroup } from "@/groups/data";
import { memberCountLabel } from "@/groups/labels";
import { inviteTokenSchema } from "@/groups/schemas";

export const metadata: Metadata = { title: "Join a group · Splits", robots: { index: false } };

// Opening the link only shows this page. Browsers and chat apps load links by themselves, so
// joining needs a button press.
export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const user = await requireUser(`/invite/${token}`);
  if (user.isDemo) return <NotInDemo user={user} />;
  const valid = inviteTokenSchema.safeParse(token).success;
  const group = valid ? await findInvitedGroup(db, token) : undefined;
  if (group && (await findGroupAsMember(db, group.id, user.id))) redirect(`/groups/${group.id}`);

  return (
    <>
      <TopBar user={user} />
      <main>
        <div className="border-b border-line px-5 py-7">
          <h1 className="font-serif text-title leading-[1.2] break-words">
            {group ? `Join ${group.name}` : "This link does not work"}
          </h1>
          <p className="mt-2 text-ink-muted">
            {group
              ? memberCountLabel(group.memberCount)
              : "It may have expired or been replaced. Ask someone in the group for a new one."}
          </p>
        </div>
        {group ? (
          <ActionForm action={joinGroupAction} fields={{ token }} className="px-5 pt-4 pb-7">
            <SubmitButton variant="primary">Join group</SubmitButton>
          </ActionForm>
        ) : (
          <div className="px-5 pt-4 pb-7">
            <ButtonLink variant="secondary" href="/">
              Go to your groups
            </ButtonLink>
          </div>
        )}
      </main>
    </>
  );
}

function NotInDemo({ user }: { user: { name: string | null; email: string } }) {
  return (
    <>
      <TopBar user={user} />
      <main>
        <div className="border-b border-line px-5 py-7">
          <h1 className="font-serif text-title">You are in the demo</h1>
          <p className="mt-2 text-ink-muted">
            To join this group, sign out of the demo. Then open the link again and sign in with
            Google.
          </p>
        </div>
        <div className="px-5 pt-4 pb-7">
          <ButtonLink variant="secondary" href="/account">
            Go to your account
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
