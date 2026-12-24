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
export async function openTestDb() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // CI sets the variable directly and has no such file.
  }
  const baseUrl = process.env.TEST_DATABASE_URL;
  if (!baseUrl) throw new Error("Set TEST_DATABASE_URL in .env.local (see .env.example).");

  const client = connect(await workerDatabase(baseUrl), 5);
  const db = drizzle(client, { schema });
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`drop schema public cascade`);
  await db.execute(sql`create schema public`);
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db, close: () => client.end() };
}

/** Creates this worker's database if needed and returns its URL. */
async function workerDatabase(baseUrl: string) {
  const base = connect(baseUrl, 1);
  try {
    // Ask the server, not the URL: the caller deletes everything in the result.
    const [current] = await base`select current_database() as name`;
    const baseName = String(current?.name);
    if (!baseName.endsWith("_test")) {
      throw new Error(`Refusing to use "${baseName}": its name does not end in _test.`);
    }
    const name = baseName.replace(/_test$/, `_${process.env.VITEST_POOL_ID ?? "1"}_test`);
    // Postgres can't create two databases at once, so workers take turns here.
    await base`select pg_advisory_lock(1)`;
    const existing = await base`select 1 from pg_database where datname = ${name}`;
    if (existing.length === 0) await base`create database ${base(name)}`;
    const url = new URL(baseUrl);
    url.pathname = `/${name}`;
    return url.href;
  } finally {
    await base.end(); // Also releases the lock.
  }
}

export type TestDb = Awaited<ReturnType<typeof openTestDb>>["db"];
