import type { Metadata } from "next";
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

  return (
    <>
      <TopBar />
      <main>
        <div className="border-b border-line px-5 py-7">
          <h1 className="font-serif text-title">Sign in</h1>
          <p className="text-ink-muted">Record shared expenses and see who owes what.</p>
        </div>
        {typeof error === "string" && (
          <p role="alert" className="border-b border-line px-5 py-4">
            {errorMessage(error)}
          </p>
        )}
        <form action={signInWithGoogle} className="px-5 pt-4 pb-7">
          <SubmitButton variant="primary">Continue with Google</SubmitButton>
        </form>
      </main>
    </>
  );
}
