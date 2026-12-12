"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { exigerRole, exigerUtilisateur } from "@/server/auth/session";
import { acteurDe, executer, texte } from "@/server/web/actions";
import { changerStatutCampagne, creerCampagne, decider, enregistrerDemande } from "@/server/modules/besoins/service";
import { ErreurMetier } from "@/server/core/errors";

/** Enregistrement depuis l'assistant de saisie (composant client) : renvoie l'erreur à afficher, ou redirige. */
export async function enregistrerSaisie(campagneId: number, json: string, envoyer: boolean): Promise<{ erreur: string } | never> {
  const u = await exigerUtilisateur();
  let ref: string | null = null;
  try {
    ref = (await enregistrerDemande(acteurDe(u), campagneId, JSON.parse(json), envoyer)).reference;
  } catch (e) {
    if (e instanceof ErreurMetier) return { erreur: e.message };
    if (e instanceof ZodError) return { erreur: "Saisie incomplète : vérifiez les quantités, natures et priorités." };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/besoins?ok=${encodeURIComponent(envoyer ? `Demande envoyée (${ref}). Votre supérieur a été prévenu.` : "Brouillon enregistré.")}`);
}

export async function deciderDemande(id: string, form: FormData) {
  const u = await exigerUtilisateur();
  const decision = texte(form, "decision") === "valider" ? "valider" : "renvoyer";
  await executer(`/besoins/demandes/${id}`, async () => { await decider(acteurDe(u), id, decision, texte(form, "motif")); return decision === "valider" ? "Demande validée." : "Demande renvoyée à l'agent."; });
}

export async function nouvelleCampagne(form: FormData) {
  const u = await exigerRole("charge_compte", "admin");
  await executer("/besoins/campagnes", async () => { await creerCampagne(acteurDe(u), Object.fromEntries(form)); return "Campagne créée."; });
}

export async function statutCampagne(id: number, statut: "ouverte" | "cloturee") {
  const u = await exigerRole("charge_compte", "admin");
  await executer("/besoins/campagnes", async () => { await changerStatutCampagne(acteurDe(u), id, statut); return statut === "ouverte" ? "Campagne ouverte." : "Campagne clôturée."; });
}
