import { createHash, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

/** Jeton aléatoire envoyé au navigateur ou par e-mail ; seule son empreinte est stockée en base. */
export const nouveauJeton = () => randomBytes(32).toString("base64url");
export const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

export const hacherMotDePasse = (mdp: string) => hash(mdp, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifierMotDePasse = (h: string, mdp: string) => verify(h, mdp).catch(() => false);

/** Règle de mot de passe : 10 caractères minimum, avec au moins une lettre et un chiffre. */
export function erreurMotDePasse(mdp: string): string | null {
  if (mdp.length < 10) return "Le mot de passe doit contenir au moins 10 caractères.";
  if (!/[A-Za-zÀ-ÿ]/.test(mdp) || !/\d/.test(mdp)) return "Le mot de passe doit contenir au moins une lettre et un chiffre.";
  return null;
}
