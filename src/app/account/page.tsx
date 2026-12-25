import type { Metadata } from "next";
import { signOut } from "@/auth";
import { requireUser } from "@/auth/session";
import { SubmitButton } from "@/components/submit-button";
import { TopBar } from "@/components/top-bar";

export const metadata: Metadata = { title: "Account · Splits" };

export default async function AccountPage() {
  const user = await requireUser();

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/signin" });
  }

  return (
    <>
      <TopBar user={user} />
      <main>
        <h1 className="border-b border-line px-5 py-7 font-serif text-title">Account</h1>
        <dl>
          <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
            <dt className="text-row font-medium">Name</dt>
            <dd className="min-w-0 text-right break-words">{user.name ?? "Not set"}</dd>
          </div>
          {!user.isDemo && (
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
              <dt className="text-row font-medium">Email</dt>
              <dd className="min-w-0 text-right break-words">{user.email}</dd>
            </div>
          )}
        </dl>
        {user.isDemo && (
          <p className="border-b border-line px-5 py-4 text-ink-muted">
            This is a demo account. Signing out leaves the demo for good. To keep your own groups,
            sign in with Google.
          </p>
        )}
        <form action={signOutAction} className="px-5 pt-4 pb-7">
          <SubmitButton variant="secondary">Sign out</SubmitButton>
        </form>
      </main>
    </>
  );
}
