import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { structures, users } from "@/server/db/schema";
import { exigerUtilisateur } from "@/server/auth/session";
import { executer, texte } from "@/server/web/actions";
import { audit } from "@/server/core/audit";
import { ErreurMetier } from "@/server/core/errors";
import { EnTete, Flash } from "@/components/ui";

export const metadata = { title: "Mon profil" };

async function enregistrer(form: FormData) {
  "use server";
  const u = await exigerUtilisateur();
  await executer("/profil", async () => {
    const service = texte(form, "service"), fonction = texte(form, "fonction"), telephone = texte(form, "telephone");
    if (!service || !fonction || telephone.replace(/\D/g, "").length < 8) throw new ErreurMetier("Renseignez le service, la fonction et un numéro de téléphone valide.");
    await db.transaction(async (tx) => {
      await tx.update(users).set({ service, fonction, telephone, profilComplet: true }).where(eq(users.id, u.id));
      await audit(tx, { actorId: u.id, module: "socle", action: "profil.modifie", entityType: "user", entityId: u.id });
    });
    return "Profil enregistré.";
  });
}

export default async function Profil({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const u = await exigerUtilisateur();
  const [st] = await db.select().from(structures).where(eq(structures.id, u.structureId));
  return (
    <>
      <EnTete titre={sp.premiere ? "Complétez votre profil" : "Mon profil"} sousTitre="Ces informations sont reprises dans vos demandes et vos tâches." />
      <Flash sp={sp} />
      <form action={enregistrer} className="card" style={{ maxWidth: 680 }}>
        <div className="grid2">
          <div className="fld"><label>Nom et prénoms</label><div>{u.prenoms} {u.nom}</div></div>
          <div className="fld"><label>Adresse e-mail</label><div>{u.email}</div></div>
          <div className="fld"><label>Structure</label><div>{st?.libelle}</div></div>
          <div className="fld"><label>Rôles</label><div>{u.roles.length ? u.roles.join(", ") : "Agent"}</div></div>
          <div className="fld"><label htmlFor="sv">Service</label><input className="in" id="sv" name="service" defaultValue={u.service} required /></div>
          <div className="fld"><label htmlFor="fo">Fonction</label><input className="in" id="fo" name="fonction" defaultValue={u.fonction} required /></div>
          <div className="fld"><label htmlFor="tel">Téléphone</label><input className="in" id="tel" name="telephone" type="tel" defaultValue={u.telephone} required /></div>
        </div>
        <p style={{ fontSize: 13, color: "var(--mut)" }}>La structure, le supérieur hiérarchique et les rôles sont attribués par l'administrateur.</p>
        <button className="btn">Enregistrer</button>
      </form>
    </>
  );
}
