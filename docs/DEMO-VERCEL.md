# Environnement de démonstration gratuit (Vercel + Neon)

En attendant le serveur du ministère. **Données fictives uniquement** : l'hébergement est hors du ministère.

| | Démonstration | Production (serveur MCI) |
|---|---|---|
| E-mails (invitations, rappels, synthèses) | non envoyés | envoyés |
| Pièces jointes | effacées au bout de quelques minutes | conservées et sauvegardées |
| Tout le reste (rôles, besoins, tâches, reports, exports, tableaux de bord) | identique | identique |

## 1. Base de données — neon.tech
1. Se connecter avec GitHub, créer un projet `portail-mci`, région **Europe (Frankfurt)**, PostgreSQL 16.
2. Bouton **Connect** : cocher **Connection pooling**, copier la chaîne `postgresql://…-pooler…/neondb?sslmode=require`.

## 2. Préparer la base — GitHub
1. Dépôt `portail-mci-app` → **Settings → Secrets and variables → Actions → New repository secret** : nom `DEMO_DATABASE_URL`, valeur = la chaîne Neon.
2. Onglet **Actions → Base de démonstration → Run workflow**. Environ 2 minutes ; coche verte = base prête (337 comptes fictifs).

## 3. Application — vercel.com
1. Se connecter avec GitHub, **Add New → Project**, importer `portail-mci-app` (autoriser l'accès au dépôt si demandé).
2. Avant **Deploy**, ouvrir **Environment Variables** et ajouter :

| Nom | Valeur |
|---|---|
| `DATABASE_URL` | la chaîne Neon |
| `SESSION_SECRET` | 64 caractères aléatoires (ex. générés sur https://www.random.org/strings ou `openssl rand -hex 32`) |
| `APP_URL` | `https://portail-mci.vercel.app` (à corriger après le 1er déploiement si l'adresse diffère) |
| `MAIL_TRANSPORT` | `outbox-only` |
| `UPLOAD_DIR` | `/tmp/fichiers` |
| `PG_POOL_MAX` | `3` |
| `TZ` | `Africa/Porto-Novo` |

3. **Deploy** (2–3 minutes). Le lien s'affiche : c'est l'adresse à partager.
4. Vérifier : `https://<adresse>/api/health` doit afficher `{"statut":"ok"}`.

Chaque `git push` sur `main` redéploie automatiquement. Pour remettre les données de démo à zéro : relancer le workflow de l'étape 2.
