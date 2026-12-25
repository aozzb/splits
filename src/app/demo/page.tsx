import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import { db } from "@/db/client";
import { findDemoGroup } from "@/demo/data";

/** Where "Try demo" lands. It only finds the sample trip and sends the visitor to it. */
export default async function DemoPage() {
  const user = await requireUser();
  const group = user.isDemo ? await findDemoGroup(db, user.id) : undefined;
  redirect(group ? `/groups/${group.id}/balances` : "/");
}
