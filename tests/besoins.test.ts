import { describe, expect, it } from "vitest";
import { campagneOuverte, consolide, decider, enregistrerDemande, maDemande, remplissage } from "@/server/modules/besoins/service";
import { exporterClasseur, exporterRapport } from "@/server/modules/besoins/exports";
import { acteur, AGENT, CHARGE, CHEF, DIRECTEUR } from "./helpers";

const equipement = { Ordinateur: "hors_service", Imprimante: "bon", Onduleur: "aucun", Bureau: "bon", "Fauteuil ou chaise": "usage", "Armoire de rangement": "bon", "Climatisation du bureau": "bon", "Connexion Internet": "bon" } as const;
const saisie = (lignes: object[], justification = "Poste hors service") => ({ equipementActuel: equipement, lignes, justification, observations: "" });
const ordinateur = { materielCode: "M23", libelleLibre: null, quantite: 1, nature: "remplacement", priorite: "urgente", usage: "individuel", precisions: "" };

describe("module Besoins", () => {
  it("l'agent enregistre un brouillon puis envoie sa demande ; son supérieur est notifié", async () => {
    const a = await acteur(AGENT), c = (await campagneOuverte())!;
    await enregistrerDemande(a, c.id, saisie([ordinateur], ""), false);
    const r = await enregistrerDemande(a, c.id, saisie([ordinateur, { ...ordinateur, materielCode: "M12", priorite: "normale", nature: "nouvelle_dotation" }]), true);
    expect(r.reference).toMatch(/^MCI-BM-\d{4}-/);
    const d = await maDemande(a.id, c.id);
    expect(d?.statut).toBe("envoyee");
    expect(d?.lignes).toHaveLength(2);
  });
  it("règles de saisie : mobilier du Cabinet, matériel roulant, justification", async () => {
    const a = await acteur(CHEF), c = (await campagneOuverte())!;
    await expect(enregistrerDemande(a, c.id, saisie([{ ...ordinateur, materielCode: "M03" }]), true)).rejects.toThrow(/réservé au Cabinet/);
    await expect(enregistrerDemande(a, c.id, saisie([{ ...ordinateur, materielCode: "M18" }]), true)).rejects.toThrow(/justification est obligatoire/);
    await expect(enregistrerDemande(a, c.id, saisie([ordinateur], ""), true)).rejects.toThrow(/justification est obligatoire/);
  });
  it("seul un supérieur hiérarchique peut valider ; la demande validée est figée", async () => {
    const agent = await acteur(AGENT), charge = await acteur(CHARGE), dir = await acteur(DIRECTEUR), c = (await campagneOuverte())!;
    const d = (await maDemande(agent.id, c.id))!;
    await expect(decider(charge, d.id, "valider")).rejects.toThrow(/supérieur/);
    await expect(decider(dir, d.id, "renvoyer", "")).rejects.toThrow(/motif/);
    await decider(dir, d.id, "valider"); // le directeur est supérieur de niveau 2
    expect((await maDemande(agent.id, c.id))?.statut).toBe("validee");
    await expect(enregistrerDemande(agent, c.id, saisie([ordinateur]), true)).rejects.toThrow(/validée/);
  });
  it("consolidé, remplissage et exports", async () => {
    const c = (await campagneOuverte())!;
    const cons = await consolide(c.id, { statuts: ["envoyee", "validee"] });
    expect(cons.find((m) => m.cle === "M23")!.total).toBeGreaterThan(0);
    const rem = await remplissage(c.id);
    expect(rem.find((r) => r.sigle === "DRFM")!.repondants).toBeGreaterThan(0);
    expect((await exporterClasseur(c.id)).subarray(0, 2).toString()).toBe("PK");
    expect((await exporterRapport(c.id, { validesSeulement: true })).subarray(0, 2).toString()).toBe("PK");
  });
});
