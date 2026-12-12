import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/server/env";
import { utilisateurDeSession } from "./service";
import type { Role } from "@/server/core/hierarchy";

export const COOKIE = "mci_session";

export async function poserCookieSession(jeton: string, expire: Date) {
  (await cookies()).set(COOKIE, jeton, { httpOnly: true, sameSite: "lax", secure: env.APP_URL.startsWith("https"), path: "/", expires: expire });
}
export async function lireJeton() { return (await cookies()).get(COOKIE)?.value ?? null; }
export async function effacerCookieSession() { (await cookies()).delete(COOKIE); }
export async function infosRequete() {
  const h = await headers();
  return { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip"), userAgent: h.get("user-agent") };
}

/** Utilisateur connecté (mis en cache pour la durée d'une requête). */
export const utilisateurCourant = cache(async () => {
  const jeton = await lireJeton();
  return jeton ? utilisateurDeSession(jeton) : null;
});
export type UtilisateurCourant = NonNullable<Awaited<ReturnType<typeof utilisateurCourant>>>;

export async function exigerUtilisateur(): Promise<UtilisateurCourant> {
  const u = await utilisateurCourant();
  if (!u) redirect("/connexion");
  return u;
}
export async function exigerRole(...roles: Role[]): Promise<UtilisateurCourant> {
  const u = await exigerUtilisateur();
  if (!roles.some((r) => u.roles.includes(r))) redirect("/?refus=1");
  return u;
}
export const aRole = (u: { roles: Role[] }, ...roles: Role[]) => roles.some((r) => u.roles.includes(r));
