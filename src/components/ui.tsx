import type { ReactNode } from "react";
import { BoutonRetour } from "./retour";

export function EnTete({ titre, sousTitre, actions, retour = true }: { titre: ReactNode; sousTitre?: ReactNode; actions?: ReactNode; retour?: boolean | string }) {
  return (
    <div className="ph">
      <div>
        {retour && <BoutonRetour defaut={typeof retour === "string" ? retour : "/"} />}
        <h1>{titre}</h1>
        {sousTitre && <p>{sousTitre}</p>}
      </div>
      {actions && <div className="acts">{actions}</div>}
    </div>
  );
}

export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = typeof sp.ok === "string" ? sp.ok : null, err = typeof sp.erreur === "string" ? sp.erreur : null;
  if (!ok && !err) return null;
  return <div className={`flash ${err ? "err" : "ok"}`} role={err ? "alert" : "status"}>{err ?? ok}</div>;
}

export const Kpi = ({ v, l, c = "" }: { v: ReactNode; l: string; c?: string }) => <div className={`kpi ${c}`}><b>{v}</b><span>{l}</span></div>;
export const Chip = ({ children, c = "" }: { children: ReactNode; c?: string }) => <span className={`chip ${c}`}>{children}</span>;
export const pct = (x: number | null | undefined) => (x == null || Number.isNaN(x) ? "–" : `${Math.round(x * 100)} %`);
export const initiales = (prenoms: string, nom: string) => `${(prenoms || "M")[0]}${(nom.replace("Madame la ", "")[0] ?? "")}`.toUpperCase();
