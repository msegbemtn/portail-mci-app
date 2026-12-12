/**
 * Initialisation d'une base de PRODUCTION (vide) : référentiels et premier administrateur.
 * Idempotent : peut être relancé sans dupliquer les données.
 *
 *   npm run db:init -- --email prenom.nom@mci.bj --prenoms "Prénom" --nom "NOM" --structure DIP
 *
 * Affiche le lien d'invitation (valable 72 h) : l'administrateur y choisit son mot de passe.
 * L'e-mail est aussi placé dans la boîte d'envoi si le worker et le SMTP sont configurés.
 */
import { parseArgs } from "node:util";
import { eq, sql } from "drizzle-orm";
import { db, pool } from "./client";
import * as s from "./schema";
import { MATERIELS, STRUCTURES } from "./seed/donnees";
import { inviter } from "@/server/auth/service";
import { env } from "@/server/env";

const { values: a } = parseArgs({ options: { email: { type: "string" }, prenoms: { type: "string" }, nom: { type: "string" }, structure: { type: "string", default: "DIP" }, fonction: { type: "string", default: "Administrateur du portail" } } });

async function main() {
  await db.transaction(async (tx) => {
    await tx.insert(s.portalModules).values([
      { code: "besoins", libelle: "Besoins en matériel", ordre: 1 }, { code: "taches", libelle: "Suivi des tâches et des projets", ordre: 2 },
      { code: "conges", libelle: "Congés et absences", actif: false, ordre: 3 }, { code: "courrier", libelle: "Courrier administratif", actif: false, ordre: 4 },
    ]).onConflictDoNothing();
    await tx.insert(s.structures).values(STRUCTURES.map(([sigle, libelle, groupe, effectif]) => ({ sigle, libelle, groupe, effectif }))).onConflictDoNothing();
    await tx.insert(s.materiels).values(MATERIELS.map(([code, libelle, categorie]) => ({ code, libelle, categorie, ordre: Number(code.slice(1)), justificationObligatoire: categorie === "roulant" }))).onConflictDoNothing();
    // Un espace « Management » par structure, pour les tâches hors projet, et l'espace des instructions.
    await tx.execute(sql`insert into espaces (type, nom, structure_id) select 'management', 'Management – ' || st.sigle, st.id from structures st where not exists (select 1 from espaces e where e.type = 'management' and e.structure_id = st.id)`);
    await tx.execute(sql`insert into espaces (type, nom, structure_id) select 'instruction', 'Instructions de la Ministre', st.id from structures st where st.sigle = 'CABINET' and not exists (select 1 from espaces where type = 'instruction')`);
  });
  console.log("Référentiels en place : structures, matériels, modules, espaces.");

  if (!a.email) { console.log("Aucun administrateur demandé (--email). Terminé."); return; }
  if (!a.prenoms || !a.nom) throw new Error("Indiquer --prenoms et --nom.");
  const jeton = await db.transaction(async (tx) => {
    const [st] = await tx.select().from(s.structures).where(eq(s.structures.sigle, a.structure!));
    if (!st) throw new Error(`Structure inconnue : ${a.structure}`);
    const email = a.email!.trim().toLowerCase();
    let [u] = await tx.select().from(s.users).where(sql`lower(${s.users.email}) = ${email}`);
    if (!u) [u] = await tx.insert(s.users).values({ email, prenoms: a.prenoms!, nom: a.nom!.toUpperCase(), fonction: a.fonction!, structureId: st.id }).returning();
    await tx.insert(s.userRoles).values({ userId: u.id, role: "admin" }).onConflictDoNothing();
    await tx.insert(s.auditLogs).values({ actorId: null, module: "admin", action: "initialisation", entityType: "user", entityId: u.id, summary: `Premier administrateur : ${email}` });
    return inviter(tx, u.id, u.id);
  });
  console.log(`\nAdministrateur prêt. Lien d'invitation (72 h) :\n  ${env.APP_URL.replace(/\/$/, "")}/invitation/${jeton}\n`);
}

main().then(() => pool.end()).catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
