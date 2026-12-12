/**
 * Données de démonstration (recette et formation). Ne jamais lancer en production avec de vraies données.
 * Tous les comptes de démonstration ont le mot de passe : Demo2027!
 */
import { sql } from "drizzle-orm";
import { db, pool } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { hacherMotDePasse } from "@/server/auth/crypto";
import { ajouterJours, aujourdhui } from "@/lib/dates";
import { env } from "@/server/env";
import { INSTRUCTIONS, MATERIELS, NOMS, PRENOMS, PROJETS, STRUCTURES, TACHES_COURANTES } from "./donnees";

if (env.NODE_ENV === "production" && !process.env.SEED_FORCE) throw new Error("Le jeu de démonstration ne se charge pas en production.");

export const MOT_DE_PASSE_DEMO = "Demo2027!";
const strip = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

export async function seed() {
  let r = 20261212;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
  const ri = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const T = aujourdhui();
  const hash = await hacherMotDePasse(MOT_DE_PASSE_DEMO);

  await db.transaction(async (tx) => {
    await tx.execute(sql`truncate table tache_historique, tache_fichiers, tache_commentaires, tache_sous_taches, tache_reports, tache_dependances, tache_contributeurs, taches, espaces, demande_lignes, demandes, campagnes, materiels, notifications, email_outbox, auth_tokens, sessions, supervision_observers, user_roles, users, structures, settings, portal_modules restart identity cascade`);
    // Le journal est en ajout seul : on désactive le déclencheur le temps de le vider (démonstration uniquement).
    await tx.execute(sql`alter table audit_logs disable trigger audit_logs_no_update; truncate audit_logs restart identity; alter table audit_logs enable trigger audit_logs_no_update;`);

    await tx.insert(s.portalModules).values([{ code: "besoins", libelle: "Besoins en matériel", ordre: 1 }, { code: "taches", libelle: "Suivi des tâches et des projets", ordre: 2 }, { code: "conges", libelle: "Congés et absences", actif: false, ordre: 3 }, { code: "courrier", libelle: "Courrier administratif", actif: false, ordre: 4 }]);
    const sts = await tx.insert(s.structures).values(STRUCTURES.map(([sigle, libelle, groupe, effectif]) => ({ sigle, libelle, groupe, effectif }))).returning();
    const sid = (sigle: string) => sts.find((x) => x.sigle === sigle)!.id;
    await tx.insert(s.materiels).values(MATERIELS.map(([code, libelle, categorie], i) => ({ code, libelle, categorie, ordre: Number(code.slice(1)), justificationObligatoire: categorie === "roulant" })));

    // ---------------------------------------------------------- Utilisateurs et organigramme
    const emails = new Set<string>();
    type U = typeof s.users.$inferInsert;
    const tous: (U & { id: string })[] = [];
    const ajouter = async (u: Omit<U, "email" | "passwordHash" | "profilComplet"> & { email?: string }) => {
      let e = u.email ?? `${strip(u.prenoms)}.${strip(u.nom)}@mci-demo.bj`;
      let k = 2; while (emails.has(e)) e = e.replace("@", `${k++}@`);
      emails.add(e);
      const [x] = await tx.insert(s.users).values({ ...u, email: e, passwordHash: hash, profilComplet: true, telephone: `01 97 ${ri(10, 99)} ${ri(10, 99)} ${ri(10, 99)}` }).returning();
      tous.push(x);
      return x;
    };
    const ministre = await ajouter({ prenoms: "Madame la", nom: "Ministre", email: "ministre@mci-demo.bj", fonction: "Ministre", service: "Cabinet", structureId: sid("CABINET") });
    const dc = await ajouter({ prenoms: "Euloge", nom: "HOUNSOU", fonction: "Directeur de cabinet", service: "Cabinet", structureId: sid("CABINET"), supervisorId: ministre.id });
    const assistante = await ajouter({ prenoms: "Prudence", nom: "AHOUANSOU", fonction: "Assistante de la Ministre", service: "Cabinet", structureId: sid("CABINET"), supervisorId: ministre.id });
    const sgm = await ajouter({ prenoms: "Hermann", nom: "GBAGUIDI", fonction: "Secrétaire général du ministère", service: "Direction", structureId: sid("SGM"), supervisorId: ministre.id });
    const FORCE: Record<string, { dir?: [string, string]; chef?: [string, string]; agents?: [string, string][] }> = {
      DRFM: { dir: ["Gildas", "KPOSSOU"], chef: ["Romuald", "AGBO"], agents: [["Rachelle", "ADJOVI"], ["Fabrice", "HOUNSOU"]] },
      DIP: { agents: [["Prisca", "TOKPO"]] },
    };
    const services = ["Service administratif", "Service des études", "Service du suivi-évaluation", "Service technique"];
    for (const [sigle, , , effectif] of STRUCTURES) {
      if (sigle === "SGM" || sigle === "CABINET") {
        const chef = sigle === "SGM" ? sgm : dc;
        for (let i = 0; i < effectif - (sigle === "CABINET" ? 3 : 1); i++) await ajouter({ prenoms: pick(PRENOMS), nom: pick(NOMS), fonction: i < 2 ? "Chargé(e) de mission" : "Assistant(e)", service: sigle === "SGM" ? "Secrétariat général" : "Cabinet", structureId: sid(sigle), supervisorId: chef.id });
        continue;
      }
      const F = FORCE[sigle] ?? {};
      const dir = await ajouter({ prenoms: F.dir?.[0] ?? pick(PRENOMS), nom: F.dir?.[1] ?? pick(NOMS), fonction: "Directeur(trice)", service: "Direction", structureId: sid(sigle), supervisorId: sgm.id });
      const reste = effectif - 1, nbChefs = reste >= 8 ? 2 : 1;
      const chefs = [];
      for (let c = 0; c < nbChefs; c++) chefs.push(await ajouter({ prenoms: (c === 0 && F.chef?.[0]) || pick(PRENOMS), nom: (c === 0 && F.chef?.[1]) || pick(NOMS), fonction: "Chef de service", service: services[c], structureId: sid(sigle), supervisorId: dir.id }));
      const forces = [...(F.agents ?? [])];
      for (let i = 0; i < reste - nbChefs; i++) {
        const f = forces.shift();
        const chef = f ? chefs[0] : chefs[i % chefs.length];
        await ajouter({ prenoms: f?.[0] ?? pick(PRENOMS), nom: f?.[1] ?? pick(NOMS), fonction: i % 7 === 6 ? "Agent d'appui" : pick(["Cadre", "Chargé(e) d'études", "Analyste"]), service: services[chefs.indexOf(chef)], structureId: sid(sigle), supervisorId: chef.id });
      }
    }
    const qui = (p: string, n: string) => tous.find((u) => u.prenoms === p && u.nom === n)!;
    const admin = qui("Prisca", "TOKPO"), charge = qui("Fabrice", "HOUNSOU");
    await tx.insert(s.userRoles).values([
      { userId: ministre.id, role: "superviseur_general" }, { userId: dc.id, role: "superviseur_general" }, { userId: assistante.id, role: "superviseur_general" },
      { userId: admin.id, role: "admin" }, { userId: charge.id, role: "charge_compte" },
    ]);
    const dipDir = tous.find((u) => u.structureId === sid("DIP") && (u.fonction ?? "").startsWith("Directeur"))!;
    await tx.insert(s.supervisionObservers).values({ viewerId: dipDir.id, subjectId: qui("Rachelle", "ADJOVI").id, cascade: false });

    // ---------------------------------------------------------- Besoins : campagnes et demandes
    const [c26] = await tx.insert(s.campagnes).values({ exercice: Number(T.slice(0, 4)), periode: "annee", ouverture: ajouterJours(T, -390), cloture: ajouterJours(T, -315), statut: "cloturee" }).returning();
    const [c27] = await tx.insert(s.campagnes).values({ exercice: Number(T.slice(0, 4)) + 1, periode: "annee", ouverture: ajouterJours(T, -25), cloture: ajouterJours(T, 50), statut: "ouverte" }).returning();
    const courants = ["M23", "M23", "M22", "M24", "M12", "M12", "M20", "M30", "M08", "M11", "M21", "M07", "M13", "M25", "M32", "M18", "M01", "M35"];
    const etat = () => Object.fromEntries(["Ordinateur", "Imprimante", "Onduleur", "Bureau", "Fauteuil ou chaise", "Armoire de rangement", "Climatisation du bureau", "Connexion Internet"].map((e) => [e, pick(["bon", "bon", "usage", "hors_service", "aucun"] as const)]));
    const taux = new Map(sts.map((x) => [x.id, x.sigle === "DRFM" ? 0.75 : rnd() < 0.14 ? 0 : 0.15 + rnd() * 0.85]));
    const agents = tous.filter((u) => u.id !== ministre.id);
    for (const u of agents) {
      const lignes = () => { const L: (typeof s.demandeLignes.$inferInsert)[] = []; const vu = new Set<string>(); for (let j = 0; j < ri(1, 3); j++) { const c = pick(courants); if (vu.has(c)) continue; vu.add(c); L.push({ demandeId: "", materielCode: c, quantite: c === "M30" ? ri(2, 5) : 1, nature: pick(["nouvelle_dotation", "remplacement", "complement"] as const), priorite: pick(["urgente", "elevee", "normale", "normale"] as const), usage: "individuel", precisions: c === "M18" ? "Missions de contrôle des prix sur les marchés" : "" }); } return L; };
      const creer = async (c: typeof c26, statut: "brouillon" | "envoyee" | "validee" | "renvoyee", ilYa: number) => {
        const at = new Date(Date.now() - ilYa * 864e5);
        const [d] = await tx.insert(s.demandes).values({ campagneId: c.id, userId: u.id, statut, equipementActuel: etat(), justification: statut === "brouillon" ? "" : pick(["Équipement actuel hors service.", "Nouveau poste créé dans le service.", "Matériel vétuste, pannes fréquentes.", "Besoin lié aux missions de terrain."]), commentaireSuperviseur: statut === "renvoyee" ? "Merci de préciser la justification." : "", createdAt: at, envoyeeAt: statut === "brouillon" ? null : at, valideeAt: statut === "validee" ? at : null, valideePar: statut === "validee" ? u.supervisorId : null }).returning();
        if (statut !== "brouillon") await tx.update(s.demandes).set({ reference: `MCI-BM-${c.exercice}-${d.id.slice(0, 6).toUpperCase()}` }).where(sql`id = ${d.id}`);
        const L = lignes(); if (L.length) await tx.insert(s.demandeLignes).values(L.map((l) => ({ ...l, demandeId: d.id })));
      };
      if (rnd() < 0.65) await creer(c26, "validee", ri(320, 380));
      if (u.prenoms === "Rachelle") continue; // l'agent de démonstration n'a pas encore fait sa demande 2027
      if (rnd() < (taux.get(u.structureId) ?? 0.5)) { const x = rnd(); await creer(c27, x < 0.32 ? "validee" : x < 0.75 ? "envoyee" : x < 0.8 ? "renvoyee" : "brouillon", ri(0, 24)); }
    }

    // ---------------------------------------------------------- Tâches
    const esp = await tx.insert(s.espaces).values(sts.map((x) => ({ type: "management" as const, nom: `Management – ${x.sigle}`, structureId: x.id }))).returning();
    const [inst] = await tx.insert(s.espaces).values({ type: "instruction", nom: "Instructions de la Ministre", structureId: sid("CABINET"), chefId: dc.id }).returning();
    const projets: { id: string; sigle: string; titres: string[] }[] = [];
    for (const [nom, sigle, titres] of PROJETS) {
      const chef = tous.find((u) => u.structureId === sid(sigle) && u.fonction === "Chef de service")!;
      const [e] = await tx.insert(s.espaces).values({ type: "projet", nom, structureId: sid(sigle), chefId: chef.id, debut: ajouterJours(T, -ri(60, 90)), fin: ajouterJours(T, ri(20, 120)), createdBy: chef.id }).returning();
      projets.push({ id: e.id, sigle, titres });
    }
    const perf: Record<string, number> = { DRFM: 0.72, DRH: 0.8, DPP: 0.66, DGCI: 0.6, DGCE: 0.45, DIP: 0.85 };
    const motifs = ["dependance_externe", "surcharge", "changement_priorite", "attente_information", "complexite_sous_estimee", "autre"] as const;
    const travailleurs = tous.filter((u) => ![ministre.id, dc.id, assistante.id].includes(u.id) && ["SGM", "DRFM", "DRH", "DPP", "DGCI", "DGCE", "DIP"].includes(sts.find((x) => x.id === u.structureId)!.sigle));
    const tachesCreees: { id: string; espaceId: string; statut: string }[] = [];
    for (const u of travailleurs) {
      const sigle = sts.find((x) => x.id === u.structureId)!.sigle, p = perf[sigle] ?? 0.75;
      const mg = esp.find((x) => x.structureId === u.structureId)!, mesProjets = projets.filter((x) => x.sigle === sigle), utilises = new Set<string>();
      const titre = (L: string[]) => { const f = L.filter((x) => !utilises.has(x)); const v = f.length ? pick(f) : pick(TACHES_COURANTES); utilises.add(v); return v; };
      for (let i = 0; i < ((u.fonction ?? "").startsWith("Assistant") ? 4 : ri(5, 8)); i++) {
        const assigne = ajouterJours(T, -ri(1, 58)), duree = ri(4, 28), echInit = ajouterJours(assigne, duree);
        const pj = mesProjets.length && rnd() < 0.5 ? pick(mesProjets) : null;
        const parSup = !!u.supervisorId && rnd() < 0.42;
        let ech = echInit; const reports: { a: string; de: string; motif: (typeof motifs)[number]; at: string }[] = [];
        if (rnd() < (1 - p) * 0.9) for (let j = 0; j < (rnd() < 0.3 ? ri(2, 3) : 1); j++) { const at = ajouterJours(ech, -ri(0, 3)); if (at > T) break; const nd = ajouterJours(ech, ri(4, 15)); reports.push({ de: ech, a: nd, motif: pick(motifs), at }); ech = nd; }
        let statut = pick(["a_faire", "en_cours", "en_cours", "bloquee"] as const) as "a_faire" | "en_cours" | "bloquee" | "terminee", cloture: Date | null = null, avancement = statut === "a_faire" ? 0 : ri(1, 8) * 10;
        const ferme = (j: string) => { statut = "terminee"; avancement = 100; cloture = new Date(`${j > T ? T : j}T16:30:00+01:00`); };
        if (ech < T) { if (rnd() < (ech < ajouterJours(T, -30) ? 0.97 : 0.55 + p * 0.4)) ferme(rnd() > p ? ajouterJours(ech, ri(1, 12)) : ajouterJours(ech, -ri(0, Math.min(duree - 1, 6)))); }
        else if (rnd() < 0.3) ferme(ajouterJours(assigne, ri(1, Math.max(1, -1 + Math.round((Date.parse(T) - Date.parse(assigne)) / 864e5)))));
        const t0 = new Date(`${assigne}T08:${String(ri(10, 59)).padStart(2, "0")}:00+01:00`);
        const [t] = await tx.insert(s.taches).values({ titre: pj ? titre(pj.titres) : titre(TACHES_COURANTES), espaceId: pj?.id ?? mg.id, responsableId: u.id, createdBy: parSup ? u.supervisorId! : u.id, origine: parSup ? "assignation" : "initiative", priorite: pick(["haute", "normale", "normale", "normale", "basse", "critique"] as const), statut, avancement, createdAt: t0, assigneeLe: assigne, echeanceInitiale: echInit, echeance: ech, demarreeLe: (statut as string) === "a_faire" ? null : ajouterJours(assigne, ri(0, 2)), clotureeAt: cloture, recurrence: rnd() < 0.05 ? { frequence: "hebdomadaire" } : null }).returning();
        tachesCreees.push({ id: t.id, espaceId: t.espaceId, statut });
        await tx.insert(s.tacheHistorique).values({ tacheId: t.id, actorId: t.createdBy, at: t0, texte: parSup ? "Tâche créée et assignée" : "Tâche créée" });
        for (const rp of reports) await tx.insert(s.tacheReports).values({ tacheId: t.id, demandePar: u.id, decidePar: u.supervisorId, statut: "approuve", ancienneDate: rp.de, nouvelleDate: rp.a, motif: rp.motif, createdAt: new Date(`${rp.at}T10:00:00+01:00`), decidedAt: new Date(`${rp.at}T15:00:00+01:00`) });
        if (rnd() < 0.3) { const n = ri(3, 5), faites = statut === "terminee" ? n : Math.round((avancement / 100) * n); await tx.insert(s.tacheSousTaches).values(["Collecter les données", "Rédiger le projet de document", "Faire relire par le chef de service", "Intégrer les corrections", "Transmettre au destinataire"].slice(0, n).map((libelle, k) => ({ tacheId: t.id, libelle, ordre: k + 1, faite: k < faites }))); }
      }
    }
    // Dépendances dans les projets.
    for (const pj of projets) { const L = tachesCreees.filter((x) => x.espaceId === pj.id); for (let i = 1; i < L.length; i++) if (rnd() < 0.3) await tx.insert(s.tacheDependances).values({ tacheId: L[i].id, dependDeId: L[ri(0, i - 1)].id }).onConflictDoNothing(); }
    // Une demande de report en attente pour l'agent de démonstration.
    const ra = qui("Rachelle", "ADJOVI"), budget = projets.find((x) => x.sigle === "DRFM")!;
    const [rt] = await tx.insert(s.taches).values({ titre: "Consolider les besoins de fonctionnement des directions", espaceId: budget.id, responsableId: ra.id, createdBy: ra.supervisorId!, origine: "assignation", priorite: "haute", statut: "en_cours", avancement: 75, assigneeLe: ajouterJours(T, -12), echeanceInitiale: ajouterJours(T, -2), echeance: ajouterJours(T, -2), demarreeLe: ajouterJours(T, -11), createdAt: new Date(Date.now() - 12 * 864e5) }).returning();
    await tx.insert(s.tacheSousTaches).values([["Relancer les directions", true], ["Saisir les besoins reçus", true], ["Contrôler les montants", true], ["Rédiger la note de synthèse", false]].map(([libelle, faite], k) => ({ tacheId: rt.id, libelle: libelle as string, faite: faite as boolean, ordre: k + 1 })));
    await tx.insert(s.tacheReports).values({ tacheId: rt.id, demandePar: ra.id, statut: "en_attente", ancienneDate: ajouterJours(T, -2), nouvelleDate: ajouterJours(T, 5), motif: "attente_information", commentaire: "Trois directions n'ont pas encore transmis leurs données." });
    await tx.insert(s.tacheHistorique).values([{ tacheId: rt.id, actorId: ra.supervisorId, at: new Date(Date.now() - 12 * 864e5), texte: "Tâche créée et assignée" }, { tacheId: rt.id, actorId: ra.id, texte: `Demande de report au ${ajouterJours(T, 5).split("-").reverse().join("/")}` }]);
    // Instructions.
    for (const [titre, sigle, ilYa, dans, terminee] of INSTRUCTIONS) {
      const dir = tous.find((u) => u.structureId === sid(sigle) && (u.fonction ?? "").startsWith("Directeur"))!;
      const ech = ajouterJours(T, dans), assigne = ajouterJours(T, -ilYa);
      const [t] = await tx.insert(s.taches).values({ titre, espaceId: inst.id, responsableId: dir.id, createdBy: ilYa % 2 ? dc.id : ministre.id, origine: "instruction", reference: `Réunion de cabinet du ${assigne.split("-").reverse().join("/")}`, priorite: "critique", statut: terminee ? "terminee" : dans < 0 ? "en_cours" : "a_faire", avancement: terminee ? 100 : dans < 0 ? 60 : 20, assigneeLe: assigne, echeanceInitiale: ech, echeance: ech, demarreeLe: dans < 0 || terminee ? ajouterJours(assigne, 1) : null, clotureeAt: terminee ? new Date(`${dans > 0 ? ajouterJours(T, -1) : ech}T12:00:00+01:00`) : null }).returning();
      await tx.insert(s.tacheHistorique).values({ tacheId: t.id, actorId: t.createdBy, texte: "Instruction émise" });
    }
    await tx.insert(s.auditLogs).values({ actorId: admin.id, module: "admin", action: "seed", summary: "Chargement des données de démonstration" });
  });
  const [{ n }] = (await db.execute<{ n: number }>(sql`select count(*)::int as n from users`)).rows;
  const [{ m }] = (await db.execute<{ m: number }>(sql`select count(*)::int as m from taches`)).rows;
  console.log(`Données de démonstration chargées : ${n} utilisateurs, ${m} tâches. Mot de passe des comptes : ${MOT_DE_PASSE_DEMO}`);
}

if (process.argv[1]?.includes("seed")) { await seed(); await pool.end(); }
