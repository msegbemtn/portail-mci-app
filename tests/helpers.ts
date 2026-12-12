import { eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users, userRoles } from "@/server/db/schema";
import type { Role } from "@/server/core/hierarchy";

/** Acteur (identifiant, rôles, structure) à partir de l'e-mail d'un compte de démonstration. */
export async function acteur(email: string) {
  const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`);
  if (!u) throw new Error(`Compte inconnu : ${email}`);
  const roles = (await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, u.id))).map((r) => r.role as Role);
  return { id: u.id, roles, structureId: u.structureId, supervisorId: u.supervisorId };
}
export const AGENT = "rachelle.adjovi@mci-demo.bj", CHEF = "romuald.agbo@mci-demo.bj", DIRECTEUR = "gildas.kpossou@mci-demo.bj",
  CHARGE = "fabrice.hounsou@mci-demo.bj", ADMIN = "prisca.tokpo@mci-demo.bj", DC = "euloge.hounsou@mci-demo.bj";
