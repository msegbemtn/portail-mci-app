"use server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { exigerUtilisateur } from "@/server/auth/session";
import { acteurDe, executer, texte } from "@/server/web/actions";
import { env } from "@/server/env";
import { ErreurMetier } from "@/server/core/errors";
import * as T from "@/server/modules/taches/service";
import type { Statut } from "@/server/modules/taches/regles";

const fiche = (id: string) => `/taches/${id}`;

export async function nouvelleTache(form: FormData) {
  const u = await exigerUtilisateur();
  const instruction = texte(form, "instruction") === "1";
  let id = "";
  await executer(instruction ? "/taches/instructions" : "/taches", async () => {
    const freq = texte(form, "recurrence");
    const t = await T.creerTache(acteurDe(u), {
      titre: texte(form, "titre"), description: texte(form, "description"), espaceId: texte(form, "espaceId") || null, responsableId: texte(form, "responsableId") || u.id,
      contributeurs: form.getAll("contributeurs").map(String).filter(Boolean), priorite: (texte(form, "priorite") || "normale") as "normale",
      assigneeLe: texte(form, "assigneeLe"), echeance: texte(form, "echeance"), privee: texte(form, "privee") === "1", instruction, reference: texte(form, "reference"),
      recurrence: freq ? { frequence: freq as "hebdomadaire", jusquau: texte(form, "jusquau") || null } : null,
    });
    id = t.id;
    return instruction ? "Instruction émise : le responsable a été prévenu." : t.responsableId !== u.id ? "Tâche créée : le responsable a été prévenu par e-mail." : "Tâche créée.";
  });
  void id;
}

export async function nouveauProjet(form: FormData) {
  const u = await exigerUtilisateur();
  await executer("/taches/projets", async () => {
    await T.creerProjet(acteurDe(u), { nom: texte(form, "nom"), description: texte(form, "description"), structureId: Number(texte(form, "structureId")) || u.structureId, chefId: texte(form, "chefId") || u.id, fin: texte(form, "fin"), modele: texte(form, "modele") || "vide" });
    return "Projet créé.";
  });
}

export async function statut(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.changerStatut(acteurDe(u), id, texte(form, "statut") as Statut); return "Statut mis à jour."; });
}
export async function avancement(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.changerAvancement(acteurDe(u), id, Number(texte(form, "avancement"))); });
}
export async function demanderReport(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.demanderReport(acteurDe(u), id, { nouvelleDate: texte(form, "date"), motif: texte(form, "motif"), commentaire: texte(form, "commentaire") }); return "Demande de report envoyée à votre supérieur."; });
}
export async function deciderReport(reportId: string, retour: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(retour, async () => { const ok = texte(form, "decision") === "approuver"; await T.deciderReport(acteurDe(u), reportId, ok, texte(form, "motif")); return ok ? "Report approuvé." : "Report refusé."; });
}
export async function reporter(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.reporterParSuperieur(acteurDe(u), id, { nouvelleDate: texte(form, "date"), motif: texte(form, "motif"), commentaire: texte(form, "commentaire") }); return "Échéance modifiée."; });
}
export async function corrigerInitiale(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.corrigerEcheanceInitiale(acteurDe(u), id, texte(form, "date"), texte(form, "justification")); return "Échéance initiale corrigée."; });
}
export async function replanifier(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.replanifierPrivee(acteurDe(u), id, texte(form, "date")); });
}
export async function visibilite(id: string, privee: boolean) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.basculerPrivee(acteurDe(u), id, privee); return privee ? "Tâche privée : elle n'apparaît plus chez vos supérieurs." : "Tâche visible par vos supérieurs."; });
}
export async function sousTache(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.ajouterSousTache(acteurDe(u), id, texte(form, "libelle")); });
}
export async function cocher(id: string, sousTacheId: string, faite: boolean) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.cocherSousTache(acteurDe(u), sousTacheId, faite); });
}
export async function supprimerSousTache(id: string, sousTacheId: string) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.supprimerSousTache(acteurDe(u), sousTacheId); });
}
export async function dependance(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.ajouterDependance(acteurDe(u), id, texte(form, "dependDeId")); return "Dépendance ajoutée."; });
}
export async function retirerDependance(id: string, dependDeId: string) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.retirerDependance(acteurDe(u), id, dependDeId); });
}
export async function commentaire(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => { await T.commenter(acteurDe(u), id, texte(form, "texte")); return "Commentaire ajouté."; });
}
const MIME_AUTORISES = /^(application\/(pdf|msword|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-excel|vnd\.ms-powerpoint|zip)|image\/(png|jpeg|webp)|text\/(plain|csv))$/;
export async function joindre(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  await executer(fiche(id), async () => {
    const f = form.get("fichier");
    if (!(f instanceof File) || !f.size) throw new ErreurMetier("Choisissez un fichier.");
    if (f.size > env.UPLOAD_MAX_MB * 1024 * 1024) throw new ErreurMetier(`Fichier trop volumineux (${env.UPLOAD_MAX_MB} Mo maximum).`);
    if (!MIME_AUTORISES.test(f.type)) throw new ErreurMetier("Type de fichier non autorisé (PDF, documents Office, images, texte).");
    const dossier = path.resolve(env.UPLOAD_DIR, id);
    await mkdir(dossier, { recursive: true });
    const chemin = path.join(dossier, randomUUID());
    await writeFile(chemin, Buffer.from(await f.arrayBuffer()));
    await T.enregistrerFichier(acteurDe(u), id, { nom: f.name.slice(0, 200), taille: f.size, mime: f.type, chemin });
    return "Pièce jointe ajoutée.";
  });
}
