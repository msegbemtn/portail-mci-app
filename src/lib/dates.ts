/** Dates métier au format AAAA-MM-JJ, calculées dans le fuseau du Bénin. */
export const FUSEAU = "Africa/Porto-Novo";

export function aujourdhui(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
const parse = (s: string) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmt = (d: Date) => d.toISOString().slice(0, 10);
export const ajouterJours = (s: string, n: number) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
export const ajouterMois = (s: string, n: number) => { const d = parse(s); d.setUTCMonth(d.getUTCMonth() + n); return fmt(d); };
export const ecartJours = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / 864e5);
export const jourDe = (ts: Date | string | null | undefined) => (ts ? aujourdhui(typeof ts === "string" ? new Date(ts) : ts) : null);

export function dateFr(s: string | Date | null | undefined): string {
  if (!s) return "–";
  const v = typeof s === "string" ? s : aujourdhui(s);
  return v.slice(0, 10).split("-").reverse().join("/");
}
export function dateHeureFr(d: Date | string | null | undefined): string {
  if (!d) return "–";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, dateStyle: "short", timeStyle: "short" }).format(typeof d === "string" ? new Date(d) : d);
}
