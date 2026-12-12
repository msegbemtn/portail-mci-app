import { exigerRole } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { lireParametres } from "@/server/core/settings";
import { EnTete, Flash } from "@/components/ui";
import { enregistrerParametres } from "../actions";

export const metadata = { title: "Paramètres" };

export default async function Parametres({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await exigerRole("admin");
  const p = await lireParametres(db);
  const nb = (k: keyof typeof p, l: string, aide: string, max = 365) => <div className="fld"><label htmlFor={k}>{l}</label><input className="in" id={k} name={k} type="number" min={0} max={max} defaultValue={p[k] as number} /><small>{aide}</small></div>;
  const ca = (k: keyof typeof p, l: string) => <label style={{ display: "flex", gap: 8, marginBottom: 10 }}><input type="hidden" name={k} value="0" /><input type="checkbox" name={k} value="1" defaultChecked={p[k] as boolean} /> {l}</label>;
  return (
    <>
      <EnTete titre="Paramètres" sousTitre="Chaque modification est tracée dans le journal d'audit." />
      <Flash sp={sp} />
      <form action={enregistrerParametres} style={{ maxWidth: 860 }}>
        <div className="card" style={{ marginBottom: 14 }}><h2>Suivi des tâches</h2>
          <div className="grid2">
            {nb("taches.privees.max", "Tâches privées : nombre maximum", "Tâches personnelles ouvertes, invisibles des supérieurs.", 50)}
            {nb("taches.privees.pourcentage", "Tâches privées : part maximale (%)", "Part des tâches ouvertes de la personne.", 100)}
            {nb("taches.retroactivite.jours", "Date d'assignation : recul maximal (jours)", "Pour saisir une tâche reçue avant son enregistrement.")}
            {nb("taches.reouverture.jours", "Réouverture possible pendant (jours)", "Après clôture, par le responsable.")}
            {nb("taches.rappel.jours_avant", "Rappel avant échéance (jours)", "E-mail au responsable.", 30)}
            {nb("taches.relance.tous_les_jours", "Relance des tâches en retard (tous les N jours)", "E-mail au responsable et au supérieur.", 30)}
            <div className="fld"><label htmlFor="sj">Synthèse hebdomadaire : jour</label><select className="in" id="sj" name="taches.synthese.jour" defaultValue={p["taches.synthese.jour"]}>{["lundi", "mardi", "mercredi", "jeudi", "vendredi"].map((j) => <option key={j}>{j}</option>)}</select></div>
            <div className="fld"><label htmlFor="sh">Synthèse hebdomadaire : heure</label><input className="in" id="sh" name="taches.synthese.heure" type="time" defaultValue={p["taches.synthese.heure"]} /></div>
          </div>
          {ca("taches.synthese.superviseurs_generaux", "Envoyer aussi la synthèse ministère aux superviseurs généraux")}
        </div>
        <div className="card" style={{ marginBottom: 14 }}><h2>Besoins en matériel</h2>{ca("besoins.modification_apres_envoi", "Autoriser un agent à modifier sa demande envoyée tant qu'elle n'est pas validée et que la campagne est ouverte")}</div>
        <div className="card" style={{ marginBottom: 14 }}><h2>Sécurité</h2><div className="grid2">{nb("auth.tentatives_max", "Échecs de connexion avant blocage de 15 minutes", "Par compte.", 20)}</div></div>
        <button className="btn">Enregistrer les paramètres</button>
      </form>
    </>
  );
}
