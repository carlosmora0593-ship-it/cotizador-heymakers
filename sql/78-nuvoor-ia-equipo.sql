-- ============================================================
--  78 · NUVOOR IA: AJUSTES · USUARIOS Y PERMISOS DEL NEGOCIO
--  22 dic 2026. Correr después del 75, 76 y 77. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (22 dic 2026): «necesitamos una barra de ajustes o
--  configuraciones para administrar las cuentas de los usuarios».
--
--  · El dueño ve quién tiene acceso a su negocio, invita por correo,
--    cambia el rol (dueño o equipo) y quita personas.
--  · Si la persona ya tiene cuenta de Nuvoor entra de inmediato; si no,
--    queda invitada y entra sola la primera vez que inicie sesión con
--    ese correo.
--  · Quien está en el equipo de un negocio puede entrar a Nuvoor IA
--    aunque su correo no esté en Lab → Nexus privado (lo invitó el dueño).
--  · Un negocio nunca se queda sin dueño.
--  · Cada plática se puede asignar a alguien del equipo («Asignada a»), y
--    en Ajustes se ve cuántas pláticas tiene cada quien.
--  · El equipo sigue sin ver Canales y plan ni Ajustes.
-- ============================================================

begin;

create table if not exists public.nexus_invitaciones (
  id         uuid        primary key default gen_random_uuid(),
  negocio_id uuid        not null references public.nexus_negocios(id) on delete cascade,
  correo     text        not null check (correo = lower(btrim(correo)) and correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(correo) <= 160),
  nombre     text        not null default '' check (length(nombre) <= 60),
  rol        text        not null default 'equipo' check (rol in ('dueno','equipo')),
  invito     uuid                 default auth.uid(),
  creado     timestamptz not null default now(),
  unique (negocio_id, correo)
);
create index if not exists nexus_invitaciones_correo_idx on public.nexus_invitaciones(correo);
alter table public.nexus_invitaciones enable row level security;
revoke all on public.nexus_invitaciones from anon, authenticated;

alter table public.nexus_platicas add column if not exists asignada_a uuid;
create index if not exists nexus_platicas_asignada_idx on public.nexus_platicas(asignada_a) where asignada_a is not null;

create or replace function public.nuvoor_ia_equipo_disponible()
returns boolean language sql immutable as $$ select true $$;

-- Quien está en el equipo de un negocio también puede entrar.
create or replace function public.nexus_puedo_entrar()
returns boolean language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and (
    coalesce(public.es_staff(), false)
    or exists (select 1 from public.nexus_acceso a
                join auth.users u on lower(u.email) = a.correo
               where u.id = auth.uid())
    or exists (select 1 from public.nexus_miembros m where m.usuario_id = auth.uid()))
$$;

create or replace function public.nexus_ia_soy_dueno(p_negocio uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.nexus_rol(p_negocio) = 'dueno', false) $$;

-- Al iniciar sesión: las invitaciones a tu correo te agregan al negocio.
create or replace function public.nexus_ia_acepta_invitaciones()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_correo text; v_n int := 0; i public.nexus_invitaciones;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'aceptadas', 0); end if;
  select lower(email) into v_correo from auth.users where id = auth.uid();
  if v_correo is null then return jsonb_build_object('ok', true, 'aceptadas', 0); end if;
  for i in select * from public.nexus_invitaciones where correo = v_correo loop
    insert into public.nexus_miembros(negocio_id, usuario_id, rol, nombre)
    values (i.negocio_id, auth.uid(), i.rol, i.nombre)
    on conflict (negocio_id, usuario_id) do nothing;
    delete from public.nexus_invitaciones where id = i.id;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'aceptadas', v_n);
end $$;

-- Lo que ve el dueño en Ajustes → Usuarios.
create or replace function public.nexus_ia_equipo(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then
    raise exception 'Sólo el dueño administra los usuarios.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'miembros', coalesce((select jsonb_agg(jsonb_build_object('usuario', m.usuario_id, 'nombre', m.nombre, 'correo', lower(u.email),
                   'rol', m.rol, 'creado', m.creado, 'soy_yo', m.usuario_id = auth.uid(),
                   'platicas', (select count(*) from public.nexus_platicas p where p.negocio_id = p_negocio and p.asignada_a = m.usuario_id)) order by m.rol, m.creado)
       from public.nexus_miembros m left join auth.users u on u.id = m.usuario_id
      where m.negocio_id = p_negocio), '[]'::jsonb),
    'invitaciones', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'correo', i.correo, 'nombre', i.nombre, 'rol', i.rol, 'creado', i.creado) order by i.creado)
       from public.nexus_invitaciones i where i.negocio_id = p_negocio), '[]'::jsonb));
end $$;

create or replace function public.nexus_ia_invita(p_negocio uuid, p_correo text, p_nombre text default '', p_rol text default 'equipo')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_correo text := lower(btrim(coalesce(p_correo, ''))); v_nombre text := left(btrim(coalesce(p_nombre, '')), 60);
        v_rol text := case when p_rol = 'dueno' then 'dueno' else 'equipo' end; v_usuario uuid;
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then
    raise exception 'Sólo el dueño invita usuarios.' using errcode = '42501';
  end if;
  if v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_correo) > 160 then
    raise exception 'Escribe un correo válido.' using errcode = '22023';
  end if;
  if (select count(*) from public.nexus_miembros where negocio_id = p_negocio)
     + (select count(*) from public.nexus_invitaciones where negocio_id = p_negocio) >= 50 then
    raise exception 'Por ahora cada negocio puede tener hasta 50 usuarios.' using errcode = '22023';
  end if;
  select id into v_usuario from auth.users where lower(email) = v_correo limit 1;
  if v_usuario is not null and exists (select 1 from public.nexus_miembros where negocio_id = p_negocio and usuario_id = v_usuario) then
    raise exception 'Esa persona ya está en tu equipo.' using errcode = '22023';
  end if;
  if v_usuario is not null then
    insert into public.nexus_miembros(negocio_id, usuario_id, rol, nombre) values (p_negocio, v_usuario, v_rol, v_nombre);
    delete from public.nexus_invitaciones where negocio_id = p_negocio and correo = v_correo;
    return jsonb_build_object('ok', true, 'estado', 'agregado');
  end if;
  insert into public.nexus_invitaciones(negocio_id, correo, nombre, rol) values (p_negocio, v_correo, v_nombre, v_rol)
  on conflict (negocio_id, correo) do update set nombre = excluded.nombre, rol = excluded.rol;
  return jsonb_build_object('ok', true, 'estado', 'invitado');
end $$;

create or replace function public.nexus_ia_cancela_invitacion(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_neg uuid;
begin
  select negocio_id into v_neg from public.nexus_invitaciones where id = p_id;
  if v_neg is null or not public.nexus_ia_soy_dueno(v_neg) then
    raise exception 'Esa invitación no existe.' using errcode = '42501';
  end if;
  delete from public.nexus_invitaciones where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nexus_ia_cambia_rol(p_negocio uuid, p_usuario uuid, p_rol text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rol text := case when p_rol = 'dueno' then 'dueno' else 'equipo' end;
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then
    raise exception 'Sólo el dueño cambia roles.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.nexus_miembros where negocio_id = p_negocio and usuario_id = p_usuario) then
    raise exception 'Esa persona no está en tu equipo.' using errcode = '22023';
  end if;
  if v_rol = 'equipo' and (select count(*) from public.nexus_miembros where negocio_id = p_negocio and rol = 'dueno' and usuario_id <> p_usuario) = 0 then
    raise exception 'El negocio necesita al menos un dueño.' using errcode = '22023';
  end if;
  update public.nexus_miembros set rol = v_rol where negocio_id = p_negocio and usuario_id = p_usuario;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nexus_ia_quita_miembro(p_negocio uuid, p_usuario uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then
    raise exception 'Sólo el dueño quita usuarios.' using errcode = '42501';
  end if;
  if (select rol from public.nexus_miembros where negocio_id = p_negocio and usuario_id = p_usuario) = 'dueno'
     and (select count(*) from public.nexus_miembros where negocio_id = p_negocio and rol = 'dueno') <= 1 then
    raise exception 'El negocio necesita al menos un dueño.' using errcode = '22023';
  end if;
  delete from public.nexus_miembros where negocio_id = p_negocio and usuario_id = p_usuario;
  update public.nexus_platicas set asignada_a = null where negocio_id = p_negocio and asignada_a = p_usuario;
  return jsonb_build_object('ok', true);
end $$;

-- Quién atiende cada plática. Cualquiera del equipo asigna (sin ver correos).
create or replace function public.nexus_ia_personas(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then
    raise exception 'No estás en ese negocio.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'personas', coalesce((select jsonb_agg(jsonb_build_object('usuario', m.usuario_id, 'nombre', m.nombre, 'soy_yo', m.usuario_id = auth.uid()) order by m.creado)
       from public.nexus_miembros m where m.negocio_id = p_negocio), '[]'::jsonb),
    'asignadas', coalesce((select jsonb_object_agg(p.id, p.asignada_a) from public.nexus_platicas p
       where p.negocio_id = p_negocio and p.asignada_a is not null), '{}'::jsonb));
end $$;

create or replace function public.nexus_ia_asigna(p_platica uuid, p_usuario uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_neg uuid;
begin
  select negocio_id into v_neg from public.nexus_platicas where id = p_platica;
  if v_neg is null or public.nexus_rol(v_neg) is null then
    raise exception 'Esa plática no existe.' using errcode = '42501';
  end if;
  if p_usuario is not null and not exists (select 1 from public.nexus_miembros where negocio_id = v_neg and usuario_id = p_usuario) then
    raise exception 'Esa persona no está en tu equipo.' using errcode = '22023';
  end if;
  update public.nexus_platicas set asignada_a = p_usuario where id = p_platica;
  return jsonb_build_object('ok', true);
end $$;

-- Cada quien cambia el nombre con el que aparece (lo ven sus clientes al contestar).
create or replace function public.nexus_ia_mi_nombre(p_negocio uuid, p_nombre text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then
    raise exception 'No estás en ese negocio.' using errcode = '42501';
  end if;
  update public.nexus_miembros set nombre = left(btrim(coalesce(p_nombre, '')), 60)
   where negocio_id = p_negocio and usuario_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.nexus_ia_soy_dueno(uuid)                         from public;
revoke all on function public.nexus_ia_acepta_invitaciones()                   from public;
revoke all on function public.nexus_ia_equipo(uuid)                            from public;
revoke all on function public.nexus_ia_invita(uuid, text, text, text)          from public;
revoke all on function public.nexus_ia_cancela_invitacion(uuid)                from public;
revoke all on function public.nexus_ia_cambia_rol(uuid, uuid, text)            from public;
revoke all on function public.nexus_ia_quita_miembro(uuid, uuid)              from public;
revoke all on function public.nexus_ia_mi_nombre(uuid, text)                   from public;
revoke all on function public.nexus_ia_personas(uuid)                          from public;
revoke all on function public.nexus_ia_asigna(uuid, uuid)                      from public;
grant execute on function public.nuvoor_ia_equipo_disponible()                 to anon, authenticated;
grant execute on function public.nexus_ia_acepta_invitaciones()                to authenticated;
grant execute on function public.nexus_ia_equipo(uuid)                         to authenticated;
grant execute on function public.nexus_ia_invita(uuid, text, text, text)       to authenticated;
grant execute on function public.nexus_ia_cancela_invitacion(uuid)             to authenticated;
grant execute on function public.nexus_ia_cambia_rol(uuid, uuid, text)         to authenticated;
grant execute on function public.nexus_ia_quita_miembro(uuid, uuid)            to authenticated;
grant execute on function public.nexus_ia_mi_nombre(uuid, text)                to authenticated;
grant execute on function public.nexus_ia_personas(uuid)                       to authenticated;
grant execute on function public.nexus_ia_asigna(uuid, uuid)                   to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '78 · Nuvoor IA: usuarios y permisos' as migracion,
       public.nuvoor_ia_equipo_disponible() as listo,
       (select count(*) from public.nexus_miembros) as usuarios,
       (select count(*) from public.nexus_invitaciones) as invitaciones_pendientes;
