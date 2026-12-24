import type { Metadata } from "next";
import { ButtonLink } from "@/components/button";
import { TopBar } from "@/components/top-bar";

export const metadata: Metadata = { title: "Not found · Splits" };

export default function NotFound() {
  return (
    <>
      <TopBar />
      <main>
        <div className="border-b border-line px-5 py-7">
          <h1 className="font-serif text-title">Not found</h1>
          <p className="text-ink-muted">
            This page does not exist, or you are not a member of the group.
          </p>
        </div>
        <div className="px-5 pt-4 pb-7">
          <ButtonLink variant="secondary" href="/">
            Go to your groups
          </ButtonLink>
        </div>
      </main>
    </>
  );
}
