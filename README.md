# Portail MCI — version de production

Portail des services internes du **Ministère du Commerce intérieur, en charge de la Formalisation de l'Économie** (MCI).

Deux modules pour commencer :

- **Besoins en matériel** : collecte dématérialisée par campagne (exercice et période), validation par le supérieur, consolidation, export Excel et rapport Word à signer.
- **Suivi des tâches** : projets, tâches courantes et instructions du cabinet. Dates tracées, reports soumis au supérieur, tâches privées plafonnées, tableaux de bord par équipe et pour le ministère.

> Le prototype cliquable (tout le code dans un seul fichier HTML) reste dans le dépôt `portail-mic`. Ce dépôt-ci contient la version maintenable : base PostgreSQL, serveur, tests et déploiement.

## Démarrer en local

Prérequis : Node.js 22 et PostgreSQL 16. Docker est facultatif.

```bash
npm install
cp .env.example .env            # renseigner DATABASE_URL, SESSION_SECRET ; MAIL_TRANSPORT=outbox-only en local
createdb portail
npm run db:migrate              # crée les tables, fonctions et règles
npm run db:seed                 # données de démonstration (refusé en production)
npm run dev                     # http://localhost:3000
npm run worker                  # dans un 2e terminal : e-mails, relances, synthèses
```

### Comptes de démonstration

Tous les comptes ont le mot de passe **`Demo2027!`**.

| Profil | Adresse |
|---|---|
| Agent (DRFM) | rachelle.adjovi@mci-demo.bj |
| Chef de service, supérieur de l'agent | romuald.agbo@mci-demo.bj |
| Directeur (DRFM) | gildas.kpossou@mci-demo.bj |
| Chargé de compte (Besoins) | fabrice.hounsou@mci-demo.bj |
| Superviseur général (directeur de cabinet) | euloge.hounsou@mci-demo.bj |
| Administrateur | prisca.tokpo@mci-demo.bj |
| Ministre | ministre@mci-demo.bj |

Pour tester un report de bout en bout : Rachelle a déjà une demande en attente. Connectez-vous avec Romuald, ouvrez **Mon équipe**, puis approuvez ou refusez.

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build` / `npm start` | compilation et serveur de production |
| `npm run worker` | processus d'arrière-plan (pg-boss) |
| `npm run lint` | vérification des types TypeScript |
| `npm test` | tests sur une base dédiée `portail_test`, réinitialisée à chaque lancement |
| `npm run db:generate` | génère une migration après modification du schéma |
| `npm run db:migrate` | applique les migrations |
| `npm run db:init -- --email … --prenoms … --nom …` | production : référentiels + premier administrateur |
| `npm run db:seed` / `npm run db:reset` | données de démonstration / remise à zéro (refusées en production) |

## Documentation

- [Architecture et organisation du code](docs/ARCHITECTURE.md)
- [Déploiement sur le serveur du ministère](docs/DEPLOIEMENT.md)
- [Choix techniques (ADR)](docs/adr/0001-choix-techniques.md)
