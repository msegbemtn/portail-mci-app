import nodemailer from "nodemailer";
import { and, asc, eq, lt } from "drizzle-orm";
import { db } from "@/server/db/client";
import { emailOutbox } from "@/server/db/schema";
import { env } from "@/server/env";

let transport: nodemailer.Transporter | null = null;
const getTransport = () => (transport ??= nodemailer.createTransport(env.SMTP_URL));

/** Vide la file d'envoi (appelé périodiquement par le worker). Trois tentatives maximum par e-mail. */
export async function envoyerEmailsEnAttente(limite = 50): Promise<{ envoyes: number; echecs: number }> {
  if (env.MAIL_TRANSPORT === "outbox-only") return { envoyes: 0, echecs: 0 };
  const lot = await db.select().from(emailOutbox)
    .where(and(eq(emailOutbox.status, "en_attente"), lt(emailOutbox.attempts, 3)))
    .orderBy(asc(emailOutbox.createdAt)).limit(limite);
  let envoyes = 0, echecs = 0;
  for (const m of lot) {
    try {
      await getTransport().sendMail({ from: env.MAIL_FROM, to: m.toName ? `"${m.toName}" <${m.toEmail}>` : m.toEmail, subject: m.subject, text: m.bodyText });
      await db.update(emailOutbox).set({ status: "envoye", sentAt: new Date(), attempts: m.attempts + 1 }).where(eq(emailOutbox.id, m.id));
      envoyes++;
    } catch (err) {
      const attempts = m.attempts + 1;
      await db.update(emailOutbox).set({ attempts, lastError: String(err).slice(0, 500), status: attempts >= 3 ? "echec" : "en_attente" }).where(eq(emailOutbox.id, m.id));
      echecs++;
    }
  }
  return { envoyes, echecs };
}
