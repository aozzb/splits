"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";

/** Runs a server action that redirects when it works and returns an error when it doesn't. */
export function useServerAction() {
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

  function run(action: () => Promise<{ error: string }>) {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await action();
        setError(result.error);
      } catch (thrown) {
        unstable_rethrow(thrown); // Next signals redirects and 404s by throwing.
        setError("Could not reach Splits. Check your connection and try again.");
      }
    });
  }

  return { run, error, isPending };
}
