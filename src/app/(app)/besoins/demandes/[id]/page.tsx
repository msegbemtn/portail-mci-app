import { notFound } from "next/navigation";
import { exigerUtilisateur } from "@/server/auth/session";
import { acteurDe } from "@/server/web/actions";
import { EQUIPEMENTS, ETATS, NATURES, PRIORITES, STATUTS, campagneParId, demandeComplete, listerMateriels, peutLire, peutValider } from "@/server/modules/besoins/service";
import { dateHeureFr } from "@/lib/dates";
import { Chip, EnTete, Flash } from "@/components/ui";
import { deciderDemande } from "../../actions";

const C: Record<string, string> = { brouillon: "", envoyee: "b", validee: "g", renvoyee: "y" };

export default async function Demande({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params, sp = await searchParams;
  const u = await exigerUtilisateur();
  const d = await demandeComplete(id);
  if (!d || !(await peutLire(acteurDe(u), d.userId))) notFound();
  const c = (await campagneParId(d.campagneId))!;
  const cat = new Map((await listerMateriels()).map((m) => [m.code, m.libelle]));
  const decide = d.statut === "envoyee" && c.statut === "ouverte" && (await peutValider(u.id, d.userId));
  const a = d.agent;
  return (
    <>
      <EnTete titre={`${a.prenoms} ${a.nom}`} sousTitre={`${d.reference ?? "Brouillon"} · exercice ${c.exercice} · ${a.fonction} · ${a.structure}`} retour="/besoins/direction" />
      <Flash sp={sp} />
      <div className="grid3">
        <div className="stack">
          <div className="card"><h2>Matériel demandé <Chip c={C[d.statut]}>{STATUTS[d.statut]}</Chip></h2>
            {d.commentaireSuperviseur && <div className="flash err"><b>Motif du renvoi :</b> {d.commentaireSuperviseur}</div>}
            <div className="scroll"><table className="t"><thead><tr><th>Matériel</th><th className="n">Qté</th><th>Nature</th><th>Priorité</th><th>Précisions</th></tr></thead>
              <tbody>{d.lignes.map((l) => <tr key={l.id}><td>{l.materielCode ? cat.get(l.materielCode) : l.libelleLibre}</td><td className="n">{l.quantite}</td><td>{NATURES[l.nature]}</td><td>{l.priorite === "urgente" ? <Chip c="r">Urgente</Chip> : PRIORITES[l.priorite]}</td><td>{l.precisions}</td></tr>)}</tbody></table></div>
            <p><b>Justification :</b> {d.justification || "–"}</p>{d.observations && <p><b>Observations :</b> {d.observations}</p>}
          </div>
          <div className="card"><h2>Équipement actuel</h2><div className="scroll"><table className="t"><tbody>{EQUIPEMENTS.map((e) => <tr key={e}><td>{e}</td><td>{ETATS[d.equipementActuel[e] as keyof typeof ETATS] ?? "–"}</td></tr>)}</tbody></table></div></div>
        </div>
        <div className="stack">
          <div className="card"><h2>Suivi</h2>
            <div className="prow"><div><span>Créée le</span><b>{dateHeureFr(d.createdAt)}</b></div></div>
            <div className="prow"><div><span>Envoyée le</span><b>{dateHeureFr(d.envoyeeAt)}</b></div></div>
            <div className="prow"><div><span>Validée le</span><b>{dateHeureFr(d.valideeAt)}</b></div></div>
            <div className="prow"><div><span>Contact</span><b>{a.email}</b><span>{a.telephone}</span></div></div>
          </div>
          {decide && <div className="card"><h2>Décision</h2>
            <form action={deciderDemande.bind(null, d.id)}><input type="hidden" name="decision" value="valider" /><button className="btn" style={{ width: "100%" }}>Valider la demande</button></form>
            <form action={deciderDemande.bind(null, d.id)} style={{ marginTop: 14 }}><input type="hidden" name="decision" value="renvoyer" />
              <div className="fld"><label htmlFor="motif">Motif du renvoi (communiqué à l'agent)</label><textarea className="in" id="motif" name="motif" required /></div>
              <button className="btn sec" style={{ width: "100%" }}>Renvoyer pour correction</button></form>
          </div>}
        </div>
      </div>
    </>
  );
}
