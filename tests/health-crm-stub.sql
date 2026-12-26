-- Lo mínimo de Nuvoor CRM (sql/75) para probar el 102 en local.
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
grant usage on schema public, auth to service_role; grant execute on function auth.uid() to service_role;
create table if not exists public.nexus_negocios (id uuid primary key default gen_random_uuid(), nombre text not null, cuenta_nuvoor uuid);
create table if not exists public.nexus_miembros (negocio_id uuid references public.nexus_negocios(id), usuario_id uuid not null, rol text not null default 'equipo', primary key (negocio_id, usuario_id));
