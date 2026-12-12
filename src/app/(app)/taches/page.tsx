import Link from "next/link";
import { exigerUtilisateur, aRole } from "@/server/auth/session";
import { acteurDe } from "@/server/web/actions";
import { listerTaches } from "@/server/modules/taches/service";
import { ajouterJours, aujourdhui, jourDe } from "@/lib/dates";
import { estOuverte } from "@/server/modules/taches/regles";
import { EnTete, Flash, Kpi, pct } from "@/components/ui";
import { LigneT } from "./composants";
import { indicateurs } from "@/server/modules/taches/regles";
import { db } from "@/server/db/client";
import { sql } from "drizzle-orm";

export const metadata = { title: "Mes tâches" };

export default async function MesTaches({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const a = acteurDe(u);
  const [{ equipe }] = (await db.execute<{ equipe: boolean }>(sql`select exists(select 1 from users where supervisor_id = ${u.id}) or ${aRole(u, "superviseur_general", "admin")} as equipe`)).rows;
  const perimetre = (sp.perimetre as "moi" | "equipe" | "tout") ?? "moi";
  const L = await listerTaches(a, { perimetre, q: sp.q, espaceId: sp.espace });
  const T = aujourdhui(), sem = ajouterJours(T, 7);
  const ouv = L.filter((t) => estOuverte(t.statut));
  const groupes: [string, string, typeof L][] = [
    ["En retard", "r", ouv.filter((t) => t.echeance < T)], ["Aujourd'hui", "y", ouv.filter((t) => t.echeance === T)],
    ["Cette semaine", "", ouv.filter((t) => t.echeance > T && t.echeance <= sem)], ["Plus tard", "", ouv.filter((t) => t.echeance > sem)],
    ["Clôturées ces 14 derniers jours", "g", L.filter((t) => t.statut === "terminee" && jourDe(t.clotureeAt)! >= ajouterJours(T, -14)).reverse()],
  ];
  const mes = perimetre === "moi" ? indicateurs(L.filter((t) => t.responsableId === u.id).map((t) => ({ ...t, nbReports: t.nbReports })), 12, T) : null;
  const q = (o: Record<string, string>) => `?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), perimetre, ...o })}`;
  return (
    <>
      <EnTete titre={perimetre === "moi" ? "Mes tâches" : perimetre === "equipe" ? "Tâches de mon équipe" : "Toutes les tâches visibles"} sousTitre={`${ouv.length} ouverte(s), dont ${ouv.filter((t) => t.echeance < T).length} en retard`} retour={false}
        actions={<><Link className="btn sec" href="/taches/projets?nouveau=1">Nouveau projet</Link><Link className="btn" href="/taches/nouvelle">+ Nouvelle tâche</Link></>} />
      <Flash sp={sp} />
      {mes && <div className="kpis"><Kpi v={mes.ouvertes} l="tâches ouvertes" /><Kpi v={mes.enRetard} l="en retard" c="r" /><Kpi v={pct(mes.tauxInitial)} l="clôturées à l'échéance initiale (12 sem.)" c="g" /><Kpi v={mes.privees} l="tâches privées en cours" /></div>}
      <form className="tools">
        {equipe && <div className="seg">{[["moi", "Moi"], ["equipe", "Mon équipe"], ["tout", "Tout"]].map(([k, l]) => <Link key={k} href={q({ perimetre: k })} aria-current={perimetre === k ? "true" : undefined}>{l}</Link>)}</div>}
        <input type="hidden" name="perimetre" value={perimetre} />
        <input className="in" name="q" defaultValue={sp.q} placeholder="Rechercher une tâche ou une personne" aria-label="Rechercher" />
        <button className="btn sec">Rechercher</button>
      </form>
      {groupes.map(([titre, c, ts]) => ts.length ? <section className="grp" key={titre}><h3><span className={`chip ${c}`}>{titre}</span><span style={{ color: "var(--mut)", fontSize: 12 }}>{ts.length}</span></h3>{ts.slice(0, 100).map((t) => <LigneT key={t.id} t={t} avecResponsable={perimetre !== "moi"} />)}</section> : null)}
      {!L.length && <div className="card empty">Aucune tâche. Créez votre première tâche.</div>}
    </>
  );
}
