# ADR 0001 — Choix techniques de la version de production

- **Statut :** accepté
- **Date :** décembre 2026

## Contexte

Le prototype (`portail-mic`) a validé les écrans et les règles avec les utilisateurs. Mais tout son code tient dans un fichier HTML par module, et les données restent dans le navigateur. La production exige :

- des données centralisées et sauvegardées ;
- des droits contrôlés par le serveur ;
- une traçabilité opposable ;
- l'envoi d'e-mails ;
- un code qu'une petite équipe peut maintenir et faire évoluer avec de nouveaux modules.

L'hébergement se fait sur un serveur du ministère, sans service cloud managé.

## Décisions

| Sujet | Choix | Raison principale | Alternatives écartées |
|---|---|---|---|
| Langage | TypeScript strict, de bout en bout | un seul langage à maîtriser ; les erreurs sont détectées à la compilation | Python/Django + front séparé : deux piles à maintenir |
| Framework | Next.js 15 (App Router, actions serveur) | écrans rendus côté serveur, très peu de JavaScript envoyé aux postes ; pas d'API à maintenir en parallèle | SPA + API REST : deux fois plus de code pour le même résultat |
| Base | PostgreSQL 16 | fiable, libre ; les règles critiques sont imposées par contraintes et déclencheurs | MySQL : déclencheurs et requêtes récursives moins confortables |
| Accès aux données | Drizzle ORM + SQL versionné | schéma typé, SQL lisible, migrations relisibles | Prisma : moteur binaire, SQL personnalisé moins naturel |
| Tâches de fond | pg-boss (file dans PostgreSQL) | aucune infrastructure supplémentaire | Redis + BullMQ : un service de plus à exploiter et sauvegarder |
| E-mails | boîte d'envoi en base + worker | aucun e-mail perdu si le SMTP est indisponible ; nouvelles tentatives automatiques | envoi direct pendant la requête |
| Authentification | comptes locaux, sessions en base, argon2id | indépendance vis-à-vis d'un annuaire pas encore disponible ; branchement LDAP/AD possible plus tard dans `server/auth` | JWT : révocation difficile |
| Déploiement | Docker Compose + Caddy | un serveur, une commande ; HTTPS automatique | Kubernetes : disproportionné |
| Tests | Vitest sur une vraie base PostgreSQL | les règles en base (déclencheurs, visibilité) sont réellement testées | bases simulées : faux sentiment de sécurité |

## Conséquences

- Un développeur TypeScript peut reprendre l'ensemble du projet seul.
- Un nouveau module suit toujours la même recette : schéma, service, tests, écrans (voir ARCHITECTURE.md).
- Il faudra plus tard ajouter le SSO avec l'annuaire du ministère s'il existe, une supervision (par exemple Uptime Kuma sur le serveur d'outils) et des tests de bout en bout dans la CI.
