import Link from "next/link";
import { asc, eq, inArray, sql, and } from "drizzle-orm";
import { db } from "@/server/db/client";
import { espaces, structures, users } from "@/server/db/schema";
import { exigerUtilisateur } from "@/server/auth/session";
import { acteurDe } from "@/server/web/actions";
import { listerTaches, MODELES_PROJET } from "@/server/modules/taches/service";
import { descendance } from "@/server/core/hierarchy";
import { aujourdhui, ajouterJours, dateFr } from "@/lib/dates";
import { estOuverte } from "@/server/modules/taches/regles";
import { Chip, EnTete, Flash } from "@/components/ui";
import { nouveauProjet } from "../actions";

export const metadata = { title: "Projets et espaces" };

export default async function Projets({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const L = (await listerTaches(acteurDe(u))).filter((t) => !t.privee);
  const T = aujourdhui();
  const ids = [...new Set(L.map((t) => t.espaceId))];
  const esp = ids.length ? await db.select({ e: espaces, sigle: structures.sigle, chef: sql<string | null>`(select prenoms || ' ' || nom from users c where c.id = "espaces"."chef_id")` }).from(espaces).innerJoin(structures, eq(structures.id, espaces.structureId)).where(inArray(espaces.id, ids)).orderBy(asc(espaces.nom)) : [];
  const equipe = await db.select({ id: users.id, nom: sql<string>`${users.prenoms} || ' ' || ${users.nom}` }).from(users).where(and(inArray(users.id, [u.id, ...(await descendance(db, u.id)).map((d) => d.userId)]), eq(users.actif, true)));
  const sts = await db.select().from(structures).orderBy(asc(structures.groupe), asc(structures.id));
  const carte = ({ e, sigle, chef }: (typeof esp)[number]) => {
    const ts = L.filter((t) => t.espaceId === e.id), ouv = ts.filter((t) => estOuverte(t.statut)), retard = ouv.filter((t) => t.echeance < T).length, clos = ts.filter((t) => t.statut === "terminee").length;
    const sante = !ouv.length ? "g" : retard / ouv.length > 0.3 ? "r" : retard ? "y" : "g";
    return (
      <div className="card" key={e.id}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><h3 style={{ fontSize: 15.5 }}>{e.nom}</h3><Chip c={sante}>{sante === "g" ? "Bonne santé" : sante === "y" ? "À surveiller" : "En difficulté"}</Chip></div>
        <p style={{ margin: "6px 0 10px", color: "var(--mut)", fontSize: 13 }}>{sigle}{chef ? ` · chef de projet : ${chef}` : ""}{e.fin ? ` · fin prévue ${dateFr(e.fin)}` : ""}</p>
        <div className="meter" style={{ marginBottom: 8 }}><i style={{ width: `${ts.length ? (clos / ts.length) * 100 : 0}%`, background: "var(--pri)" }} /></div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span>{clos} clôturées / {ts.length}</span><span className={retard ? "late" : ""}>{retard} en retard</span></div>
        <Link href={`/taches?perimetre=tout&espace=${e.id}`} className="btn sec sm" style={{ marginTop: 10 }}>Voir les tâches</Link>
      </div>
    );
  };
  const section = (titre: string, type: string) => { const x = esp.filter((e) => e.e.type === type); return x.length ? <><h2 style={{ fontSize: 18, margin: "18px 0 10px" }}>{titre}</h2><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(270px,1fr))", gap: 12 }}>{x.map(carte)}</div></> : null; };
  return (
    <>
      <EnTete titre="Projets et espaces" sousTitre="Chaque tâche appartient à un projet, à l'espace Management de sa direction (tâches courantes) ou aux Instructions." actions={<Link className="btn sec" href="/taches/nouvelle">+ Nouvelle tâche</Link>} />
      <Flash sp={sp} />
      <details className="box" open={sp.nouveau === "1"} style={{ marginBottom: 16 }}><summary>Créer un projet</summary>
        <form action={nouveauProjet} style={{ marginTop: 12 }}>
          <div className="grid2">
            <div className="fld"><label htmlFor="nom">Nom du projet</label><input className="in" id="nom" name="nom" required minLength={3} /></div>
            <div className="fld"><label htmlFor="mod">Modèle</label><select className="in" id="mod" name="modele">{Object.entries(MODELES_PROJET).map(([k, m]) => <option key={k} value={k}>{m.libelle}{m.taches.length ? ` (${m.taches.length} tâches créées)` : ""}</option>)}</select></div>
            <div className="fld"><label htmlFor="chef">Chef de projet</label><select className="in" id="chef" name="chefId" defaultValue={u.id}>{equipe.map((x) => <option key={x.id} value={x.id}>{x.id === u.id ? "Moi-même" : x.nom}</option>)}</select></div>
            <div className="fld"><label htmlFor="st">Direction pilote</label><select className="in" id="st" name="structureId" defaultValue={u.structureId}>{sts.map((s) => <option key={s.id} value={s.id}>{s.sigle}</option>)}</select></div>
            <div className="fld"><label htmlFor="fin">Fin prévue</label><input className="in" id="fin" name="fin" type="date" min={T} defaultValue={ajouterJours(T, 45)} required /></div>
          </div>
          <div className="fld"><label htmlFor="d">Description</label><textarea className="in" id="d" name="description" /></div>
          <button className="btn">Créer le projet</button>
        </form>
      </details>
      {section("Projets", "projet")}{section("Instructions", "instruction")}{section("Management", "management")}
    </>
  );
}
