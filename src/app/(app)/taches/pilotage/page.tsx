import Link from "next/link";
import { exigerUtilisateur } from "@/server/auth/session";
import { acteurDe } from "@/server/web/actions";
import { tableauDeBord } from "@/server/modules/taches/service";
import { LIBELLES_MOTIF } from "@/server/modules/taches/regles";
import { EnTete, Kpi, pct } from "@/components/ui";

export const metadata = { title: "Tableau de bord des tâches" };
const cl = (v: number | null, bon: number, moyen: number, inverse = false) => v == null ? "h0" : inverse ? (v <= bon ? "hg" : v <= moyen ? "hy" : "hr") : (v >= bon ? "hg" : v >= moyen ? "hy" : "hr");

export default async function Pilotage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const sem = sp.semaines === "4" ? 4 : 12;
  const tb = await tableauDeBord(acteurDe(u), sem);
  const s = tb.total, mx = Math.max(1, ...tb.flux.map((f) => Math.max(f.assignees, f.cloturees))), mm = Math.max(1, ...tb.motifs.map((m) => m.n));
  return (
    <>
      <EnTete titre={tb.global ? "Pilotage du ministère" : "Tableau de bord de mon équipe"} sousTitre={`${tb.global ? "Toutes les directions" : "Votre périmètre"} · ${sem} dernières semaines pour les indicateurs de clôture`}
        actions={<div className="seg"><Link href="?semaines=4" aria-current={sem === 4 ? "true" : undefined}>4 semaines</Link><Link href="?semaines=12" aria-current={sem === 12 ? "true" : undefined}>12 semaines</Link></div>} />
      <div className="kpis"><Kpi v={s.ouvertes} l="tâches ouvertes" c="b" /><Kpi v={s.enRetard} l="en retard" c="r" /><Kpi v={s.cloturees} l="clôturées sur la période" c="g" /><Kpi v={pct(s.tauxInitial)} l="à l'échéance initiale" /><Kpi v={pct(s.tauxRevise)} l="à l'échéance révisée" /><Kpi v={s.reportsParTache?.toFixed(2) ?? "–"} l="reports par tâche" c="y" /></div>
      <div className="card" style={{ marginBottom: 16 }}><h2>{tb.global ? "Exécution par direction" : "Exécution par collaborateur direct (avec son équipe)"}</h2>
        <div className="scroll"><table className="hm"><thead><tr><th>{tb.global ? "Direction" : "Collaborateur"}</th><th>Ouvertes</th><th>En retard</th><th>Clôturées</th><th>À l'échéance initiale</th><th>À l'échéance révisée</th><th>Retard moyen</th><th>Reports / tâche</th><th>Âge moyen</th></tr></thead>
          <tbody>{tb.groupes.map((g) => { const i = g.ind, lr = i.ouvertes ? i.enRetard / i.ouvertes : null; return <tr key={g.cle}><td>{g.libelle}</td><td className="h0">{i.ouvertes}</td><td className={cl(lr, 0.1, 0.3, true)}>{i.enRetard}</td><td className="h0">{i.cloturees}</td><td className={cl(i.tauxInitial, 0.8, 0.6)}>{pct(i.tauxInitial)}</td><td className={cl(i.tauxRevise, 0.9, 0.75)}>{pct(i.tauxRevise)}</td><td className={cl(i.retardMoyen, 3, 7, true)}>{i.retardMoyen == null ? "–" : `${Math.round(i.retardMoyen)} j`}</td><td className={cl(i.reportsParTache, 0.2, 0.5, true)}>{i.reportsParTache?.toFixed(2) ?? "–"}</td><td className={cl(i.ageMoyen, 15, 30, true)}>{i.ageMoyen == null ? "–" : `${Math.round(i.ageMoyen)} j`}</td></tr>; })}</tbody></table></div>
        <p style={{ fontSize: 12.5, color: "var(--mut)", margin: "10px 0 0" }}>L'écart entre « échéance initiale » et « échéance révisée » montre si les délais sont tenus réellement ou grâce aux reports.</p>
      </div>
      <div className="grid3">
        <div className="card"><h2>Flux hebdomadaire <small>tâches assignées et clôturées</small></h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(12,minmax(0,1fr))", gap: 6, alignItems: "end", height: 170 }}>
            {tb.flux.map((f) => <div key={f.semaine} title={`Semaine au ${f.semaine.split("-").reverse().join("/")} : ${f.assignees} assignées, ${f.cloturees} clôturées`} style={{ display: "flex", gap: 2, alignItems: "flex-end", height: "100%" }}><i style={{ flex: 1, height: `${(f.assignees / mx) * 100}%`, background: "#9fb3a8", borderRadius: "3px 3px 0 0", minHeight: 2 }} /><i style={{ flex: 1, height: `${(f.cloturees / mx) * 100}%`, background: "var(--pri)", borderRadius: "3px 3px 0 0", minHeight: 2 }} /></div>)}
          </div>
          <p style={{ fontSize: 12.5, color: "var(--mut)" }}>Gris : assignées · vert : clôturées · une colonne par semaine</p>
        </div>
        <div className="card"><h2>Motifs de report</h2><div className="bars">{tb.motifs.map((m) => <div className="bar" key={m.motif}><span>{LIBELLES_MOTIF[m.motif]}</span><div className="meter"><i style={{ width: `${(m.n / mm) * 100}%`, background: "var(--o)" }} /></div><em>{m.n}</em></div>)}{!tb.motifs.length && <p className="empty">Aucun report.</p>}</div></div>
      </div>
    </>
  );
}
