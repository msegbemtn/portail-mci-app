import Link from "next/link";
import { asc } from "drizzle-orm";
import { exigerRole } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { materiels } from "@/server/db/schema";
import { listerStructures } from "@/server/modules/admin/service";
import { CATEGORIES as LIBELLES_CATEGORIE } from "@/server/modules/besoins/service";
import { EnTete, Flash } from "@/components/ui";
import * as A from "../actions";

export const metadata = { title: "Référentiels" };

export default async function Referentiels({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await exigerRole("admin");
  const onglet = sp.onglet === "materiels" ? "materiels" : "structures";
  const [sts, mats] = await Promise.all([listerStructures(), db.select().from(materiels).orderBy(asc(materiels.ordre))]);
  return (
    <>
      <EnTete titre="Référentiels" sousTitre="Structures du ministère et catalogue des matériels proposés dans la collecte des besoins." />
      <Flash sp={sp} />
      <div className="seg" style={{ marginBottom: 14 }}><Link href="?onglet=structures" aria-current={onglet === "structures" ? "true" : undefined}>Structures ({sts.length})</Link><Link href="?onglet=materiels" aria-current={onglet === "materiels" ? "true" : undefined}>Matériels ({mats.length})</Link></div>
      {onglet === "structures" ? <div className="card flush"><div className="scroll"><table className="t"><thead><tr><th>Sigle</th><th>Libellé</th><th className="n">Effectif</th><th /></tr></thead>
        <tbody>{sts.map((s) => <tr key={s.id}><td><b>{s.sigle}</b><small>{s.groupe}</small></td><td colSpan={3}><form action={A.modifierStructure.bind(null, s.id)} style={{ display: "flex", gap: 6 }}><input className="in" name="libelle" defaultValue={s.libelle} aria-label={`Libellé ${s.sigle}`} style={{ flex: 1 }} /><input className="in" name="effectif" type="number" min={0} defaultValue={s.effectif} aria-label={`Effectif ${s.sigle}`} style={{ width: 90 }} /><button className="btn sec sm">OK</button></form></td></tr>)}</tbody></table></div></div>
      : <div className="card flush"><div className="scroll"><table className="t"><thead><tr><th>Matériel</th><th className="hide-m">Catégorie</th><th>État</th><th /></tr></thead>
        <tbody>{mats.map((m) => <tr key={m.code}><td>{m.libelle}{m.justificationObligatoire && <small>justification obligatoire</small>}</td><td className="hide-m">{LIBELLES_CATEGORIE[m.categorie]}</td><td><span className={`chip ${m.actif ? "g" : ""}`}>{m.actif ? "Proposé" : "Retiré"}</span></td><td><form action={A.basculerMateriel.bind(null, m.code, !m.actif)}><button className="btn ghost sm">{m.actif ? "Retirer" : "Réactiver"}</button></form></td></tr>)}</tbody></table></div></div>}
    </>
  );
}
