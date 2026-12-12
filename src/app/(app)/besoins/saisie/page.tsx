import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { structures } from "@/server/db/schema";
import { exigerUtilisateur } from "@/server/auth/session";
import { CATEGORIES, EQUIPEMENTS, ETATS, NATURES, PERIODES, PRIORITES, USAGES, campagneOuverte, listerMateriels, maDemande } from "@/server/modules/besoins/service";
import { dateFr } from "@/lib/dates";
import { EnTete } from "@/components/ui";
import { Assistant } from "./assistant";

export const metadata = { title: "Saisir mes besoins" };

export default async function Saisie() {
  const u = await exigerUtilisateur();
  const c = await campagneOuverte();
  if (!c) redirect("/besoins?erreur=" + encodeURIComponent("Aucune campagne n'est ouverte."));
  const d = await maDemande(u.id, c.id);
  if (d?.statut === "validee") redirect("/besoins?erreur=" + encodeURIComponent("Votre demande est validée : elle ne peut plus être modifiée."));
  const [st] = await db.select({ sigle: structures.sigle }).from(structures).where(eq(structures.id, u.structureId));
  const catalogue = (await listerMateriels()).filter((m) => m.actif && (m.categorie !== "cabinet" || st?.sigle === "CABINET"));
  return (
    <>
      <EnTete titre={d ? "Modifier ma demande" : "Exprimer mes besoins"} sousTitre={`Exercice ${c.exercice} · ${PERIODES[c.periode]} · clôture le ${dateFr(c.cloture)} · ${u.prenoms} ${u.nom}, ${u.fonction}`} retour="/besoins" />
      <Assistant campagneId={c.id} catalogue={catalogue.map((m) => ({ code: m.code, libelle: m.libelle, categorie: m.categorie, justification: m.justificationObligatoire }))}
        categories={CATEGORIES} equipements={[...EQUIPEMENTS]} etats={ETATS} natures={NATURES} priorites={PRIORITES} usages={USAGES}
        initial={d ? { equipementActuel: d.equipementActuel, justification: d.justification, observations: d.observations, lignes: d.lignes.map((l) => ({ materielCode: l.materielCode, libelleLibre: l.libelleLibre, quantite: l.quantite, nature: l.nature, priorite: l.priorite, usage: l.usage, precisions: l.precisions })) } : null} />
    </>
  );
}
