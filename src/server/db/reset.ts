import { pool } from "./client";
import { env } from "@/server/env";

if (env.NODE_ENV === "production") throw new Error("Réinitialisation interdite en production.");
await pool.query("DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; DROP SCHEMA IF EXISTS pgboss CASCADE; CREATE SCHEMA public;");
console.log("Base vidée.");
await pool.end();
