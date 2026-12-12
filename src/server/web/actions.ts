import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { ErreurMetier } from "@/server/core/errors";
import type { UtilisateurCourant } from "@/server/auth/session";

const avecParam = (url: string, k: string, v: string) => `${url}${url.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(v)}`;

/**
 * Exécute une action de formulaire : en cas d'erreur métier, revient sur la page avec le message ;
 * sinon, rafraîchit les données et affiche le message de confirmation.
 */
export async function executer(retour: string, fn: () => Promise<string | void>): Promise<never> {
  let msg: string | void;
  try {
    msg = await fn();
  } catch (e) {
    if (e instanceof ErreurMetier) redirect(avecParam(retour, "erreur", e.message));
    if (e instanceof ZodError) redirect(avecParam(retour, "erreur", "Formulaire incomplet ou invalide : vérifiez les champs."));
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(avecParam(retour, "ok", msg || "Modification enregistrée."));
}

export const acteurDe = (u: UtilisateurCourant) => ({ id: u.id, roles: u.roles, structureId: u.structureId });
export const texte = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
