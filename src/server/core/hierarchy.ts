import { and, eq, inArray, sql } from "drizzle-orm";
import { userRoles, users } from "@/server/db/schema";
import type { Tx } from "@/server/db/client";

export type Role = "admin" | "charge_compte" | "superviseur_general";

export async function rolesDe(tx: Tx, userId: string): Promise<Role[]> {
  const r = await tx.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, userId));
  return r.map((x) => x.role);
}

/** Identifiants des personnes dont `viewer` voit les tâches (fonction SQL visible_owner_ids). */
export async function proprietairesVisibles(tx: Tx, viewer: string): Promise<string[]> {
  const r = await tx.execute<{ user_id: string }>(sql`select user_id from visible_owner_ids(${viewer})`);
  return r.rows.map((x) => x.user_id);
}

/** Descendance hiérarchique (tous niveaux) avec le niveau de chacun. */
export async function descendance(tx: Tx, root: string): Promise<{ userId: string; niveau: number }[]> {
  const r = await tx.execute<{ user_id: string; niveau: number }>(sql`select user_id, niveau from descendants(${root})`);
  return r.rows.map((x) => ({ userId: x.user_id, niveau: Number(x.niveau) }));
}

/** Vrai si `superieur` est un ancêtre hiérarchique de `agent` (à n'importe quel niveau). */
export async function estSuperieurDe(tx: Tx, superieur: string, agent: string): Promise<boolean> {
  if (superieur === agent) return false;
  const r = await tx.execute<{ ok: boolean }>(sql`select exists(select 1 from descendants(${superieur}) d where d.user_id = ${agent}) as ok`);
  return Boolean(r.rows[0]?.ok);
}

export async function utilisateursParIds(tx: Tx, ids: string[]) {
  if (!ids.length) return [];
  return tx.select().from(users).where(and(inArray(users.id, ids)));
}
