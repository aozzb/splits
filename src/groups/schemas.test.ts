import { describe, expect, it } from "vitest";
import { groupNameSchema, inviteLinkSchema } from "./schemas";

describe("groupNameSchema", () => {
  it("trims spaces", () => {
    expect(groupNameSchema.parse("  Goa trip ")).toBe("Goa trip");
  });

  it.each([null, "", "   ", "x".repeat(61)])("rejects %j", (value) => {
    expect(groupNameSchema.safeParse(value).success).toBe(false);
  });
});

describe("inviteLinkSchema", () => {
  const token = "aB3_-".repeat(8) + "xyz";

  it.each([
    token,
    `https://splits.example/invite/${token}`,
    `  https://splits.example/invite/${token}/  `,
    `http://localhost:3000/invite/${token}?utm_source=chat`,
  ])("finds the token in %s", (value) => {
    expect(inviteLinkSchema.parse(value)).toBe(token);
  });

  it.each([null, "", "hello", `https://x.example/invite/short`, `https://x.example/${token}`])(
    "rejects %j",
    (value) => {
      expect(inviteLinkSchema.safeParse(value).success).toBe(false);
    },
  );
});
