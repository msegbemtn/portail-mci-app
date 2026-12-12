"use server";
import { exigerRole } from "@/server/auth/session";
import { acteurDe, executer, texte } from "@/server/web/actions";
import { db } from "@/server/db/client";
import { ecrireParametre, PARAMETRES_DEFAUT, type CleParametre } from "@/server/core/settings";
import * as A from "@/server/modules/admin/service";
import type { Role } from "@/server/core/hierarchy";

const admin = async () => acteurDe(await exigerRole("admin"));
const U = "/admin/utilisateurs";

export async function creerUtilisateur(form: FormData) {
  const a = await admin();
  await executer(U, async () => {
    const u = await A.creerUtilisateur(a, { prenoms: texte(form, "prenoms"), nom: texte(form, "nom"), email: texte(form, "email"), fonction: texte(form, "fonction"), structureId: texte(form, "structureId"), supervisorId: texte(form, "supervisorId") || null });
    return `Compte créé : une invitation a été envoyée à ${u.email}.`;
  });
}
export async function modifierUtilisateur(userId: string, retour: string, form: FormData) {
  const a = await admin();
  await executer(retour, async () => {
    await A.modifierUtilisateur(a, userId, { structureId: texte(form, "structureId"), supervisorId: texte(form, "supervisorId") || null, fonction: texte(form, "fonction"), actif: form.get("actif") === "1" });
  });
}
export async function basculerRole(userId: string, role: Role, actif: boolean, retour: string) {
  const a = await admin();
  await executer(retour, async () => { await A.definirRole(a, userId, role, actif); return actif ? `Rôle « ${A.LIBELLES_ROLE[role]} » attribué.` : `Rôle « ${A.LIBELLES_ROLE[role]} » retiré.`; });
}
export async function ajouterObservateur(subjectId: string, retour: string, form: FormData) {
  const a = await admin();
  await executer(retour, async () => { await A.definirObservateur(a, subjectId, texte(form, "viewerId"), true, form.get("cascade") === "1"); return "Observateur ajouté."; });
}
export async function retirerObservateur(subjectId: string, viewerId: string, retour: string) {
  const a = await admin();
  await executer(retour, async () => { await A.definirObservateur(a, subjectId, viewerId, false); return "Observateur retiré."; });
}
export async function renvoyerInvitation(userId: string, retour: string) {
  const a = await admin();
  await executer(retour, async () => { await A.renvoyerInvitation(a, userId); return "Invitation renvoyée."; });
}
export async function modifierStructure(id: number, form: FormData) {
  const a = await admin();
  await executer("/admin/referentiels", async () => { await A.modifierStructure(a, id, { libelle: texte(form, "libelle"), effectif: Number(texte(form, "effectif")) }); });
}
export async function basculerMateriel(code: string, actif: boolean) {
  const a = await admin();
  await executer("/admin/referentiels?onglet=materiels", async () => { await A.basculerMateriel(a, code, actif); });
}
export async function enregistrerParametres(form: FormData) {
  const a = await admin();
  await executer("/admin/parametres", async () => {
    await db.transaction(async (tx) => {
      for (const [k, def] of Object.entries(PARAMETRES_DEFAUT) as [CleParametre, unknown][]) {
        const brut = form.get(k);
        const v = typeof def === "boolean" ? brut === "1" : typeof def === "number" ? Number(brut) : String(brut ?? "");
        if (typeof def === "number" && (!Number.isFinite(v) || (v as number) < 0)) continue;
        await ecrireParametre(tx, k, v as never, a.id);
      }
    });
    return "Paramètres enregistrés.";
  });
}
