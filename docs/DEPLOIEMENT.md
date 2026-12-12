# Déploiement

Cible : un serveur Linux (Ubuntu 22.04/24.04 ou Debian 12) avec Docker. Minimum pour la production : 4 vCPU, 8 Go de RAM et 150 Go de disque. Un serveur de recette plus petit suffit (2 vCPU, 4 Go, 80 Go).

## 1. Préparer le serveur

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER      # puis se reconnecter
git clone https://github.com/msegbemtn/portail-mci-app.git && cd portail-mci-app
cp .env.example .env
```

Dans `.env`, renseigner au minimum les variables suivantes.

| Variable | Valeur |
|---|---|
| `APP_URL` | adresse publique, ex. `https://portail.mci.bj` (utilisée dans les liens des e-mails) |
| `SESSION_SECRET` | `openssl rand -hex 32` |
| `POSTGRES_PASSWORD` | mot de passe solide |
| `DOMAINE` | `portail.mci.bj` |
| `MAIL_TRANSPORT`, `SMTP_URL`, `MAIL_FROM` | serveur de messagerie du ministère, ex. `smtps://utilisateur:motdepasse@mail.gouv.bj:465` |

## 2. Premier lancement

```bash
docker compose build
docker compose up -d postgres
docker compose run --rm migrate          # crée le schéma
docker compose up -d                     # app, worker, caddy, sauvegarde
docker compose ps                        # tous les services « healthy » / « running »
curl -k https://$DOMAINE/api/health      # {"statut":"ok",...}
```

**Référentiels et premier administrateur.** En production, la base démarre vide, sans données de démonstration. La commande suivante charge les 21 structures, les 35 matériels et les espaces, puis crée l'administrateur et affiche son lien d'invitation (valable 72 h). On peut la relancer sans risque de doublon.

```bash
docker compose run --rm migrate npx tsx src/server/db/initialiser.ts \
  --email prenom.nom@mci.bj --prenoms "Prénom" --nom "NOM" --structure DIP
```

L'administrateur ouvre ce lien, choisit son mot de passe, puis crée les autres comptes depuis **Administration → Utilisateurs**. Chaque compte reçoit son invitation par e-mail.

En **recette**, on peut charger à la place les données de démonstration : `docker compose run --rm -e SEED_FORCE=1 migrate npx tsx src/server/db/seed/index.ts`.

## 3. Mises à jour

```bash
git pull
docker compose build
docker compose run --rm migrate
docker compose up -d
```

Les migrations sont versionnées : seules les nouvelles s'appliquent.

## 4. Réseau interne et HTTPS

- **Domaine public** : Caddy obtient et renouvelle le certificat tout seul. Ouvrez les ports 80 et 443.
- **Intranet sans Internet** : dans `deploy/Caddyfile`, ajoutez `tls internal` (certificat auto-signé) ou indiquez le certificat du ministère (`tls /certs/portail.crt /certs/portail.key`).

## 5. Sauvegardes

Le service `sauvegarde` fait chaque jour un dump de la base (`pg_dump -Fc`) et une archive des pièces jointes dans `SAUVEGARDE_DIR`. La rotation est de 14 jours par défaut. **Copiez ce dossier sur une autre machine**, par exemple avec un `rsync` nocturne vers le serveur d'outils.

Pour restaurer :

```bash
docker compose exec -T postgres pg_restore -U portail -d portail --clean --if-exists < sauvegardes/portail_AAAA-MM-JJ_HHMM.dump
```

## 6. Exploitation

| Besoin | Commande |
|---|---|
| Journaux de l'application | `docker compose logs -f app` |
| Journaux des e-mails et relances | `docker compose logs -f worker` |
| E-mails en échec | `select * from email_outbox where statut = 'echec';` |
| Redémarrer | `docker compose restart app worker` |

Le journal d'audit fonctionnel (connexions, droits, reports, exports) se consulte dans le portail : **Administration → Journal d'audit**.
