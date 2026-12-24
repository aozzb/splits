import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // src/env.ts validates on import. Unit tests never connect, so any valid URL will do.
    env: { DATABASE_URL: "postgres://unit:test@localhost:1/unused" },
  },
});
