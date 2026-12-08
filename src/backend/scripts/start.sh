#!/bin/sh
# Starts the backend in its container. Any step that fails stops it: nothing is ever served on a
# half-migrated schema.
set -eu

node_modules/.bin/prisma migrate deploy
node dist/seed/first-admin.js
if [ "${DEMO_DATA:-}" = "true" ]; then
  node dist/seed/demo.js
fi

# Replaces the shell, so that the server receives the stop signal.
exec node dist/index.js
