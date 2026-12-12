/**
 * Règles pures du module Tâches (sans base de données) : faciles à tester et à relire.
 */
import { ajouterJours, ajouterMois, ecartJours, jourDe } from "@/lib/dates";
import type { Recurrence } from "@/server/db/schema/taches";

export const STATUTS_OUVERTS = ["a_faire", "en_cours", "bloquee"] as const;
export const LIBELLES_STATUT = { a_faire: "À faire", en_cours: "En cours", bloquee: "Bloquée", terminee: "Terminée", annulee: "Annulée" } as const;
export const LIBELLES_PRIORITE = { critique: "Critique", haute: "Haute", normale: "Normale", basse: "Basse" } as const;
export const LIBELLES_MOTIF = { dependance_externe: "Dépendance externe", surcharge: "Surcharge de travail", changement_priorite: "Changement de priorité", attente_information: "Attente d'information ou de validation", complexite_sous_estimee: "Complexité sous-estimée", erreur_saisie: "Erreur de saisie", autre: "Autre" } as const;
export const LIBELLES_ORIGINE = { initiative: "Initiative personnelle", assignation: "Assignée par un supérieur", instruction: "Instruction" } as const;
export const POIDS_PRIORITE = { critique: 3, haute: 2, normale: 1, basse: 0.5 } as const;

export type Statut = keyof typeof LIBELLES_STATUT;
export const estOuverte = (s: Statut) => (STATUTS_OUVERTS as readonly string[]).includes(s);

/** Raison pour laquelle une tâche ne peut pas devenir privée, ou null si c'est possible. */
export function blocagePrivee(t: { origine: string; createdBy: string; responsableId: string; nbContributeurs: number; typeEspace: string },
  quota: { ouvertes: number; privees: number; max: number; pourcentage: number }): string | null {
  if (t.origine === "instruction") return "Une instruction ne peut pas être privée.";
  if (t.createdBy !== t.responsableId) return "Une tâche assignée par un supérieur ne peut pas être privée.";
  if (t.nbContributeurs > 0) return "Une tâche partagée avec des contributeurs ne peut pas être privée.";
  if (t.typeEspace === "projet") return "Une tâche de projet ne peut pas être privée.";
  const apres = quota.privees + 1;
  if (apres > quota.max) return `Quota atteint : ${quota.max} tâches privées au maximum.`;
  if (apres > 1 && (apres / Math.max(1, quota.ouvertes)) * 100 > quota.pourcentage) return `Quota atteint : ${quota.pourcentage} % de vos tâches ouvertes au maximum.`;
  return null;
}

/** Échéance de l'occurrence suivante d'une tâche récurrente, ou null si la série est terminée. */
export function occurrenceSuivante(echeance: string, r: Recurrence): string | null {
  const s = r.frequence === "hebdomadaire" ? ajouterJours(echeance, 7) : ajouterMois(echeance, 1);
  return r.jusquau && s > r.jusquau ? null : s;
}

export type TacheStat = { statut: Statut; privee: boolean; createdAt: Date; assigneeLe: string; echeanceInitiale: string; echeance: string; clotureeAt: Date | null; nbReports: number };

/** Indicateurs d'exécution sur un ensemble de tâches (hors tâches privées), sur les `semaines` dernières semaines. */
export function indicateurs(ts: TacheStat[], semaines: number, aujourdhui: string) {
  const depuis = ajouterJours(aujourdhui, -7 * semaines);
  const pub = ts.filter((t) => !t.privee);
  const closes = pub.filter((t) => t.statut === "terminee" && t.clotureeAt && jourDe(t.clotureeAt)! >= depuis);
  const ouvertes = pub.filter((t) => estOuverte(t.statut));
  const retard = ouvertes.filter((t) => t.echeance < aujourdhui);
  const dansInitial = closes.filter((t) => jourDe(t.clotureeAt)! <= t.echeanceInitiale).length;
  const dansRevise = closes.filter((t) => jourDe(t.clotureeAt)! <= t.echeance).length;
  const enRetardClos = closes.filter((t) => jourDe(t.clotureeAt)! > t.echeance);
  const recentes = pub.filter((t) => t.assigneeLe >= depuis);
  return {
    ouvertes: ouvertes.length,
    enRetard: retard.length,
    cloturees: closes.length,
    tauxInitial: closes.length ? dansInitial / closes.length : null,
    tauxRevise: closes.length ? dansRevise / closes.length : null,
    retardMoyen: enRetardClos.length ? enRetardClos.reduce((a, t) => a + ecartJours(jourDe(t.clotureeAt)!, t.echeance), 0) / enRetardClos.length : null,
    reportsParTache: recentes.length ? recentes.reduce((a, t) => a + t.nbReports, 0) / recentes.length : null,
    ageMoyen: ouvertes.length ? ouvertes.reduce((a, t) => a + ecartJours(aujourdhui, t.assigneeLe), 0) / ouvertes.length : null,
    privees: ts.filter((t) => t.privee && estOuverte(t.statut)).length,
  };
}
