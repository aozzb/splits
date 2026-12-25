"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

/** A Next link that shows a line at the top of the screen while the next page loads. */
export function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return (
    <NextLink {...props}>
      {children}
      <LoadingLine />
    </NextLink>
  );
}

/**
 * Used instead of loading.tsx. With one of those, Next starts replying before the page has
 * checked access, so a page that should answer 404 answers 200.
 */
function LoadingLine() {
  const { pending } = useLinkStatus();
  return pending && <span aria-hidden className="loading-line" />;
}
