import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { auditLogs, authTokens, sessions, userRoles, users } from "@/server/db/schema";
import { db, type Tx } from "@/server/db/client";
import { audit } from "@/server/core/audit";
import { envoyerEmail } from "@/server/core/notify";
import { lireParametres } from "@/server/core/settings";
import { ErreurMetier } from "@/server/core/errors";
import { empreinte, erreurMotDePasse, hacherMotDePasse, nouveauJeton, verifierMotDePasse } from "./crypto";

export const DUREE_SESSION_H = 12;
const DUREE_INVITATION_H = 72;
const DUREE_REINIT_H = 2;
const FENETRE_ECHECS_MIN = 15;

export type ResultatConnexion = { ok: true; jeton: string; expire: Date } | { ok: false; message: string };

/** Connexion par e-mail et mot de passe, avec verrouillage temporaire après plusieurs échecs. */
export async function connecter(email: string, motDePasse: string, ip: string | null, userAgent: string | null): Promise<ResultatConnexion> {
  const e = email.trim().toLowerCase();
  const p = await lireParametres(db);
  const [{ n }] = (await db.execute<{ n: number }>(sql`select count(*)::int as n from ${auditLogs} where action = 'auth.echec' and entity_id = ${e} and at > now() - (${FENETRE_ECHECS_MIN} || ' minutes')::interval`)).rows;
  if (n >= p["auth.tentatives_max"]) return { ok: false, message: `Trop de tentatives. Réessayez dans ${FENETRE_ECHECS_MIN} minutes ou réinitialisez votre mot de passe.` };

  const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${e}`);
  const ok = u?.passwordHash ? await verifierMotDePasse(u.passwordHash, motDePasse) : false;
  if (!u || !ok || !u.actif) {
    await audit(db, { actorId: u?.id ?? null, module: "socle", action: "auth.echec", entityType: "email", entityId: e, summary: u && !u.actif ? "Compte désactivé" : "Identifiants incorrects", ip });
    return { ok: false, message: u && ok && !u.actif ? "Ce compte est désactivé. Contactez l'administrateur." : "Adresse e-mail ou mot de passe incorrect." };
  }
  const jeton = nouveauJeton();
  const expire = new Date(Date.now() + DUREE_SESSION_H * 3600e3);
  await db.transaction(async (tx) => {
    await tx.insert(sessions).values({ id: empreinte(jeton), userId: u.id, expiresAt: expire, ip, userAgent: userAgent?.slice(0, 300) ?? null });
    await tx.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, u.id));
    await audit(tx, { actorId: u.id, module: "socle", action: "auth.connexion", entityType: "user", entityId: u.id, ip });
  });
  return { ok: true, jeton, expire };
}

export async function deconnecter(jeton: string) {
  const [s] = await db.delete(sessions).where(eq(sessions.id, empreinte(jeton))).returning();
  if (s) await audit(db, { actorId: s.userId, module: "socle", action: "auth.deconnexion", entityType: "user", entityId: s.userId });
}

export async function utilisateurDeSession(jeton: string) {
  const [r] = await db.select({ user: users, expiresAt: sessions.expiresAt }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, empreinte(jeton)), gt(sessions.expiresAt, new Date())));
  if (!r || !r.user.actif) return null;
  const roles = (await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, r.user.id))).map((x) => x.role);
  return { ...r.user, roles };
}

async function creerJeton(tx: Tx, userId: string, kind: "invitation" | "reinitialisation", heures: number) {
  const jeton = nouveauJeton();
  await tx.insert(authTokens).values({ userId, kind, tokenHash: empreinte(jeton), expiresAt: new Date(Date.now() + heures * 3600e3) });
  return jeton;
}

/** Envoie (ou renvoie) une invitation : l'agent choisit son mot de passe et complète son profil. */
export async function inviter(tx: Tx, userId: string, parId: string) {
  const [u] = await tx.select().from(users).where(eq(users.id, userId));
  if (!u) throw new ErreurMetier("Utilisateur introuvable.", "introuvable");
  const jeton = await creerJeton(tx, userId, "invitation", DUREE_INVITATION_H);
  await envoyerEmail(tx, {
    to: u.email, toName: `${u.prenoms} ${u.nom}`, subject: "Votre accès au portail des services internes",
    body: `Bonjour ${u.prenoms},\n\nUn compte a été créé pour vous sur le portail des services internes du ministère.\nCliquez sur le lien ci-dessous pour choisir votre mot de passe et compléter votre profil. Ce lien est valable ${DUREE_INVITATION_H} heures.`,
    link: `/invitation/${jeton}`,
  });
  await audit(tx, { actorId: parId, module: "admin", action: "utilisateur.invite", entityType: "user", entityId: userId, summary: u.email });
  return jeton;
}

async function consommerJeton(tx: Tx, jeton: string, kind: "invitation" | "reinitialisation") {
  const [t] = await tx.select().from(authTokens).where(and(eq(authTokens.tokenHash, empreinte(jeton)), eq(authTokens.kind, kind), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())));
  if (!t) throw new ErreurMetier("Ce lien n'est plus valable. Demandez-en un nouveau.");
  await tx.update(authTokens).set({ usedAt: new Date() }).where(eq(authTokens.id, t.id));
  return t.userId;
}

export async function jetonValide(jeton: string, kind: "invitation" | "reinitialisation") {
  const [t] = await db.select({ userId: authTokens.userId }).from(authTokens).where(and(eq(authTokens.tokenHash, empreinte(jeton)), eq(authTokens.kind, kind), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())));
  if (!t) return null;
  const [u] = await db.select({ prenoms: users.prenoms, nom: users.nom, email: users.email, service: users.service, fonction: users.fonction, telephone: users.telephone }).from(users).where(eq(users.id, t.userId));
  return u ?? null;
}

export async function accepterInvitation(jeton: string, motDePasse: string, profil: { service: string; fonction: string; telephone: string }) {
  const err = erreurMotDePasse(motDePasse);
  if (err) throw new ErreurMetier(err);
  if (!profil.service.trim() || !profil.fonction.trim() || profil.telephone.replace(/\D/g, "").length < 8) throw new ErreurMetier("Renseignez votre service, votre fonction et un numéro de téléphone valide.");
  const h = await hacherMotDePasse(motDePasse);
  await db.transaction(async (tx) => {
    const userId = await consommerJeton(tx, jeton, "invitation");
    await tx.update(users).set({ passwordHash: h, profilComplet: true, service: profil.service.trim(), fonction: profil.fonction.trim(), telephone: profil.telephone.trim() }).where(eq(users.id, userId));
    await audit(tx, { actorId: userId, module: "socle", action: "auth.invitation_acceptee", entityType: "user", entityId: userId });
  });
}

/** Demande de réinitialisation : même réponse que l'adresse existe ou non (pas de divulgation des comptes). */
export async function demanderReinitialisation(email: string) {
  const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`);
  if (!u || !u.actif) return;
  await db.transaction(async (tx) => {
    const jeton = await creerJeton(tx, u.id, "reinitialisation", DUREE_REINIT_H);
    await envoyerEmail(tx, { to: u.email, toName: `${u.prenoms} ${u.nom}`, subject: "Réinitialisation de votre mot de passe", body: `Bonjour ${u.prenoms},\n\nVous avez demandé à réinitialiser votre mot de passe. Ce lien est valable ${DUREE_REINIT_H} heures. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.`, link: `/reinitialiser/${jeton}` });
    await audit(tx, { actorId: u.id, module: "socle", action: "auth.reinitialisation_demandee", entityType: "user", entityId: u.id });
  });
}

export async function reinitialiser(jeton: string, motDePasse: string) {
  const err = erreurMotDePasse(motDePasse);
  if (err) throw new ErreurMetier(err);
  const h = await hacherMotDePasse(motDePasse);
  await db.transaction(async (tx) => {
    const userId = await consommerJeton(tx, jeton, "reinitialisation");
    await tx.update(users).set({ passwordHash: h }).where(eq(users.id, userId));
    await tx.delete(sessions).where(eq(sessions.userId, userId)); // déconnecte les autres appareils
    await audit(tx, { actorId: userId, module: "socle", action: "auth.mot_de_passe_reinitialise", entityType: "user", entityId: userId });
  });
}
