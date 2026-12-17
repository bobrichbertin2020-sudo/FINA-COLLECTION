#!/bin/sh
# Render provides DATABASE_URL like:
#   postgres://USER:PASS@HOST:PORT/DBNAME
# Spring needs JDBC pieces. If DB_URL is not set explicitly, derive
# everything from DATABASE_URL (Render Postgres needs sslmode=require).
set -e
if [ -z "$DB_URL" ] && [ -n "$DATABASE_URL" ]; then
  PROTO_REMOVED=$(echo "$DATABASE_URL" | sed -e 's|^postgres://||' -e 's|^postgresql://||')
  CREDS=$(echo "$PROTO_REMOVED" | cut -d'@' -f1)
  HOSTPART=$(echo "$PROTO_REMOVED" | cut -d'@' -f2-)
  DB_USER=$(echo "$CREDS" | cut -d':' -f1)
  DB_PASSWORD=$(echo "$CREDS" | cut -d':' -f2-)
  export DB_USER DB_PASSWORD
  export DB_URL="jdbc:postgresql://${HOSTPART}?sslmode=require"
fi
exec java $JAVA_OPTS -jar app.jar
