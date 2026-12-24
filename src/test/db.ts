import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "@/db/schema";

/** Empties the test database, applies every migration to it, and returns a connection. */
export async function openTestDb() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // CI sets the variable directly and has no such file.
  }
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL in .env.local (see .env.example).");

  const client = postgres(url, { max: 5, connect_timeout: 5, onnotice: () => {} });
  const db = drizzle(client, { schema });

  // Ask the server, not the URL: the next step deletes everything.
  const [row] = await db.execute<{ name: string }>(sql`select current_database() as name`);
  if (!row?.name.endsWith("_test")) {
    await client.end();
    throw new Error(`Refusing to wipe "${row?.name}": its name does not end in _test.`);
  }

  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`drop schema public cascade`);
  await db.execute(sql`create schema public`);
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db, close: () => client.end() };
}

export type TestDb = Awaited<ReturnType<typeof openTestDb>>["db"];
