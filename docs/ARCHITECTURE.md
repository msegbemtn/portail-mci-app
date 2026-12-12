# Architecture

## Vue d'ensemble

```
Navigateur ──HTTPS──▶ Caddy ──▶ app (Next.js : pages + actions serveur) ──▶ PostgreSQL 16
                                                                        ▲
                                    worker (pg-boss : e-mails, relances, synthèses)
```

- **Un seul langage** (TypeScript) du schéma de base jusqu'aux écrans.
- **Une seule base** : PostgreSQL contient aussi la file de travaux (pg-boss) et la boîte d'envoi des e-mails. Il n'y a ni Redis ni autre broker à exploiter.
- Les pages sont rendues **côté serveur** (React Server Components). Le navigateur reçoit peu de JavaScript : 103 Ko partagés, contre environ 3 Ko pour la saisie des besoins. Les formulaires fonctionnent par **actions serveur**.

## Organisation du code

```
src/
  app/                      Écrans et routes (Next.js App Router) — aucune règle métier ici
    (auth)/                 connexion, mot de passe oublié, invitation, réinitialisation
    (app)/                  écrans authentifiés : accueil, besoins/*, taches/*, admin/*
      taches/actions.ts     actions serveur : lisent le formulaire et appellent le service
    api/                    santé, exports Excel/Word, téléchargement des pièces jointes
  components/               composants d'interface partagés
  lib/dates.ts              dates au fuseau Africa/Porto-Novo
  server/
    env.ts                  configuration validée au démarrage (zod)
    db/
      schema/               tables Drizzle : core.ts, besoins.ts, taches.ts
      client.ts, migrate.ts, reset.ts, seed/
    auth/                   mots de passe (argon2), sessions, invitations
    core/                   audit, notifications, e-mails, paramètres, hiérarchie, erreurs
    modules/
      besoins/              service.ts (règles), exports.ts (xlsx, docx)
      taches/               regles.ts (fonctions pures), service.ts (règles et requêtes)
      admin/                utilisateurs, rôles, observateurs, référentiels, journal
    jobs/worker.ts          processus d'arrière-plan
    web/actions.ts          utilitaire commun des actions (messages de retour)
drizzle/                    migrations SQL versionnées
tests/                      tests d'intégration sur une vraie base PostgreSQL
deploy/                     Caddyfile, script de sauvegarde
```

**Règle d'or :** toute règle métier vit dans `server/modules/*/service.ts`. Les écrans et les actions ne font que lire le formulaire, appeler le service et afficher le résultat. On peut donc tester les règles sans navigateur, et une future API mobile pourra réutiliser les mêmes services.

## Sécurité

| Sujet | Mesure |
|---|---|
| Mots de passe | argon2id ; au moins 10 caractères, dont une lettre et un chiffre |
| Sessions | jeton aléatoire, seul son empreinte SHA-256 est stockée ; cookie `httpOnly`, `SameSite=Lax`, `Secure` en production ; durée 12 h |
| Force brute | blocage de 15 min après N échecs (réglable) |
| Comptes | création par l'administrateur uniquement, sur invitation (lien valable 72 h) ; réinitialisation sans révéler si l'adresse existe |
| Droits | vérifiés côté serveur à chaque action (`exigerRole`, `peutVoir`, `estSuperieur`) ; le middleware ne fait que rediriger les visiteurs non connectés |
| Visibilité | calculée **dans la base** par les fonctions `descendants()` et `visible_owner_ids()` |
| Traçabilité | `audit_logs` et `tache_historique` sont en ajout seul : un déclencheur refuse toute modification ou suppression |
| Pièces jointes | types autorisés en liste blanche, taille plafonnée, stockage hors du dossier web, téléchargement après contrôle d'accès |
| En-têtes | `X-Frame-Options: DENY`, `nosniff`, HSTS (Caddy) ; polices auto-hébergées, aucun appel externe |

## Règles garanties par la base

Ces règles tiennent même si un bug ou un script les contourne côté application :

- l'organigramme ne peut pas contenir de boucle (déclencheur `users_pas_de_cycle`) ;
- une seule demande de report en attente par tâche (index unique partiel) ;
- l'échéance initiale ne change que par une correction tracée ;
- quantités demandées entre 1 et 999 ; matériel du catalogue **ou** libellé libre ;
- une seule campagne par exercice et par période, et une seule demande par agent et par campagne.

## Modèle de données

| Domaine | Tables |
|---|---|
| Socle | `structures`, `users` (avec `supervisor_id`), `user_roles`, `supervision_observers`, `sessions`, `auth_tokens`, `audit_logs`, `notifications`, `email_outbox`, `settings`, `portal_modules` |
| Besoins | `materiels`, `campagnes`, `demandes`, `demande_lignes` |
| Tâches | `espaces` (projet, management, instruction), `taches`, `tache_contributeurs`, `tache_dependances`, `tache_reports`, `tache_sous_taches`, `tache_commentaires`, `tache_fichiers`, `tache_historique` |

Une tâche porte 6 dates : création, assignation (antidatable de 60 jours au plus, réglable), démarrage effectif, échéance initiale (figée), échéance en vigueur et clôture. Le nombre de reports se calcule à partir de `tache_reports`.

## Ajouter un module

1. Créer les tables dans `src/server/db/schema/<module>.ts` et les exporter dans `schema/index.ts`.
2. Lancer `npm run db:generate`, relire le SQL produit dans `drizzle/`, puis lancer `npm run db:migrate`.
3. Écrire les règles dans `src/server/modules/<module>/service.ts`, avec leurs tests dans `tests/`.
4. Ajouter les écrans dans `src/app/(app)/<module>/`, l'entrée dans la navigation (`(app)/layout.tsx`) et la tuile dans `portal_modules`.
