import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";

/** Sonde de supervision : l'application répond et la base de données est joignable. */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ statut: "ok", heure: new Date().toISOString() });
  } catch {
    return Response.json({ statut: "base indisponible" }, { status: 503 });
  }
}
export const dynamic = "force-dynamic";
