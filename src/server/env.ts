import { z } from "zod";

/** Configuration validée au démarrage : une variable manquante arrête l'application avec un message clair. */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1).default("postgres://postgres@127.0.0.1:5432/portail"),
  SESSION_SECRET: z.string().min(32).default("dev-secret-dev-secret-dev-secret-dev"),
  MAIL_TRANSPORT: z.enum(["smtp", "outbox-only"]).default("outbox-only"),
  SMTP_URL: z.string().default("smtp://127.0.0.1:1025"),
  MAIL_FROM: z.string().default("Portail MCI <ne-pas-repondre@mci.bj>"),
  UPLOAD_DIR: z.string().default("./data/uploads"),
  UPLOAD_MAX_MB: z.coerce.number().int().positive().default(10),
  /** Connexions PostgreSQL par processus : 10 sur un serveur, 3 en hébergement « serverless » (Vercel). */
  PG_POOL_MAX: z.coerce.number().int().positive().default(10),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Configuration invalide :", parsed.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`).join(" ; "));
  throw new Error("Configuration invalide");
}
// Vérifié au démarrage du serveur, pas pendant `next build` (qui charge les modules sans secret).
if (parsed.data.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build" && (parsed.data.SESSION_SECRET.startsWith("dev-secret") || parsed.data.SESSION_SECRET.startsWith("remplacer"))) {
  throw new Error("SESSION_SECRET doit être défini en production");
}

export const env = parsed.data;
