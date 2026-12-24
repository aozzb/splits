import type { Metadata } from "next";
import { requireUser } from "@/auth/session";
import { BackBar } from "@/components/back-bar";
import { SingleFieldForm } from "@/components/single-field-form";
import { createGroupAction } from "@/groups/actions";
import { GROUP_NAME_MAX } from "@/groups/schemas";

export const metadata: Metadata = { title: "New group · Splits" };

export default async function NewGroupPage() {
  await requireUser();
  return (
    <>
      <BackBar back={{ href: "/", label: "Groups" }} />
      <main>
        <h1 className="border-b border-line px-5 py-7 font-serif text-title">New group</h1>
        <SingleFieldForm
          action={createGroupAction}
          name="name"
          label="Group name"
          placeholder="Goa trip"
          maxLength={GROUP_NAME_MAX}
          submitLabel="Create group"
        />
      </main>
    </>
  );
}
