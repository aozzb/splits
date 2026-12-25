"use client";

import { Button } from "@/components/button";
import { TopBar } from "@/components/top-bar";

/** Shown when a page fails to load, for example because the database can't be reached. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <TopBar />
      <main>
        <div className="border-b border-line px-5 py-7">
          <h1 className="font-serif text-title">Page not loaded</h1>
          <p className="text-ink-muted">
            Splits could not load this page. Anything you already saved is safe. Wait a moment, then
            try again.
          </p>
        </div>
        <div className="px-5 pt-4 pb-7">
          <Button variant="primary" onClick={retry}>
            Try again
          </Button>
        </div>
      </main>
    </>
  );
}
