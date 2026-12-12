import { CadreAuth } from "../../cadre";
import { Flash } from "@/components/ui";
import { actionInvitation } from "../../actions";
import { jetonValide } from "@/server/auth/service";

export const metadata = { title: "Activer mon compte" };

export default async function Invitation({ params, searchParams }: { params: Promise<{ jeton: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { jeton } = await params, sp = await searchParams;
  const u = await jetonValide(jeton, "invitation");
  if (!u) return <CadreAuth><h2>Lien expiré</h2><p>Ce lien d'invitation n'est plus valable. Demandez à l'administrateur de vous en renvoyer un.</p></CadreAuth>;
  return (
    <CadreAuth>
      <h2>Bienvenue, {u.prenoms}</h2>
      <p>Choisissez votre mot de passe et vérifiez votre profil. Ces informations seront reprises dans vos demandes.</p>
      <Flash sp={sp} />
      <form action={actionInvitation.bind(null, jeton)}>
        <div className="fld"><label>Adresse e-mail</label><div>{u.email}</div></div>
        <div className="grid2">
          <div className="fld"><label htmlFor="service">Service</label><input className="in" id="service" name="service" defaultValue={u.service} required /></div>
          <div className="fld"><label htmlFor="fonction">Fonction</label><input className="in" id="fonction" name="fonction" defaultValue={u.fonction} required /></div>
        </div>
        <div className="fld"><label htmlFor="tel">Téléphone</label><input className="in" id="tel" name="telephone" type="tel" defaultValue={u.telephone} required /></div>
        <div className="fld"><label htmlFor="mdp">Mot de passe</label><input className="in" id="mdp" name="motDePasse" type="password" autoComplete="new-password" minLength={10} required /><small>10 caractères minimum, avec au moins une lettre et un chiffre.</small></div>
        <div className="fld"><label htmlFor="conf">Confirmation</label><input className="in" id="conf" name="confirmation" type="password" autoComplete="new-password" required /></div>
        <button className="btn" style={{ width: "100%" }}>Activer mon compte</button>
      </form>
    </CadreAuth>
  );
}
