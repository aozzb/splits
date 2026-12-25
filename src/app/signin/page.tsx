import type { Metadata } from "next";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { getCurrentUser } from "@/auth/session";
import { SubmitButton } from "@/components/submit-button";
import { TopBar } from "@/components/top-bar";
import { safePath } from "@/lib/safe-path";

export const metadata: Metadata = { title: "Sign in · Splits" };

// Auth.js redirects here with ?error=<code>.
function errorMessage(code: string) {
  switch (code) {
    case "AccessDenied":
      return "Google did not confirm your email address. Try another account.";
    case "Configuration":
      return "Sign-in is not set up correctly. Try again later.";
    case "DemoBusy":
      return "The demo is busy. Try again later, or sign in with Google.";
    case "DemoFailed":
      return "The demo could not start. Try again.";
    default:
      return "Google sign-in did not finish. Try again.";
  }
}

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
  const { error, next } = await searchParams;
  const redirectTo = safePath(next);
  if (await getCurrentUser()) redirect(redirectTo);

  async function signInWithGoogle() {
    "use server";
    await signIn("google", { redirectTo });
  }

  async function tryDemo() {
    "use server";
    // A double tap sends this twice. The second must not swap in another new demo, or the
    // visitor would no longer be allowed to see the first one's page.
    if (await getCurrentUser()) redirect("/demo");
    try {
      await signIn("demo", { redirectTo: "/demo" });
    } catch (thrown) {
      // Success also throws: that is how Next redirects.
      if (!(thrown instanceof AuthError)) throw thrown;
      const isBusy = thrown.type === "CredentialsSignin";
      redirect(`/signin?error=${isBusy ? "DemoBusy" : "DemoFailed"}`);
    }
  }

  // Someone who came from an invite link wants that group, and the demo can't join it.
  const isInvited = redirectTo.startsWith("/invite/");

  return (
    <>
      <TopBar />
      <main>
        <div className="border-b border-line px-5 py-7">
          <h1 className="font-serif text-title leading-[1.2]">
            {isInvited ? "Sign in to join" : "Shared expenses"}
          </h1>
          <p className="mt-2 text-ink-muted">
            Record what everyone paid, see who owes whom, and settle up.
          </p>
        </div>
        {typeof error === "string" && (
          <p role="alert" className="border-b border-line px-5 py-4">
            {errorMessage(error)}
          </p>
        )}
        {!isInvited && (
          <form action={tryDemo} className="border-b border-line px-5 pt-5 pb-5">
            <SubmitButton variant="primary">Try demo</SubmitButton>
            <p className="mt-3 text-small text-ink-muted">
              No account needed. You get a sample trip with three friends.
            </p>
          </form>
        )}
        <form action={signInWithGoogle} className="px-5 pt-5 pb-7">
          <SubmitButton variant={isInvited ? "primary" : "secondary"}>
            Continue with Google
          </SubmitButton>
        </form>
      </main>
    </>
  );
}
