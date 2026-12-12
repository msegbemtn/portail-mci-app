/** Erreur métier : son message est destiné à l'utilisateur, en français. */
export class ErreurMetier extends Error {
  constructor(message: string, public code: "interdit" | "invalide" | "introuvable" | "conflit" = "invalide") {
    super(message);
    this.name = "ErreurMetier";
  }
}
export const interdit = (m = "Vous n'avez pas les droits nécessaires pour cette action.") => new ErreurMetier(m, "interdit");
export const introuvable = (m = "Élément introuvable.") => new ErreurMetier(m, "introuvable");

/** Message de l'erreur PostgreSQL d'origine (Drizzle l'enveloppe dans « Failed query »). */
export function messageBase(e: unknown): string {
  const c = (e as { cause?: { message?: string } })?.cause;
  return c?.message ?? (e instanceof Error ? e.message : String(e));
}
