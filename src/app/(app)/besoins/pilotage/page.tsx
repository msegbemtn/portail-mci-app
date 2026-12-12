import Link from "next/link";
import { exigerRole } from "@/server/auth/session";
import { PERIODES, STATUTS, campagneOuverte, campagneParId, consolide, listerCampagnes, remplissage, toutesLesDemandes } from "@/server/modules/besoins/service";
import { dateHeureFr } from "@/lib/dates";
import { Chip, EnTete, Flash, Kpi, pct } from "@/components/ui";

export const metadata = { title: "Pilotage des besoins" };
const C: Record<string, string> = { brouillon: "", envoyee: "b", validee: "g", renvoyee: "y" };

export default async function Pilotage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await exigerRole("charge_compte", "admin");
  const campagnes = await listerCampagnes();
  const c = (sp.campagne ? await campagneParId(Number(sp.campagne)) : await campagneOuverte()) ?? campagnes[0];
  if (!c) return <EnTete titre="Pilotage des besoins" sousTitre="Aucune campagne." />;
  const vue = sp.vue ?? "consolide", valides = sp.valides === "1";
  const rem = await remplissage(c.id);
  const cons = await consolide(c.id, { statuts: valides ? ["validee"] : ["envoyee", "validee"] });
  const sigles = rem.map((r) => r.sigle);
  const E = rem.reduce((a, r) => a + r.effectif, 0), R = rem.reduce((a, r) => a + r.repondants, 0);
  const units = cons.reduce((a, m) => a + m.total, 0), urg = cons.reduce((a, m) => a + m.urgent, 0);
  const lien = (o: Record<string, string>) => `?${new URLSearchParams({ campagne: String(c.id), vue, ...(valides ? { valides: "1" } : {}), ...o })}`;
  const demandes = vue === "demandes" ? await toutesLesDemandes(c.id, { statut: sp.statut, q: sp.q }) : [];
  return (
    <>
      <EnTete titre="Pilotage des besoins" sousTitre={`Exercice ${c.exercice} · ${PERIODES[c.periode]} · campagne ${c.statut === "ouverte" ? "ouverte" : c.statut === "cloturee" ? "clôturée" : "planifiée"}`}
        actions={<>
          <form><input type="hidden" name="vue" value={vue} /><select className="in" name="campagne" defaultValue={c.id} style={{ width: "auto" }} aria-label="Campagne">{campagnes.map((x) => <option key={x.id} value={x.id}>Exercice {x.exercice} · {PERIODES[x.periode]}</option>)}</select> <button className="btn sec sm">Afficher</button></form>
          <a className="btn sec" href={`/api/besoins/export?campagne=${c.id}&format=xlsx`}>Excel</a>
          <a className="btn" href={`/api/besoins/export?campagne=${c.id}&format=docx&valides=1`}>Rapport Word à signer</a>
        </>} />
      <Flash sp={sp} />
      <div className="kpis"><Kpi v={pct(E ? R / E : null)} l="taux de remplissage" c="g" /><Kpi v={`${R} / ${E}`} l="agents ayant répondu" /><Kpi v={rem.reduce((a, r) => a + r.envoyees, 0)} l="en attente de validation" c="y" /><Kpi v={units} l="unités demandées" /><Kpi v={pct(units ? urg / units : null)} l="des unités jugées urgentes" c="r" /></div>
      <div className="tools"><div className="seg">{[["consolide", "Consolidé"], ["remplissage", "Remplissage par structure"], ["demandes", "Toutes les demandes"]].map(([k, l]) => <Link key={k} href={lien({ vue: k })} aria-current={vue === k ? "true" : undefined}>{l}</Link>)}</div>
        {vue === "consolide" && <div className="seg"><Link href={`?campagne=${c.id}&vue=consolide`} aria-current={!valides ? "true" : undefined}>Envoyées et validées</Link><Link href={`?campagne=${c.id}&vue=consolide&valides=1`} aria-current={valides ? "true" : undefined}>Validées uniquement</Link></div>}</div>
      {vue === "consolide" && <div className="card" style={{ padding: 12 }}><div className="scroll"><table className="mx"><thead><tr><th>N°</th><th>Matériels</th>{sigles.map((s) => <th key={s}>{s}</th>)}<th className="tt">TOTAL</th></tr></thead>
        <tbody>{cons.map((m, i) => <tr key={m.cle}><td>{String(i + 1).padStart(2, "0")}</td><td>{m.libelle}</td>{sigles.map((s) => <td key={s} style={{ color: m.parStructure[s] ? undefined : "transparent" }}>{m.parStructure[s] ?? 0}</td>)}<td className="tt">{m.total}</td></tr>)}
          <tr><td /><td className="tt">TOTAL</td>{sigles.map((s) => <td key={s} className="tt">{cons.reduce((a, m) => a + (m.parStructure[s] ?? 0), 0)}</td>)}<td className="tt">{units}</td></tr></tbody></table></div></div>}
      {vue === "remplissage" && <div className="card flush"><div className="scroll"><table className="t"><thead><tr><th>Structure</th><th className="n">Effectif</th><th className="n">Répondants</th><th style={{ width: "30%" }}>Remplissage</th><th className="n">Taux</th><th className="n">À valider</th><th className="n">Validées</th><th>Dernière saisie</th></tr></thead>
        <tbody>{rem.map((r) => <tr key={r.id}><td><b>{r.sigle}</b><small>{r.libelle}</small></td><td className="n">{r.effectif}</td><td className="n">{r.repondants}</td><td><div className="meter"><i style={{ width: `${Math.min(1, r.taux ?? 0) * 100}%`, background: (r.taux ?? 0) >= 1 ? "var(--pri)" : (r.taux ?? 0) >= 0.5 ? "#d9a400" : "var(--r)" }} /></div></td><td className="n">{pct(r.taux)}</td><td className="n">{r.envoyees}</td><td className="n">{r.validees}</td><td>{r.derniere ? dateHeureFr(r.derniere) : "–"}</td></tr>)}</tbody></table></div></div>}
      {vue === "demandes" && <><form className="tools"><input type="hidden" name="campagne" value={c.id} /><input type="hidden" name="vue" value="demandes" /><input className="in" name="q" defaultValue={sp.q} placeholder="Agent ou référence" /><select className="in" name="statut" defaultValue={sp.statut ?? ""}><option value="">Tous les statuts</option>{Object.entries(STATUTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn sec">Filtrer</button></form>
        <div className="card flush"><div className="scroll"><table className="t mob"><thead><tr><th>Agent</th><th className="hide-m">Structure</th><th className="hide-m">Référence</th><th className="n hide-m">Unités</th><th className="hide-m">Envoyée le</th><th>Statut</th></tr></thead>
          <tbody>{demandes.map((d) => <tr key={d.id}><td><Link href={`/besoins/demandes/${d.id}`}>{d.prenoms} {d.nom}</Link><small>{d.fonction}</small></td><td className="hide-m">{d.sigle}</td><td className="hide-m">{d.reference ?? "–"}</td><td className="n hide-m">{d.unites}</td><td className="hide-m">{dateHeureFr(d.envoyeeAt)}</td><td><Chip c={C[d.statut]}>{STATUTS[d.statut]}</Chip></td></tr>)}</tbody></table></div>{!demandes.length && <p className="empty">Aucune demande.</p>}</div></>}
    </>
  );
}
