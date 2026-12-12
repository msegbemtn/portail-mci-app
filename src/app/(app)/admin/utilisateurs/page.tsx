import { exigerRole } from "@/server/auth/session";
import { choixUtilisateurs, LIBELLES_ROLE, listerStructures, listerUtilisateurs } from "@/server/modules/admin/service";
import { EnTete, Flash } from "@/components/ui";
import type { Role } from "@/server/core/hierarchy";
import * as A from "../actions";

export const metadata = { title: "Utilisateurs et organigramme" };
const ROLES: Role[] = ["superviseur_general", "charge_compte", "admin"];

export default async function Utilisateurs({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await exigerRole("admin");
  const [L, sts, choix] = await Promise.all([listerUtilisateurs(sp.q ?? ""), listerStructures(), choixUtilisateurs()]);
  const retour = `/admin/utilisateurs${sp.q ? `?q=${encodeURIComponent(sp.q)}` : ""}`;
  const affiches = L.slice(0, sp.q ? 200 : 60);
  return (
    <>
      <EnTete titre="Utilisateurs et organigramme" sousTitre={`${L.length} compte(s). Le supérieur principal détermine la visibilité et les validations ; les observateurs voient en plus, sans valider.`} />
      <Flash sp={sp} />
      <details className="box" style={{ marginBottom: 16 }}><summary>Créer un compte</summary>
        <form action={A.creerUtilisateur} style={{ marginTop: 12 }}>
          <div className="grid2">
            <div className="fld"><label htmlFor="p">Prénoms</label><input className="in" id="p" name="prenoms" required /></div>
            <div className="fld"><label htmlFor="n">Nom</label><input className="in" id="n" name="nom" required /></div>
            <div className="fld"><label htmlFor="e">Adresse e-mail professionnelle</label><input className="in" id="e" name="email" type="email" required /></div>
            <div className="fld"><label htmlFor="f">Fonction</label><input className="in" id="f" name="fonction" /></div>
            <div className="fld"><label htmlFor="s">Structure</label><select className="in" id="s" name="structureId">{sts.map((s) => <option key={s.id} value={s.id}>{s.sigle} · {s.libelle}</option>)}</select></div>
            <div className="fld"><label htmlFor="sup">Supérieur principal</label><select className="in" id="sup" name="supervisorId" defaultValue=""><option value="">Aucun</option>{choix.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.sigle})</option>)}</select></div>
          </div>
          <button className="btn">Créer et envoyer l'invitation</button>
        </form>
      </details>
      <form className="tools"><input className="in" name="q" defaultValue={sp.q} placeholder="Rechercher par nom ou e-mail" aria-label="Rechercher" /><button className="btn sec">Rechercher</button></form>
      {!sp.q && L.length > affiches.length && <p style={{ color: "var(--mut)", fontSize: 13 }}>{affiches.length} premiers comptes affichés : utilisez la recherche pour trouver une personne.</p>}
      {affiches.map(({ u, sigle, sup, roles, observateurs }) => (
        <details key={u.id} className="card" style={{ marginBottom: 8, padding: "10px 14px" }}>
          <summary style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", cursor: "pointer" }}>
            <b style={{ fontWeight: 600 }}>{u.prenoms} {u.nom}</b><span style={{ color: "var(--mut)", fontSize: 13 }}>{u.fonction} · {sigle}</span>
            {roles.map((r) => <span key={r} className="chip b">{LIBELLES_ROLE[r]}</span>)}{!u.actif && <span className="chip r">Désactivé</span>}{!u.passwordHash && <span className="chip y">Invitation en attente</span>}
          </summary>
          <div className="grid2" style={{ marginTop: 12 }}>
            <form action={A.modifierUtilisateur.bind(null, u.id, retour)}>
              <p style={{ margin: "0 0 8px", fontSize: 13, color: "var(--mut)" }}>{u.email} · supérieur actuel : {sup ?? "aucun"}</p>
              <div className="fld"><label htmlFor={`f-${u.id}`}>Fonction</label><input className="in" id={`f-${u.id}`} name="fonction" defaultValue={u.fonction} /></div>
              <div className="fld"><label htmlFor={`s-${u.id}`}>Structure</label><select className="in" id={`s-${u.id}`} name="structureId" defaultValue={u.structureId}>{sts.map((s) => <option key={s.id} value={s.id}>{s.sigle}</option>)}</select></div>
              <div className="fld"><label htmlFor={`sup-${u.id}`}>Supérieur principal</label><select className="in" id={`sup-${u.id}`} name="supervisorId" defaultValue={u.supervisorId ?? ""}><option value="">Aucun</option>{choix.filter((c) => c.id !== u.id).map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.sigle})</option>)}</select></div>
              <label style={{ display: "flex", gap: 8, marginBottom: 10 }}><input type="checkbox" name="actif" value="1" defaultChecked={u.actif} /> Compte actif</label>
              <button className="btn sm">Enregistrer</button>
            </form>
            <div>
              <h3 style={{ fontSize: 14, margin: "0 0 8px" }}>Rôles</h3>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>{ROLES.map((r) => <form key={r} action={A.basculerRole.bind(null, u.id, r, !roles.includes(r), retour)}><button className={`btn sm ${roles.includes(r) ? "" : "sec"}`}>{roles.includes(r) ? "✓ " : "+ "}{LIBELLES_ROLE[r]}</button></form>)}</div>
              <h3 style={{ fontSize: 14, margin: "0 0 8px" }}>Observateurs</h3>
              {observateurs.map((o) => <div key={o.id} className="prow"><div><b>{o.nom}</b><span>{o.cascade ? "voit aussi son équipe" : "voit cette personne seulement"}</span></div><form action={A.retirerObservateur.bind(null, u.id, o.id, retour)}><button className="btn ghost sm" aria-label="Retirer">✕</button></form></div>)}
              <form action={A.ajouterObservateur.bind(null, u.id, retour)} style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}><select className="in" name="viewerId" aria-label="Observateur" style={{ flex: 1, minWidth: 180 }}>{choix.filter((c) => c.id !== u.id).map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.sigle})</option>)}</select><label style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 13 }}><input type="checkbox" name="cascade" value="1" /> et son équipe</label><button className="btn sec sm">Ajouter</button></form>
              {!u.passwordHash && <form action={A.renvoyerInvitation.bind(null, u.id, retour)} style={{ marginTop: 12 }}><button className="btn ghost sm">Renvoyer l'invitation</button></form>}
            </div>
          </div>
        </details>
      ))}
    </>
  );
}
