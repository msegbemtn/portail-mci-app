/** Administration : utilisateurs, organigramme, rôles, référentiels, journal. Réservé au rôle « admin ». */
import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/server/db/client";
import { auditLogs, materiels, structures, supervisionObservers, userRoles, users } from "@/server/db/schema";
import { audit } from "@/server/core/audit";
import { inviter } from "@/server/auth/service";
import { ErreurMetier, interdit, messageBase } from "@/server/core/errors";
import type { Role } from "@/server/core/hierarchy";

type Acteur = { id: string; roles: Role[] };
const exigerAdmin = (a: Acteur) => { if (!a.roles.includes("admin")) throw interdit("Action réservée à l'administrateur."); };
export const LIBELLES_ROLE: Record<Role, string> = { admin: "Administrateur", charge_compte: "Chargé de compte", superviseur_general: "Superviseur général" };
const nomComplet = sql<string>`${users.prenoms} || ' ' || ${users.nom}`;

export async function listerUtilisateurs(q = "") {
  const rows = await db.select({ u: users, sigle: structures.sigle, sup: sql<string | null>`(select prenoms || ' ' || nom from users s where s.id = "users"."supervisor_id")`,
    roles: sql<Role[]>`coalesce((select array_agg(role::text) from user_roles r where r.user_id = "users"."id"), '{}')`,
    observateurs: sql<{ id: string; nom: string; cascade: boolean }[]>`coalesce((select json_agg(json_build_object('id', o.viewer_id, 'nom', v.prenoms || ' ' || v.nom, 'cascade', o.cascade)) from supervision_observers o join users v on v.id = o.viewer_id where o.subject_id = "users"."id"), '[]')` })
    .from(users).innerJoin(structures, eq(structures.id, users.structureId))
    .where(q ? or(ilike(users.nom, `%${q}%`), ilike(users.prenoms, `%${q}%`), ilike(users.email, `%${q}%`)) : undefined)
    .orderBy(asc(structures.groupe), asc(structures.id), asc(users.nom));
  return rows;
}
export const listerStructures = () => db.select().from(structures).orderBy(asc(structures.groupe), asc(structures.id));
export const choixUtilisateurs = () => db.select({ id: users.id, nom: nomComplet, sigle: structures.sigle }).from(users).innerJoin(structures, eq(structures.id, users.structureId)).where(eq(users.actif, true)).orderBy(asc(users.nom));

const nouvelUtilisateur = z.object({
  prenoms: z.string().trim().min(1).max(100), nom: z.string().trim().min(1).max(100), email: z.string().trim().toLowerCase().email(),
  fonction: z.string().trim().max(150).default(""), structureId: z.coerce.number().int(), supervisorId: z.string().uuid().nullable().optional(),
});
export async function creerUtilisateur(a: Acteur, input: unknown) {
  exigerAdmin(a);
  const d = nouvelUtilisateur.parse(input);
  return db.transaction(async (tx) => {
    const exist = await tx.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${d.email}`);
    if (exist.length) throw new ErreurMetier("Un utilisateur avec cette adresse existe déjà.", "conflit");
    const [u] = await tx.insert(users).values({ ...d, nom: d.nom.toUpperCase(), supervisorId: d.supervisorId ?? null }).returning();
    await audit(tx, { actorId: a.id, module: "admin", action: "utilisateur.cree", entityType: "user", entityId: u.id, summary: `${u.prenoms} ${u.nom} <${u.email}>` });
    await inviter(tx, u.id, a.id);
    return u;
  });
}

export async function renvoyerInvitation(a: Acteur, userId: string) {
  exigerAdmin(a);
  await db.transaction((tx) => inviter(tx, userId, a.id));
}

const modif = z.object({ structureId: z.coerce.number().int().optional(), supervisorId: z.string().uuid().nullable().optional(), actif: z.boolean().optional(), fonction: z.string().trim().max(150).optional() });
export async function modifierUtilisateur(a: Acteur, userId: string, input: unknown) {
  exigerAdmin(a);
  const d = modif.parse(input);
  if (userId === a.id && d.actif === false) throw new ErreurMetier("Vous ne pouvez pas désactiver votre propre compte.");
  await db.transaction(async (tx) => {
    const [avant] = await tx.select().from(users).where(eq(users.id, userId));
    try { await tx.update(users).set(d).where(eq(users.id, userId)); }
    catch (e) { if (messageBase(e).includes("Boucle")) throw new ErreurMetier("Impossible : ce supérieur fait partie de la descendance de la personne."); throw e; }
    const changes = Object.entries(d).map(([k, v]) => `${k} : ${String((avant as Record<string, unknown>)[k])} → ${String(v)}`).join(" ; ");
    await audit(tx, { actorId: a.id, module: "admin", action: "utilisateur.modifie", entityType: "user", entityId: userId, summary: `${avant.prenoms} ${avant.nom} · ${changes}` });
  });
}

export async function definirRole(a: Acteur, userId: string, role: Role, actif: boolean) {
  exigerAdmin(a);
  await db.transaction(async (tx) => {
    if (!actif && role === "admin") {
      if (userId === a.id) throw new ErreurMetier("Vous ne pouvez pas retirer vos propres droits d'administrateur.");
      const [{ n }] = (await tx.execute<{ n: number }>(sql`select count(*)::int as n from user_roles r join users u on u.id = r.user_id where r.role = 'admin' and u.actif`)).rows;
      if (n <= 1) throw new ErreurMetier("Il doit rester au moins un administrateur.");
    }
    if (actif) await tx.insert(userRoles).values({ userId, role, grantedBy: a.id }).onConflictDoNothing();
    else await tx.delete(userRoles).where(and(eq(userRoles.userId, userId), eq(userRoles.role, role)));
    await audit(tx, { actorId: a.id, module: "admin", action: actif ? "role.attribue" : "role.retire", entityType: "user", entityId: userId, summary: LIBELLES_ROLE[role] });
  });
}

export async function definirObservateur(a: Acteur, subjectId: string, viewerId: string, ajouter: boolean, cascade = false) {
  exigerAdmin(a);
  if (subjectId === viewerId) throw new ErreurMetier("Une personne ne peut pas s'observer elle-même.");
  await db.transaction(async (tx) => {
    if (ajouter) await tx.insert(supervisionObservers).values({ viewerId, subjectId, cascade }).onConflictDoUpdate({ target: [supervisionObservers.viewerId, supervisionObservers.subjectId], set: { cascade } });
    else await tx.delete(supervisionObservers).where(and(eq(supervisionObservers.viewerId, viewerId), eq(supervisionObservers.subjectId, subjectId)));
    await audit(tx, { actorId: a.id, module: "admin", action: ajouter ? "observateur.ajoute" : "observateur.retire", entityType: "user", entityId: subjectId, details: { viewerId, cascade } });
  });
}

export async function modifierStructure(a: Acteur, id: number, input: { libelle?: string; effectif?: number }) {
  exigerAdmin(a);
  const d = z.object({ libelle: z.string().trim().min(2).max(200).optional(), effectif: z.coerce.number().int().min(0).max(100000).optional() }).parse(input);
  await db.transaction(async (tx) => {
    const [avant] = await tx.select().from(structures).where(eq(structures.id, id));
    await tx.update(structures).set(d).where(eq(structures.id, id));
    await audit(tx, { actorId: a.id, module: "admin", action: "structure.modifiee", entityType: "structure", entityId: String(id), summary: `${avant.sigle} · ${Object.entries(d).map(([k, v]) => `${k} : ${(avant as Record<string, unknown>)[k]} → ${v}`).join(" ; ")}` });
  });
}

export async function basculerMateriel(a: Acteur, code: string, actif: boolean) {
  exigerAdmin(a);
  await db.transaction(async (tx) => {
    await tx.update(materiels).set({ actif }).where(eq(materiels.code, code));
    await audit(tx, { actorId: a.id, module: "admin", action: actif ? "materiel.active" : "materiel.desactive", entityType: "materiel", entityId: code });
  });
}

export async function journal(f: { q?: string; module?: string; limite?: number } = {}) {
  const conds = [];
  if (f.module) conds.push(eq(auditLogs.module, f.module));
  if (f.q) conds.push(sql`(${auditLogs.action} || ' ' || ${auditLogs.summary} || ' ' || coalesce((select prenoms || ' ' || nom from users u where u.id = "audit_logs"."actor_id"), '')) ilike ${"%" + f.q + "%"}`);
  return db.select({ l: auditLogs, acteur: sql<string | null>`(select prenoms || ' ' || nom from users u where u.id = "audit_logs"."actor_id")` })
    .from(auditLogs).where(conds.length ? and(...conds) : undefined).orderBy(desc(auditLogs.at)).limit(f.limite ?? 300);
}
