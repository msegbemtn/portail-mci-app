import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { portalModules } from "@/server/db/schema";
import { exigerUtilisateur, aRole } from "@/server/auth/session";
import { campagneOuverte, maDemande } from "@/server/modules/besoins/service";
import { dateFr, aujourdhui } from "@/lib/dates";
import { Flash } from "@/components/ui";

export default async function Accueil({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const c = await campagneOuverte();
  const d = c ? await maDemande(u.id, c.id) : null;
  const [x] = (await db.execute<{ retard: number; ouvertes: number; reports: number; equipe: boolean }>(sql`select
    (select count(*)::int from taches where responsable_id = ${u.id} and statut in ('a_faire','en_cours','bloquee') and echeance < ${aujourdhui()}) as retard,
    (select count(*)::int from taches where responsable_id = ${u.id} and statut in ('a_faire','en_cours','bloquee')) as ouvertes,
    (select count(*)::int from tache_reports r join taches t on t.id = r.tache_id where r.statut = 'en_attente' and not t.privee and t.responsable_id in (select user_id from descendants(${u.id}))) as reports,
    exists(select 1 from users where supervisor_id = ${u.id}) as equipe`)).rows;
  const afaire: [string, string, string][] = [];
  if (c && !d) afaire.push(["/besoins/saisie", "r", `Exprimez vos besoins en matériel pour l'exercice ${c.exercice} (clôture le ${dateFr(c.cloture)})`]);
  if (d?.statut === "brouillon") afaire.push(["/besoins/saisie", "y", "Votre demande de matériel est en brouillon : finalisez-la"]);
  if (d?.statut === "renvoyee") afaire.push(["/besoins", "r", "Votre demande de matériel vous a été renvoyée pour correction"]);
  if (x.retard) afaire.push(["/taches", "r", `${x.retard} tâche${x.retard > 1 ? "s" : ""} en retard`]);
  if (x.reports) afaire.push(["/taches/equipe", "y", `${x.reports} demande${x.reports > 1 ? "s" : ""} de report à traiter`]);
  const modules = await db.select().from(portalModules).orderBy(portalModules.ordre);
  const lien: Record<string, string> = { besoins: aRole(u, "charge_compte", "admin") ? "/besoins/pilotage" : "/besoins", taches: "/taches" };
  const desc: Record<string, string> = { besoins: "Exprimer ses besoins en équipement, les valider et les consolider.", taches: "Suivre ses tâches, celles de son équipe, les projets et les instructions.", conges: "Demandes de congés et circuit de visa.", courrier: "Enregistrement et suivi du courrier." };
  return (
    <>
      {sp.refus && <div className="flash err">Cette page est réservée à un autre profil.</div>}
      <Flash sp={sp} />
      <div className="grid3" style={{ marginBottom: 20 }}>
        <div className="card" style={{ background: "var(--side)", color: "#e6f2ec", border: 0 }}>
          <h1 style={{ color: "#fff", fontSize: "clamp(26px,3vw,34px)" }}>Bonjour, {u.prenoms}</h1>
          <p style={{ opacity: .85, margin: "8px 0 0" }}>{u.fonction} · {x.ouvertes} tâche{x.ouvertes > 1 ? "s" : ""} ouverte{x.ouvertes > 1 ? "s" : ""}</p>
        </div>
        <div className="card"><h2>À faire</h2>
          {afaire.length ? afaire.map(([h, c2, t]) => <Link key={t} href={h} className="trow" style={{ gridTemplateColumns: "auto 1fr" }}><span className={`chip ${c2}`}>•</span><span>{t}</span></Link>) : <p className="empty">Rien en attente.</p>}
        </div>
      </div>
      <h2 style={{ fontSize: 20, margin: "8px 0 12px" }}>Applications</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(250px,1fr))", gap: 14 }}>
        {modules.map((m) => m.actif && lien[m.code]
          ? <Link key={m.code} href={lien[m.code]} className="card" style={{ textDecoration: "none", color: "inherit", minHeight: 140 }}><h3 style={{ fontSize: 17 }}>{m.libelle}</h3><p style={{ color: "var(--mut)", margin: "8px 0 0" }}>{desc[m.code]}</p><p style={{ color: "var(--pri)", fontWeight: 600, margin: "10px 0 0" }}>Ouvrir →</p></Link>
          : <div key={m.code} className="card" style={{ opacity: .6, minHeight: 140 }}><h3 style={{ fontSize: 17 }}>{m.libelle}</h3><p style={{ color: "var(--mut)", margin: "8px 0 0" }}>{desc[m.code]}</p><p style={{ margin: "10px 0 0", fontSize: 13 }}>À venir</p></div>)}
      </div>
    </>
  );
}
