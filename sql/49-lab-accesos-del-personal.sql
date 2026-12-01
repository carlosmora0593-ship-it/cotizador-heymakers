-- 49 · Lab: accesos del personal separados de los dueños (30 nov 2026)
-- Carlos: «Lo invité desde uno de mis negocios de Restaurant y aparece que no tiene empresa asignada.
-- Debemos separar los accesos de empleados, los de dueños y los de empresas.»
-- El Lab sólo veía membresías (dueños). Los empleados entran por rest_personal_accesos (SQL 38 y 42),
-- así que salían «Sin negocio asignado». Esta función, sólo para el equipo de Nuvoor, lista esos accesos
-- con su negocio, su puesto y el estado de la invitación. Es de consulta: no cambia datos.
-- Se puede repetir. Después de 24, 38 y 42.
begin;
create or replace function public.staff_accesos_personal()
returns jsonb language plpgsql stable security definer set search_path=public
as $$
begin
  if auth.uid() is null or not public.es_staff() then
    raise exception 'Sólo el equipo de Nuvoor puede consultar estos accesos' using errcode='42501';
  end if;
  return coalesce((select jsonb_agg(f order by f->>'negocio', f->>'nombre') from (
    select jsonb_build_object(
      'id',a.id,'cuenta',a.cuenta_id,'negocio',coalesce(c.nombre,''),'producto',coalesce(c.producto,''),
      'persona',a.persona_id,'nombre',coalesce(d.cuerpo->>'nombre',''),
      'rol',coalesce(case when d.cuerpo is null then null else public.nuvoor_personal_rol_perfil(a.cuenta_id,d.cuerpo) end,''),
      'usuario',a.usuario_id,'correo',a.correo,'estado',a.estado,'activo',a.activo,
      'enviada',a.enviada,'aceptada',a.aceptada,'ultimo',u.last_sign_in_at,
      'bloqueado',a.bloqueado_pin is not null
    ) as f
    from public.rest_personal_accesos a
    join public.cuentas c on c.id=a.cuenta_id
    left join lateral (select x.cuerpo from public.documentos x where x.cuenta_id=a.cuenta_id and x.coleccion='rest_equipo'
      and x.cuerpo->>'id'=a.persona_id and coalesce(x.cuerpo->>'eventoId','')='' limit 1) d on true
    left join auth.users u on u.id=a.usuario_id and u.deleted_at is null
  ) z),'[]'::jsonb);
end $$;
revoke all on function public.staff_accesos_personal() from public,anon;
grant execute on function public.staff_accesos_personal() to authenticated;
-- Para que el Lab sepa que ya está puesta.
create or replace function public.nuvoor_lab_accesos_personal_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_lab_accesos_personal_disponible() from public,anon;
grant execute on function public.nuvoor_lab_accesos_personal_disponible() to authenticated;
notify pgrst,'reload schema';
commit;
select '49 · Lab: accesos del personal' as migracion;
