import Link from "next/link";
import { aujourdhui, dateFr, ecartJours, jourDe } from "@/lib/dates";
import { LIBELLES_PRIORITE, LIBELLES_STATUT, estOuverte } from "@/server/modules/taches/regles";
import type { listerTaches } from "@/server/modules/taches/service";

export type LigneTache = Awaited<ReturnType<typeof listerTaches>>[number];
export const COUL_STATUT: Record<string, string> = { a_faire: "", en_cours: "b", bloquee: "y", terminee: "g", annulee: "" };
export const COUL_PRIO: Record<string, string> = { critique: "r", haute: "o", normale: "", basse: "" };

export function Echeance({ t }: { t: Pick<LigneTache, "statut" | "echeance" | "clotureeAt"> }) {
  if (t.statut === "terminee") return <span>Clôturée le {dateFr(jourDe(t.clotureeAt))}</span>;
  if (!estOuverte(t.statut)) return <span>–</span>;
  const d = ecartJours(t.echeance, aujourdhui());
  return d < 0 ? <span className="late">En retard de {-d} j</span> : d === 0 ? <span className="late" style={{ color: "var(--y)" }}>Aujourd'hui</span> : <span>{dateFr(t.echeance)}</span>;
}

export function Badges({ t }: { t: LigneTache }) {
  return <>
    {t.privee && <span className="badge" title="Tâche privée">privée</span>}
    {t.nbReports > 0 && <span className="badge o" title="Reports accordés">↻{t.nbReports}</span>}
    {t.reportEnAttente && <span className="badge b" title="Demande de report en attente">report ?</span>}
    {t.sousTaches > 0 && <span className="badge" title="Sous-tâches terminées">{t.sousTachesFaites}/{t.sousTaches}</span>}
    {t.attend > 0 && estOuverte(t.statut) && <span className="badge y" title="Attend une autre tâche">attend {t.attend}</span>}
    {t.recurrence && <span className="badge g" title="Tâche récurrente">{(t.recurrence as { frequence: string }).frequence === "hebdomadaire" ? "hebdo" : "mensuelle"}</span>}
  </>;
}

export function LigneT({ t, avecResponsable }: { t: LigneTache; avecResponsable?: boolean }) {
  return (
    <Link href={`/taches/${t.id}`} className="trow">
      <div><b style={{ fontWeight: 500 }}>{t.titre}</b><Badges t={t} /><small>{t.espaceNom}{avecResponsable ? ` · ${t.responsableNom}` : ""}</small></div>
      <span className="hide-m"><span className={`chip ${COUL_PRIO[t.priorite]}`}>{LIBELLES_PRIORITE[t.priorite]}</span></span>
      <span className="hide-m"><span className={`chip ${COUL_STATUT[t.statut]}`}>{LIBELLES_STATUT[t.statut]}</span></span>
      <span style={{ fontSize: 12.5, whiteSpace: "nowrap", textAlign: "right" }}><Echeance t={t} /></span>
    </Link>
  );
}
