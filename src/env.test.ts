import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it.each(["postgres://u:p@localhost:5433/splits", "postgresql://u:p@host/db?sslmode=require"])(
    "accepts %s",
    (url) => {
      expect(parseEnv({ DATABASE_URL: url })).toEqual({ DATABASE_URL: url });
    },
  );

  it.each([undefined, "", "not a url", "https://example.com/db"])(
    "rejects %s and names the variable",
    (url) => {
      expect(() => parseEnv({ DATABASE_URL: url })).toThrow(/DATABASE_URL/);
    },
  );

  it("does not leak the value in the error", () => {
    let message = "";
    try {
      parseEnv({ DATABASE_URL: "mysql://admin:hunter2@host/db" });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain("hunter2");
  });

  it("drops variables that are not in the schema", () => {
    const url = "postgres://u:p@localhost/db";
    expect(parseEnv({ DATABASE_URL: url, OTHER: "x" })).toEqual({ DATABASE_URL: url });
  });
});
