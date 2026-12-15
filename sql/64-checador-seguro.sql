-- ============================================================
--  64 · CHECADOR SEGURO: CELULAR DE CADA PERSONA, RED DEL LOCAL,
--       FOTO DE TESTIGO, BITÁCORA SELLADA Y ACUSE SEMANAL
--  15 dic 2026. Correr después de 61 (y de 39, 42 y 60). Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué pasaba con el reloj con QR del SQL 61:
--   - Una persona podía mandarle una foto del QR a otra y marcar desde casa
--     si sólo tenía que pasar la geocerca (el GPS del celular se puede falsear).
--   - La selfie, cuando no había GPS, contaba como buena sin que nadie la viera.
--   - Cualquiera con acceso a la base podía borrar o mover una checada sin dejar
--     rastro.
--
--  Qué cambia (todo lo revisa la base, no la pantalla):
--   1. CELULAR DE CADA PERSONA. El primer celular con el que alguien checa queda
--      ligado a esa persona. Si después checa desde otro celular, o desde un celular
--      que ya es de otra persona, la checada SÍ se guarda pero queda «por revisar»
--      y el celular nuevo espera a que el dueño lo apruebe.
--   2. RED DEL LOCAL. La pantalla del negocio y el celular tienen que salir a internet
--      por la misma red (el wifi del local). Si coincide la red O el GPS está dentro
--      del radio, la checada pasa. Si no coincide ninguna, la checada se guarda
--      «por revisar» (con selfie si está prendida) en lugar de rechazarse.
--      Si el GPS dice claramente que está lejos y la red no es la del local, se rechaza
--      como antes. De la red sólo se guarda una huella (hash), no la dirección.
--   3. FOTO DE TESTIGO. Cuando alguien escanea, la pantalla del negocio toma una foto
--      con su cámara frontal y la pega a esa checada. Se borra sola a los 90 días si
--      no hay una revisión o una disputa abierta.
--   4. BITÁCORA SELLADA. Cada checada nueva y cada anulación o revisión deja un renglón
--      encadenado con el anterior (SHA-256). Si alguien cambia o borra un renglón,
--      la verificación lo detecta. Las checadas ya no se pueden borrar ni cambiar
--      de hora, persona o tipo: sólo anular con motivo.
--   5. ACUSE SEMANAL. Cada persona puede confirmar su semana o decir «algo no cuadra»;
--      se guarda con el sello de la bitácora de ese momento.
--
--  La bitácora empieza a contar desde que corras este SQL; lo anterior no queda
--  sellado. El dueño puede apagar la foto de testigo, la red del local o el celular
--  único en Personal → Asistencias → «Seguridad del reloj».
--  Requiere los SQL 39, 42, 60 y 61.
-- ============================================================

begin;

-- ---------- Ajustes nuevos del reloj ----------
alter table public.nuvoor_qr_config add column if not exists testigo boolean not null default true;
alter table public.nuvoor_qr_config add column if not exists red_local boolean not null default true;
alter table public.nuvoor_qr_config add column if not exists celular_unico boolean not null default true;

-- La red de la pantalla que mostró cada código (sólo la huella) y la checada que salió de él.
alter table public.nuvoor_qr_tokens add column if not exists red_hash text;
alter table public.nuvoor_qr_tokens add column if not exists checada_id uuid;

-- Revisión, foto de testigo.
alter table public.rest_personal_checadas add column if not exists revision text;
alter table public.rest_personal_checadas add column if not exists revision_motivo text;
alter table public.rest_personal_checadas add column if not exists revision_nota text;
alter table public.rest_personal_checadas add column if not exists foto_testigo text not null default '';
alter table public.rest_personal_checadas add column if not exists testigo_en timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'rest_personal_checadas_revision_64') then
    alter table public.rest_personal_checadas add constraint rest_personal_checadas_revision_64
      check (revision is null or revision in ('pendiente', 'aprobada', 'anulada'));
  end if;
end $$;
create index if not exists rest_personal_checadas_revision_64 on public.rest_personal_checadas(cuenta_id) where revision = 'pendiente';
create index if not exists rest_personal_checadas_testigo_64 on public.rest_personal_checadas(testigo_en) where foto_testigo <> '';

-- Celulares de cada persona (sólo la huella del aparato).
create table if not exists public.nuvoor_personal_celulares(
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  persona text not null,
  aparato_hash text not null,
  estado text not null default 'pendiente' check (estado in ('activo', 'pendiente', 'revocado')),
  motivo text,
  creado timestamptz not null default now(),
  resuelto timestamptz,
  resuelto_por uuid
);
create index if not exists nuvoor_personal_celulares_cuenta on public.nuvoor_personal_celulares(cuenta_id, estado);
create index if not exists nuvoor_personal_celulares_aparato on public.nuvoor_personal_celulares(cuenta_id, aparato_hash);

-- Bitácora sellada: cada renglón lleva el sello del anterior.
create table if not exists public.nuvoor_personal_bitacora(
  n bigserial primary key,
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  checada_id uuid,
  evento text not null,
  datos jsonb not null,
  quien uuid,
  instante timestamptz not null default clock_timestamp(),
  previo text not null,
  sello text not null
);
create index if not exists nuvoor_personal_bitacora_cuenta on public.nuvoor_personal_bitacora(cuenta_id, n);

-- Acuse semanal de cada persona.
create table if not exists public.nuvoor_personal_acuses(
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  persona text not null,
  semana date not null,
  estado text not null check (estado in ('confirmada', 'reclamada')),
  nota text,
  resumen text not null,
  sello text not null,
  instante timestamptz not null default clock_timestamp(),
  atendido timestamptz,
  atendido_por uuid
);
create index if not exists nuvoor_personal_acuses_cuenta on public.nuvoor_personal_acuses(cuenta_id, persona, semana);

alter table public.nuvoor_personal_celulares enable row level security;
alter table public.nuvoor_personal_bitacora enable row level security;
alter table public.nuvoor_personal_acuses enable row level security;
revoke all on public.nuvoor_personal_celulares from public, anon, authenticated;
revoke all on public.nuvoor_personal_bitacora from public, anon, authenticated;
revoke all on public.nuvoor_personal_acuses from public, anon, authenticated;
grant all on public.nuvoor_personal_celulares to service_role;
grant select, insert on public.nuvoor_personal_bitacora to service_role;
grant usage on sequence public.nuvoor_personal_bitacora_n_seq to service_role;
grant all on public.nuvoor_personal_acuses to service_role;

-- ---------- Ayudas internas (nadie las llama desde la app) ----------
-- La red por la que llegó esta petición: IPv4 completa o el bloque /64 de IPv6.
create or replace function public.nuvoor_seguro_red()
returns text language plpgsql stable set search_path = public as $$
declare h json; v text; ip inet;
begin
  begin h := nullif(current_setting('request.headers', true), '')::json; exception when others then return null; end;
  if h is null then return null; end if;
  v := coalesce(nullif(trim(h->>'cf-connecting-ip'), ''), nullif(trim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), ''), nullif(trim(h->>'x-real-ip'), ''));
  if v is null then return null; end if;
  begin ip := v::inet; exception when others then return null; end;
  if family(ip) = 6 then return host(network(set_masklen(ip, 64))) || '/64'; end if;
  return host(ip);
end $$;

-- Huella de la red con el secreto del negocio: no se puede regresar a la dirección.
create or replace function public.nuvoor_seguro_red_hash(p_secreto bytea)
returns text language plpgsql stable set search_path = public as $$
declare r text := public.nuvoor_seguro_red();
begin
  if r is null or p_secreto is null then return null; end if;
  return encode(sha256(p_secreto || convert_to(r, 'UTF8')), 'hex');
end $$;

create or replace function public.nuvoor_bitacora_sello(p_previo text, p_cuenta uuid, p_evento text, p_datos jsonb, p_quien uuid, p_instante timestamptz)
returns text language sql immutable as $$
  select encode(sha256(convert_to(coalesce(p_previo, '') || '|' || p_cuenta::text || '|' || p_evento || '|' || p_datos::text || '|' || coalesce(p_quien::text, '')
    || '|' || to_char(p_instante at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'UTF8')), 'hex')
$$;

-- Cada alta, anulación o revisión de una checada queda en la bitácora.
create or replace function public.nuvoor_bitacora_anota()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_prev text; v_evento text; v_datos jsonb; v_inst timestamptz := clock_timestamp(); v_quien uuid;
begin
  if tg_op = 'UPDATE' then
    if new.anulada_por is not distinct from old.anulada_por and new.revision is not distinct from old.revision then return new; end if;
    v_evento := case when new.anulada_por is not null and old.anulada_por is null then 'anulada'
                     when new.anulada_por is null and old.anulada_por is not null then 'restaurada'
                     else 'revisada' end;
  else
    v_evento := 'alta';
  end if;
  begin v_quien := auth.uid(); exception when others then v_quien := null; end;
  v_datos := jsonb_build_object('checada', new.id, 'persona', new.persona, 'instante', new.instante, 'tipo', new.tipo, 'momento', new.momento,
    'origen', new.origen, 'anulada_por', new.anulada_por, 'corregida_por', new.corregida_por, 'revision', new.revision,
    'motivo', new.revision_motivo, 'nota', new.revision_nota);
  perform pg_advisory_xact_lock(hashtextextended('bitacora64:' || new.cuenta_id::text, 0));
  select b.sello into v_prev from public.nuvoor_personal_bitacora b where b.cuenta_id = new.cuenta_id order by b.n desc limit 1;
  v_prev := coalesce(v_prev, '');
  insert into public.nuvoor_personal_bitacora(cuenta_id, checada_id, evento, datos, quien, instante, previo, sello)
  values (new.cuenta_id, new.id, v_evento, v_datos, v_quien, v_inst, v_prev,
          public.nuvoor_bitacora_sello(v_prev, new.cuenta_id, v_evento, v_datos, v_quien, v_inst));
  return new;
end $$;

-- Las checadas no se borran ni se les cambia la hora, la persona, el tipo ni el origen.
-- Sólo se permite cuando se borra el negocio completo (la cuenta ya no existe).
create or replace function public.nuvoor_checadas_guarda()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.cuentas where id = old.cuenta_id) then
      raise exception 'Las checadas no se borran: se anulan con motivo.' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.cuenta_id is distinct from old.cuenta_id or new.persona is distinct from old.persona or new.instante is distinct from old.instante
     or new.tipo is distinct from old.tipo or new.origen is distinct from old.origen then
    raise exception 'La hora, la persona y el tipo de una checada no se cambian: se anula y se registra la corrección.' using errcode = '42501';
  end if;
  return new;
end $$;

-- La bitácora sólo crece.
create or replace function public.nuvoor_bitacora_guarda()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.cuentas where id = old.cuenta_id) then return old; end if;
  raise exception 'La bitácora sellada no se cambia ni se borra.' using errcode = '42501';
end $$;

drop trigger if exists nuvoor_checadas_guarda_64 on public.rest_personal_checadas;
create trigger nuvoor_checadas_guarda_64 before update or delete on public.rest_personal_checadas
  for each row execute function public.nuvoor_checadas_guarda();
drop trigger if exists nuvoor_checadas_bitacora_64 on public.rest_personal_checadas;
create trigger nuvoor_checadas_bitacora_64 after insert or update on public.rest_personal_checadas
  for each row execute function public.nuvoor_bitacora_anota();
drop trigger if exists nuvoor_bitacora_guarda_64 on public.nuvoor_personal_bitacora;
create trigger nuvoor_bitacora_guarda_64 before update or delete on public.nuvoor_personal_bitacora
  for each row execute function public.nuvoor_bitacora_guarda();

-- Nombre de una persona del equipo.
create or replace function public.nuvoor_seguro_nombre(p_cuenta uuid, p_persona text)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select d.cuerpo->>'nombre' from public.documentos d where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo'
                   and d.cuerpo->>'id' = p_persona limit 1), 'Sin nombre')
$$;

-- Lunes de la semana (hora de Ciudad de México).
create or replace function public.nuvoor_seguro_lunes(p_dia date)
returns date language sql immutable as $$ select p_dia - ((extract(isodow from p_dia)::int) - 1) $$;

-- Las checadas válidas de una persona en una semana, y su huella.
create or replace function public.nuvoor_seguro_semana_datos(p_cuenta uuid, p_persona text, p_lunes date)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'instante', c.instante, 'tipo', c.tipo, 'momento', c.momento, 'origen', c.origen,
           'revision', c.revision, 'anulada', c.anulada_por is not null) order by c.instante), '[]'::jsonb)
    from public.rest_personal_checadas c
   where c.cuenta_id = p_cuenta and c.persona = p_persona
     and (c.instante at time zone 'America/Mexico_City')::date between p_lunes and p_lunes + 6
$$;

-- Borra las fotos de testigo y las selfies del QR de más de 90 días, salvo las que tienen algo abierto.
create or replace function public.nuvoor_seguro_purga(p_cuenta uuid)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  update public.rest_personal_checadas c set foto_testigo = '', testigo_en = null
   where c.cuenta_id = p_cuenta and c.foto_testigo <> '' and c.testigo_en < now() - interval '90 days'
     and coalesce(c.revision, '') <> 'pendiente'
     and not exists (select 1 from public.rest_personal_disputas d where d.checada_id = c.id and d.estado = 'abierta');
  get diagnostics n = row_count;
  update public.rest_personal_checadas c set foto = ''
   where c.cuenta_id = p_cuenta and c.origen in ('qr-selfie', 'qr-revisar') and c.foto <> '' and c.instante < now() - interval '90 days'
     and coalesce(c.revision, '') <> 'pendiente'
     and not exists (select 1 from public.rest_personal_disputas d where d.checada_id = c.id and d.estado = 'abierta');
  return n;
end $$;

revoke all on function public.nuvoor_seguro_red() from public, anon, authenticated;
revoke all on function public.nuvoor_seguro_red_hash(bytea) from public, anon, authenticated;
revoke all on function public.nuvoor_bitacora_sello(text, uuid, text, jsonb, uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.nuvoor_bitacora_anota() from public, anon, authenticated;
revoke all on function public.nuvoor_checadas_guarda() from public, anon, authenticated;
revoke all on function public.nuvoor_bitacora_guarda() from public, anon, authenticated;
revoke all on function public.nuvoor_seguro_nombre(uuid, text) from public, anon, authenticated;
revoke all on function public.nuvoor_seguro_semana_datos(uuid, text, date) from public, anon, authenticated;
revoke all on function public.nuvoor_seguro_purga(uuid) from public, anon, authenticated;

-- ---------- La pantalla del negocio: el código ahora lleva la red del local ----------
create or replace function public.nuvoor_qr_emitir(p_cuenta uuid, p_sucursal text default 'principal')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype; v_nonce text := replace(gen_random_uuid()::text, '-', ''); v_ts bigint; v_suc text; v_msg text; v_emitido timestamptz := clock_timestamp();
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede mostrar el código.' using errcode = '42501'; end if;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta;
  if c.cuenta_id is null or not c.activo or c.lat is null then raise exception 'El check-in con QR no está activo.' using errcode = '42501'; end if;
  v_suc := case when coalesce(p_sucursal, '') ~ '^[a-zA-Z0-9_-]{1,60}$' then p_sucursal else 'principal' end;
  delete from public.nuvoor_qr_tokens where cuenta_id = p_cuenta and emitido < v_emitido - interval '1 day';
  perform public.nuvoor_seguro_purga(p_cuenta);
  insert into public.nuvoor_qr_tokens(nonce, cuenta_id, sucursal, emitido, red_hash) values (v_nonce, p_cuenta, v_suc, v_emitido, public.nuvoor_seguro_red_hash(c.secreto));
  v_ts := floor(extract(epoch from v_emitido))::bigint;
  v_msg := p_cuenta::text || '.' || v_suc || '.' || v_ts::text || '.' || v_nonce;
  return jsonb_build_object('ok', true, 'nonce', v_nonce, 'vigenciaSeg', 20, 'testigo', c.testigo,
    'token', 'NQ1.' || v_msg || '.' || left(public.nuvoor_qr_hmac(c.secreto, convert_to(v_msg, 'UTF8')), 32));
end $$;

-- ---------- El celular de la persona: escanear con las reglas nuevas ----------
create or replace function public.nuvoor_qr_canjear(p_cuenta uuid, p_aparato text, p_token text, p_accion text default 'entrada', p_geo jsonb default null, p_selfie text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype; ctx jsonb; v_persona text; v_nombre text; partes text[]; t public.nuvoor_qr_tokens%rowtype;
  v_firma text; ahora timestamptz := clock_timestamp(); v_lat double precision; v_lng double precision; v_prec double precision := 0; v_dist double precision;
  v_origen text; v_foto text := ''; v_tipo text; v_sit jsonb; v_ult timestamptz; reg public.rest_personal_checadas%rowtype;
  v_gps text := 'ninguno'; v_red boolean := false; v_motivos text[] := '{}'; v_ap text; v_cel text := 'activo'; v_selfie_ok boolean;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  if coalesce(p_accion, '') not in ('entrada', 'comida_salida', 'comida_regreso', 'salida') then raise exception 'Acción inválida.' using errcode = '22023'; end if;
  if coalesce(p_aparato, '') !~ '^[a-zA-Z0-9_-]{1,120}$' then raise exception 'Dispositivo inválido.' using errcode = '22023'; end if;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta;
  if c.cuenta_id is null or not c.activo or c.lat is null then
    return jsonb_build_object('ok', false, 'codigo', 'inactivo', 'error', 'El check-in con QR no está activo en este negocio.');
  end if;
  if public.nuvoor_qr_es_dueno(p_cuenta) then
    return jsonb_build_object('ok', false, 'codigo', 'dueno', 'error', 'La administración no marca asistencia con el QR.');
  end if;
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

  -- 3) ¿Está en el local? Misma red que la pantalla, o GPS dentro del radio.
  v_red := c.red_local and t.red_hash is not null and t.red_hash = public.nuvoor_seguro_red_hash(c.secreto);
  if p_geo is not null and coalesce(p_geo->>'lat', '') ~ '^-?[0-9]+(\.[0-9]+)?$' and coalesce(p_geo->>'lng', '') ~ '^-?[0-9]+(\.[0-9]+)?$' then
    v_lat := (p_geo->>'lat')::double precision; v_lng := (p_geo->>'lng')::double precision;
    if coalesce(p_geo->>'precision', '') ~ '^[0-9]+(\.[0-9]+)?$' then v_prec := (p_geo->>'precision')::double precision; end if;
    if v_lat not between -90 and 90 or v_lng not between -180 and 180 then v_gps := 'ninguno';
    elsif v_prec > 200 then v_gps := 'impreciso';
    else
      v_dist := public.nuvoor_qr_distancia(c.lat, c.lng, v_lat, v_lng);
      v_gps := case when v_dist - least(v_prec, 40) > c.radio_m then 'lejos' else 'dentro' end;
    end if;
  end if;
  v_selfie_ok := c.selfie and coalesce(p_selfie, '') ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$';

  if v_gps = 'lejos' and not v_red then
    return jsonb_build_object('ok', false, 'codigo', 'lejos', 'error', 'Estás a unos ' || (round(v_dist / 10) * 10)::bigint::text || ' m del negocio. Acércate al local (máximo ' || c.radio_m::text || ' m) y escanea otra vez.', 'distancia', round(v_dist));
  end if;
  if v_gps = 'dentro' then v_origen := 'qr-gps';
  elsif v_red then
    v_origen := 'qr-red';
    if v_gps = 'lejos' then v_motivos := v_motivos || 'gps_lejos'::text; end if;
  else
    -- Ni red del local ni GPS: se guarda por revisar. Si la selfie está prendida, se pide primero.
    if c.selfie and not v_selfie_ok then
      return jsonb_build_object('ok', false, 'codigo', 'sin_ubicacion', 'necesitaSelfie', true,
        'error', 'No pudimos confirmar que estás en el negocio. Toma una selfie rápida; tu checada quedará para que la revise tu encargado.');
    end if;
    v_motivos := v_motivos || case when v_gps = 'impreciso' then 'gps_impreciso' else 'sin_gps' end::text || 'otra_red'::text;
    v_origen := case when v_selfie_ok then 'qr-selfie' else 'qr-revisar' end;
    if v_selfie_ok then v_foto := left(p_selfie, 500000); end if;
  end if;

  -- 4) ¿Es su celular? El primero queda ligado; uno nuevo o ajeno espera aprobación.
  if c.celular_unico then
    v_ap := encode(sha256(convert_to(p_cuenta::text || ':' || p_aparato, 'UTF8')), 'hex');
    if exists (select 1 from public.nuvoor_personal_celulares where cuenta_id = p_cuenta and aparato_hash = v_ap and estado = 'activo' and persona <> v_persona) then
      v_cel := 'pendiente'; v_motivos := v_motivos || 'celular_ajeno'::text;
      insert into public.nuvoor_personal_celulares(cuenta_id, persona, aparato_hash, estado, motivo)
      select p_cuenta, v_persona, v_ap, 'pendiente', 'celular_ajeno'
       where not exists (select 1 from public.nuvoor_personal_celulares where cuenta_id = p_cuenta and aparato_hash = v_ap and persona = v_persona and estado = 'pendiente');
    elsif exists (select 1 from public.nuvoor_personal_celulares where cuenta_id = p_cuenta and aparato_hash = v_ap and persona = v_persona and estado = 'activo') then
      v_cel := 'activo';
    elsif not exists (select 1 from public.nuvoor_personal_celulares where cuenta_id = p_cuenta and persona = v_persona and estado = 'activo') then
      insert into public.nuvoor_personal_celulares(cuenta_id, persona, aparato_hash, estado, motivo, resuelto) values (p_cuenta, v_persona, v_ap, 'activo', 'primero', now());
      update public.nuvoor_personal_celulares set estado = 'revocado', resuelto = now() where cuenta_id = p_cuenta and persona = v_persona and aparato_hash = v_ap and estado = 'pendiente';
      v_cel := 'activo';
    else
      v_cel := 'pendiente'; v_motivos := v_motivos || 'celular_nuevo'::text;
      insert into public.nuvoor_personal_celulares(cuenta_id, persona, aparato_hash, estado, motivo)
      select p_cuenta, v_persona, v_ap, 'pendiente', 'celular_nuevo'
       where not exists (select 1 from public.nuvoor_personal_celulares where cuenta_id = p_cuenta and aparato_hash = v_ap and persona = v_persona and estado = 'pendiente');
    end if;
  end if;

  -- 5) Se gasta el código y se registra. Lo dudoso cuenta, pero queda por revisar.
  update public.nuvoor_qr_tokens set usado_por = auth.uid(), usado_en = ahora, persona = v_persona where nonce = t.nonce;
  v_tipo := case when p_accion in ('entrada', 'comida_regreso') then 'entrada' else 'salida' end;
  insert into public.rest_personal_checadas(cuenta_id, persona, tipo, momento, origen, foto, revision, revision_motivo)
  values (p_cuenta, v_persona, v_tipo, p_accion, v_origen, v_foto,
          case when cardinality(v_motivos) > 0 then 'pendiente' end,
          case when cardinality(v_motivos) > 0 then array_to_string(v_motivos, ',') end)
  returning * into reg;
  update public.nuvoor_qr_tokens set checada_id = reg.id where nonce = t.nonce;
  v_sit := public.nuvoor_qr_situacion(p_cuenta, v_persona);
  return jsonb_build_object('ok', true, 'nombre', v_nombre, 'accion', p_accion, 'origen', v_origen, 'racha', v_sit->'racha', 'requiere', v_sit->'requiere',
    'opciones', v_sit->'opciones', 'revision', reg.revision, 'motivos', to_jsonb(v_motivos), 'celular', v_cel,
    'registro', to_jsonb(reg) - 'foto' - 'foto_testigo');
end $$;

-- ---------- La pantalla del negocio: foto de testigo ----------
create or replace function public.nuvoor_qr_testigo(p_cuenta uuid, p_nonce text, p_foto text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype; t public.nuvoor_qr_tokens%rowtype;
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la pantalla del negocio puede hacer esto.' using errcode = '42501'; end if;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta;
  if c.cuenta_id is null or not c.testigo then return jsonb_build_object('ok', false, 'codigo', 'apagado'); end if;
  if coalesce(p_foto, '') !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' or length(p_foto) > 300000 then
    raise exception 'La foto no es válida.' using errcode = '22023';
  end if;
  select * into t from public.nuvoor_qr_tokens where cuenta_id = p_cuenta and nonce = p_nonce;
  if t.nonce is null or t.checada_id is null or t.usado_en is null or t.usado_en < clock_timestamp() - interval '2 minutes' then
    return jsonb_build_object('ok', false, 'codigo', 'tarde');
  end if;
  update public.rest_personal_checadas set foto_testigo = p_foto, testigo_en = now()
   where id = t.checada_id and cuenta_id = p_cuenta and foto_testigo = '';
  return jsonb_build_object('ok', found);
end $$;

-- ---------- El dueño: ajustes, revisar, celulares, bitácora ----------
create or replace function public.nuvoor_seguro_disponible() returns boolean language sql immutable as $$select true$$;

create or replace function public.nuvoor_seguro_config(p_cuenta uuid, p_datos jsonb default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.nuvoor_qr_config%rowtype;
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede ver esto.' using errcode = '42501'; end if;
  if p_datos is not null and p_datos <> '{}'::jsonb then
    insert into public.nuvoor_qr_config(cuenta_id) values (p_cuenta) on conflict do nothing;
    update public.nuvoor_qr_config set
      testigo = case when p_datos ? 'testigo' then (p_datos->>'testigo') = 'true' else testigo end,
      red_local = case when p_datos ? 'redLocal' then (p_datos->>'redLocal') = 'true' else red_local end,
      celular_unico = case when p_datos ? 'celularUnico' then (p_datos->>'celularUnico') = 'true' else celular_unico end,
      actualizado = now()
     where cuenta_id = p_cuenta;
  end if;
  select * into c from public.nuvoor_qr_config where cuenta_id = p_cuenta;
  return jsonb_build_object('ok', true, 'testigo', coalesce(c.testigo, true), 'redLocal', coalesce(c.red_local, true), 'celularUnico', coalesce(c.celular_unico, true),
    'pendientes', (select count(*) from public.rest_personal_checadas where cuenta_id = p_cuenta and revision = 'pendiente' and anulada_por is null)
                + (select count(*) from public.nuvoor_personal_celulares where cuenta_id = p_cuenta and estado = 'pendiente')
                + (select count(*) from public.nuvoor_personal_acuses where cuenta_id = p_cuenta and estado = 'reclamada' and atendido is null));
end $$;

create or replace function public.nuvoor_seguro_revisar(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede ver esto.' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true,
    'checadas', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'persona', c.persona, 'nombre', public.nuvoor_seguro_nombre(p_cuenta, c.persona),
        'instante', c.instante, 'tipo', c.tipo, 'momento', c.momento, 'origen', c.origen, 'motivos', string_to_array(coalesce(c.revision_motivo, ''), ','),
        'foto', c.foto <> '', 'testigo', c.foto_testigo <> '') order by c.instante desc)
      from public.rest_personal_checadas c where c.cuenta_id = p_cuenta and c.revision = 'pendiente' and c.anulada_por is null), '[]'::jsonb),
    'celulares', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'persona', k.persona, 'nombre', public.nuvoor_seguro_nombre(p_cuenta, k.persona),
        'motivo', k.motivo, 'creado', k.creado) order by k.creado desc)
      from public.nuvoor_personal_celulares k where k.cuenta_id = p_cuenta and k.estado = 'pendiente'), '[]'::jsonb),
    'reclamos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'persona', a.persona, 'nombre', public.nuvoor_seguro_nombre(p_cuenta, a.persona),
        'semana', a.semana, 'nota', a.nota, 'instante', a.instante) order by a.instante desc)
      from public.nuvoor_personal_acuses a where a.cuenta_id = p_cuenta and a.estado = 'reclamada' and a.atendido is null), '[]'::jsonb));
end $$;

create or replace function public.nuvoor_seguro_fotos(p_cuenta uuid, p_checada uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.rest_personal_checadas%rowtype;
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede ver esto.' using errcode = '42501'; end if;
  select * into c from public.rest_personal_checadas where id = p_checada and cuenta_id = p_cuenta;
  if c.id is null then raise exception 'No encontré esa checada.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true, 'selfie', case when c.origen like 'qr-%' then nullif(c.foto, '') end, 'testigo', nullif(c.foto_testigo, ''));
end $$;

create or replace function public.nuvoor_seguro_resolver(p_cuenta uuid, p_checada uuid, p_accion text, p_motivo text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c public.rest_personal_checadas%rowtype; v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede revisar checadas.' using errcode = '42501'; end if;
  if p_accion not in ('aprobar', 'anular') then raise exception 'Acción inválida.' using errcode = '22023'; end if;
  if v_motivo is not null and length(v_motivo) > 300 then raise exception 'El motivo es muy largo.' using errcode = '22023'; end if;
  select * into c from public.rest_personal_checadas where id = p_checada and cuenta_id = p_cuenta for update;
  if c.id is null then raise exception 'No encontré esa checada.' using errcode = '22023'; end if;
  if c.anulada_por is not null then raise exception 'Esa checada ya estaba anulada.' using errcode = '22023'; end if;
  if p_accion = 'anular' then
    if v_motivo is null or length(v_motivo) < 3 then raise exception 'Escribe por qué la anulas.' using errcode = '22023'; end if;
    update public.rest_personal_checadas set anulada_por = auth.uid(), revision = 'anulada', revision_nota = v_motivo where id = c.id;
  else
    update public.rest_personal_checadas set revision = 'aprobada', revision_nota = v_motivo where id = c.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nuvoor_seguro_celular(p_cuenta uuid, p_id uuid, p_accion text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare k public.nuvoor_personal_celulares%rowtype;
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede aprobar celulares.' using errcode = '42501'; end if;
  if p_accion not in ('aprobar', 'rechazar') then raise exception 'Acción inválida.' using errcode = '22023'; end if;
  select * into k from public.nuvoor_personal_celulares where id = p_id and cuenta_id = p_cuenta for update;
  if k.id is null or k.estado <> 'pendiente' then raise exception 'Ese celular ya no está pendiente.' using errcode = '22023'; end if;
  if p_accion = 'aprobar' then
    -- Un celular por persona, y un celular no es de dos personas.
    update public.nuvoor_personal_celulares set estado = 'revocado', resuelto = now(), resuelto_por = auth.uid()
     where cuenta_id = p_cuenta and estado = 'activo' and (persona = k.persona or aparato_hash = k.aparato_hash);
    update public.nuvoor_personal_celulares set estado = 'activo', resuelto = now(), resuelto_por = auth.uid() where id = k.id;
  else
    update public.nuvoor_personal_celulares set estado = 'revocado', resuelto = now(), resuelto_por = auth.uid() where id = k.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nuvoor_seguro_reclamo_atendido(p_cuenta uuid, p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede hacer esto.' using errcode = '42501'; end if;
  update public.nuvoor_personal_acuses set atendido = now(), atendido_por = auth.uid() where id = p_id and cuenta_id = p_cuenta and atendido is null;
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.nuvoor_seguro_bitacora(p_cuenta uuid, p_antes bigint default null, p_limite integer default 200)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede ver esto.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by (x->>'n')::bigint desc) from (
    select jsonb_build_object('n', b.n, 'evento', b.evento, 'instante', b.instante, 'persona', b.datos->>'persona',
             'nombre', public.nuvoor_seguro_nombre(p_cuenta, b.datos->>'persona'), 'tipo', b.datos->>'tipo', 'momento', b.datos->>'momento',
             'hora', b.datos->>'instante', 'origen', b.datos->>'origen', 'revision', b.datos->>'revision', 'nota', b.datos->>'nota', 'sello', b.sello) x
      from public.nuvoor_personal_bitacora b
     where b.cuenta_id = p_cuenta and (p_antes is null or b.n < p_antes)
     order by b.n desc limit least(greatest(coalesce(p_limite, 200), 1), 1000)) s), '[]'::jsonb);
end $$;

-- Recalcula toda la cadena: si algo se cambió o se borró, dice dónde.
create or replace function public.nuvoor_seguro_verificar(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare b record; v_prev text := ''; v_total integer := 0;
begin
  if not public.nuvoor_qr_es_dueno(p_cuenta) then raise exception 'Sólo la administración puede ver esto.' using errcode = '42501'; end if;
  for b in select * from public.nuvoor_personal_bitacora where cuenta_id = p_cuenta order by n loop
    if b.previo <> v_prev or b.sello <> public.nuvoor_bitacora_sello(b.previo, b.cuenta_id, b.evento, b.datos, b.quien, b.instante) then
      return jsonb_build_object('ok', false, 'total', v_total, 'rotaEn', b.n, 'instante', b.instante);
    end if;
    v_prev := b.sello; v_total := v_total + 1;
  end loop;
  return jsonb_build_object('ok', true, 'total', v_total, 'ultimoSello', nullif(v_prev, ''));
end $$;

-- ---------- La persona: mi semana y acuse ----------
create or replace function public.nuvoor_seguro_mi_semana(p_cuenta uuid, p_aparato text, p_semana date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare ctx jsonb; v_persona text; v_lunes date; a public.nuvoor_personal_acuses%rowtype;
begin
  ctx := public.nuvoor_personal_sesion(p_cuenta, p_aparato);
  v_persona := ctx->>'persona';
  if coalesce(v_persona, '') = '' then raise exception 'No encontré tu perfil.' using errcode = '42501'; end if;
  v_lunes := public.nuvoor_seguro_lunes(coalesce(p_semana, (clock_timestamp() at time zone 'America/Mexico_City')::date));
  select * into a from public.nuvoor_personal_acuses where cuenta_id = p_cuenta and persona = v_persona and semana = v_lunes order by instante desc limit 1;
  return jsonb_build_object('ok', true, 'semana', v_lunes, 'nombre', ctx->>'nombre',
    'checadas', public.nuvoor_seguro_semana_datos(p_cuenta, v_persona, v_lunes),
    'acuse', case when a.id is null then null else jsonb_build_object('estado', a.estado, 'nota', a.nota, 'instante', a.instante, 'atendido', a.atendido is not null) end);
end $$;

create or replace function public.nuvoor_seguro_acuse(p_cuenta uuid, p_aparato text, p_semana date, p_estado text, p_nota text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare ctx jsonb; v_persona text; v_lunes date; v_hoy date := (clock_timestamp() at time zone 'America/Mexico_City')::date; v_datos jsonb; v_sello text; v_nota text := nullif(trim(coalesce(p_nota, '')), '');
begin
  ctx := public.nuvoor_personal_sesion(p_cuenta, p_aparato);
  v_persona := ctx->>'persona';
  if coalesce(v_persona, '') = '' then raise exception 'No encontré tu perfil.' using errcode = '42501'; end if;
  if p_estado not in ('confirmada', 'reclamada') then raise exception 'Opción inválida.' using errcode = '22023'; end if;
  if p_semana is null then raise exception 'Falta la semana.' using errcode = '22023'; end if;
  v_lunes := public.nuvoor_seguro_lunes(p_semana);
  if v_lunes > v_hoy or v_lunes < public.nuvoor_seguro_lunes(v_hoy) - 56 then raise exception 'Sólo puedes revisar las últimas 8 semanas.' using errcode = '22023'; end if;
  if p_estado = 'reclamada' and (v_nota is null or length(v_nota) < 3) then raise exception 'Cuéntanos qué no cuadra.' using errcode = '22023'; end if;
  if v_nota is not null and length(v_nota) > 500 then raise exception 'La nota es muy larga.' using errcode = '22023'; end if;
  if exists (select 1 from public.nuvoor_personal_acuses where cuenta_id = p_cuenta and persona = v_persona and semana = v_lunes and instante > clock_timestamp() - interval '10 seconds') then
    raise exception 'Ya lo registramos. Espera un momento.' using errcode = '22023';
  end if;
  v_datos := public.nuvoor_seguro_semana_datos(p_cuenta, v_persona, v_lunes);
  select b.sello into v_sello from public.nuvoor_personal_bitacora b where b.cuenta_id = p_cuenta order by b.n desc limit 1;
  insert into public.nuvoor_personal_acuses(cuenta_id, persona, semana, estado, nota, resumen, sello)
  values (p_cuenta, v_persona, v_lunes, p_estado, v_nota, encode(sha256(convert_to(v_datos::text, 'UTF8')), 'hex'), coalesce(v_sello, ''));
  return jsonb_build_object('ok', true, 'estado', p_estado, 'semana', v_lunes);
end $$;

revoke all on function public.nuvoor_qr_testigo(uuid, text, text) from public, anon;
revoke all on function public.nuvoor_seguro_disponible() from public, anon;
revoke all on function public.nuvoor_seguro_config(uuid, jsonb) from public, anon;
revoke all on function public.nuvoor_seguro_revisar(uuid) from public, anon;
revoke all on function public.nuvoor_seguro_fotos(uuid, uuid) from public, anon;
revoke all on function public.nuvoor_seguro_resolver(uuid, uuid, text, text) from public, anon;
revoke all on function public.nuvoor_seguro_celular(uuid, uuid, text) from public, anon;
revoke all on function public.nuvoor_seguro_reclamo_atendido(uuid, uuid) from public, anon;
revoke all on function public.nuvoor_seguro_bitacora(uuid, bigint, integer) from public, anon;
revoke all on function public.nuvoor_seguro_verificar(uuid) from public, anon;
revoke all on function public.nuvoor_seguro_mi_semana(uuid, text, date) from public, anon;
revoke all on function public.nuvoor_seguro_acuse(uuid, text, date, text, text) from public, anon;
grant execute on function public.nuvoor_qr_testigo(uuid, text, text) to authenticated;
grant execute on function public.nuvoor_seguro_disponible() to authenticated, service_role;
grant execute on function public.nuvoor_seguro_config(uuid, jsonb) to authenticated;
grant execute on function public.nuvoor_seguro_revisar(uuid) to authenticated;
grant execute on function public.nuvoor_seguro_fotos(uuid, uuid) to authenticated;
grant execute on function public.nuvoor_seguro_resolver(uuid, uuid, text, text) to authenticated;
grant execute on function public.nuvoor_seguro_celular(uuid, uuid, text) to authenticated;
grant execute on function public.nuvoor_seguro_reclamo_atendido(uuid, uuid) to authenticated;
grant execute on function public.nuvoor_seguro_bitacora(uuid, bigint, integer) to authenticated;
grant execute on function public.nuvoor_seguro_verificar(uuid) to authenticated;
grant execute on function public.nuvoor_seguro_mi_semana(uuid, text, date) to authenticated;
grant execute on function public.nuvoor_seguro_acuse(uuid, text, date, text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
