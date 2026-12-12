import Link from "next/link";
import { CadreAuth } from "../cadre";
import { Flash } from "@/components/ui";
import { actionMotDePasseOublie } from "../actions";

export const metadata = { title: "Mot de passe oublié" };

export default async function Oubli({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <CadreAuth>
      <h2>Mot de passe oublié</h2>
      <p>Saisissez votre adresse : vous recevrez un lien valable deux heures.</p>
      <Flash sp={sp} />
      <form action={actionMotDePasseOublie}>
        <div className="fld"><label htmlFor="email">Adresse e-mail</label><input className="in" id="email" name="email" type="email" required /></div>
        <button className="btn" style={{ width: "100%" }}>Envoyer le lien</button>
      </form>
      <p style={{ textAlign: "center", marginTop: 14 }}><Link href="/connexion">Retour à la connexion</Link></p>
    </CadreAuth>
  );
}
