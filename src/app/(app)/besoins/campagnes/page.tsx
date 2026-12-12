import { exigerRole } from "@/server/auth/session";
import { PERIODES, listerCampagnes, remplissage } from "@/server/modules/besoins/service";
import { dateFr } from "@/lib/dates";
import { Chip, EnTete, Flash, pct } from "@/components/ui";
import { nouvelleCampagne, statutCampagne } from "../actions";

export const metadata = { title: "Campagnes" };

export default async function Campagnes({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await exigerRole("charge_compte", "admin");
  const L = await listerCampagnes();
  const taux = await Promise.all(L.map(async (c) => { const r = await remplissage(c.id); const E = r.reduce((a, x) => a + x.effectif, 0); return E ? r.reduce((a, x) => a + x.repondants, 0) / E : null; }));
  return (
    <>
      <EnTete titre="Campagnes" sousTitre="Chaque campagne est une version : un exercice et une période, avec ses dates d'ouverture et de clôture." />
      <Flash sp={sp} />
      <div className="grid3">
        <div className="card flush"><div className="scroll"><table className="t"><thead><tr><th>Exercice</th><th>Période</th><th>Dates</th><th className="n">Remplissage</th><th>Statut</th><th /></tr></thead>
          <tbody>{L.map((c, i) => <tr key={c.id}><td><b>{c.exercice}</b></td><td>{PERIODES[c.periode]}</td><td>{dateFr(c.ouverture)} → {dateFr(c.cloture)}</td><td className="n">{pct(taux[i])}</td><td><Chip c={c.statut === "ouverte" ? "g" : c.statut === "planifiee" ? "b" : ""}>{c.statut === "ouverte" ? "Ouverte" : c.statut === "planifiee" ? "Planifiée" : "Clôturée"}</Chip></td>
            <td><form action={statutCampagne.bind(null, c.id, c.statut === "ouverte" ? "cloturee" : "ouverte")}><button className="btn sec sm">{c.statut === "ouverte" ? "Clôturer" : c.statut === "planifiee" ? "Ouvrir" : "Rouvrir"}</button></form></td></tr>)}</tbody></table></div></div>
        <form action={nouvelleCampagne} className="card"><h2>Nouvelle campagne</h2>
          <div className="grid2"><div className="fld"><label htmlFor="ex">Exercice</label><input className="in" id="ex" name="exercice" inputMode="numeric" defaultValue={(L[0]?.exercice ?? 2027) + 1} required /></div>
            <div className="fld"><label htmlFor="per">Période</label><select className="in" id="per" name="periode">{Object.entries(PERIODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div className="fld"><label htmlFor="ouv">Ouverture</label><input className="in" id="ouv" type="date" name="ouverture" required /></div>
            <div className="fld"><label htmlFor="clo">Clôture</label><input className="in" id="clo" type="date" name="cloture" required /></div></div>
          <button className="btn">Créer la campagne</button></form>
      </div>
    </>
  );
}
