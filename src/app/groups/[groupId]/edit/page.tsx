import type { Metadata } from "next";
import { requireMember } from "@/auth/member";
import { ActionForm } from "@/components/action-form";
import { BackBar } from "@/components/back-bar";
import { SingleFieldForm } from "@/components/single-field-form";
import { SubmitButton } from "@/components/submit-button";
import { archiveGroupAction, renameGroupAction, restoreGroupAction } from "@/groups/actions";
import { GROUP_NAME_MAX } from "@/groups/schemas";

export const metadata: Metadata = { title: "Edit group · Splits" };

export default async function EditGroupPage({ params }: PageProps<"/groups/[groupId]/edit">) {
  const { groupId } = await params;
  const { group } = await requireMember(groupId);

  return (
    <>
      <BackBar back={{ href: `/groups/${group.id}`, label: "Group" }} />
      <main>
        <h1 className="border-b border-line px-5 py-7 font-serif text-title">Edit group</h1>
        <SingleFieldForm
          action={renameGroupAction}
          groupId={group.id}
          name="name"
          label="Group name"
          defaultValue={group.name}
          maxLength={GROUP_NAME_MAX}
          submitLabel="Save name"
        />
        <ActionForm
          action={group.archivedAt ? restoreGroupAction : archiveGroupAction}
          fields={{ groupId: group.id }}
          className="border-t border-line px-5 pt-5 pb-7"
        >
          <p className="mb-4 text-small text-ink-muted">
            {group.archivedAt
              ? "Restoring puts the group back in your list for everyone."
              : "Archiving moves the group out of the way for everyone and stops its invite link. You can restore it later."}
          </p>
          <SubmitButton variant="secondary">
            {group.archivedAt ? "Restore group" : "Archive group"}
          </SubmitButton>
        </ActionForm>
      </main>
    </>
  );
}
