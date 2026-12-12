import Link from "next/link";
import { exigerUtilisateur } from "@/server/auth/session";
import { NATURES, PERIODES, PRIORITES, STATUTS, campagneOuverte, listerMateriels, maDemande, mesDemandes } from "@/server/modules/besoins/service";
import { dateFr, dateHeureFr } from "@/lib/dates";
import { Chip, EnTete, Flash } from "@/components/ui";

export const metadata = { title: "Ma demande de matériel" };
const C: Record<string, string> = { brouillon: "", envoyee: "b", validee: "g", renvoyee: "y" };

export default async function MaDemande({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const c = await campagneOuverte();
  const d = c ? await maDemande(u.id, c.id) : null;
  const historique = await mesDemandes(u.id);
  const cat = new Map((await listerMateriels()).map((m) => [m.code, m.libelle]));
  const modifiable = d && (d.statut === "brouillon" || d.statut === "renvoyee" || d.statut === "envoyee");
  return (
    <>
      <EnTete titre="Ma demande de matériel" sousTitre={c ? `Campagne ${c.exercice} · ${PERIODES[c.periode]} · clôture le ${dateFr(c.cloture)}` : "Aucune campagne n'est ouverte pour le moment."}
        actions={c && (!d ? <Link href="/besoins/saisie" className="btn">Exprimer mes besoins</Link> : modifiable && <Link href="/besoins/saisie" className="btn sec">Modifier ma demande</Link>)} />
      <Flash sp={sp} />
      {d && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h2>Exercice {c!.exercice} <Chip c={C[d.statut]}>{STATUTS[d.statut]}</Chip></h2>
          {d.statut === "renvoyee" && <div className="flash err"><b>Motif du renvoi :</b> {d.commentaireSuperviseur}</div>}
          <p style={{ margin: "0 0 10px", color: "var(--mut)" }}>{d.reference ?? "Brouillon"} · {d.envoyeeAt ? `envoyée le ${dateHeureFr(d.envoyeeAt)}` : "non envoyée"}{d.valideeAt ? ` · validée le ${dateHeureFr(d.valideeAt)}` : ""}</p>
          <div className="scroll"><table className="t"><thead><tr><th>Matériel</th><th className="n">Qté</th><th>Nature</th><th>Priorité</th><th>Précisions</th></tr></thead>
            <tbody>{d.lignes.map((l) => <tr key={l.id}><td>{l.materielCode ? cat.get(l.materielCode) : l.libelleLibre}</td><td className="n">{l.quantite}</td><td>{NATURES[l.nature]}</td><td>{l.priorite === "urgente" ? <Chip c="r">Urgente</Chip> : PRIORITES[l.priorite]}</td><td>{l.precisions}</td></tr>)}</tbody></table></div>
        </div>
      )}
      <div className="card flush"><div style={{ padding: "14px 16px 0" }}><h2>Historique</h2></div>
        {historique.length ? <div className="scroll"><table className="t"><thead><tr><th>Exercice</th><th>Référence</th><th className="n">Articles</th><th className="n">Unités</th><th>Envoyée le</th><th>Statut</th></tr></thead>
          <tbody>{historique.map((h) => <tr key={h.id}><td><Link href={`/besoins/demandes/${h.id}`}>{h.exercice}</Link><small>{PERIODES[h.periode]}</small></td><td>{h.reference ?? "–"}</td><td className="n">{h.articles}</td><td className="n">{h.unites}</td><td>{dateHeureFr(h.envoyeeAt)}</td><td><Chip c={C[h.statut]}>{STATUTS[h.statut]}</Chip></td></tr>)}</tbody></table></div>
          : <p className="empty">Aucune demande pour l'instant.</p>}
      </div>
    </>
  );
}
