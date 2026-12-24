import { requireUser } from "@/auth/session";
import { TopBar } from "@/components/top-bar";

export default async function HomePage() {
  const user = await requireUser();

  return (
    <>
      <TopBar user={user} />
      <main className="border-b border-line px-5 py-7">
        <p className="text-small text-ink-muted">Signed in as</p>
        <h1 className="font-serif text-title break-words">{user.name ?? user.email}</h1>
      </main>
    </>
  );
}
