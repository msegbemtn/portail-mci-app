/**
 * Régression : les sous-requêtes corrélées doivent viser la table externe.
 * (Drizzle écrit `${table.colonne}` sans préfixe : `r.tache_id = "id"` visait la sous-table.)
 */
import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { listerTaches, tableauDeBord } from "@/server/modules/taches/service";
import { listerUtilisateurs } from "@/server/modules/admin/service";
import { acteur, AGENT, DC } from "./helpers";

describe("sous-requêtes corrélées", () => {
  it("compte les reports approuvés de chaque tâche", async () => {
    const [{ n }] = (await db.execute<{ n: number }>(sql`select count(*)::int as n from tache_reports where statut = 'approuve'`)).rows;
    expect(n).toBeGreaterThan(0);
    const L = await listerTaches(await acteur(DC), { perimetre: "tout" });
    expect(L.reduce((s, t) => s + t.nbReports, 0)).toBe(n);
    expect((await tableauDeBord(await acteur(DC))).total.reportsParTache).toBeGreaterThan(0);
  });
  it("signale la demande de report en attente de l'agent", async () => {
    const L = await listerTaches(await acteur(AGENT));
    expect(L.some((t) => t.reportEnAttente)).toBe(true);
  });
  it("affiche le bon supérieur dans l'administration", async () => {
    const L = await listerUtilisateurs("ADJOVI");
    const ra = L.find((x) => x.u.prenoms === "Rachelle")!;
    expect(ra.sup).toBe("Romuald AGBO");
    expect(ra.observateurs.length).toBe(1);
  });
});
