import { randomUUID } from "node:crypto";
import type { Browser } from "@playwright/test";
import { encode } from "next-auth/jwt";
import { users } from "../src/db/schema";
import { joinTestDb } from "../src/test/db";
import { AUTH_SECRET, DATABASE_NAME } from "./settings";

const COOKIE = "authjs.session-token";

/**
 * Makes a new user and opens a browser window signed in as them. Google blocks automated
 * sign-ins, so this makes the cookie Auth.js would have set. It works only because the test
 * server uses a secret we know. The app itself has no test login.
 */
export async function signInAs(browser: Browser, name: string) {
  const { db, close } = await joinTestDb(DATABASE_NAME);
  const [user] = await db
    .insert(users)
    .values({ name, email: `${randomUUID()}@example.com` })
    .returning();
  await close();

  const value = await encode({ token: { sub: user!.id }, secret: AUTH_SECRET, salt: COOKIE });
  const context = await browser.newContext();
  await context.addCookies([{ name: COOKIE, value, domain: "localhost", path: "/" }]);
  return context.newPage();
}
