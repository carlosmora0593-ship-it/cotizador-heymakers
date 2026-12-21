-- Base mínima para probar sql/73 en un Postgres local (no es Supabase).
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb default '{"provider":"email"}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;
create table public.cuentas (id uuid primary key default gen_random_uuid(), nombre text, producto text not null default 'taller',
  plan text, estado text, vence timestamptz);
alter table public.cuentas add constraint cuentas_producto_valido check (producto in ('taller','restaurant','tiendita'));
create table public.membresias (usuario_id uuid references auth.users(id), cuenta_id uuid references public.cuentas(id), rol text, primary key (usuario_id, cuenta_id));
create table public.perfiles (id uuid primary key, nombre text);
create function public.rol_en(cuenta uuid) returns text language sql stable security definer set search_path = public as $$
  select m.rol from public.membresias m where m.usuario_id = auth.uid() and m.cuenta_id = cuenta limit 1 $$;
create function public.es_miembro(cuenta uuid) returns boolean language sql stable security definer set search_path = public as $$ select public.rol_en(cuenta) is not null $$;
grant execute on function public.rol_en(uuid), public.es_miembro(uuid) to authenticated;
grant usage on schema public to authenticated;
grant select on public.cuentas to authenticated;
