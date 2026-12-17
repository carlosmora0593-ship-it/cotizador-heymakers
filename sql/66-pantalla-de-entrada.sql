-- ============================================================
--  66 · PANTALLA DE ENTRADA: NÚMERO DE EMPLEADO + PIN + FOTO
--  16 dic 2026. Correr después de 64 (y de 39, 42, 46, 58 y 61). Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué agrega:
--   1. Un número corto para cada persona del equipo (1 a 9999). Nuvoor lo pone
--      solo la primera vez que el dueño abre la lista; el dueño lo puede cambiar.
--   2. La pantalla de entrada (una tablet o compu del negocio, con la sesión del
--      dueño y ya autorizada como checador) registra con número + PIN + foto.
--      Nuvoor decide solo si es entrada, comida o salida.
--   3. Bloqueo por intentos: 3 PIN equivocados en un número lo detienen 5 minutos;
--      15 equivocados en el aparato lo detienen 5 minutos. El error nunca dice si
--      el número existe.
--   4. Salir de la pantalla de entrada pide el PIN de alguien de gerencia.
--
--  Nada de esto cambia el reloj con QR ni el checador con PIN que ya existen.
-- ============================================================
begin;

create table if not exists public.nuvoor_personal_numeros (
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  persona text not null,
  numero integer not null check (numero between 1 and 9999),
  creado timestamptz not null default now(),
  primary key (cuenta_id, persona),
  unique (cuenta_id, numero)
);
alter table public.nuvoor_personal_numeros enable row level security;
revoke all on table public.nuvoor_personal_numeros from public, anon, authenticated;

create table if not exists public.nuvoor_entrada_fallos (
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  clave text not null,
  intentos integer not null default 0,
  ventana timestamptz not null default now(),
  hasta timestamptz,
  primary key (cuenta_id, clave)
);
alter table public.nuvoor_entrada_fallos enable row level security;
revoke all on table public.nuvoor_entrada_fallos from public, anon, authenticated;

create or replace function public.nuvoor_entrada_disponible() returns boolean language sql immutable as $$select true$$;

-- Personas activas del negocio (las mismas que ve Personal).
create or replace function public.nuvoor66_activos(p_cuenta uuid)
returns table(persona text, nombre text) language sql stable security definer set search_path = public as $$
  select d.cuerpo->>'id', coalesce(nullif(btrim(d.cuerpo->>'nombre'), ''), 'Personal')
    from public.documentos d
   where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo'
     and coalesce(d.cuerpo->>'id', '') <> ''
     and d.cuerpo->>'activo' is distinct from 'false'
     and d.cuerpo->>'_eliminado' is distinct from 'true'
     and coalesce(d.cuerpo->>'eventoId', '') = ''
$$;

-- ¿Este PIN es de esta persona? Revisa los dos lugares donde Nuvoor guarda el PIN
-- (Restaurante y Tiendita en el equipo; Imprenta en su propia tabla).
create or replace function public.nuvoor66_pin_ok(p_cuenta uuid, p_persona text, p_pin text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare sal text; h text;
begin
  if coalesce(p_pin, '') !~ '^[0-9]{4,12}$' or coalesce(p_persona, '') = '' then return false; end if;
  select cuerpo->>'pinSalt' into sal from public.documentos
   where cuenta_id = p_cuenta and coleccion = 'rest_config' and doc_id = 'config_general';
  if coalesce(sal, '') = '' then return false; end if;
  h := encode(sha256(convert_to(sal || p_pin, 'UTF8')), 'hex');
  return exists(select 1 from public.documentos d
                 where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo' and d.cuerpo->>'id' = p_persona
                   and d.cuerpo->>'pin_hash' = h
                   and d.cuerpo->>'activo' is distinct from 'false' and d.cuerpo->>'_eliminado' is distinct from 'true')
      or exists(select 1 from public.nuvoor_imprenta_pines p where p.cuenta_id = p_cuenta and p.persona = p_persona and p.hash = h);
end $$;

-- Segundos que faltan si una clave está detenida (0 si no).
create or replace function public.nuvoor66_espera(p_cuenta uuid, p_clave text)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce((select ceil(extract(epoch from hasta - clock_timestamp()))::int
                     from public.nuvoor_entrada_fallos
                    where cuenta_id = p_cuenta and clave = p_clave and hasta > clock_timestamp()), 0)
$$;

-- Suma un intento fallido; al llegar al tope detiene la clave 5 minutos.
create or replace function public.nuvoor66_falla(p_cuenta uuid, p_clave text, p_tope integer)
returns void language plpgsql volatile security definer set search_path = public as $$
declare ahora timestamptz := clock_timestamp(); f public.nuvoor_entrada_fallos%rowtype; n integer;
begin
  insert into public.nuvoor_entrada_fallos(cuenta_id, clave, intentos, ventana) values (p_cuenta, p_clave, 0, ahora)
    on conflict (cuenta_id, clave) do nothing;
  select * into f from public.nuvoor_entrada_fallos where cuenta_id = p_cuenta and clave = p_clave for update;
  n := case when ahora - f.ventana >= interval '15 minutes' or (f.hasta is not null and f.hasta <= ahora) then 1 else f.intentos + 1 end;
  update public.nuvoor_entrada_fallos
     set intentos = n,
         ventana = case when n = 1 then ahora else f.ventana end,
         hasta = case when n >= p_tope then ahora + interval '5 minutes' end
   where cuenta_id = p_cuenta and clave = p_clave;
end $$;

-- Pone número a quien no tenga (en orden de nombre) y devuelve la lista. Sólo el dueño.
create or replace function public.nuvoor_entrada_numeros(p_cuenta uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a record; siguiente integer;
begin
  if auth.uid() is null or not public.nuvoor_qr_es_dueno(p_cuenta) then
    raise exception 'Sólo la cuenta del negocio puede ver los números.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  for a in select x.persona, x.nombre from public.nuvoor66_activos(p_cuenta) x
            where not exists(select 1 from public.nuvoor_personal_numeros n where n.cuenta_id = p_cuenta and n.persona = x.persona)
            order by lower(x.nombre), x.persona loop
    select min(s) into siguiente from generate_series(1, 9999) s
     where not exists(select 1 from public.nuvoor_personal_numeros n where n.cuenta_id = p_cuenta and n.numero = s);
    exit when siguiente is null;
    insert into public.nuvoor_personal_numeros(cuenta_id, persona, numero) values (p_cuenta, a.persona, siguiente);
  end loop;
  return coalesce((select jsonb_agg(jsonb_build_object('persona', x.persona, 'nombre', x.nombre, 'numero', n.numero,
                                                       'tienePin', exists(select 1 from public.documentos d where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo'
                                                                            and d.cuerpo->>'id' = x.persona and coalesce(d.cuerpo->>'pin_hash', '') <> '')
                                                                   or exists(select 1 from public.nuvoor_imprenta_pines p where p.cuenta_id = p_cuenta and p.persona = x.persona))
                                    order by n.numero)
                     from public.nuvoor66_activos(p_cuenta) x
                     join public.nuvoor_personal_numeros n on n.cuenta_id = p_cuenta and n.persona = x.persona), '[]'::jsonb);
end $$;

-- El dueño cambia el número de una persona (por ejemplo, para usar el de la nómina).
create or replace function public.nuvoor_entrada_cambiar_numero(p_cuenta uuid, p_persona text, p_numero integer)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.nuvoor_qr_es_dueno(p_cuenta) then
    raise exception 'Sólo la cuenta del negocio puede cambiar números.' using errcode = '42501';
  end if;
  if p_numero is null or p_numero not between 1 and 9999 then
    return jsonb_build_object('ok', false, 'error', 'Usa un número del 1 al 9999.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  if not exists(select 1 from public.nuvoor66_activos(p_cuenta) x where x.persona = p_persona) then
    return jsonb_build_object('ok', false, 'error', 'Esa persona ya no está activa.');
  end if;
  if exists(select 1 from public.nuvoor_personal_numeros where cuenta_id = p_cuenta and numero = p_numero and persona <> p_persona) then
    return jsonb_build_object('ok', false, 'error', 'Ese número ya lo tiene otra persona.');
  end if;
  insert into public.nuvoor_personal_numeros(cuenta_id, persona, numero) values (p_cuenta, p_persona, p_numero)
    on conflict (cuenta_id, persona) do update set numero = excluded.numero;
  return jsonb_build_object('ok', true, 'numero', p_numero);
end $$;

-- Registro desde la pantalla de entrada: número + PIN + foto.
create or replace function public.nuvoor_entrada_checar(p_cuenta uuid, p_terminal text, p_numero integer, p_pin text, p_foto text, p_accion text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare ahora timestamptz := clock_timestamp(); v_persona text; v_nombre text; v_sit jsonb; v_ops jsonb; v_accion text;
  v_term text; v_esp integer; reg public.rest_personal_checadas%rowtype; v_ult timestamptz;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  if not public.nuvoor_qr_es_dueno(p_cuenta) then
    raise exception 'La pantalla de entrada se abre con la cuenta del negocio.' using errcode = '42501';
  end if;
  if not exists(select 1 from public.cuentas where id = p_cuenta and (producto = 'restaurant' or plan <> 'ninguno')
                and estado = 'activa' and (vence is null or vence >= now())) then
    raise exception 'El plan no está vigente.' using errcode = '42501';
  end if;
  if length(coalesce(p_terminal, '')) < 32 or length(p_terminal) > 200 then
    raise exception 'Este aparato no está autorizado como checador.' using errcode = '42501';
  end if;
  v_term := encode(sha256(convert_to(p_terminal, 'UTF8')), 'hex');
  if not exists(select 1 from public.rest_personal_terminales where cuenta_id = p_cuenta and token_hash = v_term and usuario = auth.uid() and activo) then
    raise exception 'Este aparato no está autorizado como checador.' using errcode = '42501';
  end if;
  if p_accion is not null and p_accion not in ('entrada', 'comida_salida', 'comida_regreso', 'salida') then
    raise exception 'Movimiento inválido.' using errcode = '22023';
  end if;
  if coalesce(p_foto, '') !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' or length(p_foto) > 500000 then
    return jsonb_build_object('ok', false, 'codigo', 'foto', 'error', 'No se pudo tomar la foto. Revisa que la cámara esté encendida.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));

  v_esp := greatest(public.nuvoor66_espera(p_cuenta, 'aparato:' || v_term), public.nuvoor66_espera(p_cuenta, 'numero:' || coalesce(p_numero, 0)));
  if v_esp > 0 then
    return jsonb_build_object('ok', false, 'codigo', 'espera', 'espera', v_esp, 'error', 'Demasiados intentos. Espera unos minutos o avisa a gerencia.');
  end if;

  select x.persona, x.nombre into v_persona, v_nombre
    from public.nuvoor_personal_numeros n join public.nuvoor66_activos(p_cuenta) x on x.persona = n.persona
   where n.cuenta_id = p_cuenta and n.numero = p_numero;
  if v_persona is null or not public.nuvoor66_pin_ok(p_cuenta, v_persona, p_pin) then
    perform public.nuvoor66_falla(p_cuenta, 'aparato:' || v_term, 15);
    if p_numero is not null then perform public.nuvoor66_falla(p_cuenta, 'numero:' || p_numero, 3); end if;
    return jsonb_build_object('ok', false, 'codigo', 'pin', 'error', 'Número o PIN incorrecto.');
  end if;
  delete from public.nuvoor_entrada_fallos where cuenta_id = p_cuenta and clave = 'numero:' || p_numero;

  v_sit := public.nuvoor_qr_situacion(p_cuenta, v_persona);
  v_ops := coalesce(v_sit->'opciones', '["entrada"]'::jsonb);
  if p_accion is null then
    if jsonb_array_length(v_ops) > 1 then
      return jsonb_build_object('ok', false, 'codigo', 'elegir', 'elegir', v_ops, 'nombre', v_nombre);
    end if;
    v_accion := v_ops->>0;
  elsif v_ops ? p_accion then
    v_accion := p_accion;
  else
    return jsonb_build_object('ok', false, 'codigo', 'accion', 'error', 'Ese movimiento ya no aplica. Vuelve a intentarlo.');
  end if;

  select max(instante) into v_ult from public.rest_personal_checadas
   where cuenta_id = p_cuenta and persona = v_persona and anulada_por is null;
  if v_ult > ahora - interval '15 seconds' then
    return jsonb_build_object('ok', false, 'codigo', 'reciente', 'error', 'Tu registro acaba de quedar. Espera un momento.');
  end if;

  insert into public.rest_personal_checadas(cuenta_id, persona, tipo, momento, origen, foto)
  values (p_cuenta, v_persona, case when v_accion in ('entrada', 'comida_regreso') then 'entrada' else 'salida' end,
          v_accion, 'terminal', p_foto)
  returning * into reg;
  return jsonb_build_object('ok', true, 'nombre', v_nombre, 'accion', v_accion, 'instante', reg.instante,
                            'racha', (public.nuvoor_qr_situacion(p_cuenta, v_persona))->'racha');
end $$;

-- Salir de la pantalla de entrada: PIN de alguien de gerencia.
-- Si el negocio todavía no tiene ningún PIN, sale sin pedirlo (igual que el resto de Personal).
create or replace function public.nuvoor_entrada_salir(p_cuenta uuid, p_pin text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_esp integer; hay boolean;
begin
  if auth.uid() is null or not public.nuvoor_qr_es_dueno(p_cuenta) then
    raise exception 'Sólo la cuenta del negocio puede cerrar la pantalla de entrada.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  select exists(select 1 from public.documentos d where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo'
                  and coalesce(d.cuerpo->>'pin_hash', '') <> '' and d.cuerpo->>'activo' is distinct from 'false'
                  and d.cuerpo->>'_eliminado' is distinct from 'true')
      or exists(select 1 from public.nuvoor_imprenta_pines p where p.cuenta_id = p_cuenta) into hay;
  if not hay then return jsonb_build_object('ok', true, 'sinPin', true); end if;
  v_esp := public.nuvoor66_espera(p_cuenta, 'salir');
  if v_esp > 0 then
    return jsonb_build_object('ok', false, 'espera', v_esp, 'error', 'Demasiados intentos. Espera unos minutos.');
  end if;
  if exists(select 1 from public.documentos d
             where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo'
               and d.cuerpo->>'activo' is distinct from 'false' and d.cuerpo->>'_eliminado' is distinct from 'true'
               and public.nuvoor_personal_rol_perfil(p_cuenta, d.cuerpo) = 'gerente'
               and public.nuvoor66_pin_ok(p_cuenta, d.cuerpo->>'id', p_pin)) then
    delete from public.nuvoor_entrada_fallos where cuenta_id = p_cuenta and clave = 'salir';
    return jsonb_build_object('ok', true);
  end if;
  perform public.nuvoor66_falla(p_cuenta, 'salir', 5);
  return jsonb_build_object('ok', false, 'error', 'PIN de gerencia incorrecto.');
end $$;

revoke all on function public.nuvoor66_activos(uuid) from public, anon, authenticated;
revoke all on function public.nuvoor66_pin_ok(uuid, text, text) from public, anon, authenticated;
revoke all on function public.nuvoor66_espera(uuid, text) from public, anon, authenticated;
revoke all on function public.nuvoor66_falla(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.nuvoor_entrada_numeros(uuid) from public, anon;
revoke all on function public.nuvoor_entrada_cambiar_numero(uuid, text, integer) from public, anon;
revoke all on function public.nuvoor_entrada_checar(uuid, text, integer, text, text, text) from public, anon;
revoke all on function public.nuvoor_entrada_salir(uuid, text) from public, anon;
grant execute on function public.nuvoor_entrada_disponible() to authenticated, service_role;
grant execute on function public.nuvoor_entrada_numeros(uuid) to authenticated;
grant execute on function public.nuvoor_entrada_cambiar_numero(uuid, text, integer) to authenticated;
grant execute on function public.nuvoor_entrada_checar(uuid, text, integer, text, text, text) to authenticated;
grant execute on function public.nuvoor_entrada_salir(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
