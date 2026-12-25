import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "@/db/schema";

const connect = (url: string, max: number) =>
  postgres(url, { max, connect_timeout: 5, onnotice: () => {} });

/**
 * Empties a test database, applies every migration to it, and returns a connection. Test files
 * run side by side, so each Vitest worker gets its own database: splits_1_test, and so on.
 */
export async function openTestDb(
  name: string = process.env.VITEST_POOL_ID ?? "1",
  connections = 5,
) {
  const client = connect(await testDatabase(name), connections);
  const db = drizzle(client, { schema });
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`drop schema public cascade`);
  await db.execute(sql`create schema public`);
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db, close: () => client.end() };
}

/** Connects to splits_<name>_test without emptying it. */
export async function joinTestDb(name: string) {
  const client = connect(testDatabaseUrl(name), 1);
  return { db: drizzle(client, { schema }), close: () => client.end() };
}

function baseTestUrl() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // CI sets the variable directly and has no such file.
  }
  const baseUrl = process.env.TEST_DATABASE_URL;
  if (!baseUrl) throw new Error("Set TEST_DATABASE_URL in .env.local (see .env.example).");
  return baseUrl;
}

/** The address of splits_<name>_test. The name must end in _test: the caller may empty it. */
export function testDatabaseUrl(name: string) {
  const url = new URL(baseTestUrl());
  if (!url.pathname.endsWith("_test")) {
    throw new Error(`Refusing to use "${url.pathname.slice(1)}": its name does not end in _test.`);
  }
  url.pathname = url.pathname.replace(/_test$/, `_${name}_test`);
  return url.href;
}

/** Creates that database if needed and returns its address. */
async function testDatabase(suffix: string) {
  const base = connect(baseTestUrl(), 1);
  try {
    // Ask the server, not the URL: the caller deletes everything in the result.
    const [current] = await base`select current_database() as name`;
    const baseName = String(current?.name);
    if (!baseName.endsWith("_test")) {
      throw new Error(`Refusing to use "${baseName}": its name does not end in _test.`);
    }
    const name = baseName.replace(/_test$/, `_${suffix}_test`);
    // Postgres can't create two databases at once, so workers take turns here.
    await base`select pg_advisory_lock(1)`;
    const existing = await base`select 1 from pg_database where datname = ${name}`;
    if (existing.length === 0) await base`create database ${base(name)}`;
    return testDatabaseUrl(suffix);
  } finally {
    await base.end(); // Also releases the lock.
  }
}

export type TestDb = Awaited<ReturnType<typeof openTestDb>>["db"];
