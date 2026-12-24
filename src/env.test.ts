import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgres://u:p@localhost:5433/splits",
  AUTH_SECRET: "x".repeat(32),
  AUTH_GOOGLE_ID: "id",
  AUTH_GOOGLE_SECRET: "secret",
};

describe("parseEnv", () => {
  it.each(["postgres://u:p@localhost:5433/splits", "postgresql://u:p@host/db?sslmode=require"])(
    "accepts %s",
    (url) => {
      expect(parseEnv({ ...valid, DATABASE_URL: url }).DATABASE_URL).toBe(url);
    },
  );

  it.each([undefined, "", "not a url", "https://example.com/db"])(
    "rejects the database URL %s and names the variable",
    (url) => {
      expect(() => parseEnv({ ...valid, DATABASE_URL: url })).toThrow(/DATABASE_URL/);
    },
  );

  it.each(["AUTH_SECRET", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"])(
    "rejects a missing or empty %s",
    (name) => {
      expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(`${name}: is missing`);
      expect(() => parseEnv({ ...valid, [name]: "" })).toThrow(name);
    },
  );

  it("reports every problem at once", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL[\s\S]*AUTH_SECRET[\s\S]*AUTH_GOOGLE_ID/);
  });

  it("does not leak values in the error", () => {
    let message = "";
    try {
      parseEnv({
        ...valid,
        DATABASE_URL: "mysql://admin:hunter2@host/db",
        AUTH_SECRET: "tooshort",
      });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain("DATABASE_URL");
    expect(message).toContain("AUTH_SECRET");
    expect(message).not.toContain("hunter2");
    expect(message).not.toContain("tooshort");
  });

  it("drops variables that are not in the schema", () => {
    expect(parseEnv({ ...valid, OTHER: "x" })).toEqual(valid);
  });
});
