#!/bin/sh
# Pruebas de los SQL de Health & Fitness en un Postgres local (no en Supabase).
# Uso: PGHOST=/tmp/pg PGPORT=5544 PGUSER=postgres tests/health-sql.sh
set -e
cd "$(dirname "$0")/.."
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists salud_pruebas" -c "create database salud_pruebas" >/dev/null
$P -d salud_pruebas -f tests/salud-sql-stub.sql -f sql/73-nuvoor-salud.sql -f sql/73-nuvoor-salud.sql -f tests/salud-sql.sql >/dev/null
for f in sql/96-*.sql sql/97-*.sql; do $P -d salud_pruebas -f "$f" -f "$f" >/dev/null; done
sh tests/health-turno-stub.sh | $P -d salud_pruebas >/dev/null
$P -d salud_pruebas -f sql/98-health-fitness-turno.sql -f sql/98-health-fitness-turno.sql >/dev/null
$P -d salud_pruebas -f sql/99-health-fitness-menus.sql -f sql/99-health-fitness-menus.sql >/dev/null
$P -d salud_pruebas -f sql/101-health-fitness-cobros.sql -f sql/101-health-fitness-cobros.sql >/dev/null 2>&1
$P -d salud_pruebas -f tests/health-crm-stub.sql -f sql/102-health-fitness-crm-agenda.sql -f sql/102-health-fitness-crm-agenda.sql >/dev/null 2>&1
$P -d salud_pruebas -f tests/health-base-sql.sql -f tests/health-expediente-sql.sql -f tests/health-turno-sql.sql -f tests/health-menus-sql.sql -f tests/health-cobros-sql.sql -f tests/health-crm-sql.sql
