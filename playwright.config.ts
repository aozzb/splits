import { defineConfig, devices } from "@playwright/test";
import { AUTH_SECRET, DATABASE_NAME } from "./e2e/settings";
import { testDatabaseUrl } from "./src/test/db";

const port = 3200;
const url = `http://localhost:${port}`;

// Runs the production build, so `npm run build` has to come first.
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/setup.ts",
  // Someone's leftover test.only would make the whole suite look green on GitHub.
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: url,
    viewport: { width: 390, height: 844 },
    // A step-by-step recording, kept only when a test fails.
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run start -- -p ${port}`,
    url: `${url}/signin`,
    // These win over .env.local, so the test never touches the development database.
    env: {
      DATABASE_URL: testDatabaseUrl(DATABASE_NAME),
      AUTH_SECRET,
      AUTH_GOOGLE_ID: "not-used",
      AUTH_GOOGLE_SECRET: "not-used",
      AUTH_TRUST_HOST: "true",
    },
  },
});
