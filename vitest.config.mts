import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.db.test.ts"],
          // src/env.ts validates on import. Unit tests never connect, so any valid values do.
          env: {
            DATABASE_URL: "postgres://unit:test@localhost:1/unused",
            AUTH_SECRET: "unit-test-secret-that-is-long-enough",
            AUTH_GOOGLE_ID: "unit-test",
            AUTH_GOOGLE_SECRET: "unit-test",
          },
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["src/**/*.db.test.ts"],
          // Each worker wipes its own database (src/test/db.ts), so files can run side by side.
          maxWorkers: 4,
        },
      },
      {
        extends: true,
        test: {
          name: "experiments",
          include: ["experiments/*.exp.ts"],
          // One at a time: they share a database, and timings need a quiet machine.
          fileParallelism: false,
          testTimeout: 120_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
