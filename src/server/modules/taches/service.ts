/**
 * Module Suivi des tâches et des projets : règles métier.
 *
 * Principes :
 *  - visibilité : soi-même + descendance + personnes observées ; tout le monde pour admin et superviseurs généraux
 *    (fonction SQL visible_owner_ids) ; une tâche privée n'est visible que de son responsable ;
 *  - l'échéance d'une tâche non privée n'est modifiée que par un supérieur (report direct ou demande approuvée) ;
 *  - toute action est tracée dans tache_historique et dans le journal d'audit.
 */
import { and, asc, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/server/db/client";
import {
  espaces, structures, tacheCommentaires, tacheContributeurs, tacheDependances, tacheFichiers, tacheHistorique, tacheReports, tacheSousTaches, taches, users,
} from "@/server/db/schema";
import type { Recurrence } from "@/server/db/schema/taches";
import { audit } from "@/server/core/audit";
import { notifier } from "@/server/core/notify";
import { lireParametres } from "@/server/core/settings";
import { descendance, estSuperieurDe, proprietairesVisibles, type Role } from "@/server/core/hierarchy";
import { ErreurMetier, interdit, introuvable } from "@/server/core/errors";
import { ajouterJours, aujourdhui, dateFr, ecartJours, jourDe } from "@/lib/dates";
import { LIBELLES_MOTIF, LIBELLES_STATUT, blocagePrivee, estOuverte, indicateurs, occurrenceSuivante, type Statut } from "./regles";

export type Acteur = { id: string; roles: Role[]; structureId: number };
const estGlobal = (a: Acteur) => a.roles.includes("admin") || a.roles.includes("superviseur_general");
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/* ------------------------------------------------------------------ Accès */

async function charger(tx: Tx, id: string) {
  const [t] = await tx.select().from(taches).where(eq(taches.id, id));
  if (!t) throw introuvable("Tâche introuvable.");
  return t;
}
async function contributeurs(tx: Tx, id: string) {
  return (await tx.select({ userId: tacheContributeurs.userId }).from(tacheContributeurs).where(eq(tacheContributeurs.tacheId, id))).map((x) => x.userId);
}
export async function peutVoir(tx: Tx, a: Acteur, t: { id: string; responsableId: string; createdBy: string; privee: boolean }) {
  if (t.privee) return t.responsableId === a.id;
  if (t.responsableId === a.id || t.createdBy === a.id || estGlobal(a)) return true;
  if ((await contributeurs(tx, t.id)).includes(a.id)) return true;
  return (await proprietairesVisibles(tx, a.id)).includes(t.responsableId);
}
/** Supérieur au sens des règles : ancêtre hiérarchique du responsable, ou superviseur général. */
export async function estSuperieur(tx: Tx, a: Acteur, responsableId: string) {
  return a.id !== responsableId && (a.roles.includes("superviseur_general") || (await estSuperieurDe(tx, a.id, responsableId)));
}
const hist = (tx: Tx, tacheId: string, actorId: string | null, texte: string) => tx.insert(tacheHistorique).values({ tacheId, actorId, texte });

/* ------------------------------------------------------------------ Espaces */

export async function espaceManagement(tx: Tx, structureId: number) {
  const [e] = await tx.select().from(espaces).where(and(eq(espaces.type, "management"), eq(espaces.structureId, structureId)));
  if (e) return e;
  const [st] = await tx.select().from(structures).where(eq(structures.id, structureId));
  const [n] = await tx.insert(espaces).values({ type: "management", nom: `Management – ${st?.sigle ?? structureId}`, structureId }).returning();
  return n;
}

export const MODELES_PROJET = {
  vide: { libelle: "Projet vide", taches: [] as [string, number][] },
  etude: { libelle: "Étude ou rapport", taches: [["Cadrer l'étude et rédiger la note méthodologique", 0.15], ["Collecter les données", 0.4], ["Analyser les données", 0.6], ["Rédiger le rapport provisoire", 0.8], ["Valider et diffuser le rapport final", 1]] as [string, number][] },
  atelier: { libelle: "Atelier de validation", taches: [["Arrêter la liste des participants", 0.2], ["Envoyer les invitations", 0.35], ["Organiser la logistique", 0.45], ["Préparer les supports de présentation", 0.7], ["Animer l'atelier", 0.85], ["Rédiger le compte rendu et les recommandations", 1]] as [string, number][] },
  controle: { libelle: "Campagne de contrôle", taches: [["Planifier les sorties de contrôle", 0.15], ["Mobiliser les équipes et les moyens", 0.3], ["Réaliser les contrôles", 0.7], ["Compiler les procès-verbaux", 0.85], ["Rédiger le bilan de la campagne", 1]] as [string, number][] },
  informatique: { libelle: "Projet informatique", taches: [["Recueillir les besoins des utilisateurs", 0.15], ["Rédiger le cahier des charges", 0.3], ["Développer ou paramétrer la solution", 0.6], ["Tester avec les utilisateurs", 0.75], ["Former les utilisateurs", 0.9], ["Mettre en production", 1]] as [string, number][] },
} as const;

const projetSchema = z.object({
  nom: z.string().trim().min(3).max(200),
  description: z.string().trim().max(2000).default(""),
  structureId: z.coerce.number().int(),
  chefId: z.string().uuid(),
  fin: z.string().regex(DATE),
  modele: z.enum(["vide", "etude", "atelier", "controle", "informatique"]).default("vide"),
});
/** Tout utilisateur peut créer un projet ; le chef de projet est lui-même ou une personne de sa descendance. */
export async function creerProjet(a: Acteur, input: unknown) {
  const d = projetSchema.parse(input);
  const today = aujourdhui();
  if (d.fin < today) throw new ErreurMetier("La fin prévue doit être dans le futur.");
  return db.transaction(async (tx) => {
    if (d.chefId !== a.id && !estGlobal(a) && !(await estSuperieurDe(tx, a.id, d.chefId))) throw interdit("Le chef de projet doit être vous-même ou un membre de votre équipe.");
    const [e] = await tx.insert(espaces).values({ type: "projet", nom: d.nom, description: d.description, structureId: d.structureId, chefId: d.chefId, debut: today, fin: d.fin, createdBy: a.id }).returning();
    const span = Math.max(7, ecartJours(d.fin, today));
    let precedente: string | null = null;
    for (const [titre, f] of MODELES_PROJET[d.modele].taches) {
      const ech = ajouterJours(today, Math.round(span * f));
      const [t] = await tx.insert(taches).values({ titre, espaceId: e.id, responsableId: d.chefId, createdBy: a.id, origine: d.chefId === a.id ? "initiative" : "assignation", assigneeLe: today, echeanceInitiale: ech, echeance: ech }).returning();
      await hist(tx, t.id, a.id, "Tâche créée à partir du modèle de projet");
      if (precedente) await tx.insert(tacheDependances).values({ tacheId: t.id, dependDeId: precedente });
      precedente = t.id;
    }
    await audit(tx, { actorId: a.id, module: "taches", action: "projet.cree", entityType: "espace", entityId: e.id, summary: `${d.nom} (${MODELES_PROJET[d.modele].libelle})` });
    if (d.chefId !== a.id) await notifier(tx, d.chefId, { module: "taches", title: `Vous êtes chef du projet « ${d.nom} »`, link: `/taches?espace=${e.id}` });
    return e;
  });
}

/** Espaces dans lesquels l'acteur peut créer une tâche. */
export async function espacesUtilisables(a: Acteur) {
  const visibles = await proprietairesVisibles(db, a.id);
  return db.select().from(espaces).where(and(ne(espaces.type, "instruction"), or(eq(espaces.structureId, a.structureId), eq(espaces.chefId, a.id), estGlobal(a) ? sql`true` : inArray(espaces.chefId, visibles)))).orderBy(asc(espaces.type), asc(espaces.nom));
}

/* ------------------------------------------------------------------ Création */

const tacheSchema = z.object({
  titre: z.string().trim().min(3).max(300),
  description: z.string().trim().max(5000).default(""),
  espaceId: z.string().uuid().nullable().optional(),
  responsableId: z.string().uuid(),
  contributeurs: z.array(z.string().uuid()).max(20).default([]),
  priorite: z.enum(["critique", "haute", "normale", "basse"]).default("normale"),
  assigneeLe: z.string().regex(DATE),
  echeance: z.string().regex(DATE),
  privee: z.boolean().default(false),
  instruction: z.boolean().default(false),
  reference: z.string().trim().max(200).default(""),
  recurrence: z.object({ frequence: z.enum(["hebdomadaire", "mensuelle"]), jusquau: z.string().regex(DATE).nullable().optional() }).nullable().default(null),
});
export type NouvelleTache = z.input<typeof tacheSchema>;

export async function creerTache(a: Acteur, input: NouvelleTache) {
  const d = tacheSchema.parse(input);
  const today = aujourdhui();
  return db.transaction(async (tx) => {
    const p = await lireParametres(tx);
    if (d.assigneeLe > today) throw new ErreurMetier("La date d'assignation ne peut pas être dans le futur.");
    if (d.assigneeLe < ajouterJours(today, -p["taches.retroactivite.jours"])) throw new ErreurMetier(`La date d'assignation ne peut pas remonter à plus de ${p["taches.retroactivite.jours"]} jours.`);
    if (d.echeance < d.assigneeLe) throw new ErreurMetier("L'échéance doit être postérieure ou égale à la date d'assignation.");
    if (d.instruction && !a.roles.includes("superviseur_general")) throw interdit("Seuls les superviseurs généraux émettent des instructions.");
    if (d.responsableId !== a.id && !estGlobal(a) && !(await estSuperieurDe(tx, a.id, d.responsableId))) throw interdit("Vous ne pouvez assigner une tâche qu'à vous-même ou à un membre de votre équipe.");
    const [resp] = await tx.select().from(users).where(eq(users.id, d.responsableId));
    if (!resp?.actif) throw new ErreurMetier("Le responsable choisi n'est pas un utilisateur actif.");

    let espace;
    if (d.instruction) {
      [espace] = await tx.select().from(espaces).where(eq(espaces.type, "instruction")).limit(1);
      if (!espace) [espace] = await tx.insert(espaces).values({ type: "instruction", nom: "Instructions de la Ministre", structureId: a.structureId }).returning();
    } else if (d.espaceId) {
      [espace] = await tx.select().from(espaces).where(eq(espaces.id, d.espaceId));
      if (!espace || espace.type === "instruction") throw new ErreurMetier("Projet ou espace invalide.");
    } else espace = await espaceManagement(tx, resp.structureId);

    const contribs = d.contributeurs.filter((c) => c !== d.responsableId);
    if (d.privee) {
      const quota = await quotaPrive(tx, a.id);
      const b = blocagePrivee({ origine: "initiative", createdBy: a.id, responsableId: d.responsableId, nbContributeurs: contribs.length, typeEspace: espace.type }, { ...quota, max: p["taches.privees.max"], pourcentage: p["taches.privees.pourcentage"] });
      if (b) throw new ErreurMetier(b);
    }
    const origine = d.instruction ? "instruction" : d.responsableId === a.id ? "initiative" : "assignation";
    const [t] = await tx.insert(taches).values({
      titre: d.titre, description: d.description, espaceId: espace.id, responsableId: d.responsableId, createdBy: a.id, origine,
      reference: d.reference, priorite: d.instruction ? "critique" : d.priorite, privee: d.privee, assigneeLe: d.assigneeLe, echeanceInitiale: d.echeance, echeance: d.echeance, recurrence: d.recurrence,
    }).returning();
    if (contribs.length) await tx.insert(tacheContributeurs).values(contribs.map((userId) => ({ tacheId: t.id, userId })));
    await hist(tx, t.id, a.id, `${origine === "instruction" ? "Instruction émise" : origine === "assignation" ? "Tâche créée et assignée" : "Tâche créée"}${d.assigneeLe < today ? ` (assignation rétroactive au ${dateFr(d.assigneeLe)})` : ""}`);
    await audit(tx, { actorId: a.id, module: "taches", action: origine === "instruction" ? "instruction.emise" : "tache.creee", entityType: "tache", entityId: t.id, summary: d.privee ? "(tâche privée)" : d.titre });
    if (d.responsableId !== a.id) await notifier(tx, d.responsableId, {
      module: "taches", title: `${origine === "instruction" ? "Nouvelle instruction" : "Nouvelle tâche"} : ${d.titre}`, link: `/taches/${t.id}`,
      email: { body: `Bonjour,\n\nUne ${origine === "instruction" ? "instruction" : "tâche"} vous a été assignée :\n« ${d.titre} »\nÉchéance : ${dateFr(d.echeance)}${d.reference ? `\nRéférence : ${d.reference}` : ""}` },
    });
    return t;
  });
}

async function quotaPrive(tx: Tx, userId: string) {
  const [r] = (await tx.execute<{ ouvertes: number; privees: number }>(sql`select count(*) filter (where statut in ('a_faire','en_cours','bloquee'))::int as ouvertes, count(*) filter (where privee and statut in ('a_faire','en_cours','bloquee'))::int as privees from taches where responsable_id = ${userId}`)).rows;
  return r;
}

/* ------------------------------------------------------------------ Lecture */

export type FiltreTaches = { perimetre?: "moi" | "equipe" | "tout"; espaceId?: string; responsableId?: string; structureId?: number; statuts?: Statut[]; q?: string; limite?: number };

/** Tâches visibles par l'acteur selon le filtre. Les tâches privées des autres ne sont jamais renvoyées. */
export async function listerTaches(a: Acteur, f: FiltreTaches = {}) {
  const visibles = await proprietairesVisibles(db, a.id);
  const conds = [or(and(eq(taches.privee, false), or(inArray(taches.responsableId, visibles), eq(taches.createdBy, a.id), sql`exists (select 1 from tache_contributeurs c where c.tache_id = "taches"."id" and c.user_id = ${a.id})`)), and(eq(taches.privee, true), eq(taches.responsableId, a.id)))!];
  if (f.perimetre === "moi") conds.push(or(eq(taches.responsableId, a.id), sql`exists (select 1 from tache_contributeurs c where c.tache_id = "taches"."id" and c.user_id = ${a.id})`)!);
  if (f.perimetre === "equipe") conds.push(ne(taches.responsableId, a.id));
  if (f.espaceId) conds.push(eq(taches.espaceId, f.espaceId));
  if (f.responsableId) conds.push(eq(taches.responsableId, f.responsableId));
  if (f.structureId) conds.push(eq(users.structureId, f.structureId));
  if (f.statuts?.length) conds.push(inArray(taches.statut, f.statuts));
  if (f.q) conds.push(sql`(${taches.titre} || ' ' || ${users.nom} || ' ' || ${users.prenoms}) ilike ${"%" + f.q + "%"}`);
  return db.select({
    id: taches.id, titre: taches.titre, statut: taches.statut, priorite: taches.priorite, privee: taches.privee, origine: taches.origine, avancement: taches.avancement,
    assigneeLe: taches.assigneeLe, echeanceInitiale: taches.echeanceInitiale, echeance: taches.echeance, clotureeAt: taches.clotureeAt, createdAt: taches.createdAt, recurrence: taches.recurrence,
    espaceId: espaces.id, espaceNom: espaces.nom, espaceType: espaces.type,
    responsableId: users.id, responsableNom: sql<string>`${users.prenoms} || ' ' || ${users.nom}`, sigle: structures.sigle,
    nbReports: sql<number>`(select count(*)::int from tache_reports r where r.tache_id = "taches"."id" and r.statut = 'approuve')`,
    reportEnAttente: sql<boolean>`exists (select 1 from tache_reports r where r.tache_id = "taches"."id" and r.statut = 'en_attente')`,
    sousTachesFaites: sql<number>`(select count(*) filter (where faite)::int from tache_sous_taches s where s.tache_id = "taches"."id")`,
    sousTaches: sql<number>`(select count(*)::int from tache_sous_taches s where s.tache_id = "taches"."id")`,
    attend: sql<number>`(select count(*)::int from tache_dependances d join taches p on p.id = d.depend_de_id where d.tache_id = "taches"."id" and p.statut in ('a_faire','en_cours','bloquee'))`,
  }).from(taches).innerJoin(users, eq(users.id, taches.responsableId)).innerJoin(espaces, eq(espaces.id, taches.espaceId)).innerJoin(structures, eq(structures.id, users.structureId))
    .where(and(...conds)).orderBy(asc(taches.echeance)).limit(f.limite ?? 1000);
}

export async function detailTache(a: Acteur, id: string) {
  const t = await charger(db, id);
  if (!(await peutVoir(db, a, t))) throw interdit("Cette tâche ne fait pas partie de votre périmètre.");
  const [espace] = await db.select().from(espaces).where(eq(espaces.id, t.espaceId));
  const personne = (alias: typeof users) => ({ id: alias.id, nom: sql<string>`${alias.prenoms} || ' ' || ${alias.nom}`, fonction: alias.fonction, supervisorId: alias.supervisorId });
  const [responsable] = await db.select(personne(users)).from(users).where(eq(users.id, t.responsableId));
  const [createur] = await db.select(personne(users)).from(users).where(eq(users.id, t.createdBy));
  const nom = (col: import("drizzle-orm").AnyColumn) => sql<string>`(select prenoms || ' ' || nom from users x where x.id = ${col})`;
  const [reports, sousTaches, commentaires, fichiers, historique, deps, suivantes, contribs] = await Promise.all([
    db.select({ r: tacheReports, demandeur: nom(tacheReports.demandePar), decideur: nom(tacheReports.decidePar) }).from(tacheReports).where(eq(tacheReports.tacheId, id)).orderBy(asc(tacheReports.createdAt)),
    db.select().from(tacheSousTaches).where(eq(tacheSousTaches.tacheId, id)).orderBy(asc(tacheSousTaches.ordre)),
    db.select({ c: tacheCommentaires, auteur: nom(tacheCommentaires.auteurId) }).from(tacheCommentaires).where(eq(tacheCommentaires.tacheId, id)).orderBy(asc(tacheCommentaires.createdAt)),
    db.select({ f: tacheFichiers, auteur: nom(tacheFichiers.uploadedBy) }).from(tacheFichiers).where(eq(tacheFichiers.tacheId, id)),
    db.select({ h: tacheHistorique, auteur: nom(tacheHistorique.actorId) }).from(tacheHistorique).where(eq(tacheHistorique.tacheId, id)).orderBy(desc(tacheHistorique.at)),
    db.select({ id: taches.id, titre: taches.titre, statut: taches.statut }).from(tacheDependances).innerJoin(taches, eq(taches.id, tacheDependances.dependDeId)).where(eq(tacheDependances.tacheId, id)),
    db.select({ id: taches.id, titre: taches.titre, statut: taches.statut }).from(tacheDependances).innerJoin(taches, eq(taches.id, tacheDependances.tacheId)).where(eq(tacheDependances.dependDeId, id)),
    db.select({ id: users.id, nom: sql<string>`${users.prenoms} || ' ' || ${users.nom}` }).from(tacheContributeurs).innerJoin(users, eq(users.id, tacheContributeurs.userId)).where(eq(tacheContributeurs.tacheId, id)),
  ]);
  const sup = await estSuperieur(db, a, t.responsableId);
  const p = await lireParametres(db);
  const decideurInstruction = t.origine !== "instruction" || t.createdBy === a.id || a.roles.includes("superviseur_general");
  return {
    tache: t, espace, responsable, createur, reports, sousTaches, commentaires, fichiers, historique, deps, suivantes, contributeurs: contribs,
    droits: {
      responsable: t.responsableId === a.id,
      superieur: sup && decideurInstruction,
      modifier: t.responsableId === a.id || sup,
      rouvrir: sup && t.statut === "terminee" && t.clotureeAt != null && ecartJours(aujourdhui(), jourDe(t.clotureeAt)!) <= p["taches.reouverture.jours"],
    },
  };
}

/* ------------------------------------------------------------------ Statut, avancement, clôture */

export async function changerStatut(a: Acteur, id: string, statut: Statut) {
  return db.transaction(async (tx) => {
    const t = await charger(tx, id);
    const sup = await estSuperieur(tx, a, t.responsableId);
    if (t.responsableId !== a.id && !sup) throw interdit("Seuls le responsable et ses supérieurs peuvent changer le statut.");
    if (t.statut === statut) return t;
    const p = await lireParametres(tx);
    if (t.statut === "terminee") {
      if (!sup) throw interdit("Seul un supérieur peut rouvrir une tâche clôturée.");
      if (ecartJours(aujourdhui(), jourDe(t.clotureeAt)!) > p["taches.reouverture.jours"]) throw new ErreurMetier(`Une tâche ne peut être rouverte que dans les ${p["taches.reouverture.jours"]} jours suivant sa clôture.`);
    }
    const maj: Partial<typeof taches.$inferInsert> = { statut };
    if (statut === "en_cours" && !t.demarreeLe) maj.demarreeLe = aujourdhui();
    if (statut === "terminee") { maj.clotureeAt = new Date(); maj.avancement = 100; } else if (t.statut === "terminee") maj.clotureeAt = null;
    const [n] = await tx.update(taches).set(maj).where(eq(taches.id, id)).returning();
    await hist(tx, id, a.id, `Statut : ${LIBELLES_STATUT[t.statut]} → ${LIBELLES_STATUT[statut]}`);
    await audit(tx, { actorId: a.id, module: "taches", action: statut === "terminee" ? "tache.cloturee" : t.statut === "terminee" ? "tache.rouverte" : "tache.statut", entityType: "tache", entityId: id, summary: t.privee ? "(tâche privée)" : t.titre });
    if (statut === "terminee") await apresCloture(tx, a, n);
    return n;
  });
}

async function apresCloture(tx: Tx, a: Acteur, t: typeof taches.$inferSelect) {
  await tx.update(tacheSousTaches).set({ faite: true }).where(eq(tacheSousTaches.tacheId, t.id));
  if (t.createdBy !== t.responsableId && t.createdBy !== a.id) {
    const delai = jourDe(t.clotureeAt)! <= t.echeanceInitiale ? "dans le délai initial" : `après l'échéance initiale du ${dateFr(t.echeanceInitiale)}`;
    await notifier(tx, t.createdBy, { module: "taches", title: `Tâche terminée : ${t.titre}`, link: `/taches/${t.id}`, email: { body: `Bonjour,\n\nLa tâche « ${t.titre} » a été clôturée ${delai}.` } });
  }
  // Récurrence : création de l'occurrence suivante.
  if (t.recurrence) {
    const ech = occurrenceSuivante(t.echeance, t.recurrence as Recurrence);
    if (ech) {
      const ecart = Math.max(0, ecartJours(t.echeance, t.assigneeLe));
      const assigne = [ajouterJours(ech, -ecart), aujourdhui()].sort()[0];
      const [n] = await tx.insert(taches).values({ titre: t.titre, description: t.description, espaceId: t.espaceId, responsableId: t.responsableId, createdBy: t.createdBy, origine: t.origine, reference: t.reference, priorite: t.priorite, privee: t.privee, assigneeLe: assigne, echeanceInitiale: ech, echeance: ech, recurrence: t.recurrence, occurrencePrecedenteId: t.id }).returning();
      const st = await tx.select().from(tacheSousTaches).where(eq(tacheSousTaches.tacheId, t.id));
      if (st.length) await tx.insert(tacheSousTaches).values(st.map((s) => ({ tacheId: n.id, libelle: s.libelle, ordre: s.ordre, faite: false })));
      await hist(tx, n.id, a.id, "Occurrence créée automatiquement (tâche récurrente)");
      await hist(tx, t.id, a.id, `Occurrence suivante créée pour le ${dateFr(ech)}`);
      if (t.responsableId !== a.id) await notifier(tx, t.responsableId, { module: "taches", title: `Nouvelle occurrence : « ${t.titre} » pour le ${dateFr(ech)}`, link: `/taches/${n.id}` });
    }
  }
  // Dépendances : prévenir les responsables des tâches débloquées.
  const suivantes = await tx.select({ id: taches.id, titre: taches.titre, responsableId: taches.responsableId }).from(tacheDependances).innerJoin(taches, eq(taches.id, tacheDependances.tacheId))
    .where(and(eq(tacheDependances.dependDeId, t.id), inArray(taches.statut, ["a_faire", "en_cours", "bloquee"])));
  for (const s of suivantes) {
    const [{ n }] = (await tx.execute<{ n: number }>(sql`select count(*)::int as n from tache_dependances d join taches p on p.id = d.depend_de_id where d.tache_id = ${s.id} and p.statut in ('a_faire','en_cours','bloquee')`)).rows;
    if (n === 0) {
      await hist(tx, s.id, a.id, `Tâche débloquée : « ${t.titre} » est terminée`);
      await notifier(tx, s.responsableId, { module: "taches", title: `« ${s.titre} » peut démarrer`, link: `/taches/${s.id}` });
    }
  }
}

export async function changerAvancement(a: Acteur, id: string, avancement: number) {
  await db.transaction(async (tx) => {
    const t = await charger(tx, id);
    if (t.responsableId !== a.id && !(await estSuperieur(tx, a, t.responsableId))) throw interdit();
    const nb = (await tx.select({ id: tacheSousTaches.id }).from(tacheSousTaches).where(eq(tacheSousTaches.tacheId, id))).length;
    if (nb) throw new ErreurMetier("L'avancement est calculé à partir des sous-tâches.");
    const v = Math.max(0, Math.min(100, Math.round(avancement / 10) * 10));
    await tx.update(taches).set({ avancement: v, ...(v > 0 && t.statut === "a_faire" ? { statut: "en_cours", demarreeLe: t.demarreeLe ?? aujourdhui() } : {}) }).where(eq(taches.id, id));
    await hist(tx, id, a.id, `Avancement : ${v} %`);
  });
}

/* ------------------------------------------------------------------ Échéances et reports */

const reportSchema = z.object({ nouvelleDate: z.string().regex(DATE), motif: z.enum(["dependance_externe", "surcharge", "changement_priorite", "attente_information", "complexite_sous_estimee", "erreur_saisie", "autre"]), commentaire: z.string().trim().max(1000).default("") });

/** Qui décide des reports : le supérieur principal du responsable ; pour une instruction, son émetteur. */
async function decideurs(tx: Tx, t: typeof taches.$inferSelect) {
  if (t.origine === "instruction") return [t.createdBy];
  const [u] = await tx.select({ s: users.supervisorId }).from(users).where(eq(users.id, t.responsableId));
  return u?.s ? [u.s] : [];
}

/** L'agent demande un report motivé ; seul un supérieur peut l'accorder. */
export async function demanderReport(a: Acteur, id: string, input: unknown) {
  const d = reportSchema.parse(input);
  return db.transaction(async (tx) => {
    const t = await charger(tx, id);
    if (t.responsableId !== a.id) throw interdit("Seul le responsable de la tâche peut demander un report.");
    if (t.privee) throw new ErreurMetier("Une tâche privée se replanifie directement, sans demande.");
    if (!estOuverte(t.statut)) throw new ErreurMetier("La tâche n'est plus ouverte.");
    if (d.nouvelleDate <= t.echeance) throw new ErreurMetier("La nouvelle date doit être postérieure à l'échéance actuelle.");
    const enAttente = await tx.select({ id: tacheReports.id }).from(tacheReports).where(and(eq(tacheReports.tacheId, id), eq(tacheReports.statut, "en_attente")));
    if (enAttente.length) throw new ErreurMetier("Une demande de report est déjà en attente pour cette tâche.", "conflit");
    const [r] = await tx.insert(tacheReports).values({ tacheId: id, demandePar: a.id, ancienneDate: t.echeance, nouvelleDate: d.nouvelleDate, motif: d.motif, commentaire: d.commentaire }).returning();
    await hist(tx, id, a.id, `Demande de report au ${dateFr(d.nouvelleDate)} (${LIBELLES_MOTIF[d.motif]})`);
    await audit(tx, { actorId: a.id, module: "taches", action: "report.demande", entityType: "tache", entityId: id, summary: `${t.titre} : ${dateFr(t.echeance)} → ${dateFr(d.nouvelleDate)}` });
    for (const dec of await decideurs(tx, t)) await notifier(tx, dec, {
      module: "taches", title: `Demande de report : ${t.titre}`, link: `/taches/${id}`,
      email: { body: `Bonjour,\n\nUne demande de report a été faite pour la tâche « ${t.titre} » : du ${dateFr(t.echeance)} au ${dateFr(d.nouvelleDate)}.\nMotif : ${LIBELLES_MOTIF[d.motif]}${d.commentaire ? ` – ${d.commentaire}` : ""}` },
    });
    return r;
  });
}

export async function deciderReport(a: Acteur, reportId: string, approuver: boolean, motifRefus = "") {
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(tacheReports).where(eq(tacheReports.id, reportId)).for("update");
    if (!r) throw introuvable("Demande de report introuvable.");
    if (r.statut !== "en_attente") throw new ErreurMetier("Cette demande a déjà été traitée.");
    const t = await charger(tx, r.tacheId);
    if (!(await peutDeciderReport(tx, a, t))) throw interdit("Seul un supérieur du responsable peut décider de ce report.");
    await tx.update(tacheReports).set({ statut: approuver ? "approuve" : "refuse", decidePar: a.id, decidedAt: new Date(), commentaire: approuver || !motifRefus ? r.commentaire : `${r.commentaire}${r.commentaire ? " | " : ""}Refus : ${motifRefus}` }).where(eq(tacheReports.id, reportId));
    if (approuver) await tx.update(taches).set({ echeance: r.nouvelleDate }).where(eq(taches.id, t.id));
    await hist(tx, t.id, a.id, approuver ? `Report approuvé : échéance du ${dateFr(r.ancienneDate)} au ${dateFr(r.nouvelleDate)}` : `Demande de report refusée${motifRefus ? ` : ${motifRefus}` : ""}`);
    await audit(tx, { actorId: a.id, module: "taches", action: approuver ? "report.approuve" : "report.refuse", entityType: "tache", entityId: t.id, summary: `${t.titre} : ${dateFr(r.ancienneDate)} → ${dateFr(r.nouvelleDate)}` });
    await notifier(tx, r.demandePar, { module: "taches", title: `Report ${approuver ? "accordé" : "refusé"} : ${t.titre}`, link: `/taches/${t.id}`, email: { body: approuver ? `Bonjour,\n\nVotre demande de report de la tâche « ${t.titre} » au ${dateFr(r.nouvelleDate)} a été approuvée.` : `Bonjour,\n\nVotre demande de report de la tâche « ${t.titre} » a été refusée. L'échéance reste fixée au ${dateFr(t.echeance)}.${motifRefus ? `\nMotif : ${motifRefus}` : ""}` } });
  });
}
async function peutDeciderReport(tx: Tx, a: Acteur, t: typeof taches.$inferSelect) {
  if (t.origine === "instruction") return t.createdBy === a.id || a.roles.includes("superviseur_general");
  return estSuperieur(tx, a, t.responsableId);
}

/** Le supérieur reporte directement (sans demande) : le report est compté et tracé comme les autres. */
export async function reporterParSuperieur(a: Acteur, id: string, input: unknown) {
  const d = reportSchema.parse(input);
  return db.transaction(async (tx) => {
    const t = await charger(tx, id);
    if (t.privee) throw interdit();
    if (!(await peutDeciderReport(tx, a, t))) throw interdit("Seul un supérieur du responsable peut modifier l'échéance.");
    if (!estOuverte(t.statut)) throw new ErreurMetier("La tâche n'est plus ouverte.");
    if (d.nouvelleDate === t.echeance) throw new ErreurMetier("La nouvelle date est identique à l'échéance actuelle.");
    await tx.update(tacheReports).set({ statut: "remplace", decidePar: a.id, decidedAt: new Date() }).where(and(eq(tacheReports.tacheId, id), eq(tacheReports.statut, "en_attente")));
    await tx.insert(tacheReports).values({ tacheId: id, demandePar: a.id, decidePar: a.id, statut: "approuve", decidedAt: new Date(), ancienneDate: t.echeance, nouvelleDate: d.nouvelleDate, motif: d.motif, commentaire: d.commentaire });
    await tx.update(taches).set({ echeance: d.nouvelleDate }).where(eq(taches.id, id));
    await hist(tx, id, a.id, `Échéance modifiée par le supérieur : ${dateFr(t.echeance)} → ${dateFr(d.nouvelleDate)} (${LIBELLES_MOTIF[d.motif]})`);
    await audit(tx, { actorId: a.id, module: "taches", action: "report.direct", entityType: "tache", entityId: id, summary: `${t.titre} : ${dateFr(t.echeance)} → ${dateFr(d.nouvelleDate)}` });
    await notifier(tx, t.responsableId, { module: "taches", title: `Nouvelle échéance : ${t.titre}`, link: `/taches/${id}`, email: { body: `Bonjour,\n\nL'échéance de la tâche « ${t.titre} » a été modifiée du ${dateFr(t.echeance)} au ${dateFr(d.nouvelleDate)}.\nMotif : ${LIBELLES_MOTIF[d.motif]}` } });
  });
}

/** Correction de l'engagement initial (erreur de saisie) : réservée au supérieur, toujours tracée. */
export async function corrigerEcheanceInitiale(a: Acteur, id: string, date: string, justification: string) {
  if (!DATE.test(date)) throw new ErreurMetier("Date invalide.");
  if (!justification.trim()) throw new ErreurMetier("Indiquez la raison de la correction.");
  await db.transaction(async (tx) => {
    const t = await charger(tx, id);
    if (!(await estSuperieur(tx, a, t.responsableId))) throw interdit("Seul un supérieur peut corriger l'échéance initiale.");
    if (date < t.assigneeLe) throw new ErreurMetier("L'échéance initiale ne peut pas précéder la date d'assignation.");
    const nbReports = (await tx.select({ id: tacheReports.id }).from(tacheReports).where(and(eq(tacheReports.tacheId, id), eq(tacheReports.statut, "approuve")))).length;
    await tx.update(taches).set({ echeanceInitiale: date, ...(nbReports ? {} : { echeance: date }) }).where(eq(taches.id, id));
    await hist(tx, id, a.id, `Échéance initiale corrigée : ${dateFr(t.echeanceInitiale)} → ${dateFr(date)} (${justification.trim()})`);
    await audit(tx, { actorId: a.id, module: "taches", action: "echeance_initiale.corrigee", entityType: "tache", entityId: id, summary: `${t.titre} : ${dateFr(t.echeanceInitiale)} → ${dateFr(date)}`, details: { justification } });
  });
}

/** Tâche privée : le responsable replanifie librement (hors règles générales). */
export async function replanifierPrivee(a: Acteur, id: string, date: string) {
  await db.transaction(async (tx) => {
    const t = await charger(tx, id);
    if (!t.privee || t.responsableId !== a.id) throw interdit("Seul le responsable d'une tâche privée peut la replanifier librement.");
    if (!DATE.test(date) || date < t.assigneeLe) throw new ErreurMetier("Date invalide.");
    await tx.update(taches).set({ echeance: date }).where(eq(taches.id, id));
    await hist(tx, id, a.id, `Échéance modifiée : ${dateFr(t.echeance)} → ${dateFr(date)}`);
  });
}

export async function basculerPrivee(a: Acteur, id: string, privee: boolean) {
  await db.transaction(async (tx) => {
    const t = await charger(tx, id);
    if (t.responsableId !== a.id) throw interdit("Seul le responsable peut changer la visibilité de sa tâche.");
    if (t.privee === privee) return;
    if (privee) {
      const p = await lireParametres(tx);
      const [e] = await tx.select({ type: espaces.type }).from(espaces).where(eq(espaces.id, t.espaceId));
      const b = blocagePrivee({ origine: t.origine, createdBy: t.createdBy, responsableId: t.responsableId, nbContributeurs: (await contributeurs(tx, id)).length, typeEspace: e.type }, { ...(await quotaPrive(tx, a.id)), max: p["taches.privees.max"], pourcentage: p["taches.privees.pourcentage"] });
      if (b) throw new ErreurMetier(b);
      const enAttente = await tx.select({ id: tacheReports.id }).from(tacheReports).where(and(eq(tacheReports.tacheId, id), eq(tacheReports.statut, "en_attente")));
      if (enAttente.length) throw new ErreurMetier("Une demande de report est en attente : la tâche ne peut pas devenir privée.");
    }
    await tx.update(taches).set({ privee }).where(eq(taches.id, id));
    await hist(tx, id, a.id, privee ? "Tâche rendue privée" : "Tâche rendue visible");
    await audit(tx, { actorId: a.id, module: "taches", action: privee ? "tache.privee" : "tache.visible", entityType: "tache", entityId: id, summary: privee ? "(contenu masqué)" : t.titre });
  });
}

/* ------------------------------------------------------------------ Sous-tâches, dépendances, commentaires, fichiers */

async function exigerModif(tx: Tx, a: Acteur, id: string) {
  const t = await charger(tx, id);
  if (t.responsableId !== a.id && !(await estSuperieur(tx, a, t.responsableId))) throw interdit();
  return t;
}
async function recalculerAvancement(tx: Tx, id: string) {
  const st = await tx.select({ faite: tacheSousTaches.faite }).from(tacheSousTaches).where(eq(tacheSousTaches.tacheId, id));
  if (!st.length) return;
  const v = Math.round((st.filter((s) => s.faite).length / st.length) * 100);
  const [t] = await tx.select().from(taches).where(eq(taches.id, id));
  if (t.statut === "terminee") return;
  await tx.update(taches).set({ avancement: v, ...(v > 0 && t.statut === "a_faire" ? { statut: "en_cours" as const, demarreeLe: t.demarreeLe ?? aujourdhui() } : {}) }).where(eq(taches.id, id));
}
export async function ajouterSousTache(a: Acteur, id: string, libelle: string) {
  if (!libelle.trim()) throw new ErreurMetier("Indiquez la sous-tâche.");
  await db.transaction(async (tx) => {
    await exigerModif(tx, a, id);
    const [{ n }] = (await tx.execute<{ n: number }>(sql`select coalesce(max(ordre),0)::int + 1 as n from tache_sous_taches where tache_id = ${id}`)).rows;
    await tx.insert(tacheSousTaches).values({ tacheId: id, libelle: libelle.trim().slice(0, 300), ordre: n });
    await hist(tx, id, a.id, `Sous-tâche ajoutée : ${libelle.trim()}`);
    await recalculerAvancement(tx, id);
  });
}
export async function cocherSousTache(a: Acteur, sousTacheId: string, faite: boolean) {
  await db.transaction(async (tx) => {
    const [s] = await tx.select().from(tacheSousTaches).where(eq(tacheSousTaches.id, sousTacheId));
    if (!s) throw introuvable();
    await exigerModif(tx, a, s.tacheId);
    await tx.update(tacheSousTaches).set({ faite }).where(eq(tacheSousTaches.id, sousTacheId));
    await hist(tx, s.tacheId, a.id, `Sous-tâche ${faite ? "terminée" : "rouverte"} : ${s.libelle}`);
    await recalculerAvancement(tx, s.tacheId);
  });
}
export async function supprimerSousTache(a: Acteur, sousTacheId: string) {
  await db.transaction(async (tx) => {
    const [s] = await tx.select().from(tacheSousTaches).where(eq(tacheSousTaches.id, sousTacheId));
    if (!s) return;
    await exigerModif(tx, a, s.tacheId);
    await tx.delete(tacheSousTaches).where(eq(tacheSousTaches.id, sousTacheId));
    await hist(tx, s.tacheId, a.id, `Sous-tâche supprimée : ${s.libelle}`);
    await recalculerAvancement(tx, s.tacheId);
  });
}
export async function ajouterDependance(a: Acteur, id: string, dependDeId: string) {
  await db.transaction(async (tx) => {
    const t = await exigerModif(tx, a, id);
    const p = await charger(tx, dependDeId);
    if (p.espaceId !== t.espaceId) throw new ErreurMetier("Une dépendance doit concerner une tâche du même projet.");
    const cycle = await tx.execute<{ ok: boolean }>(sql`with recursive c as (select depend_de_id as id from tache_dependances where tache_id = ${dependDeId} union select d.depend_de_id from tache_dependances d join c on d.tache_id = c.id) select exists(select 1 from c where id = ${id}) as ok`);
    if (dependDeId === id || cycle.rows[0]?.ok) throw new ErreurMetier("Cette dépendance créerait une boucle.");
    await tx.insert(tacheDependances).values({ tacheId: id, dependDeId }).onConflictDoNothing();
    await hist(tx, id, a.id, `Dépendance ajoutée : attend « ${p.titre} »`);
  });
}
export async function retirerDependance(a: Acteur, id: string, dependDeId: string) {
  await db.transaction(async (tx) => {
    await exigerModif(tx, a, id);
    await tx.delete(tacheDependances).where(and(eq(tacheDependances.tacheId, id), eq(tacheDependances.dependDeId, dependDeId)));
    await hist(tx, id, a.id, "Dépendance retirée");
  });
}
export async function commenter(a: Acteur, id: string, texte: string) {
  if (!texte.trim()) throw new ErreurMetier("Le commentaire est vide.");
  await db.transaction(async (tx) => {
    const t = await charger(tx, id);
    if (!(await peutVoir(tx, a, t))) throw interdit();
    await tx.insert(tacheCommentaires).values({ tacheId: id, auteurId: a.id, texte: texte.trim().slice(0, 4000) });
    await hist(tx, id, a.id, "Commentaire ajouté");
    for (const u of new Set([t.responsableId, t.createdBy, ...(await contributeurs(tx, id))])) if (u !== a.id) await notifier(tx, u, { module: "taches", title: `Nouveau commentaire sur « ${t.titre} »`, link: `/taches/${id}` });
  });
}
export async function enregistrerFichier(a: Acteur, id: string, f: { nom: string; taille: number; mime: string; chemin: string }) {
  return db.transaction(async (tx) => {
    const t = await charger(tx, id);
    if (!(await peutVoir(tx, a, t))) throw interdit();
    const [r] = await tx.insert(tacheFichiers).values({ tacheId: id, ...f, uploadedBy: a.id }).returning();
    await hist(tx, id, a.id, `Pièce jointe ajoutée : ${f.nom}`);
    await audit(tx, { actorId: a.id, module: "taches", action: "fichier.ajoute", entityType: "tache", entityId: id, summary: f.nom });
    return r;
  });
}
export async function fichierAutorise(a: Acteur, fichierId: string) {
  const [f] = await db.select().from(tacheFichiers).where(eq(tacheFichiers.id, fichierId));
  if (!f) throw introuvable();
  const t = await charger(db, f.tacheId);
  if (!(await peutVoir(db, a, t))) throw interdit();
  return f;
}

/* ------------------------------------------------------------------ Équipe et indicateurs */

export async function demandesReportATraiter(a: Acteur) {
  const desc = (await descendance(db, a.id)).map((d) => d.userId);
  const conds = [eq(tacheReports.statut, "en_attente")];
  const cible = a.roles.includes("superviseur_general") ? sql`true` : or(desc.length ? inArray(taches.responsableId, desc) : sql`false`, and(eq(taches.origine, "instruction"), eq(taches.createdBy, a.id)));
  return db.select({ report: tacheReports, titre: taches.titre, tacheId: taches.id, responsable: sql<string>`${users.prenoms} || ' ' || ${users.nom}`, nbReports: sql<number>`(select count(*)::int from tache_reports r where r.tache_id = "taches"."id" and r.statut = 'approuve')` })
    .from(tacheReports).innerJoin(taches, eq(taches.id, tacheReports.tacheId)).innerJoin(users, eq(users.id, taches.responsableId))
    .where(and(...conds, eq(taches.privee, false), cible!)).orderBy(asc(tacheReports.createdAt));
}

async function lignesStat(ids: string[]) {
  if (!ids.length) return [];
  return db.select({ responsableId: taches.responsableId, statut: taches.statut, privee: taches.privee, createdAt: taches.createdAt, assigneeLe: taches.assigneeLe, echeanceInitiale: taches.echeanceInitiale, echeance: taches.echeance, clotureeAt: taches.clotureeAt, priorite: taches.priorite,
    nbReports: sql<number>`(select count(*)::int from tache_reports r where r.tache_id = "taches"."id" and r.statut = 'approuve')` })
    .from(taches).where(inArray(taches.responsableId, ids));
}

/** Indicateurs par collaborateur pour la page « Mon équipe ». */
export async function indicateursEquipe(a: Acteur, semaines = 12) {
  const ids = (await proprietairesVisibles(db, a.id)).filter((x) => x !== a.id);
  const rows = await lignesStat(ids);
  const personnes = ids.length ? await db.select({ id: users.id, nom: sql<string>`${users.prenoms} || ' ' || ${users.nom}`, fonction: users.fonction, supervisorId: users.supervisorId, sigle: structures.sigle }).from(users).innerJoin(structures, eq(structures.id, users.structureId)).where(and(inArray(users.id, ids), eq(users.actif, true))) : [];
  const today = aujourdhui();
  return personnes.map((p) => {
    const ts = rows.filter((r) => r.responsableId === p.id);
    const ouvertes = ts.filter((t) => !t.privee && estOuverte(t.statut));
    return { ...p, direct: p.supervisorId === a.id, ind: indicateurs(ts, semaines, today), charge: ouvertes.reduce((s, t) => s + ({ critique: 3, haute: 2, normale: 1, basse: 0.5 }[t.priorite] ?? 1), 0) };
  }).sort((x, y) => y.ind.enRetard - x.ind.enRetard);
}

/** Tableau de bord : par direction (périmètre global) ou par collaborateur direct avec son équipe. */
export async function tableauDeBord(a: Acteur, semaines = 12) {
  const today = aujourdhui();
  const global = estGlobal(a);
  const ids = (await proprietairesVisibles(db, a.id)).filter((x) => global || x !== a.id);
  const rows = await lignesStat(ids);
  const total = indicateurs(rows, semaines, today);
  let groupes: { cle: string; libelle: string; ind: ReturnType<typeof indicateurs> }[];
  if (global) {
    const st = await db.select({ id: structures.id, sigle: structures.sigle, uid: users.id }).from(users).innerJoin(structures, eq(structures.id, users.structureId));
    const parStruct = new Map<string, Set<string>>();
    st.forEach((s) => { const k = `${s.id}|${s.sigle}`; (parStruct.get(k) ?? parStruct.set(k, new Set()).get(k)!).add(s.uid); });
    groupes = [...parStruct.entries()].map(([k, set]) => ({ cle: k.split("|")[0], libelle: k.split("|")[1], ind: indicateurs(rows.filter((r) => set.has(r.responsableId)), semaines, today) })).filter((g) => g.ind.ouvertes + g.ind.cloturees > 0);
  } else {
    const directs = await db.select({ id: users.id, nom: sql<string>`${users.prenoms} || ' ' || ${users.nom}` }).from(users).where(and(eq(users.supervisorId, a.id), eq(users.actif, true)));
    groupes = [];
    for (const d of directs) {
      const equipe = new Set([d.id, ...(await descendance(db, d.id)).map((x) => x.userId)]);
      groupes.push({ cle: d.id, libelle: d.nom, ind: indicateurs(rows.filter((r) => equipe.has(r.responsableId)), semaines, today) });
    }
  }
  const flux: { semaine: string; assignees: number; cloturees: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const fin = ajouterJours(today, -7 * i), debut = ajouterJours(fin, -6);
    const pub = rows.filter((r) => !r.privee);
    flux.push({ semaine: fin, assignees: pub.filter((r) => r.assigneeLe >= debut && r.assigneeLe <= fin).length, cloturees: pub.filter((r) => r.clotureeAt && jourDe(r.clotureeAt)! >= debut && jourDe(r.clotureeAt)! <= fin).length });
  }
  const motifs = ids.length ? (await db.execute<{ motif: keyof typeof LIBELLES_MOTIF; n: number }>(sql`select r.motif, count(*)::int as n from tache_reports r join taches t on t.id = r.tache_id where r.statut = 'approuve' and not t.privee and r.created_at > now() - (${semaines * 7} || ' days')::interval and t.responsable_id in (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)}) group by r.motif order by n desc`)).rows : [];
  return { global, total, groupes, flux, motifs };
}

/* ------------------------------------------------------------------ Tâches planifiées (worker) */

/** Relances quotidiennes : rappel J-n avant échéance, puis relance des retards tous les n jours. */
export async function relancesDuJour() {
  const p = await lireParametres(db);
  const today = aujourdhui();
  const ouvertes = await db.select().from(taches).where(and(eq(taches.privee, false), inArray(taches.statut, ["a_faire", "en_cours", "bloquee"])));
  let n = 0;
  await db.transaction(async (tx) => {
    for (const t of ouvertes) {
      const ecart = ecartJours(t.echeance, today);
      if (ecart === p["taches.rappel.jours_avant"]) { await notifier(tx, t.responsableId, { module: "taches", title: `Rappel : « ${t.titre} » arrive à échéance le ${dateFr(t.echeance)}`, link: `/taches/${t.id}`, email: { body: `Bonjour,\n\nLa tâche « ${t.titre} » arrive à échéance le ${dateFr(t.echeance)}.` } }); n++; }
      else if (ecart < 0 && (-ecart) % p["taches.relance.tous_les_jours"] === 0) {
        await notifier(tx, t.responsableId, { module: "taches", title: `Relance : « ${t.titre} » est en retard de ${-ecart} jours`, link: `/taches/${t.id}`, email: { body: `Bonjour,\n\nLa tâche « ${t.titre} » devait être terminée le ${dateFr(t.echeance)} (${-ecart} jours de retard).\nMettez-la à jour, ou demandez un report motivé à votre supérieur.` } });
        n++;
      }
    }
  });
  return n;
}

/** Synthèse hebdomadaire de chaque responsable (lui compris) et note aux superviseurs généraux. */
export async function synthesesHebdomadaires() {
  const p = await lireParametres(db);
  const today = aujourdhui(), il7 = ajouterJours(today, -7);
  const responsables = await db.execute<{ id: string; prenoms: string }>(sql`select distinct s.id, s.prenoms from users s join users u on u.supervisor_id = s.id where s.actif and u.actif`);
  let n = 0;
  await db.transaction(async (tx) => {
    for (const r of responsables.rows) {
      const ids = [r.id, ...(await descendance(tx, r.id)).map((d) => d.userId)];
      const ts = await tx.select().from(taches).where(and(inArray(taches.responsableId, ids), eq(taches.privee, false)));
      const closes = ts.filter((t) => t.clotureeAt && jourDe(t.clotureeAt)! > il7), retard = ts.filter((t) => estOuverte(t.statut) && t.echeance < today), nouvelles = ts.filter((t) => t.assigneeLe > il7);
      const corps = `Bonjour ${r.prenoms},\n\nSynthèse de la semaine pour votre équipe (vous compris, ${ids.length} personnes) :\n\n■ Clôturées : ${closes.length} (dont ${closes.filter((t) => jourDe(t.clotureeAt)! <= t.echeanceInitiale).length} dans le délai initial)\n■ En retard : ${retard.length}\n${retard.slice(0, 10).map((t) => `  • ${t.titre} (${ecartJours(today, t.echeance)} j)`).join("\n")}\n■ Nouvelles tâches : ${nouvelles.length}`;
      await notifier(tx, r.id, { module: "taches", title: `Synthèse hebdomadaire de votre équipe – ${dateFr(today)}`, link: "/taches/equipe", email: { body: corps } });
      n++;
    }
    if (p["taches.synthese.superviseurs_generaux"]) {
      const sg = await tx.execute<{ user_id: string }>(sql`select user_id from user_roles where role = 'superviseur_general'`);
      const lignes = await tx.execute<{ sigle: string; ouvertes: number; retard: number }>(sql`select s.sigle, count(*) filter (where t.statut in ('a_faire','en_cours','bloquee'))::int as ouvertes, count(*) filter (where t.statut in ('a_faire','en_cours','bloquee') and t.echeance < ${today})::int as retard from taches t join users u on u.id = t.responsable_id join structures s on s.id = u.structure_id where not t.privee group by s.sigle order by retard desc`);
      const corps = `Note hebdomadaire d'exécution du ${dateFr(today)}\n\n${lignes.rows.map((l) => `  ${l.sigle.padEnd(8)} ouvertes ${String(l.ouvertes).padStart(4)} · en retard ${String(l.retard).padStart(4)}`).join("\n")}`;
      for (const s of sg.rows) { await notifier(tx, s.user_id, { module: "taches", title: `Note hebdomadaire d'exécution – ${dateFr(today)}`, link: "/taches/pilotage", email: { body: corps } }); n++; }
    }
  });
  return n;
}
