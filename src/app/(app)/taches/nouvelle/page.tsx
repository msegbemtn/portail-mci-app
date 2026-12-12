import { sql, eq, inArray, and } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { exigerUtilisateur, aRole } from "@/server/auth/session";
import { acteurDe } from "@/server/web/actions";
import { espacesUtilisables } from "@/server/modules/taches/service";
import { proprietairesVisibles } from "@/server/core/hierarchy";
import { lireParametres } from "@/server/core/settings";
import { ajouterJours, aujourdhui } from "@/lib/dates";
import { EnTete, Flash } from "@/components/ui";
import { LIBELLES_PRIORITE } from "@/server/modules/taches/regles";
import { nouvelleTache } from "../actions";

export const metadata = { title: "Nouvelle tâche" };

export default async function Nouvelle({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const instruction = sp.instruction === "1" && aRole(u, "superviseur_general");
  const ids = await proprietairesVisibles(db, u.id);
  const personnes = await db.select({ id: users.id, nom: sql<string>`${users.prenoms} || ' ' || ${users.nom}`, fonction: users.fonction }).from(users).where(and(inArray(users.id, ids), eq(users.actif, true))).orderBy(users.nom);
  const espaces = instruction ? [] : await espacesUtilisables(acteurDe(u));
  const p = await lireParametres(db);
  const T = aujourdhui();
  const directeurs = instruction ? personnes.filter((x) => /^Directeur|^Secrétaire/.test(x.fonction)) : personnes;
  return (
    <>
      <EnTete titre={instruction ? "Nouvelle instruction" : "Nouvelle tâche"} retour={instruction ? "/taches/instructions" : "/taches"} />
      <Flash sp={sp} />
      <form action={nouvelleTache} className="card" style={{ maxWidth: 820 }}>
        <input type="hidden" name="instruction" value={instruction ? "1" : "0"} />
        <div className="fld"><label htmlFor="titre">Intitulé</label><input className="in" id="titre" name="titre" required minLength={3} /></div>
        <div className="grid2">
          {instruction ? <div className="fld"><label htmlFor="ref">Référence</label><input className="in" id="ref" name="reference" defaultValue={`Réunion de cabinet du ${T.split("-").reverse().join("/")}`} /></div>
            : <div className="fld"><label htmlFor="esp">Projet ou espace</label><select className="in" id="esp" name="espaceId" defaultValue={sp.espace ?? ""}><option value="">Management de ma direction (tâches courantes)</option>{espaces.filter((e) => e.type === "projet").map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}</select></div>}
          <div className="fld"><label htmlFor="resp">Responsable</label><select className="in" id="resp" name="responsableId" defaultValue={instruction ? "" : u.id}>{directeurs.map((x) => <option key={x.id} value={x.id}>{x.id === u.id ? "Moi-même" : `${x.nom} · ${x.fonction}`}</option>)}</select></div>
          <div className="fld"><label htmlFor="ass">Date d'assignation</label><input className="in" id="ass" name="assigneeLe" type="date" defaultValue={T} max={T} min={ajouterJours(T, -p["taches.retroactivite.jours"])} required /><small>Peut remonter jusqu'à {p["taches.retroactivite.jours"]} jours.</small></div>
          <div className="fld"><label htmlFor="ech">Échéance</label><input className="in" id="ech" name="echeance" type="date" required /><small>Elle devient l'échéance initiale : seul un supérieur pourra la reporter.</small></div>
          {!instruction && <div className="fld"><label htmlFor="prio">Priorité</label><select className="in" id="prio" name="priorite" defaultValue="normale">{Object.entries(LIBELLES_PRIORITE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>}
          {!instruction && <div className="fld"><label htmlFor="rec">Récurrence</label><select className="in" id="rec" name="recurrence" defaultValue=""><option value="">Aucune</option><option value="hebdomadaire">Chaque semaine</option><option value="mensuelle">Chaque mois</option></select></div>}
        </div>
        {!instruction && <details className="box" style={{ marginBottom: 12 }}><summary>Options : contributeurs, fin de récurrence, tâche privée</summary>
          <div className="grid2" style={{ marginTop: 10 }}>
            <div className="fld"><label htmlFor="contrib">Contributeurs</label><select className="in" id="contrib" name="contributeurs" multiple size={5}>{personnes.filter((x) => x.id !== u.id).map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}</select></div>
            <div className="fld"><label htmlFor="jq">Fin de la récurrence</label><input className="in" id="jq" name="jusquau" type="date" /></div>
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" name="privee" value="1" /> Tâche privée : suivi personnel, invisible de mes supérieurs (dans la limite de {p["taches.privees.max"]} tâches)</label>
        </details>}
        <div className="fld"><label htmlFor="desc">Description</label><textarea className="in" id="desc" name="description" /></div>
        <button className="btn">{instruction ? "Émettre l'instruction" : "Créer la tâche"}</button>
      </form>
    </>
  );
}
