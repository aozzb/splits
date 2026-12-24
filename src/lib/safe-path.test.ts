import { expect, it } from "vitest";
import { safePath } from "./safe-path";

it.each(["/", "/invite/abc", "/groups/1?tab=2"])("keeps %s", (path) => {
  expect(safePath(path)).toBe(path);
});

it.each([
  undefined,
  "",
  ["/a", "/b"],
  "invite/abc",
  "https://evil.com",
  "//evil.com",
  "/\\evil.com",
  "/\t/evil.com",
  "/.//evil.com",
  "javascript:alert(1)",
])("replaces %j with /", (value) => {
  expect(safePath(value)).toBe("/");
});
