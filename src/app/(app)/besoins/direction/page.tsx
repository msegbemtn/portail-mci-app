import Link from "next/link";
import { exigerUtilisateur } from "@/server/auth/session";
import { STATUTS, campagneOuverte, etatDirection } from "@/server/modules/besoins/service";
import { dateHeureFr } from "@/lib/dates";
import { Chip, EnTete, Flash, Kpi, pct } from "@/components/ui";

export const metadata = { title: "Ma direction" };
const C: Record<string, string> = { brouillon: "", envoyee: "b", validee: "g", renvoyee: "y" };

export default async function Direction({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const c = await campagneOuverte();
  if (!c) return <EnTete titre="Ma direction" sousTitre="Aucune campagne n'est ouverte." />;
  const tous = await etatDirection(u.id, c.id);
  const filtre = sp.statut ?? "";
  const L = tous.filter((x) => !filtre || (x.statut ?? "aucune") === filtre);
  const n = (s: string) => tous.filter((x) => x.statut === s).length;
  const rep = tous.filter((x) => x.statut && x.statut !== "brouillon").length;
  return (
    <>
      <EnTete titre="Ma direction" sousTitre={`${tous.length} agents dans votre périmètre · campagne ${c.exercice}`} />
      <Flash sp={sp} />
      <div className="kpis"><Kpi v={pct(tous.length ? rep / tous.length : null)} l="taux de réponse" c="g" /><Kpi v={n("envoyee")} l="demandes à valider" c="y" /><Kpi v={n("validee")} l="validées" /><Kpi v={tous.length - rep} l="agents sans demande envoyée" c="r" /></div>
      <div className="tools"><div className="seg">{[["", "Tous"], ["envoyee", "À valider"], ["validee", "Validées"], ["renvoyee", "Renvoyées"], ["brouillon", "Brouillons"], ["aucune", "Non commencées"]].map(([k, l]) => <Link key={k} href={k ? `?statut=${k}` : "?"} aria-current={filtre === k ? "true" : undefined}>{l}</Link>)}</div></div>
      <div className="card flush"><div className="scroll"><table className="t mob"><thead><tr><th>Agent</th><th className="hide-m">Fonction</th><th className="n hide-m">Unités</th><th className="hide-m">Envoyée le</th><th>Statut</th></tr></thead>
        <tbody>{L.map((x) => <tr key={x.id}><td>{x.demandeId ? <Link href={`/besoins/demandes/${x.demandeId}`}>{x.prenoms} {x.nom}</Link> : <span>{x.prenoms} {x.nom}</span>}<small>{x.sigle} · {x.service}{x.niveau > 1 ? ` · niveau ${x.niveau}` : ""}</small></td><td className="hide-m">{x.fonction}</td><td className="n hide-m">{x.demandeId ? x.unites : "–"}</td><td className="hide-m">{dateHeureFr(x.envoyeeAt)}</td><td>{x.statut ? <Chip c={C[x.statut]}>{STATUTS[x.statut]}</Chip> : <Chip>Non commencée</Chip>}</td></tr>)}</tbody></table></div>
        {!L.length && <p className="empty">Aucun agent pour ce filtre.</p>}</div>
    </>
  );
}
