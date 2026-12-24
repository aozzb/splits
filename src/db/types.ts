import type { PgDatabase } from "drizzle-orm/pg-core";
import type { PostgresJsQueryResultHKT } from "drizzle-orm/postgres-js";
import type * as schema from "./schema";

/** Either the database or an open transaction. Tests pass their own database. */
export type Db = PgDatabase<PostgresJsQueryResultHKT, typeof schema>;
