-- ============================================================
--  98 · NUVOOR HEALTH & FITNESS · CHECAR TURNO DESDE LA PANTALLA DE BLOQUEO
--  26 dic 2026. Correr después del 97 (y de 39, 61 y 64 de Personal). Es seguro repetirlo.
--  No agregues aquí correos, nombres de pacientes ni llaves.
-- ============================================================
--  Pedido de Carlos (26 dic 2026): «hay que enfatizar mucho que chequen turno
--  desde la pantalla de bloqueo como con el flujo que habíamos construido».
--
--  No es otro checador: usa el mismo de Personal.
--   · Las checadas van a la misma tabla (rest_personal_checadas), con la
--     misma bitácora sellada del SQL 64: no se borran ni se cambian, se anulan
--     con motivo.
--   · Entrada, salida a comer, regreso y salida se deciden igual que en el
--     reloj con QR y en la pantalla de entrada (nuvoor_qr_situacion, SQL 61).
--   · La persona es su propio usuario de Nuvoor y su PIN es el de Health
--     (SQL 96), con la misma espera tras 5 intentos fallidos.
--  Checar no abre la pantalla y no checar no impide entrar.
--  No se guarda foto: el celular o la compu es de la persona y entró con su
--  propio correo (como en Store, donde el PIN identifica a la persona).
-- ============================================================

begin;

do $$
begin
  if to_regprocedure('public.salud_pin_verifica(uuid,text)') is null then
    raise exception 'Primero corre el SQL 96 (Health & Fitness base).';
  end if;
  if to_regclass('public.rest_personal_checadas') is null or to_regprocedure('public.nuvoor_qr_situacion(uuid,text)') is null then
    raise exception 'Primero corre los SQL de Personal (39, 61 y 64): este checa con el mismo reloj.';
  end if;
end $$;

-- Lo que lleva hoy una persona: lo que le toca (entrada, comida, salida) y sus minutos.
create or replace function public.salud_turno_de(p_cuenta uuid, p_persona text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_sit jsonb; v_min numeric := 0; v_abierta timestamptz; v_primera timestamptz; r record;
  hoy date := (clock_timestamp() at time zone 'America/Mexico_City')::date;
begin
  v_sit := public.nuvoor_qr_situacion(p_cuenta, p_persona);
  for r in select tipo, instante from public.rest_personal_checadas
            where cuenta_id = p_cuenta and persona = p_persona and anulada_por is null
              and (instante at time zone 'America/Mexico_City')::date = hoy order by instante loop
    if r.tipo = 'entrada' then
      v_primera := coalesce(v_primera, r.instante);
      v_abierta := coalesce(v_abierta, r.instante);
    elsif v_abierta is not null then
      v_min := v_min + extract(epoch from r.instante - v_abierta) / 60; v_abierta := null;
    end if;
  end loop;
  if v_abierta is not null then v_min := v_min + extract(epoch from clock_timestamp() - v_abierta) / 60; end if;
  return v_sit || jsonb_build_object('dentro', (v_sit->'opciones') ? 'salida', 'entrada_hoy', v_primera, 'minutos_hoy', round(v_min));
end $$;
revoke all on function public.salud_turno_de(uuid, text) from public, anon, authenticated;

-- Para la pantalla de bloqueo: el turno de quien está en la pantalla.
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

-- Checar con el PIN de Health. Si toca escoger (comer o salir), regresa las opciones.
create or replace function public.salud_checar(p_cuenta uuid, p_pin text, p_accion text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v public.salud_pines%rowtype; v_sit jsonb; v_ops jsonb; v_accion text; v_ult timestamptz; reg public.rest_personal_checadas%rowtype;
  v_persona text := auth.uid()::text;
begin
  if auth.uid() is null or not public.salud_ve_agenda(p_cuenta) then
    raise exception 'No tienes acceso a este consultorio.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cuentas c where c.id = p_cuenta and c.producto = 'salud' and c.estado = 'activa' and (c.vence is null or c.vence >= now())) then
    raise exception 'El plan no está vigente.' using errcode = '42501';
  end if;
  if p_accion is not null and p_accion not in ('entrada', 'comida_salida', 'comida_regreso', 'salida') then
    raise exception 'Movimiento inválido.' using errcode = '22023';
  end if;
  select * into v from public.salud_pines where cuenta_id = p_cuenta and usuario_id = auth.uid();
  if not found then return jsonb_build_object('ok', false, 'codigo', 'sin_pin', 'error', 'Primero crea tu PIN.'); end if;
  if public.salud_pin_en_espera(p_cuenta) then
    return jsonb_build_object('ok', false, 'codigo', 'espera', 'error', 'Espera unos minutos antes de intentar otra vez.');
  end if;
  if length(coalesce(p_pin, '')) not between 1 and 16 or public.salud_pin_hash(v.sal, p_pin) <> v.hash then
    perform public.salud_pin_cuenta_fallo(p_cuenta, true);
    return jsonb_build_object('ok', false, 'codigo', 'pin', 'error', 'PIN incorrecto.');
  end if;
  perform public.salud_pin_cuenta_fallo(p_cuenta, false);

  -- El mismo candado que usan los demás checadores del negocio.
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  select max(instante) into v_ult from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = v_persona and anulada_por is null;
  if v_ult > clock_timestamp() - interval '15 seconds' then
    return jsonb_build_object('ok', false, 'codigo', 'reciente', 'error', 'Tu registro acaba de quedar. Espera un momento.');
  end if;
  v_sit := public.nuvoor_qr_situacion(p_cuenta, v_persona);
  v_ops := coalesce(v_sit->'opciones', '["entrada"]'::jsonb);
  if p_accion is null then
    if jsonb_array_length(v_ops) > 1 then return jsonb_build_object('ok', false, 'codigo', 'elegir', 'elegir', v_ops); end if;
    v_accion := v_ops->>0;
  elsif v_ops ? p_accion then v_accion := p_accion;
  else return jsonb_build_object('ok', false, 'codigo', 'accion', 'error', 'Ese movimiento ya no aplica. Vuelve a intentarlo.');
  end if;
  insert into public.rest_personal_checadas(cuenta_id, persona, tipo, momento, origen)
  values (p_cuenta, v_persona, case when v_accion in ('entrada', 'comida_regreso') then 'entrada' else 'salida' end, v_accion, 'pantalla-bloqueo')
  returning * into reg;
  return jsonb_build_object('ok', true, 'accion', v_accion, 'instante', reg.instante, 'turno', public.salud_turno_de(p_cuenta, v_persona));
end $$;
revoke all on function public.salud_checar(uuid, text, text) from public, anon;
grant execute on function public.salud_checar(uuid, text, text) to authenticated;

-- Para el dueño: quién del equipo ya checó hoy.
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

-- ---------- Señal para el Lab ----------
create or replace function public.nuvoor_health_turno_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_health_turno_disponible() from public, anon;
grant execute on function public.nuvoor_health_turno_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '98 · Health & Fitness turno' as migracion, public.nuvoor_health_turno_disponible() as listo,
       (select count(*) from public.rest_personal_checadas where origen = 'pantalla-bloqueo') as checadas_desde_health;
