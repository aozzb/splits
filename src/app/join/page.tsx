import type { Metadata } from "next";
import { requireUser } from "@/auth/session";
import { BackBar } from "@/components/back-bar";
import { SingleFieldForm } from "@/components/single-field-form";
import { openInviteLinkAction } from "@/groups/actions";

export const metadata: Metadata = { title: "Join a group · Splits" };

export default async function JoinPage() {
  await requireUser();
  return (
    <>
      <BackBar back={{ href: "/", label: "Groups" }} />
      <main>
        <h1 className="border-b border-line px-5 py-7 font-serif text-title">Join a group</h1>
        <SingleFieldForm
          action={openInviteLinkAction}
          name="link"
          label="Invite link"
          submitLabel="Continue"
        />
      </main>
    </>
  );
}
