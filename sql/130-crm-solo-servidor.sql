-- ============================================================
--  130 · Nuvoor CRM: las funciones del servidor, sólo para el servidor
--  Correr UNA vez, después de los SQL del CRM (76 a 95). Se puede repetir.
--
--  Qué arregla: varias funciones internas del CRM quedaron abiertas para cualquiera,
--  porque Supabase da permiso a todos cada vez que se crea una función.
--  También cierra la tablita de timbres por plan (plan_timbres): se puede leer, ya no se puede cambiar desde fuera.
--  Qué NO cambia: la pantalla del CRM, tus canales, los mensajes ni la IA.
--  Ninguna página usa estas funciones; sólo el servidor de Nuvoor.
-- ============================================================
begin;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as firma from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in (
      'nexus_ia_abierto',
      'nexus_ia_agenda_ia',
      'nexus_ia_audiencia_q',
      'nexus_ia_canal_error',
      'nexus_ia_citas_servicio',
      'nexus_ia_cotiza_interna',
      'nexus_ia_cotiza_servicio',
      'nexus_ia_cotizacion_datos',
      'nexus_ia_cotizacion_lista',
      'nexus_ia_cupo_envios',
      'nexus_ia_elige',
      'nexus_ia_envio_a',
      'nexus_ia_envio_resultado',
      'nexus_ia_estado_envio',
      'nexus_ia_etapas_de',
      'nexus_ia_guarda_anuncio',
      'nexus_ia_guarda_ocupado',
      'nexus_ia_guarda_perfil',
      'nexus_ia_guarda_ruta',
      'nexus_ia_guarda_salida',
      'nexus_ia_hoy',
      'nexus_ia_importa',
      'nexus_ia_libres_de',
      'nexus_ia_llave',
      'nexus_ia_marca_falla',
      'nexus_ia_modo',
      'nexus_ia_motivo',
      'nexus_ia_paquete',
      'nexus_ia_perfil_falta',
      'nexus_ia_personalidad_servicio',
      'nexus_ia_plantilla_estado',
      'nexus_ia_preferencia',
      'nexus_ia_programado_listo',
      'nexus_ia_programados_toma',
      'nexus_ia_recibe',
      'nexus_ia_recuerda_envio',
      'nexus_ia_registra_canal',
      'nexus_ia_reparte',
      'nexus_ia_reparte_pendientes',
      'nexus_ia_resultado_envio',
      'nexus_ia_vencidas'
     )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.firma);
    execute format('grant execute on function %s to service_role', f.firma);
  end loop;
end $$;

-- Cuántos timbres trae cada plan: todos lo leen, sólo la base lo cambia.
alter table public.plan_timbres enable row level security;
drop policy if exists plan_timbres_leer on public.plan_timbres;
create policy plan_timbres_leer on public.plan_timbres for select using (true);
revoke insert, update, delete, truncate, references, trigger on public.plan_timbres from public, anon, authenticated;

-- La señal que lee Lab → Base de datos: verdadera sólo si de veras quedaron cerradas.
create or replace function public.nuvoor_crm_cerrado_disponible()
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname in ('nexus_ia_llave','nexus_ia_recibe','nexus_ia_programados_toma','nexus_ia_guarda_salida','nexus_ia_paquete')
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')))
   and not has_table_privilege('anon', 'public.plan_timbres', 'update')
$$;
revoke all on function public.nuvoor_crm_cerrado_disponible() from public;
grant execute on function public.nuvoor_crm_cerrado_disponible() to authenticated, service_role;

notify pgrst, 'reload schema';
commit;

select '130 · Funciones del CRM sólo para el servidor' as migracion, public.nuvoor_crm_cerrado_disponible() as puesta;
