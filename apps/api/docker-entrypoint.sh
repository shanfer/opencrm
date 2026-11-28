#!/bin/sh
set -e
# Use committed migrations when present; otherwise create tables from the schema.
if [ -d prisma/migrations ] && [ "$(ls -A prisma/migrations 2>/dev/null)" ]; then
  npx prisma migrate deploy
else
  echo "No migrations found - using 'prisma db push'. Run 'npm run db:migrate' in dev and commit the migration."
  npx prisma db push
fi
exec node dist/main.js
