import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/server/db/client";
import { taches } from "@/server/db/schema";
import { exigerUtilisateur } from "@/server/auth/session";
import { acteurDe } from "@/server/web/actions";
import { detailTache } from "@/server/modules/taches/service";
import { ErreurMetier } from "@/server/core/errors";
import { LIBELLES_MOTIF, LIBELLES_ORIGINE, LIBELLES_PRIORITE, LIBELLES_STATUT, estOuverte } from "@/server/modules/taches/regles";
import { aujourdhui, dateFr, dateHeureFr, ecartJours, jourDe } from "@/lib/dates";
import { Chip, EnTete, Flash } from "@/components/ui";
import { COUL_PRIO, COUL_STATUT } from "../composants";
import * as A from "../actions";

export default async function FicheTache({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params, sp = await searchParams;
  const u = await exigerUtilisateur();
  let d;
  try { d = await detailTache(acteurDe(u), id); } catch (e) { if (e instanceof ErreurMetier) notFound(); throw e; }
  const { tache: t, droits } = d;
  const enRetard = estOuverte(t.statut) && t.echeance < aujourdhui();
  const attente = d.reports.find((r) => r.r.statut === "en_attente");
  const nbReports = d.reports.filter((r) => r.r.statut === "approuve").length;
  const memeEspace = droits.modifier ? await db.select({ id: taches.id, titre: taches.titre }).from(taches).where(and(eq(taches.espaceId, t.espaceId), ne(taches.id, t.id), eq(taches.privee, false))).limit(80) : [];
  const motifs = Object.entries(LIBELLES_MOTIF).filter(([k]) => k !== "erreur_saisie");
  return (
    <>
      <EnTete titre={t.titre} sousTitre={<>{d.espace.nom}{t.reference ? ` · ${t.reference}` : ""}</>} retour="/taches" />
      <Flash sp={sp} />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {enRetard && <Chip c="r">En retard de {ecartJours(aujourdhui(), t.echeance)} j</Chip>}
        <Chip c={COUL_STATUT[t.statut]}>{LIBELLES_STATUT[t.statut]}</Chip><Chip c={COUL_PRIO[t.priorite]}>{LIBELLES_PRIORITE[t.priorite]}</Chip>
        <Chip>{LIBELLES_ORIGINE[t.origine]}</Chip>{t.privee && <Chip>Privée</Chip>}{nbReports > 0 && <Chip c="o">{nbReports} report{nbReports > 1 ? "s" : ""}</Chip>}
        {t.recurrence && <Chip c="g">{(t.recurrence as { frequence: string }).frequence === "hebdomadaire" ? "Chaque semaine" : "Chaque mois"}</Chip>}
      </div>
      {attente && <div className="flash err" style={{ background: "var(--ys)", color: "var(--ink)" }}>
        <b>Demande de report en attente</b> de {attente.demandeur} : du {dateFr(attente.r.ancienneDate)} au {dateFr(attente.r.nouvelleDate)} · {LIBELLES_MOTIF[attente.r.motif]}{attente.r.commentaire ? ` – ${attente.r.commentaire}` : ""}
        {droits.superieur && <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <form action={A.deciderReport.bind(null, attente.r.id, `/taches/${t.id}`)}><input type="hidden" name="decision" value="approuver" /><button className="btn sm">Approuver</button></form>
          <form action={A.deciderReport.bind(null, attente.r.id, `/taches/${t.id}`)} style={{ display: "flex", gap: 6 }}><input type="hidden" name="decision" value="refuser" /><input className="in" name="motif" placeholder="Motif du refus" style={{ minHeight: 32 }} /><button className="btn sec sm">Refuser</button></form>
        </div>}
      </div>}

      <div className="grid3">
        <div className="stack">
          <div className="card"><h2>Traçabilité des dates</h2>
            <div className="dates">
              <div><span>Création</span><b>{dateHeureFr(t.createdAt)}</b></div>
              <div><span>Assignation</span><b>{dateFr(t.assigneeLe)}</b></div>
              <div><span>Démarrage effectif</span><b>{dateFr(t.demarreeLe)}</b></div>
              <div><span>Échéance initiale</span><b>{dateFr(t.echeanceInitiale)}</b></div>
              <div><span>Échéance en vigueur</span><b className={enRetard ? "late" : ""}>{dateFr(t.echeance)}</b></div>
              <div><span>Clôture</span><b>{dateHeureFr(t.clotureeAt)}</b>{t.clotureeAt && <small style={{ display: "block", color: jourDe(t.clotureeAt)! <= t.echeanceInitiale ? "var(--pri)" : "var(--r)" }}>{jourDe(t.clotureeAt)! <= t.echeanceInitiale ? "Dans le délai initial" : "Après l'échéance initiale"}</small>}</div>
            </div>
            {t.description && <p style={{ marginBottom: 0 }}>{t.description}</p>}
          </div>

          {droits.modifier && t.statut !== "annulee" && <div className="card"><h2>Mettre à jour</h2>
            <div className="grid2">
              <form action={A.statut.bind(null, t.id)} className="fld"><label htmlFor="st">Statut</label><div style={{ display: "flex", gap: 6 }}><select className="in" id="st" name="statut" defaultValue={t.statut}>{Object.entries(LIBELLES_STATUT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn sec">OK</button></div></form>
              {!d.sousTaches.length && <form action={A.avancement.bind(null, t.id)} className="fld"><label htmlFor="av">Avancement ({t.avancement} %)</label><div style={{ display: "flex", gap: 6 }}><select className="in" id="av" name="avancement" defaultValue={t.avancement}>{[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v) => <option key={v} value={v}>{v} %</option>)}</select><button className="btn sec">OK</button></div></form>}
            </div>
            {estOuverte(t.statut) && <div style={{ display: "grid", gap: 12 }}>
              {t.privee && droits.responsable && <form action={A.replanifier.bind(null, t.id)} style={{ display: "flex", gap: 8, alignItems: "end" }}><div className="fld" style={{ margin: 0, flex: 1 }}><label htmlFor="rp">Replanifier (tâche privée)</label><input className="in" id="rp" type="date" name="date" defaultValue={t.echeance} /></div><button className="btn sec">Enregistrer</button></form>}
              {!t.privee && droits.responsable && !droits.superieur && !attente && <details className="box"><summary>Demander un report à mon supérieur</summary>
                <form action={A.demanderReport.bind(null, t.id)} style={{ marginTop: 10 }}><div className="grid2"><div className="fld"><label htmlFor="nd">Nouvelle échéance souhaitée</label><input className="in" id="nd" type="date" name="date" min={t.echeance} required /></div><div className="fld"><label htmlFor="mo">Motif</label><select className="in" id="mo" name="motif">{motifs.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div></div><div className="fld"><label htmlFor="co">Précision</label><textarea className="in" id="co" name="commentaire" /></div><button className="btn">Envoyer la demande</button></form></details>}
              {droits.superieur && !t.privee && <details className="box"><summary>Modifier l'échéance (supérieur)</summary>
                <form action={A.reporter.bind(null, t.id)} style={{ marginTop: 10 }}><div className="grid2"><div className="fld"><label htmlFor="sd">Nouvelle échéance</label><input className="in" id="sd" type="date" name="date" required /></div><div className="fld"><label htmlFor="sm">Motif</label><select className="in" id="sm" name="motif">{motifs.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div></div><button className="btn">Enregistrer le report</button></form>
                <form action={A.corrigerInitiale.bind(null, t.id)} style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}><p style={{ margin: "0 0 8px", fontSize: 13, color: "var(--mut)" }}>Correction de l'échéance initiale, en cas d'erreur de saisie uniquement : elle sert de référence aux indicateurs.</p><div className="grid2"><div className="fld"><label htmlFor="ci">Échéance initiale corrigée</label><input className="in" id="ci" type="date" name="date" defaultValue={t.echeanceInitiale} required /></div><div className="fld"><label htmlFor="cj">Justification</label><input className="in" id="cj" name="justification" required /></div></div><button className="btn sec">Corriger</button></form></details>}
            </div>}
            {droits.responsable && estOuverte(t.statut) && <form action={A.visibilite.bind(null, t.id, !t.privee)} style={{ marginTop: 10 }}><button className="btn ghost sm">{t.privee ? "Rendre visible par mes supérieurs" : "Rendre privée"}</button></form>}
          </div>}

          <div className="card"><h2>Sous-tâches <small>{d.sousTaches.filter((s) => s.faite).length}/{d.sousTaches.length}</small></h2>
            {d.sousTaches.map((s) => <div key={s.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "4px 0" }}>
              {droits.modifier ? <form action={A.cocher.bind(null, t.id, s.id, !s.faite)}><button className="btn ghost sm" aria-label={s.faite ? "Rouvrir" : "Terminer"}>{s.faite ? "☑" : "☐"}</button></form> : <span>{s.faite ? "☑" : "☐"}</span>}
              <span style={{ flex: 1, textDecoration: s.faite ? "line-through" : undefined, color: s.faite ? "var(--mut)" : undefined }}>{s.libelle}</span>
              {droits.modifier && <form action={A.supprimerSousTache.bind(null, t.id, s.id)}><button className="btn ghost sm" aria-label="Supprimer">✕</button></form>}
            </div>)}
            {droits.modifier && <form action={A.sousTache.bind(null, t.id)} style={{ display: "flex", gap: 8, marginTop: 6 }}><input className="in" name="libelle" placeholder="Ajouter une sous-tâche" aria-label="Nouvelle sous-tâche" /><button className="btn sec">Ajouter</button></form>}
          </div>

          <div className="card"><h2>Commentaires</h2>
            {d.commentaires.map((c) => <p key={c.c.id} style={{ margin: "0 0 10px" }}><b>{c.auteur}</b> <small style={{ color: "var(--mut)" }}>{dateHeureFr(c.c.createdAt)}</small><br />{c.c.texte}</p>)}
            <form action={A.commentaire.bind(null, t.id)} style={{ display: "flex", gap: 8 }}><input className="in" name="texte" placeholder="Ajouter un commentaire" aria-label="Commentaire" required /><button className="btn">Envoyer</button></form>
          </div>
        </div>

        <div className="stack">
          <div className="card"><h2>Personnes</h2>
            <div className="prow"><div><span>Responsable</span><b>{d.responsable.nom}</b><span>{d.responsable.fonction}</span></div></div>
            <div className="prow"><div><span>Créée par</span><b>{d.createur.nom}</b></div></div>
            <div className="prow"><div><span>Contributeurs</span><b>{d.contributeurs.map((c) => c.nom).join(", ") || "–"}</b></div></div>
          </div>
          <div className="card"><h2>Dépendances</h2>
            {d.deps.map((x) => <div key={x.id} className="prow"><div><span>Attend</span><Link href={`/taches/${x.id}`}>{x.titre}</Link></div><Chip c={COUL_STATUT[x.statut]}>{LIBELLES_STATUT[x.statut]}</Chip>{droits.modifier && <form action={A.retirerDependance.bind(null, t.id, x.id)}><button className="btn ghost sm" aria-label="Retirer">✕</button></form>}</div>)}
            {d.suivantes.length > 0 && <p style={{ fontSize: 13, color: "var(--mut)" }}>Attendent celle-ci : {d.suivantes.map((x) => x.titre).join(", ")}</p>}
            {!d.deps.length && <p style={{ color: "var(--mut)", margin: "0 0 8px", fontSize: 13.5 }}>Aucune dépendance.</p>}
            {droits.modifier && memeEspace.length > 0 && <form action={A.dependance.bind(null, t.id)} style={{ display: "flex", gap: 6 }}><select className="in" name="dependDeId" aria-label="Tâche préalable">{memeEspace.map((x) => <option key={x.id} value={x.id}>{x.titre}</option>)}</select><button className="btn sec sm">Ajouter</button></form>}
          </div>
          <div className="card"><h2>Pièces jointes</h2>
            {d.fichiers.map((f) => <div key={f.f.id} className="prow"><div><a href={`/api/fichiers/${f.f.id}`}>{f.f.nom}</a><span style={{ display: "block" }}>{Math.max(1, Math.round(f.f.taille / 1024))} Ko · {f.auteur} · {dateFr(jourDe(f.f.createdAt))}</span></div></div>)}
            <form action={A.joindre.bind(null, t.id)} style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}><input type="file" name="fichier" required aria-label="Fichier" /><button className="btn sec sm">Joindre</button></form>
          </div>
          {d.reports.length > 0 && <div className="card"><h2>Historique des échéances</h2>
            {d.reports.map((r) => <div key={r.r.id} className="prow"><div><b>{dateFr(r.r.ancienneDate)} → {dateFr(r.r.nouvelleDate)}</b><span>{LIBELLES_MOTIF[r.r.motif]} · {r.demandeur} · {dateHeureFr(r.r.createdAt)}{r.decideur ? ` · décidé par ${r.decideur}` : ""}</span></div><Chip c={r.r.statut === "approuve" ? "g" : r.r.statut === "refuse" ? "r" : "b"}>{{ en_attente: "En attente", approuve: "Approuvé", refuse: "Refusé", remplace: "Remplacé" }[r.r.statut]}</Chip></div>)}
          </div>}
          <div className="card"><h2>Historique</h2><ul className="tl">{d.historique.map((h) => <li key={h.h.id}>{h.h.texte}<br /><small>{h.auteur ?? "Système"} · {dateHeureFr(h.h.at)}</small></li>)}</ul></div>
        </div>
      </div>
    </>
  );
}
