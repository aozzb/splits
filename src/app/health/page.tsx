import { sql } from "drizzle-orm";
import type { Metadata } from "next";
import { connection } from "next/server";
import { TopBar } from "@/components/top-bar";
import { db } from "@/db/client";

export const metadata: Metadata = { title: "Health · Splits" };

type DatabaseStatus = { connected: true; latencyMs: number } | { connected: false };

async function checkDatabase(): Promise<DatabaseStatus> {
  const start = performance.now();
  try {
    await db.execute(sql`select 1`);
    return { connected: true, latencyMs: Math.round(performance.now() - start) };
  } catch (error) {
    // This page is public, so the details go to the server log only.
    console.error("Health check: database query failed", error);
    return { connected: false };
  }
}

export default async function HealthPage() {
  // Without this, Next would run the check once at build time and serve that answer forever.
  await connection();
  const status = await checkDatabase();

  return (
    <>
      <TopBar />
      <main>
        <h1 className="border-b border-line px-5 py-7 font-serif text-title">Health</h1>
        <dl>
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <dt className="text-row font-medium">Database</dt>
            <dd>{status.connected ? "Connected" : "Not connected"}</dd>
          </div>
          {status.connected && (
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <dt className="text-row font-medium">Response time</dt>
              <dd className="font-mono tabular-nums">{status.latencyMs} ms</dd>
            </div>
          )}
        </dl>
        {!status.connected && (
          <p className="px-5 py-4 text-small text-ink-muted">
            The app could not reach its database. Check that Postgres is running and that
            DATABASE_URL is correct, then reload.
          </p>
        )}
      </main>
    </>
  );
}
