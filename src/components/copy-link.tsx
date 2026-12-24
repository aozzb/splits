"use client";

import { useState } from "react";
import { Button } from "./button";
import { TextField } from "./text-field";

export function CopyLink({ url }: { url: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      // Browsers can refuse clipboard access. The link is still there to copy by hand.
      setStatus("failed");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <TextField label="Link" value={url} readOnly onFocus={(event) => event.target.select()} />
      <Button variant="primary" onClick={copy}>
        {status === "copied" ? "Copied" : "Copy link"}
      </Button>
      <p role="status" className="text-small text-ink-muted empty:hidden">
        {status === "copied" && "Link copied. Paste it into a chat."}
        {status === "failed" && "Your browser blocked copying. Select the link and copy it."}
      </p>
    </div>
  );
}
