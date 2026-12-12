/**
 * Processus d'arrière-plan (lancé séparément de l'application web : `npm run worker`).
 * File de tâches PostgreSQL (pg-boss) : aucune infrastructure supplémentaire.
 *  - emails.envoyer      : toutes les minutes, vide la boîte d'envoi (email_outbox)
 *  - taches.relances     : chaque jour à 07:30 (heure de Porto-Novo), rappels et relances de retard
 *  - taches.syntheses    : chaque heure, envoie les synthèses hebdomadaires au jour et à l'heure fixés par l'administrateur
 */
import { PgBoss } from "pg-boss";
import { env } from "@/server/env";
import { db, pool } from "@/server/db/client";
import { envoyerEmailsEnAttente } from "@/server/core/mailer";
import { lireParametres } from "@/server/core/settings";
import { relancesDuJour, synthesesHebdomadaires } from "@/server/modules/taches/service";

const TZ = "Africa/Porto-Novo";
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const log = (msg: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), worker: true, msg, ...extra }));

/** Jour et heure locaux de Porto-Novo, indépendamment du fuseau du serveur. */
export function maintenantLocal(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", hour: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  const idx = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { jour: JOURS[idx], heure: Number(p.hour) % 24 };
}

async function main() {
  const boss = new PgBoss({ connectionString: env.DATABASE_URL, schema: "pgboss" });
  boss.on("error", (e) => log("erreur pg-boss", { erreur: String(e) }));
  await boss.start();

  const files = ["emails.envoyer", "taches.relances", "taches.syntheses"];
  for (const f of files) await boss.createQueue(f, { retryLimit: 2, retryDelay: 60 });

  await boss.schedule("emails.envoyer", "* * * * *", null, { tz: TZ });
  await boss.schedule("taches.relances", "30 7 * * *", null, { tz: TZ });
  await boss.schedule("taches.syntheses", "0 * * * *", null, { tz: TZ });

  await boss.work("emails.envoyer", async () => {
    const r = await envoyerEmailsEnAttente();
    if (r.envoyes || r.echecs) log("e-mails traités", r);
  });
  await boss.work("taches.relances", async () => log("relances envoyées", { n: await relancesDuJour() }));
  await boss.work("taches.syntheses", async () => {
    const p = await lireParametres(db);
    const { jour, heure } = maintenantLocal();
    if (jour !== p["taches.synthese.jour"] || heure !== Number(p["taches.synthese.heure"].split(":")[0])) return;
    log("synthèses hebdomadaires envoyées", { n: await synthesesHebdomadaires() });
  });

  log("worker démarré", { files });
  const arret = async (sig: string) => { log("arrêt", { sig }); await boss.stop({ graceful: true, timeout: 20_000 }); await pool.end(); process.exit(0); };
  process.on("SIGTERM", () => void arret("SIGTERM"));
  process.on("SIGINT", () => void arret("SIGINT"));
}

if (process.env.VITEST === undefined) main().catch((e) => { console.error(e); process.exit(1); });
