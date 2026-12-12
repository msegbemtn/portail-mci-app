import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { notifications, portalModules, structures } from "@/server/db/schema";
import { exigerUtilisateur, aRole } from "@/server/auth/session";
import { Navigation, type Groupe } from "@/components/nav";
import { initiales } from "@/components/ui";
import { actionDeconnexion } from "../(auth)/actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await exigerUtilisateur();
  const [{ equipe, nonLues, reports, aValider }] = (await db.execute<{ equipe: boolean; nonLues: number; reports: number; aValider: number }>(sql`
    select exists(select 1 from users where supervisor_id = ${u.id} and actif) as equipe,
      (select count(*)::int from ${notifications} where user_id = ${u.id} and read_at is null) as "nonLues",
      (select count(*)::int from tache_reports r join taches t on t.id = r.tache_id where r.statut = 'en_attente' and not t.privee and t.responsable_id in (select user_id from descendants(${u.id}))) as reports,
      (select count(*)::int from demandes d join campagnes c on c.id = d.campagne_id where c.statut = 'ouverte' and d.statut = 'envoyee' and d.user_id in (select user_id from descendants(${u.id}))) as "aValider"`)).rows;
  const modules = new Set((await db.select({ code: portalModules.code }).from(portalModules).where(eq(portalModules.actif, true))).map((m) => m.code));
  const [st] = await db.select({ sigle: structures.sigle }).from(structures).where(eq(structures.id, u.structureId));
  const charge = aRole(u, "charge_compte", "admin"), global = aRole(u, "superviseur_general", "admin");

  const groupes: Groupe[] = [{ titre: "Général", liens: [{ href: "/", libelle: "Accueil", exact: true }, { href: "/notifications", libelle: "Notifications", compteur: nonLues }] }];
  if (modules.has("besoins")) groupes.push({ titre: "Besoins en matériel", liens: [
    { href: "/besoins", libelle: "Ma demande", exact: true },
    ...(equipe ? [{ href: "/besoins/direction", libelle: "Ma direction", compteur: aValider }] : []),
    ...(charge ? [{ href: "/besoins/pilotage", libelle: "Pilotage et consolidé" }, { href: "/besoins/campagnes", libelle: "Campagnes" }] : []),
  ] });
  if (modules.has("taches")) groupes.push({ titre: "Suivi des tâches", liens: [
    { href: "/taches", libelle: "Mes tâches", exact: true },
    { href: "/taches/projets", libelle: "Projets et espaces" },
    ...(equipe || global ? [{ href: "/taches/equipe", libelle: "Mon équipe", compteur: reports }, { href: "/taches/pilotage", libelle: "Tableau de bord" }] : []),
    { href: "/taches/instructions", libelle: "Instructions" },
  ] });
  if (aRole(u, "admin")) groupes.push({ titre: "Administration", liens: [{ href: "/admin/utilisateurs", libelle: "Utilisateurs et organigramme" }, { href: "/admin/referentiels", libelle: "Référentiels" }, { href: "/admin/parametres", libelle: "Paramètres" }, { href: "/admin/journal", libelle: "Journal d'audit" }] });

  const role = aRole(u, "admin") ? "Administrateur" : aRole(u, "superviseur_general") ? "Superviseur général" : charge ? "Chargé de compte" : equipe ? "Responsable" : "Agent";
  return (
    <div className="app">
      <input type="checkbox" id="nav-toggle" aria-label="Afficher le menu" />
      <aside className="side">
        <div className="side-hd"><div className="flag"><i /><i /><i /></div><b>Portail MCI</b><small>Services internes</small></div>
        <Navigation groupes={groupes} />
        <div className="me">
          <span className="av">{initiales(u.prenoms, u.nom)}</span>
          <div><a href="/profil" style={{ color: "#fff", textDecoration: "none", fontWeight: 600 }}>{u.prenoms} {u.nom}</a><small>{role} · {st?.sigle}</small></div>
          <form action={actionDeconnexion}><button aria-label="Se déconnecter" title="Se déconnecter">⎋</button></form>
        </div>
      </aside>
      <label htmlFor="nav-toggle" className="scrim" aria-hidden="true" />
      <div>
        <div className="topbar"><label htmlFor="nav-toggle" aria-label="Ouvrir le menu">☰</label><b>Portail MCI</b><span className="av">{initiales(u.prenoms, u.nom)}</span></div>
        <main className="main">{children}</main>
      </div>
    </div>
  );
}
