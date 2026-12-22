#!/usr/bin/env bash
# Replaces the database of an environment with a backup. Runs on the server, as root.
#
#   restore-db.sh prod prod-20270105-030000.sql.age identity.txt
#
# `identity.txt` is the private key: bring it for the occasion, and delete it afterwards.
#
# The backup is restored beside the current database, which is only replaced, then kept under
# another name, once everything has been read. A failure before that changes nothing.
set -euo pipefail

fail() {
  echo "restore-db: $*" >&2
  exit 1
}

ENVIRONMENT="${1:-}"
BACKUP="${2:-}"
IDENTITY="${3:-}"
RESTORED=alpe_restored

[[ "$ENVIRONMENT" =~ ^[a-z][a-z0-9-]*$ ]] && [ -n "$BACKUP" ] && [ -n "$IDENTITY" ] ||
  fail "usage: restore-db.sh <environment> <backup> <private key>"
command -v age >/dev/null || fail "age is not installed"
[ -r "$BACKUP" ] || fail "cannot read $BACKUP"
[ -r "$IDENTITY" ] || fail "cannot read $IDENTITY"

database=""
for container in $(docker ps -q); do
  if docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$container" |
    grep -x "ALPE_DATABASE_OF=$ENVIRONMENT" >/dev/null; then
    [ -z "$database" ] || fail "several databases claim to be $ENVIRONMENT"
    database="$container"
  fi
done
[ -n "$database" ] || fail "no running database for $ENVIRONMENT"

project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$database")
backend=$(docker ps -aq --filter "label=com.docker.compose.project=$project" \
  --filter "label=com.docker.compose.service=backend")
[ "$(wc -w <<<"$backend")" -eq 1 ] || fail "expected one backend beside the database"

# Gives the restored tables to the application's role: they come back owned by `alpe`.
app_db=$(docker ps -aq --filter "label=com.docker.compose.project=$project" \
  --filter "label=com.docker.compose.service=app-db")
[ "$(wc -w <<<"$app_db")" -eq 1 ] || fail "expected one app-db service beside the database"

# Stops at the first error: by default psql carries on and reports a success.
sql() {
  docker exec -i "$database" psql -U alpe -v ON_ERROR_STOP=1 -q -X "$@"
}

echo "This replaces the database of « $ENVIRONMENT » with $(basename "$BACKUP")."
read -rp "Type the name of the environment to go on: " answer
[ "$answer" = "$ENVIRONMENT" ] || fail "cancelled: nothing was changed"

sql -d postgres -c "DROP DATABASE IF EXISTS $RESTORED" -c "CREATE DATABASE $RESTORED"
if ! age -d -i "$IDENTITY" "$BACKUP" | sql -d "$RESTORED" --single-transaction >/dev/null; then
  sql -d postgres -c "DROP DATABASE $RESTORED"
  fail "the backup could not be restored: the current database is unchanged"
fi

previous="alpe_before_$(date +%Y%m%d_%H%M%S)"
docker stop "$backend" >/dev/null
# Whatever happens next, the site comes back.
trap 'docker start "$backend" >/dev/null' EXIT
sql -d postgres --single-transaction <<SQL
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'alpe' \g /dev/null
ALTER DATABASE alpe RENAME TO $previous;
ALTER DATABASE $RESTORED RENAME TO alpe;
SQL
docker restart "$app_db" >/dev/null
for _ in $(seq 1 30); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$app_db")" = healthy ] && break
  sleep 2
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$app_db")" = healthy ] ||
  fail "the restored database was not given to the application's role: see docker logs $app_db"

echo "Restored. The backend restarts and applies the migrations that the backup does not have."
echo "The replaced database is kept as $previous. Once the site is checked, delete it:"
echo "  docker exec $database dropdb -U alpe $previous"
