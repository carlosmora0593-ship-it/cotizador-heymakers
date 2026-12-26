-- ============================================================
--  103 · NUVOOR HEALTH & FITNESS · PIN ÚNICO Y CHECADOR (con la parte común del SQL 100)
--  26 dic 2026. Correr después del 100 y del 96. Es seguro repetirlo.
--  No agregues aquí correos, nombres de pacientes ni llaves.
-- ============================================================
--  Pedido de Carlos (26 dic 2026): «cada empleado debe tener un pin único e
--  irrepetible … solo poniendo el pin pueden entrar y salir … poniendo una sola vez el pin».
--
--  Health no hace su propio PIN: usa el del SQL 100, igual que Restaurant, Store
--  e Imprenta. Aquí sólo se enchufa:
--   1. Quién es del equipo (nuvoor_pin_activos_extra): cada persona de Health
--      con su usuario. Dueño = gerencia; recepción = caja; los demás = equipo.
--   2. Con qué sesión está el aparato (nuvoor_pin_modo_extra): la sesión del
--      dueño en la tableta de recepción es la «del negocio» (cualquiera pone su
--      PIN); quien entra con su propio correo, «propio» (sólo su PIN).
--   3. Quién es gerencia en ese aparato (nuvoor_pin_gerencia_extra).
--   4. Registrar la tableta de recepción como checador (con foto), igual que en
--      Personal: queda en rest_personal_terminales.
--   5. El horario de hoy de Health (nuvoor_pin_horario_extra), y el turno para
--      Hoy y para el dueño (quién ya checó hoy).
--  Quitar el PIN de alguien es la función común nuvoor_pin_quita del 100.
--  Retira el PIN propio de Health (salud_pines, del 96 de antes) y el turno del 98:
--  ya no hacen falta.
--  Las funciones del SQL 100 no se cambian aquí. Todo lo de aquí sólo responde
--  para negocios de Health: en Restaurant, Store e Imprenta no cambia nada.
-- ============================================================

begin;

do $$ begin
  if to_regprocedure('public.nuvoor_pin_entra(uuid,text,text,text,text)') is null then
    raise exception 'Primero corre el SQL 100 (PIN único).';
  end if;
  if to_regprocedure('public.salud_ve_agenda(uuid)') is null then
    raise exception 'Primero corre el SQL 96 (Health & Fitness base).';
  end if;
end $$;

-- ---------- 1. El equipo de Health para el PIN ----------
create or replace function public.nuvoor_pin_activos_extra(p_cuenta uuid)
returns table(persona text, nombre text, rol text)
language sql stable security definer set search_path = public as $$
  select p.usuario_id::text, p.nombre,
         case when m.rol = 'admin' then 'gerente' when p.cargo = 'recepcion' then 'cajero' else 'mesero' end
    from public.cuentas c
    join public.salud_profesionales p on p.cuenta_id = c.id and p.activo and p.usuario_id is not null
    join public.membresias m on m.cuenta_id = c.id and m.usuario_id = p.usuario_id
   where c.id = p_cuenta and c.producto = 'salud'
$$;
revoke all on function public.nuvoor_pin_activos_extra(uuid) from public, anon, authenticated;

-- ---------- 2. Con qué sesión está el aparato ----------
create or replace function public.nuvoor_pin_modo_extra(p_cuenta uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from public.cuentas c where c.id = p_cuenta and c.producto = 'salud') then null
    when public.rol_en(p_cuenta) = 'admin' then 'negocio'
    when public.salud_ve_agenda(p_cuenta) then 'propio'
  end
$$;
revoke all on function public.nuvoor_pin_modo_extra(uuid) from public, anon, authenticated;

-- ---------- 3. ¿Es gerencia? ----------
-- En la tableta con la sesión del dueño cuenta quién puso su PIN, como en los demás productos.
-- Si nadie lo ha puesto: sólo mientras el consultorio no tiene ningún PIN, o si acaba de confirmar su correo con un código.
create or replace function public.nuvoor_pin_gerencia_extra(p_cuenta uuid, p_aparato text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_persona text;
begin
  if auth.uid() is null or not exists (select 1 from public.cuentas c where c.id = p_cuenta and c.producto = 'salud') then return false; end if;
  if coalesce(public.rol_en(p_cuenta), '') <> 'admin' then return false; end if;
  select o.persona into v_persona from public.rest_personal_operadores o
   where o.cuenta_id = p_cuenta and o.usuario = auth.uid() and o.aparato = p_aparato and o.vence > clock_timestamp();
  if v_persona is not null then
    return exists (select 1 from public.nuvoor_pin_activos_extra(p_cuenta) a where a.persona = v_persona and a.rol = 'gerente');
  end if;
  return public.nuvoor_otp_reciente()
      or not exists (select 1 from public.nuvoor_pines n join public.nuvoor_pin_activos_extra(p_cuenta) a on a.persona = n.persona where n.cuenta_id = p_cuenta);
end $$;
revoke all on function public.nuvoor_pin_gerencia_extra(uuid, text) from public, anon, authenticated;

-- ---------- El horario de hoy en Health (gancho del SQL 100) ----------
-- De salud_horarios: la primera hora que entra y la última que sale. Sin horario hoy: «descansa».
create or replace function public.nuvoor_pin_horario_extra(p_cuenta uuid, p_persona text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from public.cuentas c where c.id = p_cuenta and c.producto = 'salud') then null
    when not exists (select 1 from public.salud_profesionales p where p.cuenta_id = p_cuenta and p.usuario_id::text = p_persona and p.activo) then null
    else coalesce((select jsonb_build_object('entrada', to_char(min(h.desde), 'HH24:MI'), 'salida', to_char(max(h.hasta), 'HH24:MI'))
                     from public.salud_horarios h join public.salud_profesionales p on p.id = h.profesional_id and p.cuenta_id = h.cuenta_id
                    where h.cuenta_id = p_cuenta and p.usuario_id::text = p_persona
                      and h.dia = extract(dow from (clock_timestamp() at time zone 'America/Mexico_City')::date)::int
                   having count(*) > 0), jsonb_build_object('libre', true))
  end
$$;
revoke all on function public.nuvoor_pin_horario_extra(uuid, text) from public, anon, authenticated;

-- ---------- 4. La tableta de recepción como checador ----------
-- Sólo el dueño, con su sesión. El aparato guarda un código largo; aquí queda sólo su huella.
create or replace function public.salud_checador_registra(p_cuenta uuid, p_terminal text, p_nombre text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if coalesce(public.rol_en(p_cuenta), '') <> 'admin' or not exists (select 1 from public.cuentas c where c.id = p_cuenta and c.producto = 'salud') then
    raise exception 'Sólo el dueño del consultorio registra un checador.' using errcode = '42501';
  end if;
  if length(coalesce(p_terminal, '')) not between 32 and 200 then raise exception 'Código del aparato no válido.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_nombre, ''))) not between 2 and 60 then raise exception 'Ponle un nombre, por ejemplo «Tableta de recepción».' using errcode = '22023'; end if;
  insert into public.rest_personal_terminales(cuenta_id, token_hash, usuario, activo, nombre)
  values (p_cuenta, encode(sha256(convert_to(p_terminal, 'UTF8')), 'hex'), auth.uid(), true, btrim(p_nombre))
  on conflict (cuenta_id, token_hash) do update set activo = true, nombre = excluded.nombre, usuario = excluded.usuario;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.salud_checador_registra(uuid, text, text) from public, anon;
grant execute on function public.salud_checador_registra(uuid, text, text) to authenticated;

create or replace function public.salud_checador_quita(p_cuenta uuid, p_terminal text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if coalesce(public.rol_en(p_cuenta), '') <> 'admin' or not exists (select 1 from public.cuentas c where c.id = p_cuenta and c.producto = 'salud') then
    raise exception 'Sólo el dueño del consultorio quita un checador.' using errcode = '42501';
  end if;
  update public.rest_personal_terminales set activo = false
   where cuenta_id = p_cuenta and token_hash = encode(sha256(convert_to(coalesce(p_terminal, ''), 'UTF8')), 'hex');
end $$;
revoke all on function public.salud_checador_quita(uuid, text) from public, anon;
grant execute on function public.salud_checador_quita(uuid, text) to authenticated;

-- Los checadores del consultorio (sin la huella).
create or replace function public.salud_checadores(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.rol_en(p_cuenta), '') <> 'admin' then raise exception 'Sólo el dueño ve los checadores.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('nombre', t.nombre, 'activo', t.activo) order by t.nombre)
                     from public.rest_personal_terminales t join public.cuentas c on c.id = t.cuenta_id and c.producto = 'salud'
                    where t.cuenta_id = p_cuenta), '[]'::jsonb);
end $$;
revoke all on function public.salud_checadores(uuid) from public, anon;
grant execute on function public.salud_checadores(uuid) to authenticated;

-- ---------- 5. El turno con el horario de Health ----------
-- El turno común (nuvoor_pin_turno), que ya trae el horario de Health.
create or replace function public.salud_turno_de(p_cuenta uuid, p_persona text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t jsonb := public.nuvoor_pin_turno(p_cuenta, p_persona);
begin
  -- Los nombres de antes, para la pantalla de Hoy. El horario ya viene de nuvoor_pin_horario_extra.
  return t || jsonb_build_object('dentro', t->>'estado' = 'dentro', 'entrada_hoy', t->'entrada', 'minutos_hoy', t->'minutos');
end $$;
revoke all on function public.salud_turno_de(uuid, text) from public, anon, authenticated;

-- El mío (Hoy).
create or replace function public.salud_turno(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.salud_ve_agenda(p_cuenta) then
    raise exception 'No tienes acceso a este consultorio.' using errcode = '42501';
  end if;
  return public.salud_turno_de(p_cuenta, auth.uid()::text);
end $$;
revoke all on function public.salud_turno(uuid) from public, anon;
grant execute on function public.salud_turno(uuid) to authenticated;

-- El del equipo (sólo el dueño): quién ya checó hoy.
create or replace function public.salud_turnos_hoy(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.rol_en(p_cuenta) is distinct from 'admin' then
    raise exception 'Sólo el dueño ve el turno de todo el equipo.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('profesional_id', p.id, 'usuario_id', p.usuario_id) || public.salud_turno_de(p_cuenta, p.usuario_id::text) order by p.nombre)
                     from public.salud_profesionales p where p.cuenta_id = p_cuenta and p.activo and p.usuario_id is not null), '[]'::jsonb);
end $$;
revoke all on function public.salud_turnos_hoy(uuid) from public, anon;
grant execute on function public.salud_turnos_hoy(uuid) to authenticated;

-- ---------- 6. Lo que la pantalla lee al abrir: si ya tiene PIN (igual que en el 96, con el PIN único) ----------
create or replace function public.salud_miembros(p_cuenta uuid)
returns table (usuario_id uuid, nombre text, rol text, con_pin boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.rol_en(p_cuenta) is distinct from 'admin' then
    raise exception 'Sólo el dueño ve esta lista.' using errcode = '42501';
  end if;
  return query
    select m.usuario_id, coalesce(nullif(btrim(p.nombre), ''), 'Sin nombre'), m.rol,
           exists (select 1 from public.nuvoor_pines x where x.cuenta_id = p_cuenta and x.persona = m.usuario_id::text)
      from public.membresias m left join public.perfiles p on p.id = m.usuario_id
     where m.cuenta_id = p_cuenta
     order by 2;
end $$;
revoke all on function public.salud_miembros(uuid) from public, anon;
grant execute on function public.salud_miembros(uuid) to authenticated;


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
    'con_pin', exists (select 1 from public.nuvoor_pines x where x.cuenta_id = p_cuenta and x.persona = auth.uid()::text));
end $$;
revoke all on function public.salud_yo(uuid) from public, anon;
grant execute on function public.salud_yo(uuid) to authenticated;

-- ---------- 7. Se retira el PIN propio de Health (96 de antes y 98) ----------
-- Sólo existe en una base donde se corrió una versión anterior de esta rama; en producción nunca se corrió.
-- Quien tenía PIN ahí lo vuelve a crear la primera vez que abre.
drop function if exists public.salud_checar(uuid, text, text);
drop function if exists public.nuvoor_health_turno_disponible();
drop function if exists public.salud_pin_quita(uuid, uuid);
drop function if exists public.salud_pin_verifica(uuid, text);
drop function if exists public.salud_pin_cambia(uuid, text, text);
drop function if exists public.salud_pin_en_espera(uuid);
drop function if exists public.salud_pin_cuenta_fallo(uuid, boolean);
drop function if exists public.salud_pin_hash(text, text);
drop table if exists public.salud_pin_intentos;
drop table if exists public.salud_pines;

-- ---------- Señal para el Lab ----------
create or replace function public.nuvoor_health_pin_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_health_pin_disponible() from public, anon;
grant execute on function public.nuvoor_health_pin_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;
