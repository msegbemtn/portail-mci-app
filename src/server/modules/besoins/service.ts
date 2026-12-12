/**
 * Module Besoins en matériel : règles métier.
 * Les pages et les actions appellent uniquement ces fonctions ; elles ne lisent ni n'écrivent les tables directement.
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/server/db/client";
import { campagnes, demandeLignes, demandes, materiels, structures, users } from "@/server/db/schema";
import { audit } from "@/server/core/audit";
import { notifier } from "@/server/core/notify";
import { lireParametres } from "@/server/core/settings";
import { descendance, estSuperieurDe, type Role } from "@/server/core/hierarchy";
import { ErreurMetier, interdit, introuvable } from "@/server/core/errors";
import { aujourdhui, dateFr } from "@/lib/dates";

export const EQUIPEMENTS = ["Ordinateur", "Imprimante", "Onduleur", "Bureau", "Fauteuil ou chaise", "Armoire de rangement", "Climatisation du bureau", "Connexion Internet"] as const;
export const ETATS = { aucun: "Je n'en ai pas", bon: "Bon état", usage: "Usagé", hors_service: "Hors service" } as const;
export const NATURES = { nouvelle_dotation: "Nouvelle dotation", remplacement: "Remplacement", complement: "Complément" } as const;
export const PRIORITES = { urgente: "Urgente", elevee: "Élevée", normale: "Normale" } as const;
export const USAGES = { individuel: "Individuel", partage: "Partagé" } as const;
export const CATEGORIES = { informatique: "Informatique et réseau", impression: "Impression et reprographie", mobilier: "Mobilier de bureau", climatisation: "Climatisation", roulant: "Matériel roulant", cabinet: "Dotation du Cabinet du Ministre" } as const;
export const PERIODES = { annee: "Année entière", s1: "1er semestre", s2: "2e semestre" } as const;
export const STATUTS = { brouillon: "Brouillon", envoyee: "Envoyée", validee: "Validée", renvoyee: "Renvoyée" } as const;
/** Statuts pris en compte comme « a répondu » dans le taux de remplissage. */
export const REPONDU = ["envoyee", "validee", "renvoyee"] as const;

type Acteur = { id: string; roles: Role[]; structureId: number };
const estCharge = (a: Acteur) => a.roles.includes("charge_compte") || a.roles.includes("admin");

/* ------------------------------------------------------------------ Référentiels et campagnes */

export const listerMateriels = (tx: Tx = db) => tx.select().from(materiels).orderBy(asc(materiels.ordre), asc(materiels.code));
export const listerCampagnes = (tx: Tx = db) => tx.select().from(campagnes).orderBy(desc(campagnes.exercice), asc(campagnes.periode));
export async function campagneOuverte(tx: Tx = db) {
  const [c] = await tx.select().from(campagnes).where(eq(campagnes.statut, "ouverte")).orderBy(desc(campagnes.exercice)).limit(1);
  return c ?? null;
}
export async function campagneParId(id: number, tx: Tx = db) {
  const [c] = await tx.select().from(campagnes).where(eq(campagnes.id, id));
  return c ?? null;
}
/** Campagne précédente de même période (exercice − 1), pour les comparaisons. */
export async function campagnePrecedente(c: { exercice: number; periode: "annee" | "s1" | "s2" }, tx: Tx = db) {
  const [p] = await tx.select().from(campagnes).where(and(eq(campagnes.exercice, c.exercice - 1), eq(campagnes.periode, c.periode)));
  return p ?? null;
}

const campagneSchema = z.object({
  exercice: z.coerce.number().int().min(2020).max(2100),
  periode: z.enum(["annee", "s1", "s2"]),
  ouverture: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cloture: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export async function creerCampagne(acteur: Acteur, input: unknown) {
  if (!estCharge(acteur)) throw interdit();
  const d = campagneSchema.parse(input);
  if (d.cloture <= d.ouverture) throw new ErreurMetier("La date de clôture doit suivre la date d'ouverture.");
  return db.transaction(async (tx) => {
    const exist = await tx.select({ id: campagnes.id }).from(campagnes).where(and(eq(campagnes.exercice, d.exercice), eq(campagnes.periode, d.periode)));
    if (exist.length) throw new ErreurMetier("Cette campagne existe déjà.", "conflit");
    const [c] = await tx.insert(campagnes).values({ ...d, statut: "planifiee" }).returning();
    await audit(tx, { actorId: acteur.id, module: "besoins", action: "campagne.creee", entityType: "campagne", entityId: String(c.id), summary: `Exercice ${c.exercice} · ${PERIODES[c.periode]}` });
    return c;
  });
}
export async function changerStatutCampagne(acteur: Acteur, id: number, statut: "ouverte" | "cloturee") {
  if (!estCharge(acteur)) throw interdit();
  await db.transaction(async (tx) => {
    const [c] = await tx.update(campagnes).set({ statut }).where(eq(campagnes.id, id)).returning();
    if (!c) throw introuvable("Campagne introuvable.");
    await audit(tx, { actorId: acteur.id, module: "besoins", action: statut === "ouverte" ? "campagne.ouverte" : "campagne.cloturee", entityType: "campagne", entityId: String(id), summary: `Exercice ${c.exercice} · ${PERIODES[c.periode]}` });
  });
}

/* ------------------------------------------------------------------ Demande de l'agent */

export async function demandeComplete(id: string, tx: Tx = db) {
  const [d] = await tx.select().from(demandes).where(eq(demandes.id, id));
  if (!d) return null;
  const lignes = await tx.select().from(demandeLignes).where(eq(demandeLignes.demandeId, id));
  const [agent] = await tx.select({ id: users.id, nom: users.nom, prenoms: users.prenoms, email: users.email, telephone: users.telephone, fonction: users.fonction, service: users.service, structureId: users.structureId, supervisorId: users.supervisorId, sigle: structures.sigle, structure: structures.libelle })
    .from(users).innerJoin(structures, eq(structures.id, users.structureId)).where(eq(users.id, d.userId));
  return { ...d, lignes, agent };
}
export async function maDemande(userId: string, campagneId: number, tx: Tx = db) {
  const [d] = await tx.select({ id: demandes.id }).from(demandes).where(and(eq(demandes.userId, userId), eq(demandes.campagneId, campagneId)));
  return d ? demandeComplete(d.id, tx) : null;
}
export async function mesDemandes(userId: string) {
  return db.select({ id: demandes.id, reference: demandes.reference, statut: demandes.statut, envoyeeAt: demandes.envoyeeAt, exercice: campagnes.exercice, periode: campagnes.periode, campagneStatut: campagnes.statut,
    articles: sql<number>`(select count(*)::int from ${demandeLignes} l where l.demande_id = "demandes"."id")`,
    unites: sql<number>`(select coalesce(sum(l.quantite),0)::int from ${demandeLignes} l where l.demande_id = "demandes"."id")` })
    .from(demandes).innerJoin(campagnes, eq(campagnes.id, demandes.campagneId)).where(eq(demandes.userId, userId)).orderBy(desc(campagnes.exercice));
}

const ligneSchema = z.object({
  materielCode: z.string().nullable(),
  libelleLibre: z.string().trim().max(200).nullable(),
  quantite: z.coerce.number().int().min(1).max(999),
  nature: z.enum(["nouvelle_dotation", "remplacement", "complement"]),
  priorite: z.enum(["urgente", "elevee", "normale"]),
  usage: z.enum(["individuel", "partage"]).default("individuel"),
  precisions: z.string().trim().max(500).default(""),
});
export const saisieSchema = z.object({
  equipementActuel: z.record(z.string(), z.enum(["aucun", "bon", "usage", "hors_service"])),
  lignes: z.array(ligneSchema).max(60),
  justification: z.string().trim().max(3000).default(""),
  observations: z.string().trim().max(2000).default(""),
});
export type Saisie = z.infer<typeof saisieSchema>;

/**
 * Enregistre la demande de l'agent pour la campagne ouverte (brouillon ou envoi).
 * Règles : campagne ouverte ; une seule demande par agent et par campagne ; une demande validée est figée ;
 * une demande envoyée n'est modifiable que si le paramètre l'autorise ; mobilier du Cabinet réservé au Cabinet ;
 * justification obligatoire pour le matériel roulant et pour tout envoi.
 */
export async function enregistrerDemande(acteur: Acteur, campagneId: number, input: unknown, envoyer: boolean) {
  const s = saisieSchema.parse(input);
  return db.transaction(async (tx) => {
    const c = await campagneParId(campagneId, tx);
    if (!c || c.statut !== "ouverte") throw new ErreurMetier("Cette campagne n'est pas ouverte.");
    const p = await lireParametres(tx);
    const [exist] = await tx.select().from(demandes).where(and(eq(demandes.userId, acteur.id), eq(demandes.campagneId, campagneId)));
    if (exist?.statut === "validee") throw new ErreurMetier("Votre demande a été validée : elle ne peut plus être modifiée.");
    if (exist?.statut === "envoyee" && !p["besoins.modification_apres_envoi"]) throw new ErreurMetier("Votre demande a été envoyée : elle ne peut plus être modifiée.");

    const cat = await tx.select().from(materiels);
    const parCode = new Map(cat.map((m) => [m.code, m]));
    const [st] = await tx.select({ sigle: structures.sigle }).from(structures).where(eq(structures.id, acteur.structureId));
    for (const l of s.lignes) {
      if (l.materielCode) {
        const m = parCode.get(l.materielCode);
        if (!m || !m.actif) throw new ErreurMetier(`Matériel inconnu ou retiré du catalogue : ${l.materielCode}.`);
        if (m.categorie === "cabinet" && st?.sigle !== "CABINET") throw new ErreurMetier(`« ${m.libelle} » est réservé au Cabinet du Ministre.`);
        if (m.justificationObligatoire && !l.precisions) throw new ErreurMetier(`Une justification est obligatoire pour « ${m.libelle} ».`);
      } else if (!l.libelleLibre) throw new ErreurMetier("Chaque matériel non listé doit avoir une désignation.");
    }
    if (envoyer) {
      if (!s.lignes.length) throw new ErreurMetier("Sélectionnez au moins un matériel avant d'envoyer.");
      const manquants = EQUIPEMENTS.filter((e) => !s.equipementActuel[e]);
      if (manquants.length) throw new ErreurMetier(`Renseignez l'état de votre équipement actuel : ${manquants.join(", ")}.`);
      if (!s.justification) throw new ErreurMetier("La justification est obligatoire pour envoyer la demande.");
    }

    const maintenant = new Date();
    const valeurs = { equipementActuel: s.equipementActuel, justification: s.justification, observations: s.observations };
    let id: string;
    if (exist) {
      id = exist.id;
      await tx.update(demandes).set({ ...valeurs, ...(envoyer ? { statut: "envoyee" as const, envoyeeAt: maintenant, commentaireSuperviseur: "" } : {}) }).where(eq(demandes.id, id));
      await tx.delete(demandeLignes).where(eq(demandeLignes.demandeId, id));
    } else {
      const [d] = await tx.insert(demandes).values({ campagneId, userId: acteur.id, ...valeurs, statut: envoyer ? "envoyee" : "brouillon", envoyeeAt: envoyer ? maintenant : null }).returning();
      id = d.id;
    }
    if (s.lignes.length) await tx.insert(demandeLignes).values(s.lignes.map((l) => ({ ...l, demandeId: id, materielCode: l.materielCode || null, libelleLibre: l.materielCode ? null : l.libelleLibre })));

    let reference = exist?.reference ?? null;
    if (envoyer && !reference) {
      reference = `MCI-BM-${c.exercice}-${id.slice(0, 6).toUpperCase()}`;
      await tx.update(demandes).set({ reference }).where(eq(demandes.id, id));
    }
    await audit(tx, { actorId: acteur.id, module: "besoins", action: envoyer ? (exist && exist.statut !== "brouillon" ? "demande.modifiee" : "demande.envoyee") : "demande.brouillon", entityType: "demande", entityId: id, summary: `${reference ?? "Brouillon"} · ${s.lignes.length} article(s)` });

    if (envoyer) {
      const [agent] = await tx.select({ supervisorId: users.supervisorId, prenoms: users.prenoms, nom: users.nom }).from(users).where(eq(users.id, acteur.id));
      if (agent?.supervisorId) await notifier(tx, agent.supervisorId, {
        module: "besoins", title: `Demande de matériel à valider : ${agent.prenoms} ${agent.nom}`, link: `/besoins/demandes/${id}`,
        email: { body: `Bonjour,\n\n${agent.prenoms} ${agent.nom} a envoyé sa demande de matériel pour l'exercice ${c.exercice} (${s.lignes.length} article(s)).\nMerci de la valider ou de la renvoyer pour correction avant le ${dateFr(c.cloture)}.` },
      });
    }
    return { id, reference };
  });
}

/* ------------------------------------------------------------------ Validation par le superviseur */

export async function peutValider(acteurId: string, agentId: string, tx: Tx = db) { return estSuperieurDe(tx, acteurId, agentId); }

export async function decider(acteur: Acteur, demandeId: string, decision: "valider" | "renvoyer", motif = "") {
  return db.transaction(async (tx) => {
    const [d] = await tx.select().from(demandes).where(eq(demandes.id, demandeId)).for("update");
    if (!d) throw introuvable("Demande introuvable.");
    if (!(await peutValider(acteur.id, d.userId, tx))) throw interdit("Seul un supérieur hiérarchique de l'agent peut décider de cette demande.");
    if (d.statut !== "envoyee") throw new ErreurMetier("Seule une demande envoyée peut être validée ou renvoyée.");
    const c = await campagneParId(d.campagneId, tx);
    if (c?.statut !== "ouverte") throw new ErreurMetier("La campagne est close.");
    if (decision === "renvoyer" && !motif.trim()) throw new ErreurMetier("Indiquez le motif du renvoi : il sera communiqué à l'agent.");
    await tx.update(demandes).set(decision === "valider"
      ? { statut: "validee", valideeAt: new Date(), valideePar: acteur.id, commentaireSuperviseur: "" }
      : { statut: "renvoyee", commentaireSuperviseur: motif.trim() }).where(eq(demandes.id, demandeId));
    await audit(tx, { actorId: acteur.id, module: "besoins", action: decision === "valider" ? "demande.validee" : "demande.renvoyee", entityType: "demande", entityId: demandeId, summary: d.reference ?? "", details: motif ? { motif } : undefined });
    await notifier(tx, d.userId, {
      module: "besoins", title: decision === "valider" ? "Votre demande de matériel a été validée" : "Votre demande de matériel est à corriger", link: "/besoins",
      email: { body: decision === "valider" ? `Bonjour,\n\nVotre demande de matériel ${d.reference ?? ""} a été validée par votre supérieur.` : `Bonjour,\n\nVotre demande de matériel ${d.reference ?? ""} vous a été renvoyée pour correction.\nMotif : ${motif.trim()}\n\nMerci de la corriger et de la renvoyer.` },
    });
  });
}

/** Agents de la descendance du superviseur, avec l'état de leur demande pour la campagne. */
export async function etatDirection(acteurId: string, campagneId: number) {
  const desc = await descendance(db, acteurId);
  if (!desc.length) return [];
  const ids = desc.map((d) => d.userId);
  const rows = await db.select({ id: users.id, nom: users.nom, prenoms: users.prenoms, fonction: users.fonction, service: users.service, supervisorId: users.supervisorId, sigle: structures.sigle,
    demandeId: demandes.id, statut: demandes.statut, envoyeeAt: demandes.envoyeeAt, updatedAt: demandes.updatedAt,
    unites: sql<number>`(select coalesce(sum(l.quantite),0)::int from ${demandeLignes} l where l.demande_id = "demandes"."id")` })
    .from(users).innerJoin(structures, eq(structures.id, users.structureId))
    .leftJoin(demandes, and(eq(demandes.userId, users.id), eq(demandes.campagneId, campagneId)))
    .where(and(inArray(users.id, ids), eq(users.actif, true))).orderBy(asc(users.nom));
  const niveau = new Map(desc.map((d) => [d.userId, d.niveau]));
  return rows.map((r) => ({ ...r, niveau: niveau.get(r.id) ?? 1 }));
}

/* ------------------------------------------------------------------ Pilotage (chargé de compte) */

export type FiltreConsolide = { statuts: ("envoyee" | "validee")[]; priorite?: "urgente" | "elevee" | "normale"; structureId?: number };

/** Tableau consolidé matériels × structures, dans l'ordre du catalogue. */
export async function consolide(campagneId: number, f: FiltreConsolide) {
  const conds = [eq(demandes.campagneId, campagneId), inArray(demandes.statut, f.statuts)];
  if (f.priorite) conds.push(eq(demandeLignes.priorite, f.priorite));
  if (f.structureId) conds.push(eq(users.structureId, f.structureId));
  const rows = await db.select({ code: demandeLignes.materielCode, libre: demandeLignes.libelleLibre, libelle: materiels.libelle, ordre: materiels.ordre, sigle: structures.sigle, qte: sql<number>`sum(${demandeLignes.quantite})::int`, urg: sql<number>`sum(case when ${demandeLignes.priorite} = 'urgente' then ${demandeLignes.quantite} else 0 end)::int` })
    .from(demandeLignes).innerJoin(demandes, eq(demandes.id, demandeLignes.demandeId)).innerJoin(users, eq(users.id, demandes.userId)).innerJoin(structures, eq(structures.id, users.structureId))
    .leftJoin(materiels, eq(materiels.code, demandeLignes.materielCode))
    .where(and(...conds)).groupBy(demandeLignes.materielCode, demandeLignes.libelleLibre, materiels.libelle, materiels.ordre, structures.sigle);
  const map = new Map<string, { cle: string; libelle: string; ordre: number; parStructure: Record<string, number>; total: number; urgent: number }>();
  for (const r of rows) {
    const cle = r.code ?? `libre:${(r.libre ?? "").toLowerCase()}`;
    const m = map.get(cle) ?? { cle, libelle: r.libelle ?? r.libre ?? "", ordre: r.ordre ?? 9999, parStructure: {}, total: 0, urgent: 0 };
    m.parStructure[r.sigle] = (m.parStructure[r.sigle] ?? 0) + r.qte; m.total += r.qte; m.urgent += r.urg;
    map.set(cle, m);
  }
  return [...map.values()].sort((a, b) => a.ordre - b.ordre || a.libelle.localeCompare(b.libelle));
}

/** Remplissage par structure : répondants rapportés à l'effectif du référentiel. */
export async function remplissage(campagneId: number) {
  const r = await db.execute<{ id: number; sigle: string; libelle: string; groupe: string; effectif: number; repondants: number; envoyees: number; validees: number; derniere: string | null }>(sql`
    select s.id, s.sigle, s.libelle, s.groupe, s.effectif,
      count(distinct d.user_id) filter (where d.statut in ('envoyee','validee','renvoyee'))::int as repondants,
      count(*) filter (where d.statut = 'envoyee')::int as envoyees,
      count(*) filter (where d.statut = 'validee')::int as validees,
      max(d.envoyee_at)::text as derniere
    from structures s
    left join users u on u.structure_id = s.id
    left join demandes d on d.user_id = u.id and d.campagne_id = ${campagneId}
    where s.actif group by s.id order by s.groupe, s.id`);
  return r.rows.map((x) => ({ ...x, taux: x.effectif ? x.repondants / x.effectif : null }));
}

export async function toutesLesDemandes(campagneId: number, f: { structureId?: number; statut?: string; q?: string } = {}) {
  const conds = [eq(demandes.campagneId, campagneId)];
  if (f.structureId) conds.push(eq(users.structureId, f.structureId));
  if (f.statut) conds.push(eq(demandes.statut, f.statut as "envoyee"));
  if (f.q) conds.push(sql`(${users.nom} || ' ' || ${users.prenoms} || ' ' || coalesce(${demandes.reference}, '')) ilike ${"%" + f.q + "%"}`);
  return db.select({ id: demandes.id, reference: demandes.reference, statut: demandes.statut, envoyeeAt: demandes.envoyeeAt, nom: users.nom, prenoms: users.prenoms, fonction: users.fonction, sigle: structures.sigle,
    unites: sql<number>`(select coalesce(sum(l.quantite),0)::int from ${demandeLignes} l where l.demande_id = "demandes"."id")` })
    .from(demandes).innerJoin(users, eq(users.id, demandes.userId)).innerJoin(structures, eq(structures.id, users.structureId))
    .where(and(...conds)).orderBy(desc(demandes.envoyeeAt)).limit(500);
}

/** Droit de lecture d'une demande : l'agent, ses supérieurs, le chargé de compte, l'administrateur. */
export async function peutLire(acteur: Acteur, agentId: string) {
  return acteur.id === agentId || estCharge(acteur) || (await estSuperieurDe(db, acteur.id, agentId));
}
export { estCharge, aujourdhui };
