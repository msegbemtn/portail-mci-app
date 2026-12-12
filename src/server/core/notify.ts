import { emailOutbox, notifications, users } from "@/server/db/schema";
import type { Tx } from "@/server/db/client";
import { eq } from "drizzle-orm";
import { env } from "@/server/env";

export type Message = { module: "socle" | "besoins" | "taches"; title: string; link?: string; email?: { subject?: string; body: string } };

/**
 * Notifie un utilisateur dans l'application et, si un corps d'e-mail est fourni, place un e-mail en file d'envoi.
 * L'envoi effectif est fait par le worker (aucune attente réseau pendant la requête de l'utilisateur).
 */
export async function notifier(tx: Tx, userId: string, m: Message) {
  await tx.insert(notifications).values({ userId, module: m.module, title: m.title, link: m.link ?? null });
  if (m.email) {
    const [u] = await tx.select({ email: users.email, prenoms: users.prenoms, nom: users.nom, actif: users.actif }).from(users).where(eq(users.id, userId));
    if (u?.actif) await envoyerEmail(tx, { to: u.email, toName: `${u.prenoms} ${u.nom}`, subject: m.email.subject ?? m.title, body: m.email.body, link: m.link });
  }
}

export async function envoyerEmail(tx: Tx, e: { to: string; toName?: string; subject: string; body: string; link?: string }) {
  const lien = e.link ? `\n\nOuvrir : ${env.APP_URL}${e.link}` : "";
  await tx.insert(emailOutbox).values({
    toEmail: e.to, toName: e.toName ?? null, subject: e.subject,
    bodyText: `${e.body}${lien}\n\n—\nPortail des services internes · Ministère du Commerce intérieur\nCet e-mail est envoyé automatiquement, merci de ne pas y répondre.`,
  });
}
