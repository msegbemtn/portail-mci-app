import Link from "next/link";
import { redirect } from "next/navigation";
import { CadreAuth } from "../cadre";
import { Flash } from "@/components/ui";
import { actionConnexion } from "../actions";
import { utilisateurCourant } from "@/server/auth/session";

export const metadata = { title: "Connexion" };

export default async function Connexion({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  if (await utilisateurCourant()) redirect("/");
  return (
    <CadreAuth>
      <h2>Connexion</h2>
      <p>Utilisez votre adresse e-mail professionnelle et votre mot de passe.</p>
      <Flash sp={sp} />
      <form action={actionConnexion}>
        <input type="hidden" name="suite" value={sp.suite ?? "/"} />
        <div className="fld"><label htmlFor="email">Adresse e-mail</label><input className="in" id="email" name="email" type="email" autoComplete="username" required /></div>
        <div className="fld"><label htmlFor="mdp">Mot de passe</label><input className="in" id="mdp" name="motDePasse" type="password" autoComplete="current-password" required /></div>
        <button className="btn" style={{ width: "100%" }}>Se connecter</button>
      </form>
      <p style={{ textAlign: "center", marginTop: 14 }}><Link href="/mot-de-passe-oublie">Mot de passe oublié ?</Link></p>
    </CadreAuth>
  );
}
