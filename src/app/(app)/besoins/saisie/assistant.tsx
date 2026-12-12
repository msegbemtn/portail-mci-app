"use client";
import { useMemo, useState, useTransition } from "react";
import { enregistrerSaisie } from "../actions";

type Ligne = { materielCode: string | null; libelleLibre: string | null; quantite: number; nature: string; priorite: string; usage: string; precisions: string };
type Props = {
  campagneId: number;
  catalogue: { code: string; libelle: string; categorie: string; justification: boolean }[];
  categories: Record<string, string>; equipements: string[]; etats: Record<string, string>;
  natures: Record<string, string>; priorites: Record<string, string>; usages: Record<string, string>;
  initial: { equipementActuel: Record<string, string>; justification: string; observations: string; lignes: Ligne[] } | null;
};

/** Assistant de saisie en 3 étapes : équipement actuel, matériel demandé, validation. */
export function Assistant(p: Props) {
  const [etape, setEtape] = useState(0);
  const [actuel, setActuel] = useState<Record<string, string>>(p.initial?.equipementActuel ?? {});
  const [lignes, setLignes] = useState<Record<string, Ligne>>(() => Object.fromEntries((p.initial?.lignes ?? []).filter((l) => l.materielCode).map((l) => [l.materielCode!, l])));
  const [autres, setAutres] = useState<Ligne[]>((p.initial?.lignes ?? []).filter((l) => !l.materielCode));
  const [justif, setJustif] = useState(p.initial?.justification ?? "");
  const [obs, setObs] = useState(p.initial?.observations ?? "");
  const [certif, setCertif] = useState(false);
  const [q, setQ] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, start] = useTransition();
  const lib = useMemo(() => new Map(p.catalogue.map((m) => [m.code, m])), [p.catalogue]);

  const toutes = (): Ligne[] => [...Object.values(lignes), ...autres.filter((a) => a.libelleLibre?.trim())];
  const setQte = (code: string, n: number) => setLignes((L) => { const x = { ...L }; if (n <= 0) delete x[code]; else x[code] = { ...(x[code] ?? { materielCode: code, libelleLibre: null, nature: "", priorite: "", usage: "individuel", precisions: "" }), quantite: Math.min(999, n) }; return x; });
  const setChamp = (code: string, k: keyof Ligne, v: string) => setLignes((L) => ({ ...L, [code]: { ...L[code], [k]: v } }));

  function valider(e: number): string {
    if (e === 0) { const m = p.equipements.filter((x) => !actuel[x]); if (m.length) return `Renseignez l'état de : ${m.join(", ")}.`; }
    if (e === 1) {
      const L = toutes();
      if (!L.length) return "Sélectionnez au moins un matériel.";
      const inc = L.filter((l) => !l.nature || !l.priorite); if (inc.length) return `Précisez la nature et la priorité pour : ${inc.map((l) => l.materielCode ? lib.get(l.materielCode)?.libelle : l.libelleLibre).join(", ")}.`;
      const j = L.filter((l) => l.materielCode && lib.get(l.materielCode)?.justification && !l.precisions.trim()); if (j.length) return `Justification obligatoire pour : ${j.map((l) => lib.get(l.materielCode!)?.libelle).join(", ")}.`;
    }
    if (e === 2) { if (!justif.trim()) return "La justification est obligatoire."; if (!certif) return "Cochez la case de certification."; }
    return "";
  }
  const suivant = () => { const m = valider(etape); setErreur(m); if (!m) { setEtape(etape + 1); window.scrollTo({ top: 0 }); } };
  const envoyer = (env: boolean) => {
    if (env) { const m = valider(2); if (m) { setErreur(m); return; } }
    const payload = JSON.stringify({ equipementActuel: actuel, lignes: toutes().map((l) => ({ ...l, materielCode: l.materielCode, libelleLibre: l.materielCode ? null : l.libelleLibre })), justification: justif, observations: obs });
    start(async () => { const r = await enregistrerSaisie(p.campagneId, payload, env); if (r?.erreur) setErreur(r.erreur); });
  };
  const seg = (code: string, k: keyof Ligne, opts: Record<string, string>, val: string, label: string, setter: (v: string) => void) => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }} role="radiogroup" aria-label={label}>
      <b style={{ fontSize: 12.5, color: "var(--mut)", width: 64 }}>{label}</b>
      {Object.entries(opts).map(([v, l]) => <button type="button" key={v} role="radio" aria-checked={val === v} onClick={() => setter(v)} className="chip" style={{ cursor: "pointer", padding: "5px 11px", fontSize: 13, ...(val === v ? { background: v === "urgente" ? "var(--r)" : "var(--pri)", color: "#fff", borderColor: "transparent" } : {}) }}>{l}</button>)}
    </div>
  );
  const n = toutes().reduce((a, l) => a + l.quantite, 0);

  return (
    <div className="card" style={{ maxWidth: 900 }}>
      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>{["Équipement actuel", "Matériel demandé", "Validation"].map((t, i) => <div key={t} style={{ flex: 1, fontSize: 13, color: i === etape ? "var(--ink)" : "var(--mut)", fontWeight: i === etape ? 600 : 400 }}><div style={{ height: 5, borderRadius: 3, background: i <= etape ? "var(--pri)" : "var(--line)", marginBottom: 6 }} />{i + 1}. {t}</div>)}</div>

      {etape === 0 && <div className="scroll"><table className="t"><thead><tr><th>Équipement</th>{Object.values(p.etats).map((e) => <th key={e} style={{ textAlign: "center" }}>{e}</th>)}</tr></thead>
        <tbody>{p.equipements.map((eq) => <tr key={eq}><td>{eq}</td>{Object.keys(p.etats).map((k) => <td key={k} style={{ textAlign: "center" }}><input type="radio" name={eq} checked={actuel[eq] === k} onChange={() => setActuel({ ...actuel, [eq]: k })} aria-label={`${eq} : ${p.etats[k]}`} style={{ width: 20, height: 20, accentColor: "var(--pri)" }} /></td>)}</tr>)}</tbody></table></div>}

      {etape === 1 && <>
        <div className="tools"><input className="in" type="search" placeholder="Rechercher un matériel" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un matériel" /><span style={{ color: "var(--mut)", fontSize: 14 }}>{toutes().length} article(s) · {n} unité(s)</span></div>
        {Object.entries(p.categories).map(([cat, titre]) => {
          const items = p.catalogue.filter((m) => m.categorie === cat && (!q || m.libelle.toLowerCase().includes(q.toLowerCase())));
          if (!items.length) return null;
          return <section key={cat}><h3 style={{ fontSize: 15, margin: "16px 0 6px" }}>{titre}</h3>{items.map((m) => { const l = lignes[m.code]; return (
            <div key={m.code} style={{ border: "1px solid", borderColor: l ? "var(--pri)" : "var(--line)", background: l ? "var(--prs)" : "var(--sf)", borderRadius: 10, marginTop: 6 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 6px 6px 12px" }}>
                <span style={{ flex: 1, fontWeight: 500 }}>{m.libelle}</span>
                <div style={{ display: "flex", alignItems: "center", border: "1px solid var(--line)", borderRadius: 9, background: "var(--sf)" }}>
                  <button type="button" className="btn ghost sm" onClick={() => setQte(m.code, (l?.quantite ?? 0) - 1)} aria-label={`Retirer un ${m.libelle}`}>−</button>
                  <input value={l?.quantite ?? 0} onChange={(e) => setQte(m.code, Number(e.target.value) || 0)} inputMode="numeric" aria-label={`Quantité ${m.libelle}`} style={{ width: 44, textAlign: "center", border: 0, background: "none" }} />
                  <button type="button" className="btn ghost sm" onClick={() => setQte(m.code, (l?.quantite ?? 0) + 1)} aria-label={`Ajouter un ${m.libelle}`}>+</button>
                </div>
              </div>
              {l && <div style={{ padding: "4px 12px 12px", display: "grid", gap: 8 }}>
                {seg(m.code, "nature", p.natures, l.nature, "Nature", (v) => setChamp(m.code, "nature", v))}
                {seg(m.code, "priorite", p.priorites, l.priorite, "Priorité", (v) => setChamp(m.code, "priorite", v))}
                {seg(m.code, "usage", p.usages, l.usage, "Usage", (v) => setChamp(m.code, "usage", v))}
                <input className="in" placeholder={m.justification ? "Justification obligatoire (missions, zone couverte…)" : "Précisions (facultatif)"} value={l.precisions} onChange={(e) => setChamp(m.code, "precisions", e.target.value)} aria-label={`Précisions ${m.libelle}`} />
              </div>}
            </div>); })}</section>;
        })}
        <h3 style={{ fontSize: 15, margin: "16px 0 6px" }}>Autre matériel non listé</h3>
        {autres.map((a, i) => <div key={i} style={{ border: "1px solid var(--pri)", background: "var(--prs)", borderRadius: 10, padding: 10, marginTop: 6, display: "grid", gap: 8 }}>
          <div style={{ display: "flex", gap: 8 }}><input className="in" placeholder="Désignation" value={a.libelleLibre ?? ""} onChange={(e) => setAutres(autres.map((x, j) => j === i ? { ...x, libelleLibre: e.target.value } : x))} aria-label="Désignation" /><input className="in" style={{ width: 90 }} inputMode="numeric" value={a.quantite} onChange={(e) => setAutres(autres.map((x, j) => j === i ? { ...x, quantite: Math.max(1, Number(e.target.value) || 1) } : x))} aria-label="Quantité" /><button type="button" className="btn ghost sm" onClick={() => setAutres(autres.filter((_, j) => j !== i))} aria-label="Supprimer">✕</button></div>
          {seg(`o${i}`, "nature", p.natures, a.nature, "Nature", (v) => setAutres(autres.map((x, j) => j === i ? { ...x, nature: v } : x)))}
          {seg(`o${i}`, "priorite", p.priorites, a.priorite, "Priorité", (v) => setAutres(autres.map((x, j) => j === i ? { ...x, priorite: v } : x)))}
        </div>)}
        <button type="button" className="btn sec sm" style={{ marginTop: 8 }} onClick={() => setAutres([...autres, { materielCode: null, libelleLibre: "", quantite: 1, nature: "", priorite: "", usage: "individuel", precisions: "" }])}>+ Ajouter un autre matériel</button>
      </>}

      {etape === 2 && <>
        <div className="scroll"><table className="t"><thead><tr><th>Matériel</th><th className="n">Qté</th><th>Nature</th><th>Priorité</th><th>Précisions</th></tr></thead>
          <tbody>{toutes().map((l, i) => <tr key={i}><td>{l.materielCode ? lib.get(l.materielCode)?.libelle : l.libelleLibre}</td><td className="n">{l.quantite}</td><td>{p.natures[l.nature]}</td><td>{p.priorites[l.priorite]}</td><td>{l.precisions}</td></tr>)}</tbody></table></div>
        <div className="fld" style={{ marginTop: 14 }}><label htmlFor="j">Justification de la demande</label><textarea className="in" id="j" value={justif} onChange={(e) => setJustif(e.target.value)} /></div>
        <div className="fld"><label htmlFor="o">Observations</label><textarea className="in" id="o" value={obs} onChange={(e) => setObs(e.target.value)} style={{ minHeight: 60 }} /></div>
        <label style={{ display: "flex", gap: 10, alignItems: "flex-start" }}><input type="checkbox" checked={certif} onChange={(e) => setCertif(e.target.checked)} style={{ width: 20, height: 20, accentColor: "var(--pri)" }} />Je certifie l'exactitude de ces informations et que ces besoins sont liés à l'exercice de mes fonctions.</label>
      </>}

      {erreur && <p className="flash err" role="alert" style={{ marginTop: 14 }}>{erreur}</p>}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 8 }}>{etape > 0 && <button type="button" className="btn sec" onClick={() => setEtape(etape - 1)}>Précédent</button>}<button type="button" className="btn ghost" disabled={enCours} onClick={() => envoyer(false)}>Enregistrer le brouillon</button></div>
        {etape < 2 ? <button type="button" className="btn" onClick={suivant}>Continuer</button> : <button type="button" className="btn" disabled={enCours} onClick={() => envoyer(true)}>{enCours ? "Envoi…" : "Envoyer ma demande"}</button>}
      </div>
    </div>
  );
}
