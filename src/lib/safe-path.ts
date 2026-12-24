/**
 * Returns the value if it is a path inside this site, otherwise "/". Stops a crafted
 * sign-in link from sending someone to another site afterwards.
 */
export function safePath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  const base = "http://splits.invalid";
  // Parse it as a browser would: "/\evil.com" and "/<tab>/evil.com" both mean "//evil.com".
  const url = URL.parse(value, base);
  if (!url || url.origin !== base) return "/";
  const path = url.pathname + url.search;
  // "/.//evil.com" normalises to "//evil.com", which is another site again.
  return path.startsWith("//") ? "/" : path;
}
