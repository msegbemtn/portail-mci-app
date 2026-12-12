/** Module « Besoins en matériel » : catalogue, campagnes (versions par exercice), demandes et lignes. */
import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./core";

export const categorieMateriel = pgEnum("categorie_materiel", ["informatique", "impression", "mobilier", "climatisation", "roulant", "cabinet"]);
export const periodeCampagne = pgEnum("periode_campagne", ["annee", "s1", "s2"]);
export const statutCampagne = pgEnum("statut_campagne", ["planifiee", "ouverte", "cloturee"]);
export const statutDemande = pgEnum("statut_demande", ["brouillon", "envoyee", "validee", "renvoyee"]);
export const natureBesoin = pgEnum("nature_besoin", ["nouvelle_dotation", "remplacement", "complement"]);
export const prioriteBesoin = pgEnum("priorite_besoin", ["urgente", "elevee", "normale"]);
export const usageBesoin = pgEnum("usage_besoin", ["individuel", "partage"]);

export const materiels = pgTable("materiels", {
  code: text("code").primaryKey(),
  libelle: text("libelle").notNull(),
  categorie: categorieMateriel("categorie").notNull(),
  actif: boolean("actif").notNull().default(true),
  justificationObligatoire: boolean("justification_obligatoire").notNull().default(false),
  ordre: integer("ordre").notNull().default(0),
});

export const campagnes = pgTable("campagnes", {
  id: serial("id").primaryKey(),
  exercice: integer("exercice").notNull(),
  periode: periodeCampagne("periode").notNull(),
  ouverture: date("ouverture").notNull(),
  cloture: date("cloture").notNull(),
  statut: statutCampagne("statut").notNull().default("planifiee"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("campagnes_ex_per_uq").on(t.exercice, t.periode), check("campagnes_dates_ck", sql`${t.cloture} > ${t.ouverture}`)]);

export type EquipementActuel = Record<string, "aucun" | "bon" | "usage" | "hors_service">;

export const demandes = pgTable("demandes", {
  id: uuid("id").primaryKey().defaultRandom(),
  reference: text("reference"),
  campagneId: integer("campagne_id").notNull().references(() => campagnes.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  statut: statutDemande("statut").notNull().default("brouillon"),
  equipementActuel: jsonb("equipement_actuel").$type<EquipementActuel>().notNull().default({}),
  justification: text("justification").notNull().default(""),
  observations: text("observations").notNull().default(""),
  commentaireSuperviseur: text("commentaire_superviseur").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  envoyeeAt: timestamp("envoyee_at", { withTimezone: true }),
  valideeAt: timestamp("validee_at", { withTimezone: true }),
  valideePar: uuid("validee_par").references(() => users.id),
}, (t) => [
  // Une seule demande par agent et par campagne : la saisie suivante modifie la même demande.
  uniqueIndex("demandes_campagne_user_uq").on(t.campagneId, t.userId),
  uniqueIndex("demandes_reference_uq").on(t.reference),
  index("demandes_campagne_statut_idx").on(t.campagneId, t.statut),
]);

export const demandeLignes = pgTable("demande_lignes", {
  id: uuid("id").primaryKey().defaultRandom(),
  demandeId: uuid("demande_id").notNull().references(() => demandes.id, { onDelete: "cascade" }),
  materielCode: text("materiel_code").references(() => materiels.code),
  libelleLibre: text("libelle_libre"),
  quantite: integer("quantite").notNull(),
  nature: natureBesoin("nature").notNull(),
  priorite: prioriteBesoin("priorite").notNull(),
  usage: usageBesoin("usage").notNull().default("individuel"),
  precisions: text("precisions").notNull().default(""),
}, (t) => [
  index("demande_lignes_demande_idx").on(t.demandeId),
  check("demande_lignes_qte_ck", sql`${t.quantite} between 1 and 999`),
  check("demande_lignes_materiel_ck", sql`(${t.materielCode} is not null) <> (${t.libelleLibre} is not null)`),
]);
