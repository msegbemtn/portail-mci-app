import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "@/server/env";
import * as schema from "./schema";

// Un seul pool par processus, conservé entre les rechargements à chaud de Next en développement.
const g = globalThis as unknown as { __pgPool?: pg.Pool };
export const pool = g.__pgPool ?? new pg.Pool({ connectionString: env.DATABASE_URL, max: env.PG_POOL_MAX });
if (env.NODE_ENV !== "production") g.__pgPool = pool;

export const db = drizzle(pool, { schema, casing: "snake_case" });
export type Db = typeof db;
/** Transaction ou connexion : les services acceptent l'un ou l'autre. */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0] | Db;
