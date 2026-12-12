import { eq } from "drizzle-orm";
import { settings } from "@/server/db/schema";
import type { Tx } from "@/server/db/client";
import { audit } from "./audit";

/** Paramètres réglables par l'administrateur, avec leurs valeurs par défaut. */
export const PARAMETRES_DEFAUT = {
  "taches.privees.max": 3,
  "taches.privees.pourcentage": 20,
  "taches.retroactivite.jours": 60,
  "taches.reouverture.jours": 7,
  "taches.rappel.jours_avant": 2,
  "taches.relance.tous_les_jours": 2,
  "taches.synthese.jour": "vendredi",
  "taches.synthese.heure": "17:00",
  "taches.synthese.superviseurs_generaux": true,
  "besoins.modification_apres_envoi": true,
  "auth.tentatives_max": 5,
} as const;
export type CleParametre = keyof typeof PARAMETRES_DEFAUT;
export type Parametres = { -readonly [K in CleParametre]: (typeof PARAMETRES_DEFAUT)[K] extends number ? number : (typeof PARAMETRES_DEFAUT)[K] extends boolean ? boolean : string };

export async function lireParametres(tx: Tx): Promise<Parametres> {
  const rows = await tx.select().from(settings);
  const out = { ...PARAMETRES_DEFAUT } as Record<string, unknown>;
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out as Parametres;
}

export async function ecrireParametre<K extends CleParametre>(tx: Tx, key: K, value: Parametres[K], actorId: string) {
  const defaut = PARAMETRES_DEFAUT[key];
  if (typeof defaut !== typeof value) throw new Error(`Type invalide pour ${key}`);
  const [avant] = await tx.select().from(settings).where(eq(settings.key, key));
  await tx.insert(settings).values({ key, value: value as never, updatedBy: actorId, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.key, set: { value: value as never, updatedBy: actorId, updatedAt: new Date() } });
  await audit(tx, { actorId, module: "admin", action: "parametre.modifie", entityType: "parametre", entityId: key, summary: `${key} : ${JSON.stringify(avant?.value ?? defaut)} → ${JSON.stringify(value)}` });
}
