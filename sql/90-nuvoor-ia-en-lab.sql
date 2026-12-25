-- ============================================================
--  90 · NUVOOR IA EN LAB: SUS NEGOCIOS, PLAN Y TOPE DE PLÁTICAS
--  23 dic 2026. Correr después del 89. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Carlos (23 dic 2026): «ayúdame a que nuvoor ia sea parte de mis
--  productos de lab». Con esto el Lab ve los negocios de Nuvoor IA:
--   1. nexus_lab_negocios(): la lista para el equipo de Nuvoor, con dueño,
--      usuarios, redes conectadas y pláticas del mes.
--   2. nexus_lab_negocio_plan(): el dueño de Nuvoor cambia el plan y el
--      tope de pláticas de un negocio.
--  Sólo lee y cambia nexus_negocios; no toca pláticas ni mensajes.
-- ============================================================

begin;

create or replace function public.nuvoor_ia_en_lab_disponible()
returns boolean language sql immutable as $$ select true $$;

create or replace function public.nexus_lab_negocios()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_mes date := date_trunc('month', now() at time zone 'America/Mexico_City')::date;
begin
  if not coalesce(public.es_staff(), false) then
    raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'puede_cambiar', coalesce(public.es_super(), false),
    'mes', v_mes,
    'negocios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'nombre', n.nombre, 'giro', n.giro, 'plan', n.plan, 'estado', n.estado,
        'tope', n.tope_platicas, 'creado', n.creado, 'con_nuvoor', n.cuenta_nuvoor is not null,
        'dueno', (select u.email from public.nexus_miembros m join auth.users u on u.id = m.usuario_id
                   where m.negocio_id = n.id and m.rol = 'dueno' order by m.creado limit 1),
        'usuarios', (select count(*) from public.nexus_miembros m where m.negocio_id = n.id),
        'redes', coalesce((select jsonb_agg(distinct c.red) from public.nexus_canales c
                            where c.negocio_id = n.id and c.estado = 'activo'), '[]'::jsonb),
        'platicas', coalesce((select u.platicas from public.nexus_uso u where u.negocio_id = n.id and u.mes = v_mes), 0))
        order by n.creado desc)
      from public.nexus_negocios n), '[]'::jsonb));
end $$;

create or replace function public.nexus_lab_negocio_plan(p_negocio uuid, p_plan text, p_tope int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.es_super(), false) then
    raise exception 'Sólo el dueño de Nuvoor cambia el plan.' using errcode = '42501';
  end if;
  if p_plan not in ('pro','empresa','nuvoor') then
    raise exception 'Plan no válido.' using errcode = '22023';
  end if;
  if p_tope is not null and (p_tope < 1 or p_tope > 1000000) then
    raise exception 'El tope va de 1 a 1,000,000 pláticas.' using errcode = '22023';
  end if;
  update public.nexus_negocios set plan = p_plan, tope_platicas = p_tope where id = p_negocio;
  if not found then raise exception 'No encontré ese negocio.' using errcode = 'P0002'; end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.nexus_lab_negocios()                     from public;
revoke all on function public.nexus_lab_negocio_plan(uuid, text, int) from public;
grant execute on function public.nexus_lab_negocios()                     to authenticated;
grant execute on function public.nexus_lab_negocio_plan(uuid, text, int) to authenticated;
grant execute on function public.nuvoor_ia_en_lab_disponible() to anon, authenticated;

commit;

select '90 · Nuvoor IA en Lab' as migracion, public.nuvoor_ia_en_lab_disponible() as listo;
