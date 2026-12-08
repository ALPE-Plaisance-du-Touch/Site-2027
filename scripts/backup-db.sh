#!/usr/bin/env bash
# Backs up the database of an environment, encrypted. Runs on the server, as root: every night by
# cron, and before a deployment that migrates the database.
#
#   backup-db.sh prod                  # prod-20270105-030000.sql.age
#   backup-db.sh prod before-v1.2.0    # prod-20270105-101500-before-v1.2.0.sql.age
#
# Settings, keys and restoration: docs/deploiement.md.
#
# The dump goes straight from PostgreSQL to `age`: it is never written unencrypted. The server only
# holds the public key, so it cannot read its own backups.
#
# Exit status: 1 when there is no backup, 2 when only the copy off the server failed.
set -euo pipefail
umask 077

fail() {
  echo "backup-db: $*" >&2
  exit 1
}

CONFIG="${ALPE_BACKUP_CONFIG:-/etc/alpe-backup.conf}"
# shellcheck disable=SC1090
[ ! -f "$CONFIG" ] || . "$CONFIG"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/alpe}"
BACKUP_RECIPIENTS="${BACKUP_RECIPIENTS:-/etc/alpe-backup.recipients}"
BACKUP_KEEP="${BACKUP_KEEP:-14}"
BACKUP_REMOTE="${BACKUP_REMOTE:-}"
BACKUP_REMOTE_KEEP_DAYS="${BACKUP_REMOTE_KEEP_DAYS:-90}"

ENVIRONMENT="${1:-}"
LABEL="${2:-}"

[[ "$ENVIRONMENT" =~ ^[a-z][a-z0-9-]*$ ]] || fail "usage: backup-db.sh <environment> [label]"
[[ "$LABEL" =~ ^[A-Za-z0-9.-]*$ ]] || fail "a label takes letters, digits, dots and hyphens"
[[ "$BACKUP_KEEP" =~ ^[1-9][0-9]*$ ]] || fail "BACKUP_KEEP must be a positive number"
[[ "$BACKUP_REMOTE_KEEP_DAYS" =~ ^[1-9][0-9]*$ ]] ||
  fail "BACKUP_REMOTE_KEEP_DAYS must be a positive number"
command -v age >/dev/null || fail "age is not installed"
[ -s "$BACKUP_RECIPIENTS" ] || fail "no public key in $BACKUP_RECIPIENTS: nothing was backed up"
[ -z "$BACKUP_REMOTE" ] || command -v rclone >/dev/null || fail "rclone is not installed"

# Found by a variable of its own: container names change with every deployment, and another site on
# the server may have an environment of the same name.
database=""
for container in $(docker ps -q); do
  if docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$container" |
    grep -x "ALPE_DATABASE_OF=$ENVIRONMENT" >/dev/null; then
    [ -z "$database" ] || fail "several databases claim to be $ENVIRONMENT"
    database="$container"
  fi
done
[ -n "$database" ] || fail "no running database for $ENVIRONMENT"

mkdir -p "$BACKUP_DIR"
backup="$BACKUP_DIR/$ENVIRONMENT-$(date +%Y%m%d-%H%M%S)${LABEL:+-$LABEL}.sql.age"
partial="$backup.partial"
trap 'rm -f "$partial"' EXIT

# awk copies the dump and fails without the line that ends a complete one.
docker exec "$database" pg_dump -U alpe -d alpe --no-owner --no-privileges |
  LC_ALL=C awk '{ print } /^-- PostgreSQL database dump complete/ { complete = 1 }
    END { exit !complete }' |
  age -R "$BACKUP_RECIPIENTS" -o "$partial" ||
  fail "the dump failed: no backup was kept"
mv "$partial" "$backup"
echo "Backup: $backup ($(du -h "$backup" | cut -f1))"

# A digit follows the name of the environment: `dev` must not match the backups of `dev-j`.
find "$BACKUP_DIR" -maxdepth 1 -name "$ENVIRONMENT-[0-9]*.sql.age" | sort -r |
  tail -n "+$((BACKUP_KEEP + 1))" |
  while IFS= read -r old; do
    rm -f "$old"
    echo "Deleted: $old"
  done

if [ -z "$BACKUP_REMOTE" ]; then
  echo "Warning: BACKUP_REMOTE is not set, this backup only exists on this server." >&2
elif ! { rclone copy "$backup" "$BACKUP_REMOTE" &&
  rclone delete "$BACKUP_REMOTE" --min-age "${BACKUP_REMOTE_KEEP_DAYS}d" \
    --include "/$ENVIRONMENT-[0-9]*.sql.age"; }; then
  echo "backup-db: the backup is good, but its copy to $BACKUP_REMOTE or the cleaning there failed" >&2
  exit 2
fi
