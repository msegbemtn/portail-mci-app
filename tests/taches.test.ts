import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { taches } from "@/server/db/schema";
import { ajouterDependance, ajouterSousTache, basculerPrivee, changerStatut, cocherSousTache, corrigerEcheanceInitiale, creerProjet, creerTache, deciderReport, demanderReport, demandesReportATraiter, detailTache, listerTaches, reporterParSuperieur, tableauDeBord } from "@/server/modules/taches/service";
import { blocagePrivee, indicateurs, occurrenceSuivante } from "@/server/modules/taches/regles";
import { ajouterJours, aujourdhui } from "@/lib/dates";
import { acteur, AGENT, CHARGE, CHEF, DC, DIRECTEUR } from "./helpers";

const T = aujourdhui();

describe("règles pures", () => {
  it("occurrence suivante et fin de série", () => {
    expect(occurrenceSuivante("2026-12-14", { frequence: "hebdomadaire" })).toBe("2026-12-21");
    expect(occurrenceSuivante("2026-01-31", { frequence: "mensuelle" })).toBe("2026-03-03");
    expect(occurrenceSuivante("2026-12-14", { frequence: "hebdomadaire", jusquau: "2026-12-20" })).toBeNull();
  });
  it("blocages des tâches privées", () => {
    const base = { origine: "initiative", createdBy: "a", responsableId: "a", nbContributeurs: 0, typeEspace: "management" };
    const q = { ouvertes: 10, privees: 0, max: 3, pourcentage: 20 };
    expect(blocagePrivee(base, q)).toBeNull();
    expect(blocagePrivee({ ...base, origine: "instruction" }, q)).toMatch(/instruction/);
    expect(blocagePrivee({ ...base, createdBy: "b" }, q)).toMatch(/supérieur/);
    expect(blocagePrivee({ ...base, typeEspace: "projet" }, q)).toMatch(/projet/);
    expect(blocagePrivee(base, { ...q, privees: 3 })).toMatch(/Quota/);
  });
  it("indicateurs : échéance initiale contre échéance révisée", () => {
    const t = (init: string, ech: string, clos: string) => ({ statut: "terminee" as const, privee: false, createdAt: new Date(), assigneeLe: ajouterJours(T, -20), echeanceInitiale: init, echeance: ech, clotureeAt: new Date(`${clos}T12:00:00+01:00`), nbReports: init === ech ? 0 : 1 });
    const i = indicateurs([t(ajouterJours(T, -5), ajouterJours(T, -5), ajouterJours(T, -6)), t(ajouterJours(T, -8), ajouterJours(T, -2), ajouterJours(T, -3))], 4, T);
    expect(i.tauxInitial).toBe(0.5);
    expect(i.tauxRevise).toBe(1);
  });
});

describe("module Tâches", () => {
  let idAgent = "";
  it("l'agent crée une tâche ; il ne peut pas en assigner une à son supérieur", async () => {
    const a = await acteur(AGENT), chef = await acteur(CHEF);
    const t = await creerTache(a, { titre: "Préparer le tableau des engagements", responsableId: a.id, assigneeLe: ajouterJours(T, -10), echeance: ajouterJours(T, 3) });
    idAgent = t.id;
    expect(t.origine).toBe("initiative");
    expect(t.echeanceInitiale).toBe(t.echeance);
    await expect(creerTache(a, { titre: "Tâche pour mon chef", responsableId: chef.id, assigneeLe: T, echeance: T })).rejects.toThrow(/votre équipe/);
    await expect(creerTache(a, { titre: "Trop ancienne", responsableId: a.id, assigneeLe: ajouterJours(T, -90), echeance: T })).rejects.toThrow(/remonter/);
  });
  it("seul le supérieur reporte : l'agent demande, le chef décide, le report est compté", async () => {
    const a = await acteur(AGENT), chef = await acteur(CHEF), charge = await acteur(CHARGE);
    await demanderReport(a, idAgent, { nouvelleDate: ajouterJours(T, 10), motif: "surcharge" });
    await expect(demanderReport(a, idAgent, { nouvelleDate: ajouterJours(T, 12), motif: "surcharge" })).rejects.toThrow(/déjà en attente/);
    const att = (await demandesReportATraiter(chef)).find((x) => x.tacheId === idAgent)!;
    await expect(deciderReport(charge, att.report.id, true)).rejects.toThrow(/supérieur/);
    await deciderReport(chef, att.report.id, true);
    const [t] = await db.select().from(taches).where(eq(taches.id, idAgent));
    expect(t.echeance).toBe(ajouterJours(T, 10));
    expect(t.echeanceInitiale).toBe(ajouterJours(T, 3)); // l'engagement initial est conservé
    await expect(reporterParSuperieur(a, idAgent, { nouvelleDate: ajouterJours(T, 20), motif: "autre" })).rejects.toThrow(/supérieur/);
    await expect(corrigerEcheanceInitiale(a, idAgent, ajouterJours(T, 5), "erreur")).rejects.toThrow(/supérieur/);
    const dir = await acteur(DIRECTEUR);
    await reporterParSuperieur(dir, idAgent, { nouvelleDate: ajouterJours(T, 15), motif: "changement_priorite" });
    const d = await detailTache(a, idAgent);
    expect(d.reports.filter((r) => r.r.statut === "approuve")).toHaveLength(2);
  });
  it("tâches privées : invisibles des supérieurs, interdites pour une tâche assignée", async () => {
    const a = await acteur(AGENT), chef = await acteur(CHEF), dc = await acteur(DC);
    const p = await creerTache(a, { titre: "Lecture personnelle", responsableId: a.id, assigneeLe: T, echeance: ajouterJours(T, 7), privee: true });
    expect((await listerTaches(chef)).some((t) => t.id === p.id)).toBe(false);
    expect((await listerTaches(dc)).some((t) => t.id === p.id)).toBe(false);
    expect((await listerTaches(a)).some((t) => t.id === p.id)).toBe(true);
    const assignee = await creerTache(chef, { titre: "Analyse demandée par le chef", responsableId: a.id, assigneeLe: T, echeance: ajouterJours(T, 5) });
    await expect(basculerPrivee(a, assignee.id, true)).rejects.toThrow(/assignée/);
    await expect(detailTache(chef, p.id)).rejects.toThrow(/périmètre/);
  });
  it("sous-tâches, récurrence et dépendances", async () => {
    const a = await acteur(AGENT), chef = await acteur(CHEF);
    const projet = await creerProjet(chef, { nom: "Atelier de validation du budget", structureId: chef.structureId, chefId: a.id, fin: ajouterJours(T, 40), modele: "atelier" });
    const L = (await listerTaches(a, { espaceId: projet.id })).sort((x, y) => x.echeance.localeCompare(y.echeance));
    expect(L).toHaveLength(6);
    expect(L[1].attend).toBe(1); // tâches du modèle enchaînées
    await ajouterSousTache(a, L[0].id, "Lister les directions");
    await ajouterSousTache(a, L[0].id, "Valider la liste");
    const st = (await detailTache(a, L[0].id)).sousTaches;
    await cocherSousTache(a, st[0].id, true);
    expect((await detailTache(a, L[0].id)).tache.avancement).toBe(50);
    await changerStatut(a, L[0].id, "terminee");
    expect((await listerTaches(a, { espaceId: projet.id })).find((t) => t.id === L[1].id)?.attend).toBe(0);
    await expect(ajouterDependance(a, L[0].id, L[1].id)).rejects.toThrow(/boucle/);
    const r = await creerTache(a, { titre: "Point hebdomadaire", responsableId: a.id, assigneeLe: T, echeance: ajouterJours(T, 2), recurrence: { frequence: "hebdomadaire" } });
    await changerStatut(a, r.id, "terminee");
    const suite = (await listerTaches(a, { q: "Point hebdomadaire" })).filter((t) => t.statut === "a_faire");
    expect(suite[0]?.echeance).toBe(ajouterJours(T, 9));
    await expect(changerStatut(a, r.id, "en_cours")).rejects.toThrow(/rouvrir/);
  });
  it("tableau de bord du superviseur général", async () => {
    const dc = await acteur(DC);
    const tb = await tableauDeBord(dc, 12);
    expect(tb.global).toBe(true);
    expect(tb.groupes.length).toBeGreaterThan(3);
    expect(tb.flux).toHaveLength(12);
  });
});
