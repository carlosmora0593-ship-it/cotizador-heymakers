-- ============================================================
--  96 · NUVOOR HEALTH & FITNESS · BASE (etapa 1)
--  26 dic 2026. Correr después del 73 (Nuvoor Salud). Es seguro repetirlo.
--  No agregues aquí correos, nombres de pacientes ni llaves.
-- ============================================================
--  Pedido de Carlos (26 dic 2026): programar Nuvoor Health & Fitness con la
--  demo como referencia. Esta es la etapa 1: la base.
--
--  Qué agrega:
--   1. Ajustes del consultorio: si da consultas, clases o las dos, qué áreas
--      atiende (nutrición, odontología, psicología, medicina general,
--      fisioterapia, optometría, podología) y a los cuántos minutos se
--      bloquea la pantalla.
--   2. Equipo por área: cada persona del equipo tiene su área y su papel
--      (profesional, recepción o coach). Sólo los profesionales cuentan como
--      tales para el expediente; recepción y coaches no.
--   3. Servicios por área: una cita sólo se agenda con un profesional del
--      área del servicio. Lo revisa la base, no sólo la pantalla.
--   4. Áreas por paciente: en qué áreas se atiende cada paciente.
--   5. PIN personal para desbloquear la pantalla. Se guarda con sal y
--      cifrado de un solo sentido en una tabla que nadie puede leer; después
--      de 5 intentos fallidos espera 5 minutos.
--   6. Un paciente con expediente ya no se puede borrar: se archiva.
--      Así nada del expediente desaparece sin rastro.
--   7. salud_yo(): lo que la pantalla necesita saber al abrir (papel, área,
--      si ve expedientes y si tiene PIN), en una sola llamada.
--
--  Lo que NO cambia: Imprenta, Restaurant, Store, planes, cobros y facturas.
--  El expediente por área (etapa 2) viene en otro SQL.
-- ============================================================

begin;

do $$
begin
  if to_regclass('public.salud_profesionales') is null then
    raise exception 'Primero corre el SQL 73 (Nuvoor Salud).';
  end if;
end $$;

-- ---------- Las áreas que existen ----------
create or replace function public.salud_areas_validas()
returns text[] language sql immutable as $$
  select array['nutricion','odontologia','psicologia','medicina','fisioterapia','optometria','podologia']::text[]
$$;
grant execute on function public.salud_areas_validas() to authenticated;

-- ---------- 1. Ajustes del consultorio ----------
create table if not exists public.salud_negocio (
  cuenta_id        uuid        primary key references public.cuentas(id) on delete cascade,
  modo             text        not null default 'consultas' check (modo in ('consultas','clases','ambos')),
  areas            text[]      not null default array['nutricion']::text[],
  bloqueo_minutos  int         not null default 5 check (bloqueo_minutos between 1 and 60),
  actualizado      timestamptz not null default now(),
  check (areas <@ public.salud_areas_validas() and cardinality(areas) between 1 and 7)
);
comment on table public.salud_negocio is 'Ajustes de un consultorio de Nuvoor Health & Fitness. Nada clínico.';

-- ---------- 2. Equipo por área ----------
alter table public.salud_profesionales add column if not exists area text not null default '';
alter table public.salud_profesionales add column if not exists cargo text not null default 'profesional';
alter table public.salud_profesionales add column if not exists da_consultas boolean not null default true;
alter table public.salud_profesionales add column if not exists da_clases boolean not null default false;
-- La fase 1 era sólo nutrición: quien ya estaba queda en nutrición.
update public.salud_profesionales set area = 'nutricion' where area = '' and cargo = 'profesional';
alter table public.salud_profesionales drop constraint if exists salud_profesionales_area_valida;
alter table public.salud_profesionales add constraint salud_profesionales_area_valida
  check (area = '' or area = any (public.salud_areas_validas()));
alter table public.salud_profesionales drop constraint if exists salud_profesionales_cargo_valido;
alter table public.salud_profesionales add constraint salud_profesionales_cargo_valido
  check (cargo in ('profesional','recepcion','coach'));
-- Un profesional siempre tiene área; recepción no.
alter table public.salud_profesionales drop constraint if exists salud_profesionales_area_de_cargo;
alter table public.salud_profesionales add constraint salud_profesionales_area_de_cargo
  check ((cargo = 'profesional') = (area <> '') or cargo = 'coach');
-- Una persona con usuario aparece una sola vez por consultorio.
create unique index if not exists salud_profesionales_usuario_unico
  on public.salud_profesionales(cuenta_id, usuario_id) where usuario_id is not null;

-- Cuenta como profesional sólo quien tiene papel de profesional (no recepción ni coach).
create or replace function public.salud_es_profesional(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.salud_profesionales p
                  where p.cuenta_id = p_cuenta and p.usuario_id = auth.uid()
                    and p.activo and p.cargo = 'profesional')
$$;
-- Agenda y pacientes: dueño, recepción (ventas) y cualquier persona activa del equipo.
create or replace function public.salud_ve_agenda(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.rol_en(p_cuenta) in ('admin','ventas'), false)
      or exists (select 1 from public.salud_profesionales p
                  where p.cuenta_id = p_cuenta and p.usuario_id = auth.uid() and p.activo)
$$;
-- Las áreas en las que atiende quien entró.
create or replace function public.salud_mis_areas(p_cuenta uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct p.area) filter (where p.area <> ''), '{}'::text[])
    from public.salud_profesionales p
   where p.cuenta_id = p_cuenta and p.usuario_id = auth.uid() and p.activo and p.cargo = 'profesional'
$$;
revoke all on function public.salud_mis_areas(uuid) from public, anon;
grant execute on function public.salud_mis_areas(uuid) to authenticated;

-- Al ligar un usuario, tiene que ser del mismo negocio.
create or replace function public.salud_profesional_valido()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.nombre := btrim(new.nombre);
  if new.usuario_id is not null and not exists (
       select 1 from public.membresias m where m.usuario_id = new.usuario_id and m.cuenta_id = new.cuenta_id) then
    raise exception 'Esa persona todavía no es parte de este negocio. Invítala primero.' using errcode = '22023';
  end if;
  if new.cargo = 'recepcion' then new.area := ''; new.da_consultas := false; end if;
  if tg_op = 'UPDATE' and new.cuenta_id is distinct from old.cuenta_id then
    raise exception 'Esa parte no se cambia.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists salud_profesional_valido on public.salud_profesionales;
create trigger salud_profesional_valido before insert or update on public.salud_profesionales
  for each row execute function public.salud_profesional_valido();

-- ---------- 3. Servicios por área ----------
alter table public.salud_servicios add column if not exists area text not null default '';
alter table public.salud_servicios drop constraint if exists salud_servicios_area_valida;
alter table public.salud_servicios add constraint salud_servicios_area_valida
  check (area = '' or area = any (public.salud_areas_validas()));

-- La cita: el profesional da consultas y es del área del servicio.
create or replace function public.salud_cita_de_area()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_area text; v_srv text; v_cargo text; v_consultas boolean; v_activo boolean;
begin
  select p.area, p.cargo, p.da_consultas, p.activo into v_area, v_cargo, v_consultas, v_activo
    from public.salud_profesionales p where p.id = new.profesional_id and p.cuenta_id = new.cuenta_id;
  if v_cargo is null then raise exception 'Ese profesional no es de este consultorio.' using errcode = '22023'; end if;
  if v_cargo = 'recepcion' or not v_consultas then
    raise exception 'Esa persona no da consultas.' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' and not v_activo then
    raise exception 'Esa persona ya no está activa en el equipo.' using errcode = '22023';
  end if;
  select s.area into v_srv from public.salud_servicios s where s.id = new.servicio_id and s.cuenta_id = new.cuenta_id;
  if v_srv is null then raise exception 'Ese servicio no existe.' using errcode = '22023'; end if;
  if v_srv <> '' and v_srv <> v_area then
    raise exception 'Ese servicio es de otra área. Agéndalo con un profesional de esa área.' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists salud_cita_de_area on public.salud_citas;
create trigger salud_cita_de_area before insert or update of profesional_id, servicio_id on public.salud_citas
  for each row execute function public.salud_cita_de_area();

-- ---------- 4. Áreas por paciente ----------
create table if not exists public.salud_paciente_areas (
  cuenta_id    uuid        not null references public.cuentas(id) on delete cascade,
  paciente_id  uuid        not null,
  area         text        not null check (area = any (public.salud_areas_validas())),
  creado       timestamptz not null default now(),
  creado_por   uuid                 default auth.uid(),
  primary key (paciente_id, area),
  foreign key (paciente_id, cuenta_id) references public.salud_pacientes(id, cuenta_id) on delete cascade
);
create index if not exists salud_paciente_areas_cuenta_idx on public.salud_paciente_areas(cuenta_id);
alter table public.salud_paciente_areas enable row level security;
revoke all on public.salud_paciente_areas from public, anon;
grant select, insert, delete on public.salud_paciente_areas to authenticated;
drop policy if exists salud_paciente_areas_ver on public.salud_paciente_areas;
drop policy if exists salud_paciente_areas_crear on public.salud_paciente_areas;
drop policy if exists salud_paciente_areas_quitar on public.salud_paciente_areas;
create policy salud_paciente_areas_ver on public.salud_paciente_areas
  for select using (public.salud_ve_agenda(cuenta_id));
create policy salud_paciente_areas_crear on public.salud_paciente_areas
  for insert with check (public.salud_ve_agenda(cuenta_id)
    and area = any (coalesce((select n.areas from public.salud_negocio n where n.cuenta_id = salud_paciente_areas.cuenta_id), array['nutricion']::text[])));
create policy salud_paciente_areas_quitar on public.salud_paciente_areas
  for delete using (public.rol_en(cuenta_id) = 'admin');

-- ---------- 6. Pacientes con expediente: se archivan, no se borran ----------
alter table public.salud_pacientes add column if not exists archivado_en timestamptz;
create or replace function public.salud_paciente_no_se_borra()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.salud_notas n where n.paciente_id = old.id) then
    raise exception 'Este paciente ya tiene expediente: no se borra, se archiva.' using errcode = '42501';
  end if;
  return old;
end $$;
drop trigger if exists salud_paciente_no_se_borra on public.salud_pacientes;
create trigger salud_paciente_no_se_borra before delete on public.salud_pacientes
  for each row execute function public.salud_paciente_no_se_borra();

-- Ajustes: ver con la agenda, cambiar sólo el dueño.
alter table public.salud_negocio enable row level security;
revoke all on public.salud_negocio from public, anon;
grant select, insert, update on public.salud_negocio to authenticated;
drop policy if exists salud_negocio_ver on public.salud_negocio;
drop policy if exists salud_negocio_crear on public.salud_negocio;
drop policy if exists salud_negocio_cambiar on public.salud_negocio;
create policy salud_negocio_ver on public.salud_negocio for select using (public.salud_ve_agenda(cuenta_id));
create policy salud_negocio_crear on public.salud_negocio for insert
  with check (public.rol_en(cuenta_id) = 'admin'
              and exists (select 1 from public.cuentas c where c.id = cuenta_id and c.producto = 'salud'));
create policy salud_negocio_cambiar on public.salud_negocio for update
  using (public.rol_en(cuenta_id) = 'admin') with check (public.rol_en(cuenta_id) = 'admin');

-- ---------- 5. PIN personal ----------
create table if not exists public.salud_pines (
  cuenta_id   uuid        not null references public.cuentas(id) on delete cascade,
  usuario_id  uuid        not null,
  sal         text        not null,
  hash        text        not null,
  cambiado    timestamptz not null default now(),
  primary key (cuenta_id, usuario_id)
);
create table if not exists public.salud_pin_intentos (
  cuenta_id   uuid        not null references public.cuentas(id) on delete cascade,
  usuario_id  uuid        not null,
  intentos    int         not null default 0,
  ventana     timestamptz not null default now(),
  hasta       timestamptz,
  primary key (cuenta_id, usuario_id)
);
alter table public.salud_pines enable row level security;
alter table public.salud_pin_intentos enable row level security;
-- Nadie lee estas tablas desde la app: sólo las funciones de abajo.
revoke all on public.salud_pines, public.salud_pin_intentos from public, anon, authenticated;

create or replace function public.salud_pin_hash(p_sal text, p_pin text)
returns text language sql immutable strict set search_path = pg_catalog as $$
  select encode(sha256(convert_to(p_sal || ':' || p_pin, 'UTF8')), 'hex')
$$;
revoke all on function public.salud_pin_hash(text, text) from public, anon, authenticated;

-- Cuenta un intento. Regresa false si ya está en espera.
create or replace function public.salud_pin_cuenta_fallo(p_cuenta uuid, p_fallo boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare f public.salud_pin_intentos%rowtype; reloj timestamptz := clock_timestamp(); n int;
begin
  insert into public.salud_pin_intentos(cuenta_id, usuario_id, ventana) values (p_cuenta, auth.uid(), reloj)
    on conflict do nothing;
  select * into f from public.salud_pin_intentos where cuenta_id = p_cuenta and usuario_id = auth.uid() for update;
  if f.hasta is not null and f.hasta > reloj then return false; end if;
  if not p_fallo then
    update public.salud_pin_intentos set intentos = 0, hasta = null, ventana = reloj
     where cuenta_id = p_cuenta and usuario_id = auth.uid();
    return true;
  end if;
  n := case when reloj - f.ventana >= interval '5 minutes' then 1 else f.intentos + 1 end;
  update public.salud_pin_intentos
     set intentos = n, ventana = case when n = 1 then reloj else f.ventana end,
         hasta = case when n >= 5 then reloj + interval '5 minutes' end
   where cuenta_id = p_cuenta and usuario_id = auth.uid();
  return true;
end $$;
revoke all on function public.salud_pin_cuenta_fallo(uuid, boolean) from public, anon, authenticated;

create or replace function public.salud_pin_en_espera(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select hasta > clock_timestamp() from public.salud_pin_intentos
                    where cuenta_id = p_cuenta and usuario_id = auth.uid()), false)
$$;
revoke all on function public.salud_pin_en_espera(uuid) from public, anon, authenticated;

-- Poner o cambiar el PIN propio. Si ya tenía, pide el actual.
create or replace function public.salud_pin_cambia(p_cuenta uuid, p_actual text, p_nuevo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.salud_pines%rowtype; sal text;
begin
  if auth.uid() is null or not public.salud_ve_agenda(p_cuenta) then
    raise exception 'No tienes acceso a este consultorio.' using errcode = '42501';
  end if;
  if coalesce(p_nuevo, '') !~ '^[0-9]{4,8}$' then
    return jsonb_build_object('ok', false, 'error', 'El PIN lleva de 4 a 8 números.');
  end if;
  if p_nuevo ~ '^(\d)\1+$' or position(p_nuevo in '01234567890') > 0 or position(p_nuevo in '09876543210') > 0 then
    return jsonb_build_object('ok', false, 'error', 'Ese PIN es muy fácil de adivinar. Usa otros números.');
  end if;
  select * into v from public.salud_pines where cuenta_id = p_cuenta and usuario_id = auth.uid();
  if found then
    if public.salud_pin_en_espera(p_cuenta) then
      return jsonb_build_object('ok', false, 'error', 'Espera unos minutos antes de intentar otra vez.');
    end if;
    if public.salud_pin_hash(v.sal, coalesce(p_actual, '')) <> v.hash then
      perform public.salud_pin_cuenta_fallo(p_cuenta, true);
      return jsonb_build_object('ok', false, 'error', 'El PIN actual no es correcto.');
    end if;
  end if;
  sal := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.salud_pines(cuenta_id, usuario_id, sal, hash, cambiado)
    values (p_cuenta, auth.uid(), sal, public.salud_pin_hash(sal, p_nuevo), now())
    on conflict (cuenta_id, usuario_id) do update set sal = excluded.sal, hash = excluded.hash, cambiado = now();
  perform public.salud_pin_cuenta_fallo(p_cuenta, false);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.salud_pin_cambia(uuid, text, text) from public, anon;
grant execute on function public.salud_pin_cambia(uuid, text, text) to authenticated;

-- Desbloquear la pantalla.
create or replace function public.salud_pin_verifica(p_cuenta uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.salud_pines%rowtype;
begin
  if auth.uid() is null or not public.salud_ve_agenda(p_cuenta) then
    raise exception 'No tienes acceso a este consultorio.' using errcode = '42501';
  end if;
  select * into v from public.salud_pines where cuenta_id = p_cuenta and usuario_id = auth.uid();
  if not found then return jsonb_build_object('ok', false, 'sin_pin', true, 'error', 'Todavía no tienes PIN.'); end if;
  if public.salud_pin_en_espera(p_cuenta) then
    return jsonb_build_object('ok', false, 'espera', true, 'error', 'Espera unos minutos antes de intentar otra vez.');
  end if;
  if length(coalesce(p_pin, '')) not between 1 and 16 or public.salud_pin_hash(v.sal, p_pin) <> v.hash then
    perform public.salud_pin_cuenta_fallo(p_cuenta, true);
    return jsonb_build_object('ok', false, 'error', 'PIN incorrecto.');
  end if;
  perform public.salud_pin_cuenta_fallo(p_cuenta, false);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.salud_pin_verifica(uuid, text) from public, anon;
grant execute on function public.salud_pin_verifica(uuid, text) to authenticated;

-- El dueño quita el PIN de alguien que lo olvidó; esa persona pone uno nuevo al entrar.
create or replace function public.salud_pin_quita(p_cuenta uuid, p_usuario uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if public.rol_en(p_cuenta) is distinct from 'admin' then
    raise exception 'Sólo el dueño puede quitar un PIN.' using errcode = '42501';
  end if;
  delete from public.salud_pines where cuenta_id = p_cuenta and usuario_id = p_usuario;
  delete from public.salud_pin_intentos where cuenta_id = p_cuenta and usuario_id = p_usuario;
  return true;
end $$;
revoke all on function public.salud_pin_quita(uuid, uuid) from public, anon;
grant execute on function public.salud_pin_quita(uuid, uuid) to authenticated;

-- ---------- Personas del negocio, para ligarlas al equipo (sólo el dueño) ----------
create or replace function public.salud_miembros(p_cuenta uuid)
returns table (usuario_id uuid, nombre text, rol text, con_pin boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.rol_en(p_cuenta) is distinct from 'admin' then
    raise exception 'Sólo el dueño ve esta lista.' using errcode = '42501';
  end if;
  return query
    select m.usuario_id, coalesce(nullif(btrim(p.nombre), ''), 'Sin nombre'), m.rol,
           exists (select 1 from public.salud_pines x where x.cuenta_id = p_cuenta and x.usuario_id = m.usuario_id)
      from public.membresias m left join public.perfiles p on p.id = m.usuario_id
     where m.cuenta_id = p_cuenta
     order by 2;
end $$;
revoke all on function public.salud_miembros(uuid) from public, anon;
grant execute on function public.salud_miembros(uuid) to authenticated;

-- ---------- 7. Lo que la pantalla necesita al abrir ----------
create or replace function public.salud_yo(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_rol text; v_neg public.salud_negocio%rowtype; v_eq jsonb;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  if not exists (select 1 from public.cuentas c where c.id = p_cuenta and c.producto = 'salud') then
    raise exception 'Este negocio no es de Health & Fitness.' using errcode = '22023';
  end if;
  v_rol := public.rol_en(p_cuenta);
  if v_rol is null and not public.salud_ve_agenda(p_cuenta) then
    raise exception 'No tienes acceso a este consultorio.' using errcode = '42501';
  end if;
  select * into v_neg from public.salud_negocio where cuenta_id = p_cuenta;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'area', p.area, 'cargo', p.cargo,
           'da_consultas', p.da_consultas, 'da_clases', p.da_clases)), '[]'::jsonb) into v_eq
    from public.salud_profesionales p where p.cuenta_id = p_cuenta and p.usuario_id = auth.uid() and p.activo;
  return jsonb_build_object(
    'rol', v_rol,
    'yo', v_eq,
    'mis_areas', to_jsonb(public.salud_mis_areas(p_cuenta)),
    've_expediente', public.salud_ve_expediente(p_cuenta),
    'configurado', v_neg.cuenta_id is not null,
    'modo', coalesce(v_neg.modo, 'consultas'),
    'areas', to_jsonb(coalesce(v_neg.areas, array['nutricion']::text[])),
    'bloqueo_minutos', coalesce(v_neg.bloqueo_minutos, 5),
    'con_pin', exists (select 1 from public.salud_pines x where x.cuenta_id = p_cuenta and x.usuario_id = auth.uid()));
end $$;
revoke all on function public.salud_yo(uuid) from public, anon;
grant execute on function public.salud_yo(uuid) to authenticated;

-- ---------- Señal para el Lab ----------
create or replace function public.nuvoor_health_base_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_health_base_disponible() from public, anon;
grant execute on function public.nuvoor_health_base_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '96 · Health & Fitness base' as migracion,
       public.nuvoor_health_base_disponible() as listo,
       (select count(*) from public.salud_negocio) as consultorios_configurados;
