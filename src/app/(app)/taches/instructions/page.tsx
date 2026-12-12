import Link from "next/link";
import { exigerUtilisateur, aRole } from "@/server/auth/session";
import { acteurDe } from "@/server/web/actions";
import { listerTaches } from "@/server/modules/taches/service";
import { aujourdhui, jourDe } from "@/lib/dates";
import { estOuverte } from "@/server/modules/taches/regles";
import { EnTete, Flash, Kpi, pct } from "@/components/ui";
import { LigneT } from "../composants";

export const metadata = { title: "Instructions" };

export default async function Instructions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const L = (await listerTaches(acteurDe(u))).filter((t) => t.origine === "instruction");
  const T = aujourdhui(), closes = L.filter((t) => t.statut === "terminee");
  return (
    <>
      <EnTete titre="Instructions" sousTitre="Instructions de la Ministre et du cabinet : priorité maximale, jamais privées, reports décidés par l'émetteur." actions={aRole(u, "superviseur_general") && <Link href="/taches/nouvelle?instruction=1" className="btn">+ Nouvelle instruction</Link>} />
      <Flash sp={sp} />
      <div className="kpis"><Kpi v={L.length} l="instructions" /><Kpi v={L.filter((t) => estOuverte(t.statut)).length} l="en cours" c="b" /><Kpi v={L.filter((t) => estOuverte(t.statut) && t.echeance < T).length} l="en retard" c="r" /><Kpi v={pct(closes.length ? closes.filter((t) => jourDe(t.clotureeAt)! <= t.echeanceInitiale).length / closes.length : null)} l="exécutées dans le délai initial" c="g" /></div>
      {L.sort((a, b) => Number(estOuverte(b.statut)) - Number(estOuverte(a.statut)) || a.echeance.localeCompare(b.echeance)).map((t) => <LigneT key={t.id} t={t} avecResponsable />)}
      {!L.length && <div className="card empty">Aucune instruction dans votre périmètre.</div>}
    </>
  );
}
