"use server";
import { redirect } from "next/navigation";
import { accepterInvitation, connecter, deconnecter, demanderReinitialisation, reinitialiser } from "@/server/auth/service";
import { effacerCookieSession, infosRequete, lireJeton, poserCookieSession } from "@/server/auth/session";
import { ErreurMetier } from "@/server/core/errors";

const sur = (s: string) => (s.startsWith("/") && !s.startsWith("//") ? s : "/");

export async function actionConnexion(form: FormData) {
  const { ip, userAgent } = await infosRequete();
  const suite = sur(String(form.get("suite") ?? "/"));
  const r = await connecter(String(form.get("email") ?? ""), String(form.get("motDePasse") ?? ""), ip, userAgent);
  if (!r.ok) redirect(`/connexion?erreur=${encodeURIComponent(r.message)}&suite=${encodeURIComponent(suite)}`);
  await poserCookieSession(r.jeton, r.expire);
  redirect(suite);
}

export async function actionDeconnexion() {
  const j = await lireJeton();
  if (j) await deconnecter(j);
  await effacerCookieSession();
  redirect("/connexion");
}

export async function actionInvitation(jeton: string, form: FormData) {
  const mdp = String(form.get("motDePasse") ?? ""), conf = String(form.get("confirmation") ?? "");
  if (mdp !== conf) redirect(`/invitation/${jeton}?erreur=${encodeURIComponent("Les deux mots de passe ne correspondent pas.")}`);
  try {
    await accepterInvitation(jeton, mdp, { service: String(form.get("service") ?? ""), fonction: String(form.get("fonction") ?? ""), telephone: String(form.get("telephone") ?? "") });
  } catch (e) {
    if (e instanceof ErreurMetier) redirect(`/invitation/${jeton}?erreur=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect("/connexion?ok=" + encodeURIComponent("Votre compte est prêt. Connectez-vous avec votre nouveau mot de passe."));
}

export async function actionMotDePasseOublie(form: FormData) {
  await demanderReinitialisation(String(form.get("email") ?? ""));
  redirect("/mot-de-passe-oublie?ok=" + encodeURIComponent("Si cette adresse correspond à un compte, un lien de réinitialisation vient de vous être envoyé."));
}

export async function actionReinitialiser(jeton: string, form: FormData) {
  const mdp = String(form.get("motDePasse") ?? ""), conf = String(form.get("confirmation") ?? "");
  if (mdp !== conf) redirect(`/reinitialiser/${jeton}?erreur=${encodeURIComponent("Les deux mots de passe ne correspondent pas.")}`);
  try { await reinitialiser(jeton, mdp); } catch (e) {
    if (e instanceof ErreurMetier) redirect(`/reinitialiser/${jeton}?erreur=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect("/connexion?ok=" + encodeURIComponent("Mot de passe modifié. Connectez-vous."));
}
