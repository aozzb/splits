import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

function createClient() {
  return postgres(env.DATABASE_URL, {
    max: 5,
    connect_timeout: 5,
    idle_timeout: 20,
    // Neon's pooler can hand each transaction a different server connection, where a
    // previously prepared statement may not exist.
    prepare: false,
  });
}

// Hot reload re-runs this module; reusing the client stops dev from leaking connections.
const globalForDb = globalThis as typeof globalThis & {
  splitsSql?: ReturnType<typeof createClient>;
};
const client = globalForDb.splitsSql ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.splitsSql = client;

export const db = drizzle(client, { schema });
