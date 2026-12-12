import Link from "next/link";
import { exigerUtilisateur } from "@/server/auth/session";
import { acteurDe } from "@/server/web/actions";
import { demandesReportATraiter, indicateursEquipe } from "@/server/modules/taches/service";
import { LIBELLES_MOTIF } from "@/server/modules/taches/regles";
import { dateFr } from "@/lib/dates";
import { EnTete, Flash, pct } from "@/components/ui";
import { deciderReport } from "../actions";

export const metadata = { title: "Mon équipe" };

export default async function Equipe({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const a = acteurDe(u);
  const [att, eq] = await Promise.all([demandesReportATraiter(a), indicateursEquipe(a, 12)]);
  const max = Math.max(1, ...eq.map((x) => x.charge));
  return (
    <>
      <EnTete titre="Mon équipe" sousTitre={`${eq.length} personne(s) dans votre périmètre`} />
      <Flash sp={sp} />
      <div className="card" style={{ marginBottom: 16 }}><h2>Demandes de report à traiter <small>{att.length}</small></h2>
        {att.length ? <div className="scroll"><table className="t mob"><thead><tr><th>Tâche</th><th className="hide-m">Demandé par</th><th className="hide-m">Échéance</th><th className="hide-m">Demandée</th><th className="hide-m">Motif</th><th /></tr></thead>
          <tbody>{att.map((x) => <tr key={x.report.id}><td><Link href={`/taches/${x.tacheId}`}>{x.titre}</Link><small>{x.nbReports} report(s) déjà accordé(s)</small></td><td className="hide-m">{x.responsable}</td><td className="hide-m">{dateFr(x.report.ancienneDate)}</td><td className="hide-m"><b>{dateFr(x.report.nouvelleDate)}</b></td><td className="hide-m">{LIBELLES_MOTIF[x.report.motif]}<small>{x.report.commentaire}</small></td>
            <td style={{ whiteSpace: "nowrap" }}><form action={deciderReport.bind(null, x.report.id, "/taches/equipe")} style={{ display: "inline" }}><input type="hidden" name="decision" value="approuver" /><button className="btn sm">Approuver</button></form> <form action={deciderReport.bind(null, x.report.id, "/taches/equipe")} style={{ display: "inline" }}><input type="hidden" name="decision" value="refuser" /><button className="btn sec sm">Refuser</button></form></td></tr>)}</tbody></table></div>
          : <p className="empty">Aucune demande en attente.</p>}
      </div>
      <div className="card flush"><div className="scroll"><table className="t mob"><thead><tr><th>Collaborateur</th><th className="n">Ouvertes</th><th className="n">En retard</th><th className="n hide-m">Clôturées (12 sem.)</th><th className="n hide-m">À l'échéance initiale</th><th className="n hide-m">Reports / tâche</th><th className="n hide-m">Privées</th><th className="hide-m">Charge</th></tr></thead>
        <tbody>{eq.map((x) => <tr key={x.id}><td><Link href={`/taches?perimetre=tout&q=${encodeURIComponent(x.nom)}`}>{x.nom}</Link><small>{x.fonction} · {x.sigle}{x.direct ? " · rattachement direct" : ""}</small></td><td className="n">{x.ind.ouvertes}</td><td className={`n ${x.ind.enRetard ? "late" : ""}`}>{x.ind.enRetard}</td><td className="n hide-m">{x.ind.cloturees}</td><td className="n hide-m">{pct(x.ind.tauxInitial)}</td><td className="n hide-m">{x.ind.reportsParTache?.toFixed(1) ?? "–"}</td><td className="n hide-m">{x.ind.privees}</td>
          <td className="hide-m" style={{ minWidth: 110 }}><div className="meter" title={`Charge pondérée : ${x.charge}`}><i style={{ width: `${(x.charge / max) * 100}%`, background: x.charge / max > 0.75 ? "var(--r)" : x.charge / max > 0.45 ? "#d9a400" : "var(--pri)" }} /></div></td></tr>)}</tbody></table></div></div>
    </>
  );
}
