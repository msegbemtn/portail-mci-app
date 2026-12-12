import { execSync } from "node:child_process";

/** Base de test neuve à chaque exécution : schéma vidé, migrations, puis jeu de démonstration. */
export default function setup() {
  const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://postgres@127.0.0.1:5432/portail_test", NODE_ENV: "test" } as NodeJS.ProcessEnv;
  execSync("npx tsx src/server/db/reset.ts && npx tsx src/server/db/migrate.ts && npx tsx src/server/db/seed/index.ts", { env, stdio: "pipe" });
}
