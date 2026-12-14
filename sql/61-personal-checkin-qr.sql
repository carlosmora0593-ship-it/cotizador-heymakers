-- 61 · Personal: check-in con QR que cambia cada 20 segundos
-- La pantalla del negocio (tablet o monitor) muestra un QR nuevo cada 20 segundos. Cada código sirve UNA sola vez
-- y vence a los 25 segundos. La persona, desde su celular, lo escanea y la base valida:
--   1) que la firma (HMAC con el secreto del negocio) sea buena,
--   2) que sea de su negocio, que tenga 25 segundos o menos y que no se haya usado,
--   3) que esté a 60 metros o menos del local (geocerca GPS; el dueño puede cambiar el radio).
-- Si el navegador no deja usar el GPS, se acepta una selfie rápida, marcada «Selfie sin GPS» para que el dueño la revise.
-- Se registra en rest_personal_checadas (la tabla de asistencias que ya usa Personal); no se crea otra.
-- Salida a comida y regreso se guardan como salida / entrada (la prenómina descuenta la comida sola) y la columna
-- «momento» dice cuál fue.
-- Es opcional: nada cambia hasta que el dueño lo active en Personal → Asistencias → «Reloj con QR».
-- Requiere los SQL 39 y 42. Se puede correr más de una vez.

begin;

-- ---------- Tablas (sólo el servidor las toca) ----------
create table if not exists public.nuvoor_qr_config(
  cuenta_id uuid primary key references public.cuentas(id) on delete cascade,
  activo boolean not null default false,
  secreto bytea not null default decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'),
  lat double precision,
  lng double precision,
  radio_m integer not null default 60 check (radio_m between 20 and 500),
  selfie boolean not null default true,
  actualizado timestamptz not null default now()
);
create table if not exists public.nuvoor_qr_tokens(
  nonce text primary key,
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  sucursal text not null default 'principal',
  emitido timestamptz not null default clock_timestamp(),
  usado_por uuid,
  usado_en timestamptz,
  persona text
);
create index if not exists nuvoor_qr_tokens_cuenta on public.nuvoor_qr_tokens(cuenta_id, emitido);
alter table public.nuvoor_qr_config enable row level security;
alter table public.nuvoor_qr_tokens enable row level security;
revoke all on public.nuvoor_qr_config from public, anon, authenticated;
revoke all on public.nuvoor_qr_tokens from public, anon, authenticated;
grant all on public.nuvoor_qr_config to service_role;
grant all on public.nuvoor_qr_tokens to service_role;

-- «Trabaja desde casa»: la persona no tiene que escanear. Vive en su expediente.
alter table public.rest_personal_perfiles add column if not exists home_office boolean not null default false;
-- Qué fue cada checada: entrada, comida_salida, comida_regreso o salida.
alter table public.rest_personal_checadas add column if not exists momento text;

-- ---------- Ayudas internas (nadie las llama desde la app) ----------
create or replace function public.nuvoor_qr_hmac(k bytea, m bytea)
returns text language plpgsql immutable set search_path = public as $$
declare kk bytea := k; ip bytea := decode(repeat('36', 64), 'hex'); op bytea := decode(repeat('5c', 64), 'hex'); i integer;
begin
  if length(kk) > 64 then kk := sha256(kk); end if;
  kk := kk || decode(repeat('00', 64 - length(kk)), 'hex');
  for i in 0..63 loop
    ip := set_byte(ip, i, get_byte(kk, i) # get_byte(ip, i));
    op := set_byte(op, i, get_byte(kk, i) # get_byte(op, i));
  end loop;
  return encode(sha256(op || sha256(ip || m)), 'hex');
end $$;

create or replace function public.nuvoor_qr_distancia(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(least(1, power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
$$;

create or replace function public.nuvoor_qr_es_dueno(p_cuenta uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare prod text;
begin
  if auth.uid() is null then return false; end if;
  select producto into prod from public.cuentas where id = p_cuenta and producto in ('restaurant', 'tiendita', 'taller');
  if prod is null then return false; end if;
  return coalesce(public.rol_en(p_cuenta) = 'admin', false)
      or (prod = 'restaurant' and exists(select 1 from public.staff where id = auth.uid() and rol = 'dueno'));
end $$;

-- Cómo va una persona hoy: si le toca escanear, qué puede marcar y su racha de días seguidos con entrada.
create or replace function public.nuvoor_qr_situacion(p_cuenta uuid, p_persona text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ult public.rest_personal_checadas%rowtype; hoy date; ya_hoy boolean; abierta boolean; ho boolean; ops jsonb; racha integer := 0; d date;
begin
  hoy := (clock_timestamp() at time zone 'America/Mexico_City')::date;
  select * into ult from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = p_persona and anulada_por is null order by instante desc limit 1;
  ya_hoy := exists(select 1 from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = p_persona and anulada_por is null
                   and (instante at time zone 'America/Mexico_City')::date = hoy);
  abierta := ult.id is not null and ult.tipo = 'entrada' and ult.instante > clock_timestamp() - interval '18 hours';
  select coalesce(bool_or(home_office), false) into ho from public.rest_personal_perfiles where cuenta_id = p_cuenta and persona = p_persona;
  if ult.id is null then ops := '["entrada"]'::jsonb;
  elsif ult.tipo = 'salida' and coalesce(ult.momento, '') = 'comida_salida' then ops := '["comida_regreso"]'::jsonb;
  elsif ult.tipo = 'salida' then ops := '["entrada"]'::jsonb;
  elsif abierta then ops := '["comida_salida","salida"]'::jsonb;
  else ops := '["entrada"]'::jsonb;  -- una entrada vieja que nunca se cerró
  end if;
  d := hoy;
  if not exists(select 1 from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = p_persona and tipo = 'entrada' and anulada_por is null
                and (instante at time zone 'America/Mexico_City')::date = d) then d := hoy - 1; end if;
  loop
    exit when racha >= 60 or not exists(select 1 from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = p_persona and tipo = 'entrada' and anulada_por is null
                and (instante at time zone 'America/Mexico_City')::date = d);
    racha := racha + 1; d := d - 1;
  end loop;
  return jsonb_build_object('requiere', not ya_hoy and not abierta and not coalesce(ho, false), 'homeOffice', coalesce(ho, false),
    'opciones', ops, 'racha', racha, 'ultima', case when ult.id is null then null else jsonb_build_object('tipo', ult.tipo, 'momento', ult.momento, 'instante', ult.instante) end);
end $$;

revoke all on function public.nuvoor_qr_hmac(bytea, bytea) from public, anon, authenticated;
revoke all on function public.nuvoor_qr_distancia(double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke all on function public.nuvoor_qr_es_dueno(uuid) from public, anon, authenticated;
revoke all on function public.nuvoor_qr_situacion(uuid, text) from public, anon, authenticated;

-- ---------- Lo que usa la pantalla del dueño ----------
create or replace function public.nuvoor_qr_disponible() returns boolean language sql immutable as $$select true$$;

create or replace function public.nuvoor_qr_config_leer(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype;
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede ver esto.' using errcode = '42501'; end if;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta;
  return jsonb_build_object('ok', true, 'activo', coalesce(c.activo, false), 'ubicado', c.lat is not null, 'lat', c.lat, 'lng', c.lng,
    'radio', coalesce(c.radio_m, 60), 'selfie', coalesce(c.selfie, true),
    'remotos', coalesce((select jsonb_agg(persona) from public.rest_personal_perfiles where cuenta_id = p_cuenta and home_office), '[]'::jsonb));
end $$;

create or replace function public.nuvoor_qr_config_guardar(p_cuenta uuid, p_datos jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype; v_lat double precision; v_lng double precision; v_radio integer; v_act boolean; v_selfie boolean;
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede cambiar esto.' using errcode = '42501'; end if;
  insert into public.nuvoor_qr_config(cuenta_id) values (p_cuenta) on conflict do nothing;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta for update;
  v_lat := c.lat; v_lng := c.lng; v_radio := c.radio_m; v_act := c.activo; v_selfie := c.selfie;
  if p_datos ? 'lat' or p_datos ? 'lng' then
    if coalesce(p_datos->>'lat', '') !~ '^-?[0-9]+(\.[0-9]+)?$' or coalesce(p_datos->>'lng', '') !~ '^-?[0-9]+(\.[0-9]+)?$' then raise exception 'La ubicación no es válida.' using errcode = '22023'; end if;
    v_lat := (p_datos->>'lat')::double precision; v_lng := (p_datos->>'lng')::double precision;
    if v_lat not between -90 and 90 or v_lng not between -180 and 180 then raise exception 'La ubicación no es válida.' using errcode = '22023'; end if;
  end if;
  if p_datos ? 'radio' then
    if coalesce(p_datos->>'radio', '') !~ '^[0-9]{2,3}$' or (p_datos->>'radio')::integer not between 20 and 500 then raise exception 'El radio va de 20 a 500 metros.' using errcode = '22023'; end if;
    v_radio := (p_datos->>'radio')::integer;
  end if;
  if p_datos ? 'selfie' then v_selfie := (p_datos->>'selfie') = 'true'; end if;
  if p_datos ? 'activo' then v_act := (p_datos->>'activo') = 'true'; end if;
  if v_act and (v_lat is null or v_lng is null) then raise exception 'Primero fija la ubicación del local desde este aparato.' using errcode = '22023'; end if;
  update public.nuvoor_qr_config set activo = v_act, lat = v_lat, lng = v_lng, radio_m = v_radio, selfie = v_selfie, actualizado = now() where cuenta_id = p_cuenta;
  return public.nuvoor_qr_config_leer(p_cuenta);
end $$;

create or replace function public.nuvoor_qr_home_office(p_cuenta uuid, p_persona text, p_valor boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede cambiar esto.' using errcode = '42501'; end if;
  if coalesce(p_persona, '') = '' or length(p_persona) > 120 then raise exception 'Persona inválida.' using errcode = '22023'; end if;
  insert into public.rest_personal_perfiles(cuenta_id, persona, home_office) values (p_cuenta, p_persona, coalesce(p_valor, false))
  on conflict (cuenta_id, persona) do update set home_office = excluded.home_office;
  return jsonb_build_object('ok', true);
end $$;

-- Código nuevo para la pantalla del negocio. Sólo la sesión del dueño o gerente de la cuenta.
create or replace function public.nuvoor_qr_emitir(p_cuenta uuid, p_sucursal text default 'principal')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype; v_nonce text := replace(gen_random_uuid()::text, '-', ''); v_ts bigint; v_suc text; v_msg text; v_emitido timestamptz := clock_timestamp();
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede mostrar el código.' using errcode = '42501'; end if;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta;
  if c.cuenta_id is null or not c.activo or c.lat is null then raise exception 'El check-in con QR no está activo.' using errcode = '42501'; end if;
  v_suc := case when coalesce(p_sucursal, '') ~ '^[a-zA-Z0-9_-]{1,60}$' then p_sucursal else 'principal' end;
  delete from public.nuvoor_qr_tokens where cuenta_id = p_cuenta and emitido < v_emitido - interval '1 day';
  insert into public.nuvoor_qr_tokens(nonce, cuenta_id, sucursal, emitido) values (v_nonce, p_cuenta, v_suc, v_emitido);
  v_ts := floor(extract(epoch from v_emitido))::bigint;
  v_msg := p_cuenta::text || '.' || v_suc || '.' || v_ts::text || '.' || v_nonce;
  return jsonb_build_object('ok', true, 'nonce', v_nonce, 'vigenciaSeg', 20,
    'token', 'NQ1.' || v_msg || '.' || left(public.nuvoor_qr_hmac(c.secreto, convert_to(v_msg, 'UTF8')), 32));
end $$;

-- La pantalla pregunta si ya escanearon el código para cambiarlo de inmediato (cada código sirve una vez).
create or replace function public.nuvoor_qr_token_estado(p_cuenta uuid, p_nonce text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare t public.nuvoor_qr_tokens%rowtype; v_nombre text;
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede ver esto.' using errcode = '42501'; end if;
  select * into t from public.nuvoor_qr_tokens where cuenta_id = p_cuenta and nonce = p_nonce;
  if t.nonce is null or t.usado_en is null then return jsonb_build_object('usado', false); end if;
  select d.cuerpo->>'nombre' into v_nombre from public.documentos d where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo' and d.cuerpo->>'id' = t.persona limit 1;
  return jsonb_build_object('usado', true, 'nombre', coalesce(v_nombre, 'Alguien'));
end $$;

-- ---------- Lo que usa el celular de la persona ----------
-- ¿Le toca escanear? Si el QR no está activo, es home office o ya marcó hoy, no bloquea nada.
create or replace function public.nuvoor_qr_estado(p_cuenta uuid, p_aparato text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype; ctx jsonb; v_persona text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta;
  if c.cuenta_id is null or not c.activo or c.lat is null then return jsonb_build_object('ok', true, 'activo', false, 'requiere', false); end if;
  if public.nuvoor_qr_es_dueno(p_cuenta) then return jsonb_build_object('ok', true, 'activo', true, 'dueno', true, 'requiere', false); end if;
  begin
    ctx := public.nuvoor_personal_sesion(p_cuenta, p_aparato);
  exception when others then
    return jsonb_build_object('ok', true, 'activo', true, 'requiere', false, 'sinSesion', true);
  end;
  v_persona := ctx->>'persona';
  if v_persona is null then return jsonb_build_object('ok', true, 'activo', true, 'requiere', false, 'sinSesion', true); end if;
  return jsonb_build_object('ok', true, 'activo', true, 'persona', v_persona, 'nombre', ctx->>'nombre', 'selfie', c.selfie, 'radio', c.radio_m)
         || public.nuvoor_qr_situacion(p_cuenta, v_persona);
end $$;

-- Escanear: valida y registra. Los fallos esperados regresan {ok:false, codigo, error} (no se guarda nada).
create or replace function public.nuvoor_qr_canjear(p_cuenta uuid, p_aparato text, p_token text, p_accion text default 'entrada', p_geo jsonb default null, p_selfie text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype; ctx jsonb; v_persona text; v_nombre text; partes text[]; t public.nuvoor_qr_tokens%rowtype;
  v_firma text; ahora timestamptz := clock_timestamp(); v_lat double precision; v_lng double precision; v_prec double precision := 0; v_dist double precision;
  v_origen text; v_foto text := ''; v_tipo text; v_sit jsonb; v_ult timestamptz; reg public.rest_personal_checadas%rowtype;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  if coalesce(p_accion, '') not in ('entrada', 'comida_salida', 'comida_regreso', 'salida') then raise exception 'Movimiento inválido.' using errcode = '22023'; end if;
  if length(coalesce(p_token, '')) > 400 or length(coalesce(p_selfie, '')) > 600000 then raise exception 'La solicitud es demasiado grande.' using errcode = '22023'; end if;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta;
  if c.cuenta_id is null or not c.activo or c.lat is null then return jsonb_build_object('ok', false, 'codigo', 'inactivo', 'error', 'El check-in con QR no está activo en este negocio.'); end if;
  if public.nuvoor_qr_es_dueno(p_cuenta) then return jsonb_build_object('ok', false, 'codigo', 'dueno', 'error', 'Tu perfil de administración no escanea: el código es para el personal.'); end if;
  ctx := public.nuvoor_personal_sesion(p_cuenta, p_aparato);
  v_persona := ctx->>'persona'; v_nombre := ctx->>'nombre';
  if v_persona is null then raise exception 'Confirma tu PIN para continuar.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));

  -- 1) El código: forma, firma, negocio, vigencia y un solo uso.
  partes := string_to_array(coalesce(p_token, ''), '.');
  if array_length(partes, 1) is distinct from 6 or partes[1] <> 'NQ1' or partes[4] !~ '^[0-9]{9,12}$' or partes[5] !~ '^[a-f0-9]{32}$' then
    return jsonb_build_object('ok', false, 'codigo', 'invalido', 'error', 'Ese no es el código de check-in del negocio. Escanea el que aparece en la pantalla del local.');
  end if;
  if partes[2] <> p_cuenta::text then
    return jsonb_build_object('ok', false, 'codigo', 'otro_negocio', 'error', 'Ese código es de otro negocio. Escanea el de tu negocio.');
  end if;
  v_firma := left(public.nuvoor_qr_hmac(c.secreto, convert_to(partes[2] || '.' || partes[3] || '.' || partes[4] || '.' || partes[5], 'UTF8')), 32);
  select * into t from public.nuvoor_qr_tokens where cuenta_id = p_cuenta and nonce = partes[5] for update;
  if v_firma is distinct from partes[6] or t.nonce is null or floor(extract(epoch from t.emitido))::bigint <> partes[4]::bigint then
    return jsonb_build_object('ok', false, 'codigo', 'invalido', 'error', 'Ese no es el código de check-in del negocio. Escanea el que aparece en la pantalla del local.');
  end if;
  if ahora - t.emitido > interval '25 seconds' then
    return jsonb_build_object('ok', false, 'codigo', 'expirado', 'error', 'Código QR expirado. Escanea el código en vivo desde la pantalla del negocio.');
  end if;
  if t.usado_en is not null then
    return jsonb_build_object('ok', false, 'codigo', 'usado', 'error', 'Alguien acaba de usar ese código. Espera un momento a que la pantalla muestre uno nuevo y escanéalo.');
  end if;

  -- 2) Lo que va a marcar tiene que tener sentido.
  v_sit := public.nuvoor_qr_situacion(p_cuenta, v_persona);
  if not (v_sit->'opciones') ? p_accion then
    return jsonb_build_object('ok', false, 'codigo', 'accion', 'error', 'Ahora no puedes marcar eso.', 'opciones', v_sit->'opciones');
  end if;
  select max(instante) into v_ult from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = v_persona and anulada_por is null;
  if v_ult > ahora - interval '15 seconds' then
    return jsonb_build_object('ok', false, 'codigo', 'reciente', 'error', 'La checada acaba de registrarse. Espera un momento.');
  end if;

  -- 3) Candado físico: geocerca GPS, o selfie si el celular no deja usar el GPS.
  if p_geo is not null and coalesce(p_geo->>'lat', '') ~ '^-?[0-9]+(\.[0-9]+)?$' and coalesce(p_geo->>'lng', '') ~ '^-?[0-9]+(\.[0-9]+)?$' then
    v_lat := (p_geo->>'lat')::double precision; v_lng := (p_geo->>'lng')::double precision;
    if v_lat not between -90 and 90 or v_lng not between -180 and 180 then
      return jsonb_build_object('ok', false, 'codigo', 'sin_ubicacion', 'error', 'No pudimos leer tu ubicación.', 'necesitaSelfie', c.selfie);
    end if;
    if coalesce(p_geo->>'precision', '') ~ '^[0-9]+(\.[0-9]+)?$' then v_prec := (p_geo->>'precision')::double precision; end if;
    if v_prec > 200 then
      return jsonb_build_object('ok', false, 'codigo', 'impreciso', 'error', 'Tu GPS no es lo bastante preciso (±' || round(v_prec)::text || ' m). Sal a un lugar abierto o intenta de nuevo.', 'necesitaSelfie', false);
    end if;
    v_dist := public.nuvoor_qr_distancia(c.lat, c.lng, v_lat, v_lng);
    if v_dist - least(v_prec, 40) > c.radio_m then
      return jsonb_build_object('ok', false, 'codigo', 'lejos', 'error', 'Estás a unos ' || (round(v_dist / 10) * 10)::bigint::text || ' m del negocio. Acércate al local (máximo ' || c.radio_m::text || ' m) y escanea otra vez.', 'distancia', round(v_dist));
    end if;
    v_origen := 'qr-gps';
  elsif c.selfie and coalesce(p_selfie, '') ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' then
    v_origen := 'qr-selfie'; v_foto := left(p_selfie, 500000);
  else
    return jsonb_build_object('ok', false, 'codigo', 'sin_ubicacion', 'error', 'Necesitamos confirmar que estás en el negocio. Permite el GPS o toma una selfie rápida.', 'necesitaSelfie', c.selfie);
  end if;

  -- 4) Todo bien: se gasta el código y se registra.
  update public.nuvoor_qr_tokens set usado_por = auth.uid(), usado_en = ahora, persona = v_persona where nonce = t.nonce;
  v_tipo := case when p_accion in ('entrada', 'comida_regreso') then 'entrada' else 'salida' end;
  insert into public.rest_personal_checadas(cuenta_id, persona, tipo, momento, origen, foto)
  values (p_cuenta, v_persona, v_tipo, p_accion, v_origen, v_foto) returning * into reg;
  v_sit := public.nuvoor_qr_situacion(p_cuenta, v_persona);
  return jsonb_build_object('ok', true, 'nombre', v_nombre, 'accion', p_accion, 'origen', v_origen, 'racha', v_sit->'racha', 'requiere', v_sit->'requiere',
    'opciones', v_sit->'opciones', 'registro', to_jsonb(reg) - 'foto');
end $$;

revoke all on function public.nuvoor_qr_disponible() from public;
revoke all on function public.nuvoor_qr_config_leer(uuid) from public;
revoke all on function public.nuvoor_qr_config_guardar(uuid, jsonb) from public;
revoke all on function public.nuvoor_qr_home_office(uuid, text, boolean) from public;
revoke all on function public.nuvoor_qr_emitir(uuid, text) from public;
revoke all on function public.nuvoor_qr_token_estado(uuid, text) from public;
revoke all on function public.nuvoor_qr_estado(uuid, text) from public;
revoke all on function public.nuvoor_qr_canjear(uuid, text, text, text, jsonb, text) from public;
grant execute on function public.nuvoor_qr_disponible() to authenticated, service_role;
grant execute on function public.nuvoor_qr_config_leer(uuid) to authenticated;
grant execute on function public.nuvoor_qr_config_guardar(uuid, jsonb) to authenticated;
grant execute on function public.nuvoor_qr_home_office(uuid, text, boolean) to authenticated;
grant execute on function public.nuvoor_qr_emitir(uuid, text) to authenticated;
grant execute on function public.nuvoor_qr_token_estado(uuid, text) to authenticated;
grant execute on function public.nuvoor_qr_estado(uuid, text) to authenticated;
grant execute on function public.nuvoor_qr_canjear(uuid, text, text, text, jsonb, text) to authenticated;

notify pgrst, 'reload schema';
commit;
