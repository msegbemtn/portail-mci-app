import { CadreAuth } from "../../cadre";
import { Flash } from "@/components/ui";
import { actionReinitialiser } from "../../actions";
import { jetonValide } from "@/server/auth/service";

export const metadata = { title: "Nouveau mot de passe" };

export default async function Reinit({ params, searchParams }: { params: Promise<{ jeton: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { jeton } = await params, sp = await searchParams;
  if (!(await jetonValide(jeton, "reinitialisation"))) return <CadreAuth><h2>Lien expiré</h2><p>Ce lien n'est plus valable. Faites une nouvelle demande depuis la page de connexion.</p></CadreAuth>;
  return (
    <CadreAuth>
      <h2>Nouveau mot de passe</h2>
      <Flash sp={sp} />
      <form action={actionReinitialiser.bind(null, jeton)}>
        <div className="fld"><label htmlFor="mdp">Nouveau mot de passe</label><input className="in" id="mdp" name="motDePasse" type="password" autoComplete="new-password" minLength={10} required /><small>10 caractères minimum, avec au moins une lettre et un chiffre.</small></div>
        <div className="fld"><label htmlFor="conf">Confirmation</label><input className="in" id="conf" name="confirmation" type="password" autoComplete="new-password" required /></div>
        <button className="btn" style={{ width: "100%" }}>Enregistrer</button>
      </form>
    </CadreAuth>
  );
}
