/**
 * Socle commun du portail : structures, utilisateurs, hiérarchie, rôles,
 * authentification, journal d'audit, notifications, e-mails et paramètres.
 * Ces tables sont partagées par tous les modules (Besoins, Tâches, et les suivants).
 */
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn, bigserial, boolean, index, integer, jsonb, pgEnum, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

export const groupeStructure = pgEnum("groupe_structure", ["cabinet_services_centraux", "directions_generales", "organismes_tutelle", "directions_departementales"]);
export const roleCode = pgEnum("role_code", ["admin", "charge_compte", "superviseur_general"]);
export const tokenKind = pgEnum("token_kind", ["invitation", "reinitialisation"]);
export const emailStatus = pgEnum("email_status", ["en_attente", "envoye", "echec"]);

export const structures = pgTable("structures", {
  id: serial("id").primaryKey(),
  sigle: text("sigle").notNull(),
  libelle: text("libelle").notNull(),
  groupe: groupeStructure("groupe").notNull(),
  effectif: integer("effectif").notNull().default(0),
  actif: boolean("actif").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("structures_sigle_uq").on(t.sigle)]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  nom: text("nom").notNull(),
  prenoms: text("prenoms").notNull(),
  fonction: text("fonction").notNull().default(""),
  service: text("service").notNull().default(""),
  telephone: text("telephone").notNull().default(""),
  structureId: integer("structure_id").notNull().references(() => structures.id),
  /** Supérieur hiérarchique principal : valide les reports, reçoit les alertes. */
  supervisorId: uuid("supervisor_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  passwordHash: text("password_hash"),
  actif: boolean("actif").notNull().default(true),
  profilComplet: boolean("profil_complet").notNull().default(false),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("users_email_uq").on(sql`lower(${t.email})`),
  index("users_supervisor_idx").on(t.supervisorId),
  index("users_structure_idx").on(t.structureId),
]);

export const userRoles = pgTable("user_roles", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: roleCode("role").notNull(),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  grantedBy: uuid("granted_by"),
}, (t) => [primaryKey({ columns: [t.userId, t.role] })]);

/** Observateurs : voient les tâches d'une personne en plus de sa hiérarchie (dossiers transversaux). */
export const supervisionObservers = pgTable("supervision_observers", {
  viewerId: uuid("viewer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  subjectId: uuid("subject_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cascade: boolean("cascade").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.viewerId, t.subjectId] })]);

export const sessions = pgTable("sessions", {
  /** Empreinte SHA-256 du jeton : le jeton lui-même n'est jamais stocké. */
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  ip: text("ip"),
  userAgent: text("user_agent"),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

export const authTokens = pgTable("auth_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: tokenKind("kind").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("auth_tokens_hash_uq").on(t.tokenHash)]);

/** Journal d'audit : ajout seul (un déclencheur interdit modification et suppression). */
export const auditLogs = pgTable("audit_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  actorId: uuid("actor_id"),
  module: text("module").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  summary: text("summary").notNull().default(""),
  details: jsonb("details").$type<Record<string, unknown>>(),
  ip: text("ip"),
}, (t) => [index("audit_at_idx").on(t.at), index("audit_actor_idx").on(t.actorId), index("audit_entity_idx").on(t.entityType, t.entityId)]);

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  module: text("module").notNull(),
  title: text("title").notNull(),
  link: text("link"),
  readAt: timestamp("read_at", { withTimezone: true }),
}, (t) => [index("notifications_user_idx").on(t.userId, t.readAt)]);

/** File d'envoi des e-mails : alimentée par l'application, vidée par le worker. */
export const emailOutbox = pgTable("email_outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  toEmail: text("to_email").notNull(),
  toName: text("to_name"),
  subject: text("subject").notNull(),
  bodyText: text("body_text").notNull(),
  status: emailStatus("status").notNull().default("en_attente"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
}, (t) => [index("email_outbox_status_idx").on(t.status, t.createdAt)]);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid("updated_by"),
});

export const portalModules = pgTable("portal_modules", {
  code: text("code").primaryKey(),
  libelle: text("libelle").notNull(),
  actif: boolean("actif").notNull().default(true),
  ordre: integer("ordre").notNull().default(0),
});
