#!/bin/sh
# Sauvegarde quotidienne : base PostgreSQL (format custom) et pièces jointes, avec rotation.
# Restauration : pg_restore -h <hôte> -U portail -d portail --clean --if-exists <fichier.dump>
set -eu
D=$(date +%Y-%m-%d_%H%M)
DIR=${SAUVEGARDE_DIR:-/sauvegardes}
mkdir -p "$DIR"
pg_dump -h "${PGHOST:-postgres}" -U "${PGUSER:-portail}" -d "${PGDATABASE:-portail}" -Fc -f "$DIR/portail_$D.dump"
[ -d /data/fichiers ] && tar -czf "$DIR/fichiers_$D.tar.gz" -C /data fichiers
find "$DIR" -type f -mtime +"${RETENTION_JOURS:-14}" -delete
echo "Sauvegarde $D terminée"
