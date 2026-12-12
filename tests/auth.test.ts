import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { accepterInvitation, connecter, utilisateurDeSession } from "@/server/auth/service";
import { creerUtilisateur } from "@/server/modules/admin/service";
import { erreurMotDePasse } from "@/server/auth/crypto";
import { emailOutbox } from "@/server/db/schema";
import { acteur, ADMIN, AGENT } from "./helpers";

describe("authentification", () => {
  it("connexion réussie puis lecture de la session", async () => {
    const r = await connecter(AGENT, "Demo2027!", "127.0.0.1", "test");
    expect(r.ok).toBe(true);
    if (r.ok) expect((await utilisateurDeSession(r.jeton))?.email).toBe(AGENT);
  });
  it("verrouillage après 5 échecs", async () => {
    const e = "gildas.kpossou@mci-demo.bj";
    for (let i = 0; i < 5; i++) expect((await connecter(e, "mauvais", null, null)).ok).toBe(false);
    const r = await connecter(e, "Demo2027!", null, null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Trop de tentatives/);
  });
  it("règle de mot de passe", () => {
    expect(erreurMotDePasse("court1")).not.toBeNull();
    expect(erreurMotDePasse("sanschiffreici")).not.toBeNull();
    expect(erreurMotDePasse("Correct2027abc")).toBeNull();
  });
  it("invitation : l'administrateur crée un compte, l'agent choisit son mot de passe", async () => {
    const admin = await acteur(ADMIN);
    const u = await creerUtilisateur(admin, { prenoms: "Test", nom: "invite", email: "test.invite@mci-demo.bj", fonction: "Cadre", structureId: 4 });
    const [mail] = await db.select().from(emailOutbox).where(sql`${emailOutbox.toEmail} = 'test.invite@mci-demo.bj'`);
    const jeton = mail.bodyText.match(/\/invitation\/([\w-]+)/)?.[1];
    expect(jeton).toBeTruthy();
    await accepterInvitation(jeton!, "MotDePasse2027", { service: "Études", fonction: "Cadre", telephone: "01 97 00 00 00" });
    expect((await connecter("test.invite@mci-demo.bj", "MotDePasse2027", null, null)).ok).toBe(true);
    await expect(accepterInvitation(jeton!, "MotDePasse2027", { service: "x", fonction: "y", telephone: "0197000000" })).rejects.toThrow(/plus valable/);
    expect(u.nom).toBe("INVITE");
  });
});
