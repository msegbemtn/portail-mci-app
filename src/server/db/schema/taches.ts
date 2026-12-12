/**
 * Module « Suivi des tâches et des projets ».
 * Traçabilité : l'échéance initiale (engagement) est conservée à part de l'échéance en vigueur ;
 * chaque report est une ligne de tache_reports (motif, demandeur, décideur, décision).
 */
import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { structures, users } from "./core";

export const typeEspace = pgEnum("type_espace", ["projet", "management", "instruction"]);
export const statutEspace = pgEnum("statut_espace", ["planifie", "en_cours", "en_pause", "cloture"]);
export const statutTache = pgEnum("statut_tache", ["a_faire", "en_cours", "bloquee", "terminee", "annulee"]);
export const prioriteTache = pgEnum("priorite_tache", ["critique", "haute", "normale", "basse"]);
export const origineTache = pgEnum("origine_tache", ["initiative", "assignation", "instruction"]);
export const statutReport = pgEnum("statut_report", ["en_attente", "approuve", "refuse", "remplace"]);
export const motifReport = pgEnum("motif_report", ["dependance_externe", "surcharge", "changement_priorite", "attente_information", "complexite_sous_estimee", "erreur_saisie", "autre"]);

export type Recurrence = { frequence: "hebdomadaire" | "mensuelle"; jusquau?: string | null };

export const espaces = pgTable("espaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: typeEspace("type").notNull(),
  nom: text("nom").notNull(),
  description: text("description").notNull().default(""),
  structureId: integer("structure_id").notNull().references(() => structures.id),
  chefId: uuid("chef_id").references(() => users.id),
  debut: date("debut"),
  fin: date("fin"),
  statut: statutEspace("statut").notNull().default("en_cours"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("espaces_structure_idx").on(t.structureId, t.type)]);

export const taches = pgTable("taches", {
  id: uuid("id").primaryKey().defaultRandom(),
  titre: text("titre").notNull(),
  description: text("description").notNull().default(""),
  espaceId: uuid("espace_id").notNull().references(() => espaces.id),
  responsableId: uuid("responsable_id").notNull().references(() => users.id),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  origine: origineTache("origine").notNull(),
  reference: text("reference").notNull().default(""),
  priorite: prioriteTache("priorite").notNull().default("normale"),
  statut: statutTache("statut").notNull().default("a_faire"),
  avancement: integer("avancement").notNull().default(0),
  privee: boolean("privee").notNull().default(false),
  /** Date réelle de saisie dans le système (non modifiable). */
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** Date d'assignation (peut être rétroactive dans la limite fixée par l'administrateur). */
  assigneeLe: date("assignee_le").notNull(),
  /** Engagement initial : modifiable uniquement par le supérieur (correction tracée). */
  echeanceInitiale: date("echeance_initiale").notNull(),
  /** Échéance en vigueur : modifiée uniquement par un report approuvé. */
  echeance: date("echeance").notNull(),
  demarreeLe: date("demarree_le"),
  clotureeAt: timestamp("cloturee_at", { withTimezone: true }),
  recurrence: jsonb("recurrence").$type<Recurrence | null>(),
  occurrencePrecedenteId: uuid("occurrence_precedente_id"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("taches_responsable_idx").on(t.responsableId, t.statut),
  index("taches_espace_idx").on(t.espaceId),
  index("taches_echeance_idx").on(t.echeance),
  check("taches_avancement_ck", sql`${t.avancement} between 0 and 100`),
  check("taches_echeances_ck", sql`${t.echeanceInitiale} >= ${t.assigneeLe}`),
  check("taches_cloture_ck", sql`(${t.statut} = 'terminee') = (${t.clotureeAt} is not null)`),
]);

export const tacheContributeurs = pgTable("tache_contributeurs", {
  tacheId: uuid("tache_id").notNull().references(() => taches.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.tacheId, t.userId] })]);

export const tacheDependances = pgTable("tache_dependances", {
  tacheId: uuid("tache_id").notNull().references(() => taches.id, { onDelete: "cascade" }),
  dependDeId: uuid("depend_de_id").notNull().references(() => taches.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.tacheId, t.dependDeId] }), check("tache_dependances_self_ck", sql`${t.tacheId} <> ${t.dependDeId}`)]);

export const tacheReports = pgTable("tache_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  tacheId: uuid("tache_id").notNull().references(() => taches.id, { onDelete: "cascade" }),
  demandePar: uuid("demande_par").notNull().references(() => users.id),
  decidePar: uuid("decide_par").references(() => users.id),
  statut: statutReport("statut").notNull().default("en_attente"),
  ancienneDate: date("ancienne_date").notNull(),
  nouvelleDate: date("nouvelle_date").notNull(),
  motif: motifReport("motif").notNull(),
  commentaire: text("commentaire").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
}, (t) => [index("tache_reports_tache_idx").on(t.tacheId, t.statut)]);

export const tacheSousTaches = pgTable("tache_sous_taches", {
  id: uuid("id").primaryKey().defaultRandom(),
  tacheId: uuid("tache_id").notNull().references(() => taches.id, { onDelete: "cascade" }),
  libelle: text("libelle").notNull(),
  faite: boolean("faite").notNull().default(false),
  ordre: integer("ordre").notNull().default(0),
}, (t) => [index("tache_sous_taches_tache_idx").on(t.tacheId)]);

export const tacheCommentaires = pgTable("tache_commentaires", {
  id: uuid("id").primaryKey().defaultRandom(),
  tacheId: uuid("tache_id").notNull().references(() => taches.id, { onDelete: "cascade" }),
  auteurId: uuid("auteur_id").notNull().references(() => users.id),
  texte: text("texte").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("tache_commentaires_tache_idx").on(t.tacheId)]);

export const tacheFichiers = pgTable("tache_fichiers", {
  id: uuid("id").primaryKey().defaultRandom(),
  tacheId: uuid("tache_id").notNull().references(() => taches.id, { onDelete: "cascade" }),
  nom: text("nom").notNull(),
  taille: integer("taille").notNull(),
  mime: text("mime").notNull(),
  chemin: text("chemin").notNull(),
  uploadedBy: uuid("uploaded_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tacheHistorique = pgTable("tache_historique", {
  id: uuid("id").primaryKey().defaultRandom(),
  tacheId: uuid("tache_id").notNull().references(() => taches.id, { onDelete: "cascade" }),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  actorId: uuid("actor_id").references(() => users.id),
  texte: text("texte").notNull(),
}, (t) => [index("tache_historique_tache_idx").on(t.tacheId, t.at)]);
