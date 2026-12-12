import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { descendance, estSuperieurDe, proprietairesVisibles } from "@/server/core/hierarchy";
import { definirObservateur, definirRole, modifierUtilisateur } from "@/server/modules/admin/service";
import { acteur, ADMIN, AGENT, CHEF, DC, DIRECTEUR } from "./helpers";

describe("organigramme et visibilité", () => {
  it("un agent sans collaborateur ne voit que lui-même", async () => {
    const a = await acteur(AGENT);
    expect(await proprietairesVisibles(db, a.id)).toEqual([a.id]);
  });
  it("la visibilité descend en cascade sur tous les niveaux", async () => {
    const dir = await acteur(DIRECTEUR), chef = await acteur(CHEF), agent = await acteur(AGENT);
    const v = await proprietairesVisibles(db, dir.id);
    expect(v).toContain(chef.id);
    expect(v).toContain(agent.id); // niveau 2
    expect((await descendance(db, dir.id)).find((d) => d.userId === agent.id)?.niveau).toBe(2);
    expect(await estSuperieurDe(db, dir.id, agent.id)).toBe(true);
    expect(await estSuperieurDe(db, agent.id, dir.id)).toBe(false);
  });
  it("les superviseurs généraux et l'administrateur voient tout le monde", async () => {
    const dc = await acteur(DC), admin = await acteur(ADMIN);
    const n = (await db.execute<{ n: number }>(sql`select count(*)::int as n from users`)).rows[0].n;
    expect((await proprietairesVisibles(db, dc.id)).length).toBe(n);
    expect((await proprietairesVisibles(db, admin.id)).length).toBe(n);
  });
  it("un observateur voit la personne observée, sans sa hiérarchie", async () => {
    const admin = await acteur(ADMIN), chef = await acteur(CHEF), dc = await acteur(DC);
    const agentDc = (await descendance(db, dc.id))[0].userId;
    await definirObservateur(admin, agentDc, chef.id, true);
    expect(await proprietairesVisibles(db, chef.id)).toContain(agentDc);
    await definirObservateur(admin, agentDc, chef.id, false);
    expect(await proprietairesVisibles(db, chef.id)).not.toContain(agentDc);
  });
  it("une boucle dans l'organigramme est refusée", async () => {
    const admin = await acteur(ADMIN), dir = await acteur(DIRECTEUR), agent = await acteur(AGENT);
    await expect(modifierUtilisateur(admin, dir.id, { supervisorId: agent.id })).rejects.toThrow(/descendance/);
  });
  it("le dernier administrateur ne peut pas perdre son rôle", async () => {
    const admin = await acteur(ADMIN);
    await expect(definirRole(admin, admin.id, "admin", false)).rejects.toThrow(/propres droits/);
  });
});
