import { exigerRole } from "@/server/auth/session";
import { journal } from "@/server/modules/admin/service";
import { dateHeureFr } from "@/lib/dates";
import { EnTete } from "@/components/ui";

export const metadata = { title: "Journal d'audit" };
const MODULES = [["", "Tous les modules"], ["auth", "Connexions"], ["admin", "Administration"], ["besoins", "Besoins"], ["taches", "Tâches"]];

export default async function Journal({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await exigerRole("admin");
  const L = await journal({ q: sp.q, module: sp.module || undefined });
  return (
    <>
      <EnTete titre="Journal d'audit" sousTitre="Inaltérable : aucune ligne ne peut être modifiée ni supprimée, y compris par l'administrateur. 300 dernières entrées." />
      <form className="tools"><select className="in" name="module" defaultValue={sp.module ?? ""} aria-label="Module" style={{ maxWidth: 200 }}>{MODULES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><input className="in" name="q" defaultValue={sp.q} placeholder="Rechercher une action, une personne" aria-label="Rechercher" /><button className="btn sec">Filtrer</button></form>
      <div className="card flush"><div className="scroll"><table className="t mob"><thead><tr><th>Date</th><th>Auteur</th><th className="hide-m">Module</th><th>Action</th><th className="hide-m">Adresse IP</th></tr></thead>
        <tbody>{L.map(({ l, acteur }) => <tr key={l.id}><td style={{ whiteSpace: "nowrap" }}>{dateHeureFr(l.at)}</td><td>{acteur ?? "Système"}</td><td className="hide-m">{l.module}</td><td><b style={{ fontWeight: 500 }}>{l.action}</b><small>{l.summary}</small></td><td className="hide-m">{l.ip ?? "–"}</td></tr>)}</tbody></table></div></div>
    </>
  );
}
