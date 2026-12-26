#!/bin/sh
# Arma, para las pruebas locales, lo mínimo del checador de Personal que usa el SQL 98:
# la tabla de checadas y perfiles (39, 61, 64) y las funciones reales nuvoor_qr_situacion (61)
# y nuvoor_checadas_guarda (64), copiadas tal cual de sus SQL.
cd "$(dirname "$0")/.."
cat <<'S'
create table if not exists public.rest_personal_checadas(
 id uuid primary key default gen_random_uuid(),cuenta_id uuid not null references public.cuentas(id) on delete cascade,
 persona text not null,instante timestamptz not null default clock_timestamp(),tipo text not null check(tipo in ('entrada','salida')),
 foto text not null default '',anulada_por uuid,origen text not null,corregida_por uuid,solicitud uuid unique,
 legacy_id text, foto_ref text, momento text, revision text, revision_motivo text, revision_nota text, foto_testigo text not null default '', testigo_en timestamptz);
alter table public.rest_personal_checadas enable row level security;
revoke all on public.rest_personal_checadas from anon, authenticated;
create table if not exists public.rest_personal_perfiles(cuenta_id uuid, persona text, home_office boolean default false, primary key(cuenta_id, persona));
S
awk '/^create or replace function public\.nuvoor_qr_situacion\(/,/^end \$\$;/' sql/61-personal-checkin-qr.sql
awk '/^create or replace function public\.nuvoor_checadas_guarda\(/,/^end \$\$;/' sql/64-checador-seguro.sql
cat <<'S'
drop trigger if exists nuvoor_checadas_guarda_64 on public.rest_personal_checadas;
create trigger nuvoor_checadas_guarda_64 before update or delete on public.rest_personal_checadas
  for each row execute function public.nuvoor_checadas_guarda();
S
