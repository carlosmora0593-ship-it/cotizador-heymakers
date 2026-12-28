-- ============================================================
--  100 · PIN ÚNICO DE CADA PERSONA (PARA TODOS LOS PRODUCTOS)
--  26 dic 2026. Correr después de 66 (y de 38, 39, 42, 46, 58, 61 y 64). Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (26 dic 2026): «cada empleado debe tener un pin único e irrepetible,
--  por tanto sólo poniendo el pin pueden entrar y salir… poniendo una sola vez el pin».
--
--  Qué agrega:
--   1. Con el puro PIN se sabe quién es. No hay que buscar el nombre ni escribir un número.
--      Se pone UNA vez: con eso checa y, si quiere, abre Nuvoor.
--   2. Dos personas del mismo negocio ya no pueden tener el mismo PIN. La base no lo deja.
--      Si HOY dos ya comparten uno, a nadie se le cambia ni se le cierra la puerta: la pantalla
--      les pregunta cuál de los dos es, y gerencia ve el aviso para poner uno nuevo.
--   3. El PIN se guarda de otra forma: revuelto con una llave que vive en el cajón cifrado de
--      Supabase (Vault), no junto a los datos. Quien copie la tabla no puede sacar los PIN.
--   4. Espera que crece: 5 fallos seguidos, 30 segundos; otros 5, 2 minutos; después, 10 minutos.
--   5. El PIN lleva 4 números, o 6 en equipos de más de 10 personas. El negocio puede escoger otro largo (de 4 a 8).
--   6. Checar sin cámara: pasa y queda por revisar. El negocio puede exigir la foto.
--   7. Checadas sin internet: se guardan en el aparato y al volver la conexión llegan
--      «por revisar» con la hora en que pasaron.
--
--  NADIE SE QUEDA FUERA: los PIN de hoy siguen sirviendo. Cada uno pasa al formato nuevo la
--  primera vez que su dueño lo escribe bien. Este SQL no quita ni cambia ninguno, y las
--  pantallas que ya están publicadas siguen funcionando igual.
--  El formato viejo se deja de mandar a los aparatos en un segundo paso (SQL 110), cuando
--  todas las pantallas nuevas ya estén publicadas.
--
--  No necesita que pongas ninguna clave a mano: la llave se crea sola y nadie la ve.
-- ============================================================
begin;

do $$ begin
  if to_regprocedure('public.nuvoor66_activos(uuid)') is null or to_regprocedure('public.nuvoor_qr_situacion(uuid,text)') is null
     or to_regclass('public.nuvoor_personal_bitacora') is null or to_regclass('public.nuvoor_imprenta_pines') is null then
    raise exception 'Primero corre los SQL de Personal: 38, 39, 42, 46, 58, 61, 64 y 66.';
  end if;
end $$;

-- ---------- Tablas (sólo el servidor las toca) ----------
create table if not exists public.nuvoor_pines (
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  persona text not null,
  clave text,                    -- formato nuevo (con la llave del cajón cifrado)
  legado text,                   -- formato de antes, mientras la persona no lo haya escrito
  letras boolean not null default false,   -- PIN viejo de Imprenta que no es de puros números
  largo smallint,                -- cuántos números tiene; se sabe hasta que lo escribe
  origen text not null default 'equipo',
  actualizado timestamptz not null default now(),
  primary key (cuenta_id, persona)
);
create unique index if not exists nuvoor_pines_unico on public.nuvoor_pines(cuenta_id, clave) where clave is not null;
create index if not exists nuvoor_pines_legado on public.nuvoor_pines(cuenta_id, legado) where legado is not null;

create table if not exists public.nuvoor_pin_config (
  cuenta_id uuid primary key references public.cuentas(id) on delete cascade,
  largo smallint check (largo between 4 and 8),   -- vacío: 4 números, o 6 si el equipo pasa de 10
  sin_camara text check (sin_camara in ('revisar', 'exigir')),   -- vacío: revisar
  no_checan text[] not null default '{}',   -- quien no lleva asistencia (el dueño, por ejemplo): con su PIN entra directo
  actualizado timestamptz not null default now()
);
alter table public.nuvoor_pin_config add column if not exists no_checan text[] not null default '{}';
alter table public.nuvoor_pin_config alter column largo drop not null, alter column largo drop default;

create table if not exists public.nuvoor_pin_intentos (
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  lugar text not null,           -- el aparato o la sesión
  seguidos integer not null default 0,
  nivel integer not null default 0,
  hora integer not null default 0,
  desde timestamptz not null default now(),
  hasta timestamptz,
  ultimo timestamptz not null default now(),
  primary key (cuenta_id, lugar)
);

-- El «pase»: después del PIN, la persona checa o entra con un botón, sin volver a escribirlo.
create table if not exists public.nuvoor_pin_pases (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  persona text not null,
  usuario uuid not null,
  aparato text not null,
  checada uuid,
  vence timestamptz not null
);
create index if not exists nuvoor_pin_pases_vence on public.nuvoor_pin_pases(cuenta_id, vence);

-- Qué llave se está usando (sólo una huella) para darse cuenta si se perdió o se cambió.
create table if not exists public.nuvoor_pin_llavero (
  uno boolean primary key default true check (uno),
  huella text not null,
  respaldo bytea                 -- sólo si este servidor no tiene el cajón cifrado
);

do $$ declare t text; begin
  foreach t in array array['nuvoor_pines', 'nuvoor_pin_config', 'nuvoor_pin_intentos', 'nuvoor_pin_pases', 'nuvoor_pin_llavero'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- La llave ----------
create or replace function public.nuvoor_pin_llave()
returns bytea language plpgsql stable security definer set search_path = public as $$
declare k text; b bytea; h text;
begin
  select huella, respaldo into h, b from public.nuvoor_pin_llavero where uno;
  if b is null and to_regclass('vault.decrypted_secrets') is not null then
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 order by created_at limit 1' into k using 'nuvoor_pin_llave';
    if k is not null then b := decode(k, 'hex'); end if;
  end if;
  -- Si la llave no es la de siempre, mejor decir que no hay: se sigue con el formato de antes.
  if b is null or h is null or encode(sha256(b), 'hex') <> h then return null; end if;
  return b;
end $$;
revoke all on function public.nuvoor_pin_llave() from public, anon, authenticated;

do $$ declare k text; b bytea; begin
  if exists (select 1 from public.nuvoor_pin_llavero) then
    if public.nuvoor_pin_llave() is null then
      raise notice 'La llave de los PIN no está disponible. Los PIN en formato de antes siguen sirviendo.';
    end if;
    return;
  end if;
  k := replace(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  b := decode(k, 'hex');
  if to_regprocedure('vault.create_secret(text,text,text)') is not null or to_regprocedure('vault.create_secret(text,text,text,uuid)') is not null then
    execute 'select vault.create_secret($1, $2, $3)' using k, 'nuvoor_pin_llave', 'Revuelve los PIN del personal. No borrar: sin ella hay que volver a poner los PIN.';
    insert into public.nuvoor_pin_llavero(huella) values (encode(sha256(b), 'hex'));
  else
    insert into public.nuvoor_pin_llavero(huella, respaldo) values (encode(sha256(b), 'hex'), b);
  end if;
end $$;

create or replace function public.nuvoor_pin_clave(p_cuenta uuid, p_pin text)
returns text language plpgsql stable security definer set search_path = public as $$
declare k bytea := public.nuvoor_pin_llave();
begin
  if k is null or coalesce(p_pin, '') = '' then return null; end if;
  return public.nuvoor_qr_hmac(k, convert_to(p_cuenta::text || ':' || p_pin, 'UTF8'));
end $$;
revoke all on function public.nuvoor_pin_clave(uuid, text) from public, anon, authenticated;

-- El formato de antes: el mismo que usan Restaurant, Store e Imprenta hoy.
create or replace function public.nuvoor_pin_legado(p_cuenta uuid, p_pin text)
returns text language plpgsql stable security definer set search_path = public as $$
declare sal text;
begin
  select cuerpo->>'pinSalt' into sal from public.documentos where cuenta_id = p_cuenta and coleccion = 'rest_config' and doc_id = 'config_general';
  if coalesce(sal, '') = '' or coalesce(p_pin, '') = '' then return null; end if;
  return encode(sha256(convert_to(sal || p_pin, 'UTF8')), 'hex');
end $$;
revoke all on function public.nuvoor_pin_legado(uuid, text) from public, anon, authenticated;

-- ---------- Copia fiel de los PIN que ya existen ----------
-- Cada vez que una pantalla de hoy pone, cambia o quita un PIN, esta tabla se entera.
create or replace function public.nuvoor_pin_espejo(p_cuenta uuid, p_persona text, p_hash text, p_letras boolean, p_origen text)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if coalesce(p_persona, '') = '' then return; end if;
  if coalesce(p_hash, '') = '' then
    delete from public.nuvoor_pines where cuenta_id = p_cuenta and persona = p_persona;
    return;
  end if;
  insert into public.nuvoor_pines(cuenta_id, persona, legado, letras, origen) values (p_cuenta, p_persona, p_hash, coalesce(p_letras, false), p_origen)
  on conflict (cuenta_id, persona) do update
     set legado = excluded.legado, letras = excluded.letras, origen = excluded.origen, clave = null, largo = null, actualizado = clock_timestamp()
   where nuvoor_pines.legado is distinct from excluded.legado;
end $$;
revoke all on function public.nuvoor_pin_espejo(uuid, text, text, boolean, text) from public, anon, authenticated;

create or replace function public.nuvoor_pin_espejo_equipo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.cuentas where id = old.cuenta_id) and coalesce(old.cuerpo->>'fuente42', '') <> 'equipo' and coalesce(old.cuerpo->>'eventoId', '') = '' then
      perform public.nuvoor_pin_espejo(old.cuenta_id, old.cuerpo->>'id', '', false, 'equipo');
    end if;
    return old;
  end if;
  -- El equipo de Imprenta guarda su PIN en otra tabla (abajo). Los perfiles prestados a un evento no cuentan.
  if coalesce(new.cuerpo->>'fuente42', '') = 'equipo' or coalesce(new.cuerpo->>'eventoId', '') <> '' then return new; end if;
  if tg_op = 'INSERT' or new.cuerpo->>'pin_hash' is distinct from old.cuerpo->>'pin_hash' then
    perform public.nuvoor_pin_espejo(new.cuenta_id, new.cuerpo->>'id', new.cuerpo->>'pin_hash', false, 'equipo');
  end if;
  return new;
end $$;
revoke all on function public.nuvoor_pin_espejo_equipo() from public, anon, authenticated;
drop trigger if exists nuvoor_pin_espejo_equipo_100 on public.documentos;
drop trigger if exists nuvoor_pin_espejo_equipo_100b on public.documentos;
create trigger nuvoor_pin_espejo_equipo_100 after insert or update on public.documentos
  for each row when (new.coleccion = 'rest_equipo') execute function public.nuvoor_pin_espejo_equipo();
create trigger nuvoor_pin_espejo_equipo_100b after delete on public.documentos
  for each row when (old.coleccion = 'rest_equipo') execute function public.nuvoor_pin_espejo_equipo();

create or replace function public.nuvoor_pin_espejo_imprenta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.cuentas where id = old.cuenta_id) then perform public.nuvoor_pin_espejo(old.cuenta_id, old.persona, '', false, 'imprenta'); end if;
    return old;
  end if;
  perform public.nuvoor_pin_espejo(new.cuenta_id, new.persona, new.hash, new.formato_legado, 'imprenta');
  return new;
end $$;
revoke all on function public.nuvoor_pin_espejo_imprenta() from public, anon, authenticated;
drop trigger if exists nuvoor_pin_espejo_imprenta_100 on public.nuvoor_imprenta_pines;
create trigger nuvoor_pin_espejo_imprenta_100 after insert or update or delete on public.nuvoor_imprenta_pines
  for each row execute function public.nuvoor_pin_espejo_imprenta();

-- Los que ya están puestos hoy.
do $$ begin
  perform public.nuvoor_pin_espejo(p.cuenta_id, p.persona, p.hash, p.formato_legado, 'imprenta') from public.nuvoor_imprenta_pines p;
  perform public.nuvoor_pin_espejo(d.cuenta_id, d.cuerpo->>'id', d.cuerpo->>'pin_hash', false, 'equipo')
     from public.documentos d
    where d.coleccion = 'rest_equipo' and coalesce(d.cuerpo->>'fuente42', '') <> 'equipo' and coalesce(d.cuerpo->>'eventoId', '') = ''
      and coalesce(d.cuerpo->>'pin_hash', '') <> '';
end $$;

-- ---------- Enchufes para otros productos ----------
-- Restaurant, Store e Imprenta ya funcionan con el equipo de Personal. Un producto con su propia tabla de
-- personas (Health & Fitness) reemplaza estas tres en su SQL y todo lo demás le sirve igual.
do $$ begin
  if to_regprocedure('public.nuvoor_pin_activos_extra(uuid)') is null then
    execute $f$create function public.nuvoor_pin_activos_extra(p_cuenta uuid) returns table(persona text, nombre text, rol text)
      language sql stable security definer set search_path = public as 'select null::text, null::text, null::text where false'$f$;
  end if;
  -- 'negocio': aparato del trabajo con la sesión del dueño. 'propio': la persona entró con su propio correo. Vacío: no tiene acceso.
  if to_regprocedure('public.nuvoor_pin_modo_extra(uuid)') is null then
    execute $f$create function public.nuvoor_pin_modo_extra(p_cuenta uuid) returns text
      language sql stable security definer set search_path = public as 'select null::text'$f$;
  end if;
  if to_regprocedure('public.nuvoor_pin_gerencia_extra(uuid,text)') is null then
    execute $f$create function public.nuvoor_pin_gerencia_extra(p_cuenta uuid, p_aparato text) returns boolean
      language sql stable security definer set search_path = public as 'select false'$f$;
  end if;
end $$;
-- Horario del día cuando el producto lo guarda en su propia tabla: {"entrada":"09:00","salida":"17:00"} o {"libre":true}. Sólo se pregunta si Personal no lo tiene.
do $$ begin
  if to_regprocedure('public.nuvoor_pin_horario_extra(uuid,text)') is null then
    execute $f$create function public.nuvoor_pin_horario_extra(p_cuenta uuid, p_persona text) returns jsonb
      language sql stable security definer set search_path = public as 'select null::jsonb'$f$;
  end if;
end $$;
revoke all on function public.nuvoor_pin_horario_extra(uuid, text) from public, anon, authenticated;
revoke all on function public.nuvoor_pin_activos_extra(uuid) from public, anon, authenticated;
revoke all on function public.nuvoor_pin_modo_extra(uuid) from public, anon, authenticated;
revoke all on function public.nuvoor_pin_gerencia_extra(uuid, text) from public, anon, authenticated;

create or replace function public.nuvoor_pin_activos(p_cuenta uuid)
returns table(persona text, nombre text, rol text, rol_pos text) language sql stable security definer set search_path = public as $$
  select d.cuerpo->>'id', coalesce(nullif(btrim(d.cuerpo->>'nombre'), ''), 'Personal'), public.nuvoor_personal_rol_perfil(p_cuenta, d.cuerpo), d.cuerpo->>'rolPos'
    from public.documentos d
   where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo' and coalesce(d.cuerpo->>'id', '') <> ''
     and d.cuerpo->>'activo' is distinct from 'false' and d.cuerpo->>'_eliminado' is distinct from 'true' and coalesce(d.cuerpo->>'eventoId', '') = ''
     and public.nuvoor_personal_rol_perfil(p_cuenta, d.cuerpo) is not null
  union all
  select e.persona, e.nombre, e.rol, null from public.nuvoor_pin_activos_extra(p_cuenta) e
$$;
revoke all on function public.nuvoor_pin_activos(uuid) from public, anon, authenticated;

-- Con qué sesión está abierto este aparato.
create or replace function public.nuvoor_pin_modo(p_cuenta uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare m text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  if public.nuvoor_qr_es_dueno(p_cuenta) then m := 'negocio';
  elsif exists (select 1 from public.rest_personal_accesos where cuenta_id = p_cuenta and usuario_id = auth.uid() and activo and estado = 'activo') then m := 'personal';
  elsif public.rol_en(p_cuenta) is not null and exists (select 1 from public.cuentas where id = p_cuenta and producto = 'taller') then m := 'miembro';
  else m := public.nuvoor_pin_modo_extra(p_cuenta);
  end if;
  if m is null then raise exception 'No tienes acceso a este negocio.' using errcode = '42501'; end if;
  return m;
end $$;
revoke all on function public.nuvoor_pin_modo(uuid) from public, anon, authenticated;

create or replace function public.nuvoor_pin_vigente(p_cuenta uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.cuentas where id = p_cuenta and (producto = 'restaurant' or plan <> 'ninguno') and estado = 'activa' and (vence is null or vence >= now())) then
    raise exception 'El plan no está vigente.' using errcode = '42501';
  end if;
end $$;
revoke all on function public.nuvoor_pin_vigente(uuid) from public, anon, authenticated;

-- ¿Quien usa este aparato es de gerencia? La sesión del dueño abierta en la tablet no basta: cuenta quién puso su PIN.
create or replace function public.nuvoor_pin_es_gerencia(p_cuenta uuid, p_aparato text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_persona text;
begin
  if auth.uid() is null or coalesce(p_aparato, '') !~ '^[a-zA-Z0-9_-]{1,120}$' then return false; end if;
  if public.nuvoor_qr_es_dueno(p_cuenta) then
    select persona into v_persona from public.rest_personal_operadores where cuenta_id = p_cuenta and usuario = auth.uid() and aparato = p_aparato and vence > clock_timestamp();
    if v_persona is not null then return exists (select 1 from public.nuvoor_pin_activos(p_cuenta) a where a.persona = v_persona and a.rol = 'gerente'); end if;
    -- Nadie ha puesto su PIN aquí: sólo si el negocio todavía no tiene ninguno, o si acaba de confirmar su correo con un código.
    return public.nuvoor_otp_reciente() or not exists (select 1 from public.nuvoor_pines p join public.nuvoor_pin_activos(p_cuenta) a on a.persona = p.persona where p.cuenta_id = p_cuenta);
  end if;
  return public.rest_personal_admin(p_cuenta) or public.nuvoor_pin_gerencia_extra(p_cuenta, p_aparato);
end $$;
revoke all on function public.nuvoor_pin_es_gerencia(uuid, text) from public, anon, authenticated;

create or replace function public.nuvoor_pin_exige_gerencia(p_cuenta uuid, p_aparato text)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.nuvoor_pin_es_gerencia(p_cuenta, p_aparato) then
    raise exception 'Pon el PIN de alguien de gerencia para continuar.' using errcode = '42501', hint = 'PIN_REQUERIDO';
  end if;
end $$;
revoke all on function public.nuvoor_pin_exige_gerencia(uuid, text) from public, anon, authenticated;

-- ---------- La espera que crece ----------
create or replace function public.nuvoor_pin_espera(p_cuenta uuid, p_aparato text)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(max(ceil(extract(epoch from hasta - clock_timestamp())))::int, 0) from public.nuvoor_pin_intentos
   where cuenta_id = p_cuenta and lugar in ('a:' || p_aparato, 'u:' || auth.uid()::text) and hasta > clock_timestamp()
$$;
revoke all on function public.nuvoor_pin_espera(uuid, text) from public, anon, authenticated;

-- El aparato espera a los 5 seguidos. La sesión completa sólo si junta 100 en una hora (alguien probando desde varios aparatos).
create or replace function public.nuvoor_pin_falla(p_cuenta uuid, p_aparato text)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare f public.nuvoor_pin_intentos%rowtype; ahora timestamptz := clock_timestamp(); v_lugar text; tope integer; topeh integer; n integer; niv integer; h integer; v_hasta timestamptz;
begin
  foreach v_lugar in array array['a:' || p_aparato, 'u:' || auth.uid()::text] loop
    if v_lugar like 'a:%' then tope := 5; topeh := 40; else tope := 2147483647; topeh := 100; end if;
    insert into public.nuvoor_pin_intentos(cuenta_id, lugar) values (p_cuenta, v_lugar) on conflict do nothing;
    select * into f from public.nuvoor_pin_intentos where cuenta_id = p_cuenta and lugar = v_lugar for update;
    niv := case when ahora - f.ultimo > interval '1 hour' then 0 else f.nivel end;
    h := case when ahora - f.desde > interval '1 hour' then 1 else f.hora + 1 end;
    n := f.seguidos + 1; v_hasta := null;
    if n >= tope then
      niv := least(niv + 1, 3); n := 0;
      v_hasta := ahora + case niv when 1 then interval '30 seconds' when 2 then interval '2 minutes' else interval '10 minutes' end;
    end if;
    if h >= topeh then v_hasta := ahora + interval '10 minutes'; h := 0; n := 0; niv := 3; end if;
    update public.nuvoor_pin_intentos set seguidos = n, nivel = niv, hora = h, desde = case when h <= 1 then ahora else f.desde end, hasta = v_hasta, ultimo = ahora
     where cuenta_id = p_cuenta and lugar = v_lugar;
  end loop;
  return public.nuvoor_pin_espera(p_cuenta, p_aparato);
end $$;
revoke all on function public.nuvoor_pin_falla(uuid, text) from public, anon, authenticated;

-- ---------- De quién es este PIN ----------
create or replace function public.nuvoor_pin_busca(p_cuenta uuid, p_pin text)
returns text[] language plpgsql volatile security definer set search_path = public as $$
declare c text := public.nuvoor_pin_clave(p_cuenta, p_pin); l text := public.nuvoor_pin_legado(p_cuenta, p_pin); v text[];
begin
  select coalesce(array_agg(p.persona order by a.nombre), '{}') into v
    from public.nuvoor_pines p join public.nuvoor_pin_activos(p_cuenta) a on a.persona = p.persona
   where p.cuenta_id = p_cuenta and (p.clave = c or p.legado = l);
  -- Es de una sola persona: pasa al formato nuevo. Si alguien dado de baja tenía el mismo, se queda como está y sigue sirviendo.
  if cardinality(v) = 1 and c is not null then
    begin
      update public.nuvoor_pines set clave = c, largo = length(p_pin), actualizado = clock_timestamp() where cuenta_id = p_cuenta and persona = v[1] and clave is null;
    exception when unique_violation then
      update public.nuvoor_pines set largo = length(p_pin) where cuenta_id = p_cuenta and persona = v[1];
    end;
  elsif cardinality(v) > 1 then
    update public.nuvoor_pines set largo = length(p_pin) where cuenta_id = p_cuenta and persona = any(v) and largo is null;
  end if;
  return v;
end $$;
revoke all on function public.nuvoor_pin_busca(uuid, text) from public, anon, authenticated;

-- Lo que va a ver después del PIN: qué le toca, desde cuándo está, cuánto lleva y su horario de hoy.
create or replace function public.nuvoor_pin_turno(p_cuenta uuid, p_persona text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_sit jsonb := public.nuvoor_qr_situacion(p_cuenta, p_persona); ahora timestamptz := clock_timestamp(); hoy date := (ahora at time zone 'America/Mexico_City')::date;
  v_desde timestamptz := (hoy::timestamp at time zone 'America/Mexico_City'); v_ini timestamptz; v_primera timestamptz; v_abierta timestamptz; v_min numeric := 0; r record; v_hor jsonb; v_ops jsonb; v_ult timestamptz; v_estado text;
begin
  v_ops := coalesce(v_sit->'opciones', '["entrada"]'::jsonb);
  v_ult := (v_sit->'ultima'->>'instante')::timestamptz;
  v_estado := case when v_ops ? 'salida' then 'dentro' when v_ops ? 'comida_regreso' then 'comida' when v_ult >= v_desde then 'salio' else 'fuera' end;
  -- Turno de noche: si sigue abierto desde ayer, se cuenta desde su entrada.
  if v_estado in ('dentro', 'comida') then
    select max(instante) into v_ini from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = p_persona and anulada_por is null
       and tipo = 'entrada' and coalesce(momento, 'entrada') = 'entrada' and instante > ahora - interval '24 hours';
    if v_ini < v_desde then v_desde := v_ini; end if;
  end if;
  for r in select tipo, instante from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = p_persona and anulada_por is null and instante >= v_desde and instante <= ahora order by instante, id loop
    if r.tipo = 'entrada' then v_primera := coalesce(v_primera, r.instante); v_abierta := coalesce(v_abierta, r.instante);
    elsif v_abierta is not null then v_min := v_min + extract(epoch from r.instante - v_abierta) / 60; v_abierta := null; end if;
  end loop;
  if v_abierta is not null and v_estado = 'dentro' then v_min := v_min + extract(epoch from ahora - v_abierta) / 60; end if;
  -- El horario publicado de la semana manda; si no hay, el de su expediente.
  select jsonb_build_object('entrada', t->>'entrada', 'salida', t->>'salida') into v_hor
    from public.rest_personal_semanas w cross join lateral jsonb_array_elements(w.publicado) t
   where w.cuenta_id = p_cuenta and w.semana between hoy - 7 and hoy and t->>'persona' = p_persona and t->>'fecha' = hoy::text order by t->>'entrada' limit 1;
  if v_hor is null then
    select case when h->>'libre' = 'true' then jsonb_build_object('libre', true) when coalesce(h->>'e', '') <> '' then jsonb_build_object('entrada', h->>'e', 'salida', h->>'s') end into v_hor
      from (select p.horario->((array['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'])[extract(dow from hoy)::int + 1]) h from public.rest_personal_perfiles p where p.cuenta_id = p_cuenta and p.persona = p_persona) x;
  end if;
  if v_hor is null then
    begin v_hor := public.nuvoor_pin_horario_extra(p_cuenta, p_persona); exception when others then v_hor := null; end;   -- un horario mal escrito no detiene a nadie en la puerta
    if v_hor->>'libre' is distinct from 'true' and coalesce(v_hor->>'entrada', '') !~ '^\d{1,2}:\d{2}' then v_hor := null; end if;
  end if;
  return jsonb_build_object('estado', v_estado, 'opciones', v_ops, 'ultima', v_sit->'ultima', 'entrada', v_primera, 'minutos', round(v_min), 'horario', v_hor, 'homeOffice', v_sit->'homeOffice', 'ahora', ahora);
end $$;
revoke all on function public.nuvoor_pin_turno(uuid, text) from public, anon, authenticated;

create or replace function public.nuvoor_pin_terminal_ok(p_cuenta uuid, p_terminal text)
returns boolean language sql stable security definer set search_path = public as $$
  select length(coalesce(p_terminal, '')) between 32 and 200 and exists (select 1 from public.rest_personal_terminales
    where cuenta_id = p_cuenta and token_hash = encode(sha256(convert_to(p_terminal, 'UTF8')), 'hex') and usuario = auth.uid() and activo)
$$;
revoke all on function public.nuvoor_pin_terminal_ok(uuid, text) from public, anon, authenticated;

-- Sin cámara: la checada pasa y queda por revisar, igual en todos los productos (Carlos, 26 dic 2026). El negocio puede exigir la foto.
create or replace function public.nuvoor_pin_sin_camara(p_cuenta uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select sin_camara from public.nuvoor_pin_config where cuenta_id = p_cuenta), 'revisar')
$$;
revoke all on function public.nuvoor_pin_sin_camara(uuid) from public, anon, authenticated;

-- Cuántos números lleva el PIN: lo que escogió el negocio; si no ha escogido, 4, o 6 cuando el equipo pasa de 10 personas
-- (Carlos, 26 dic 2026). Si alguien ya puso uno de 6 se queda en 6, aunque después haya menos gente. Los PIN de antes siguen abriendo.
create or replace function public.nuvoor_pin_largo(p_cuenta uuid)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce((select c.largo::integer from public.nuvoor_pin_config c where c.cuenta_id = p_cuenta),
    case when (select count(*) from public.nuvoor_pin_activos(p_cuenta)) > 10
           or exists (select 1 from public.nuvoor_pines p join public.nuvoor_pin_activos(p_cuenta) a on a.persona = p.persona where p.cuenta_id = p_cuenta and p.origen = 'nuvoor' and p.largo = 6)
         then 6 else 4 end)
$$;
revoke all on function public.nuvoor_pin_largo(uuid) from public, anon, authenticated;

-- ---------- Lo que usa la pantalla de bloqueo ----------
create or replace function public.nuvoor_pin_disponible() returns boolean language sql immutable as $$ select true $$;

-- Al abrir la pantalla: cuántos números lleva el PIN y cómo está este aparato. No dice nada de las personas.
create or replace function public.nuvoor_pin_estado(p_cuenta uuid, p_aparato text, p_terminal text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_modo text := public.nuvoor_pin_modo(p_cuenta); v_largo integer; v_n integer; v_listos integer; v_letras boolean;
begin
  select public.nuvoor_pin_largo(p_cuenta) into v_largo;
  select count(*), count(*) filter (where p.largo = v_largo), coalesce(bool_or(p.letras), false) into v_n, v_listos, v_letras
    from public.nuvoor_pines p join public.nuvoor_pin_activos(p_cuenta) a on a.persona = p.persona where p.cuenta_id = p_cuenta;
  return jsonb_build_object('ok', true, 'modo', v_modo, 'largo', v_largo, 'solo', v_n > 0 and v_n = v_listos, 'letras', v_letras, 'sinPin', v_n = 0,
    'terminal', v_modo in ('negocio', 'propio') and public.nuvoor_pin_terminal_ok(p_cuenta, p_terminal),
    'sinChecador', v_modo in ('negocio', 'propio') and not exists (select 1 from public.rest_personal_terminales where cuenta_id = p_cuenta and activo), 'sinCamara', public.nuvoor_pin_sin_camara(p_cuenta),
    'qr', exists (select 1 from public.nuvoor_qr_config where cuenta_id = p_cuenta and activo and lat is not null), 'espera', public.nuvoor_pin_espera(p_cuenta, p_aparato));
end $$;

-- El PIN, una sola vez. Dice quién es, qué le toca y da un pase de 3 minutos para checar o entrar con un botón.
create or replace function public.nuvoor_pin_entra(p_cuenta uuid, p_aparato text, p_pin text, p_terminal text default null, p_quien text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_modo text := public.nuvoor_pin_modo(p_cuenta); v_esp integer; v text[]; v_persona text; r jsonb;
begin
  perform public.nuvoor_pin_vigente(p_cuenta);
  if coalesce(p_aparato, '') !~ '^[a-zA-Z0-9_-]{1,120}$' then raise exception 'Dispositivo inválido.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));

  if v_modo = 'personal' then
    -- Su propio celular: el mismo PIN y los mismos candados de siempre (5 intentos y luego código al correo).
    v_persona := public.rest_personal_contexto(p_cuenta)->>'persona';
    r := public.rest_personal_pin(p_cuenta, p_aparato, p_pin);
    if r->>'ok' is distinct from 'true' then
      return r || jsonb_build_object('codigo', case when r->>'verificarCorreo' = 'true' then 'correo' else 'pin' end);
    end if;
    perform public.nuvoor_pin_busca(p_cuenta, p_pin);
  else
    v_esp := public.nuvoor_pin_espera(p_cuenta, p_aparato);
    if v_esp > 0 then return jsonb_build_object('ok', false, 'codigo', 'espera', 'espera', v_esp, 'error', 'Demasiados intentos. Espera un momento o avisa a gerencia.'); end if;
    v := case when length(coalesce(p_pin, '')) between 1 and 64 then public.nuvoor_pin_busca(p_cuenta, p_pin) else '{}'::text[] end;
    -- En su propia sesión sólo sirve el suyo. Si es un checador del trabajo, ahí checa todo el equipo.
    if v_modo = 'propio' and not public.nuvoor_pin_terminal_ok(p_cuenta, p_terminal) then v := array(select x from unnest(v) x where x = auth.uid()::text); end if;
    if cardinality(v) > 1 then
      if p_quien is null then
        return jsonb_build_object('ok', false, 'codigo', 'quien', 'quienes', (select jsonb_agg(jsonb_build_object('persona', x.persona, 'nombre', x.nombre) order by x.nombre) from public.nuvoor_pin_activos(p_cuenta) x where x.persona = any(v)));
      elsif p_quien = any(v) then v := array[p_quien];
      else v := '{}'; end if;
    end if;
    if cardinality(v) = 0 then
      v_esp := public.nuvoor_pin_falla(p_cuenta, p_aparato);
      return jsonb_build_object('ok', false, 'codigo', case when v_esp > 0 then 'espera' else 'pin' end, 'espera', v_esp, 'error', 'Ese PIN no es correcto.');
    end if;
    update public.nuvoor_pin_intentos set seguidos = 0 where cuenta_id = p_cuenta and lugar = 'a:' || p_aparato;
    v_persona := v[1];
  end if;

  return public.nuvoor_pin_ficha(p_cuenta, p_aparato, v_persona, v_modo, p_terminal);
end $$;

-- Quién es, qué le toca y su pase de 3 minutos.
create or replace function public.nuvoor_pin_ficha(p_cuenta uuid, p_aparato text, p_persona text, p_modo text, p_terminal text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a record; v_pase uuid; v_largo integer; p public.nuvoor_pines%rowtype; v_persona text := p_persona; v_modo text := p_modo;
begin
  select * into a from public.nuvoor_pin_activos(p_cuenta) x where x.persona = v_persona limit 1;
  if a.persona is null then return jsonb_build_object('ok', false, 'codigo', 'pin', 'error', 'Ese PIN no es correcto.'); end if;
  select * into p from public.nuvoor_pines where cuenta_id = p_cuenta and persona = v_persona;
  select public.nuvoor_pin_largo(p_cuenta) into v_largo;
  delete from public.nuvoor_pin_pases where cuenta_id = p_cuenta and vence < clock_timestamp() - interval '1 hour';
  insert into public.nuvoor_pin_pases(cuenta_id, persona, usuario, aparato, vence) values (p_cuenta, v_persona, auth.uid(), p_aparato, clock_timestamp() + interval '3 minutes') returning id into v_pase;
  return jsonb_build_object('ok', true, 'pase', v_pase, 'persona', a.persona, 'nombre', a.nombre, 'rol', a.rol, 'rolPos', a.rol_pos, 'modo', v_modo,
    'terminal', v_modo in ('negocio', 'propio') and public.nuvoor_pin_terminal_ok(p_cuenta, p_terminal), 'turno', public.nuvoor_pin_turno(p_cuenta, v_persona),
    -- Conviene que elija otro: lo comparte con alguien, tiene letras o no es del largo que usa el negocio.
    'cambiar', case when p.clave is null and exists (select 1 from public.nuvoor_pines q join public.nuvoor_pin_activos(p_cuenta) y on y.persona = q.persona where q.cuenta_id = p_cuenta and q.persona <> v_persona and q.legado = p.legado) then 'repetido'
                    when p.letras or p.largo is distinct from v_largo::smallint then 'largo' end, 'largo', v_largo,
    'noCheca', exists (select 1 from public.nuvoor_pin_config c where c.cuenta_id = p_cuenta and v_persona = any(c.no_checan)),
    'soloCheca', v_modo = 'propio' and v_persona <> auth.uid()::text);
end $$;
revoke all on function public.nuvoor_pin_ficha(uuid, text, text, text, text) from public, anon, authenticated;

-- Ya está adentro y quiere checar: no se le vuelve a pedir el PIN. Vale mientras siga siendo quien usa el aparato (12 horas).
create or replace function public.nuvoor_pin_adentro(p_cuenta uuid, p_aparato text, p_terminal text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_modo text := public.nuvoor_pin_modo(p_cuenta); v_persona text;
begin
  perform public.nuvoor_pin_vigente(p_cuenta);
  if v_modo = 'personal' then v_persona := public.nuvoor_personal_sesion(p_cuenta, p_aparato)->>'persona';
  elsif v_modo = 'propio' then v_persona := auth.uid()::text;
  else select persona into v_persona from public.rest_personal_operadores where cuenta_id = p_cuenta and usuario = auth.uid() and aparato = p_aparato and vence > clock_timestamp(); end if;
  if v_persona is null then return jsonb_build_object('ok', false, 'codigo', 'pin', 'error', 'Pon tu PIN.'); end if;
  return public.nuvoor_pin_ficha(p_cuenta, p_aparato, v_persona, v_modo, p_terminal);
end $$;

create or replace function public.nuvoor_pin_pase(p_cuenta uuid, p_aparato text, p_pase uuid)
returns public.nuvoor_pin_pases language plpgsql stable security definer set search_path = public as $$
declare x public.nuvoor_pin_pases%rowtype;
begin
  select * into x from public.nuvoor_pin_pases where id = p_pase and cuenta_id = p_cuenta and usuario = auth.uid() and aparato = p_aparato and vence > clock_timestamp();
  if x.id is not null and not exists (select 1 from public.nuvoor_pin_activos(p_cuenta) a where a.persona = x.persona) then x := null; end if;
  return x;
end $$;
revoke all on function public.nuvoor_pin_pase(uuid, text, uuid) from public, anon, authenticated;

-- Abrir Nuvoor: hasta aquí queda la persona como quien usa el aparato. Checar solamente no abre nada.
create or replace function public.nuvoor_pin_abre(p_cuenta uuid, p_aparato text, p_pase uuid, p_recordar boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_modo text := public.nuvoor_pin_modo(p_cuenta); x public.nuvoor_pin_pases%rowtype; a record;
begin
  perform public.nuvoor_pin_vigente(p_cuenta);
  x := public.nuvoor_pin_pase(p_cuenta, p_aparato, p_pase);
  if x.id is null then return jsonb_build_object('ok', false, 'codigo', 'pase', 'error', 'Pasó mucho tiempo. Pon tu PIN otra vez.'); end if;
  if v_modo = 'propio' and x.persona <> auth.uid()::text then
    return jsonb_build_object('ok', false, 'codigo', 'otro', 'error', 'Aquí está abierta la cuenta de otra persona. En este aparato sólo puedes checar.');
  end if;
  select * into a from public.nuvoor_pin_activos(p_cuenta) y where y.persona = x.persona limit 1;
  if v_modo = 'negocio' then
    insert into public.rest_personal_operadores(cuenta_id, usuario, aparato, persona, vence)
    values (p_cuenta, auth.uid(), p_aparato, x.persona, clock_timestamp() + case when p_recordar and a.rol = 'gerente' then interval '30 days' else interval '12 hours' end)
    on conflict (cuenta_id, usuario, aparato) do update set persona = excluded.persona, vence = excluded.vence;
  end if;
  return jsonb_build_object('ok', true, 'persona', a.persona, 'nombre', a.nombre, 'rol', a.rol, 'rolPos', a.rol_pos);
end $$;

-- Checar con el pase. En un aparato del trabajo autorizado; con foto, o según la regla de «sin cámara».
create or replace function public.nuvoor_pin_checa(p_cuenta uuid, p_aparato text, p_pase uuid, p_accion text, p_terminal text default null, p_foto text default '')
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_modo text := public.nuvoor_pin_modo(p_cuenta); x public.nuvoor_pin_pases%rowtype; v_ops jsonb; v_ult timestamptz; reg public.rest_personal_checadas%rowtype; v_foto text := ''; v_regla text; v_sin boolean := false;
begin
  perform public.nuvoor_pin_vigente(p_cuenta);
  if coalesce(p_accion, '') not in ('entrada', 'comida_salida', 'comida_regreso', 'salida') then raise exception 'Movimiento inválido.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  x := public.nuvoor_pin_pase(p_cuenta, p_aparato, p_pase);
  if x.id is null then return jsonb_build_object('ok', false, 'codigo', 'pase', 'error', 'Pasó mucho tiempo. Pon tu PIN otra vez.'); end if;
  -- Regla de Carlos (26 dic 2026): sólo un aparato registrado como checador del trabajo checa con PIN. Cualquier otro, con el código.
  if v_modo not in ('negocio', 'propio') then
    return jsonb_build_object('ok', false, 'codigo', 'qr', 'error', 'Desde tu celular se checa con el código de la pantalla del negocio.');
  elsif not public.nuvoor_pin_terminal_ok(p_cuenta, p_terminal) then
    return jsonb_build_object('ok', false, 'codigo', case when v_modo = 'propio' then 'qr' else 'terminal' end, 'error', case when v_modo = 'propio' then 'Desde tu celular se checa con el código de la pantalla del negocio.' else 'Este aparato no es checador. Gerencia lo activa en Personal.' end);
  else
    v_regla := public.nuvoor_pin_sin_camara(p_cuenta);
    if coalesce(p_foto, '') ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' and length(p_foto) <= 500000 then v_foto := p_foto;
    elsif v_regla = 'exigir' then return jsonb_build_object('ok', false, 'codigo', 'foto', 'error', 'No se pudo tomar la foto. Revisa la cámara o avisa a gerencia.');
    else v_sin := true; end if;
  end if;
  v_ops := public.nuvoor_qr_situacion(p_cuenta, x.persona)->'opciones';
  select max(instante) into v_ult from public.rest_personal_checadas where cuenta_id = p_cuenta and persona = x.persona and anulada_por is null;
  if v_ult > clock_timestamp() - interval '15 seconds' then return jsonb_build_object('ok', false, 'codigo', 'reciente', 'error', 'Acabas de checar. Espera unos segundos.'); end if;
  if not v_ops ? p_accion then return jsonb_build_object('ok', false, 'codigo', 'accion', 'error', 'Eso ya no aplica.', 'turno', public.nuvoor_pin_turno(p_cuenta, x.persona)); end if;
  insert into public.rest_personal_checadas(cuenta_id, persona, tipo, momento, origen, foto, revision, revision_motivo)
  values (p_cuenta, x.persona, case when p_accion in ('entrada', 'comida_regreso') then 'entrada' else 'salida' end, p_accion, 'terminal', v_foto,
          case when v_sin and v_regla = 'revisar' then 'pendiente' end, case when v_sin and v_regla = 'revisar' then 'sin_foto' end)
  returning * into reg;
  update public.nuvoor_pin_pases set checada = reg.id where id = x.id;
  return jsonb_build_object('ok', true, 'accion', p_accion, 'instante', reg.instante, 'sinFoto', v_sin, 'turno', public.nuvoor_pin_turno(p_cuenta, x.persona));
end $$;

-- «No soy yo» o «Deshacer»: durante un minuto. No se borra: queda anulada con su motivo en la bitácora.
create or replace function public.nuvoor_pin_deshace(p_cuenta uuid, p_aparato text, p_pase uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare x public.nuvoor_pin_pases%rowtype;
begin
  perform public.nuvoor_pin_modo(p_cuenta);
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  x := public.nuvoor_pin_pase(p_cuenta, p_aparato, p_pase);
  if x.checada is null then return jsonb_build_object('ok', false, 'codigo', 'pase', 'error', 'Ya no se puede deshacer aquí. Avisa a gerencia.'); end if;
  update public.rest_personal_checadas set anulada_por = auth.uid(), revision = 'anulada', revision_motivo = 'deshecha_en_pantalla'
   where id = x.checada and cuenta_id = p_cuenta and persona = x.persona and anulada_por is null and instante > clock_timestamp() - interval '60 seconds';
  if not found then return jsonb_build_object('ok', false, 'codigo', 'tarde', 'error', 'Ya pasó más de un minuto. Avisa a gerencia.'); end if;
  update public.nuvoor_pin_pases set checada = null where id = x.id;
  return jsonb_build_object('ok', true, 'turno', public.nuvoor_pin_turno(p_cuenta, x.persona));
end $$;

-- Checadas que se hicieron sin internet. Llegan con su hora real y siempre «por revisar».
create or replace function public.nuvoor_pin_atrasadas(p_cuenta uuid, p_aparato text, p_terminal text, p_lista jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare q jsonb; v_id uuid; v_ini timestamptz; v_acc text; v_foto text; n integer := 0; malas jsonb := '[]'; hechas jsonb := '[]';
begin
  if public.nuvoor_pin_modo(p_cuenta) not in ('negocio', 'propio') or not public.nuvoor_pin_terminal_ok(p_cuenta, p_terminal) then raise exception 'Este aparato no está autorizado como checador.' using errcode = '42501'; end if;
  perform public.nuvoor_pin_vigente(p_cuenta);
  if jsonb_typeof(p_lista) is distinct from 'array' or jsonb_array_length(p_lista) > 100 then raise exception 'La lista no es válida.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  for q in select value from jsonb_array_elements(p_lista) order by value->>'instante' loop
    begin
      v_id := (q->>'id')::uuid; v_ini := (q->>'instante')::timestamptz; v_acc := q->>'accion';
    exception when others then malas := malas || jsonb_build_array(q->'id'); continue; end;
    v_foto := case when coalesce(q->>'foto', '') ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' and length(q->>'foto') <= 500000 then q->>'foto' else '' end;
    if v_id is null or v_ini is null or v_acc is null or v_acc not in ('entrada', 'comida_salida', 'comida_regreso', 'salida')
       or v_ini > clock_timestamp() + interval '5 minutes' or v_ini < clock_timestamp() - interval '7 days'
       or not exists (select 1 from public.nuvoor_pin_activos(p_cuenta) a where a.persona = q->>'persona') then malas := malas || jsonb_build_array(q->'id'); continue; end if;
    insert into public.rest_personal_checadas(id, cuenta_id, persona, instante, tipo, momento, origen, foto, revision, revision_motivo)
    values (v_id, p_cuenta, q->>'persona', least(v_ini, clock_timestamp()), case when v_acc in ('entrada', 'comida_regreso') then 'entrada' else 'salida' end, v_acc, 'sin-internet', v_foto, 'pendiente',
            case when v_foto = '' then 'sin_internet,sin_foto' else 'sin_internet' end)
    on conflict (id) do nothing;
    if found then n := n + 1; end if;
    hechas := hechas || jsonb_build_array(q->'id');
  end loop;
  return jsonb_build_object('ok', true, 'guardadas', n, 'hechas', hechas, 'rechazadas', malas);
end $$;

-- ---------- Poner y cambiar un PIN ----------
create or replace function public.nuvoor_pin_debil(p_pin text)
returns boolean language plpgsql immutable as $$
declare sube boolean := true; baja boolean := true; i integer; d integer;
begin
  if p_pin ~ '^([0-9])\1+$' or p_pin in ('1212', '2580', '1122', '121212', '112233', '123123') or p_pin ~ '^20[12][0-9]$' then return true; end if;
  for i in 2..length(p_pin) loop
    d := substr(p_pin, i, 1)::int - substr(p_pin, i - 1, 1)::int;
    if d <> 1 then sube := false; end if; if d <> -1 then baja := false; end if;
  end loop;
  return sube or baja;
end $$;
revoke all on function public.nuvoor_pin_debil(text) from public, anon, authenticated;

create or replace function public.nuvoor_pin_ocupado(p_cuenta uuid, p_persona text, p_pin text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.nuvoor_pines where cuenta_id = p_cuenta and persona <> p_persona
    and (clave = public.nuvoor_pin_clave(p_cuenta, p_pin) or legado = public.nuvoor_pin_legado(p_cuenta, p_pin)))
$$;
revoke all on function public.nuvoor_pin_ocupado(uuid, text, text) from public, anon, authenticated;

-- Lo pone gerencia, o la misma persona con su pase (después de escribir el suyo).
create or replace function public.nuvoor_pin_guarda(p_cuenta uuid, p_aparato text, p_persona text, p_pin text, p_pase uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare x public.nuvoor_pin_pases%rowtype; v_largo integer; v_leg text; v_prod text; v_propio boolean := false; v_esp integer; v_modo text;
begin
  v_modo := public.nuvoor_pin_modo(p_cuenta);
  if p_pase is not null then
    x := public.nuvoor_pin_pase(p_cuenta, p_aparato, p_pase); v_propio := coalesce(x.persona = p_persona, false);
    if not v_propio then return jsonb_build_object('ok', false, 'codigo', 'pase', 'error', 'Pasó mucho tiempo. Pon tu PIN otra vez.'); end if;
  elsif v_modo = 'propio' and p_persona = auth.uid()::text and not exists (select 1 from public.nuvoor_pines where cuenta_id = p_cuenta and persona = p_persona) then
    v_propio := true;   -- entró con su propio correo y todavía no tiene PIN: crea el suyo
  else perform public.nuvoor_pin_exige_gerencia(p_cuenta, p_aparato); end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  v_esp := public.nuvoor_pin_espera(p_cuenta, p_aparato);
  if v_esp > 0 then return jsonb_build_object('ok', false, 'codigo', 'espera', 'espera', v_esp, 'error', 'Demasiados intentos. Espera un momento.'); end if;
  select public.nuvoor_pin_largo(p_cuenta) into v_largo;
  if coalesce(p_pin, '') !~ '^[0-9]+$' or length(p_pin) <> v_largo then return jsonb_build_object('ok', false, 'codigo', 'largo', 'error', 'El PIN lleva ' || v_largo || ' números.'); end if;
  if public.nuvoor_pin_debil(p_pin) then return jsonb_build_object('ok', false, 'codigo', 'debil', 'error', 'Ese PIN es muy fácil de adivinar. Elige otro.'); end if;
  if not exists (select 1 from public.nuvoor_pin_activos(p_cuenta) a where a.persona = p_persona) then return jsonb_build_object('ok', false, 'codigo', 'persona', 'error', 'Esa persona ya no está activa.'); end if;
  if public.nuvoor_pin_ocupado(p_cuenta, p_persona, p_pin) then
    if v_propio then perform public.nuvoor_pin_falla(p_cuenta, p_aparato); end if;   -- que no sirva para adivinar PIN ajenos
    return jsonb_build_object('ok', false, 'codigo', 'ocupado', 'error', 'Ese PIN no se puede usar. Elige otro.');
  end if;
  select producto into v_prod from public.cuentas where id = p_cuenta;
  if v_prod in ('restaurant', 'tiendita', 'taller') then
    insert into public.documentos(cuenta_id, coleccion, doc_id, cuerpo) values (p_cuenta, 'rest_config', 'config_general', jsonb_build_object('pinSalt', gen_random_uuid()::text)) on conflict (cuenta_id, coleccion, doc_id) do nothing;
    v_leg := public.nuvoor_pin_legado(p_cuenta, p_pin);
    if v_leg is null then return jsonb_build_object('ok', false, 'codigo', 'config', 'error', 'Tu negocio todavía se está conectando. Inténtalo en un momento.'); end if;
  end if;
  if v_leg is null and public.nuvoor_pin_llave() is null then return jsonb_build_object('ok', false, 'codigo', 'config', 'error', 'No se pudo guardar el PIN. Avísanos.'); end if;
  -- También se guarda en el formato de antes, para que las pantallas que aún no se actualizan lo reconozcan.
  if v_prod = 'taller' and exists (select 1 from public.documentos where cuenta_id = p_cuenta and coleccion = 'rest_equipo' and cuerpo->>'id' = p_persona and cuerpo->>'fuente42' = 'equipo') then
    insert into public.nuvoor_imprenta_pines(cuenta_id, persona, hash, formato_legado) values (p_cuenta, p_persona, v_leg, false)
      on conflict (cuenta_id, persona) do update set hash = excluded.hash, formato_legado = false;
    update public.documentos set actualizado = clock_timestamp(), cuerpo = cuerpo || jsonb_build_object('pin_hash', v_leg) where cuenta_id = p_cuenta and coleccion = 'rest_equipo' and cuerpo->>'id' = p_persona and cuerpo->>'fuente42' = 'equipo';
  elsif v_leg is not null then
    update public.documentos set actualizado = clock_timestamp(), cuerpo = (cuerpo - 'pin' - 'pinHash') || jsonb_build_object('pin_hash', v_leg)
     where cuenta_id = p_cuenta and coleccion = 'rest_equipo' and cuerpo->>'id' = p_persona and coalesce(cuerpo->>'eventoId', '') = '' and cuerpo->>'_eliminado' is distinct from 'true';
  end if;
  insert into public.nuvoor_pines(cuenta_id, persona, clave, legado, largo, origen) values (p_cuenta, p_persona, public.nuvoor_pin_clave(p_cuenta, p_pin), v_leg, v_largo, 'nuvoor')
    on conflict (cuenta_id, persona) do update set clave = excluded.clave, legado = excluded.legado, largo = excluded.largo, letras = false, origen = 'nuvoor', actualizado = clock_timestamp();
  -- En los demás aparatos tendrá que poner el nuevo.
  update public.rest_personal_operadores set vence = clock_timestamp() where cuenta_id = p_cuenta and persona = p_persona and aparato <> p_aparato;
  update public.rest_personal_dispositivos set vence = null where acceso_id in (select id from public.rest_personal_accesos where cuenta_id = p_cuenta and persona_id = p_persona) and aparato <> p_aparato;
  begin perform public.seguridad_anota('pin_cambiado', 'aviso', 'Se cambió un PIN del personal', 'nuvoor_pines', 'update', p_cuenta, jsonb_build_object('persona', p_persona, 'propio', v_propio));
  exception when others then null; end;
  return jsonb_build_object('ok', true);
end $$;

-- Quitar el PIN de alguien, en el formato nuevo y en el de antes. Nunca el último de gerencia: el negocio se quedaría sin quien abra.
create or replace function public.nuvoor_pin_quita(p_cuenta uuid, p_aparato text, p_persona text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_n integer := 0; k integer;
begin
  perform public.nuvoor_pin_modo(p_cuenta);
  perform public.nuvoor_pin_exige_gerencia(p_cuenta, p_aparato);
  if coalesce(p_persona, '') = '' then raise exception 'Falta la persona.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  if exists (select 1 from public.nuvoor_pin_activos(p_cuenta) a join public.nuvoor_pines p on p.cuenta_id = p_cuenta and p.persona = a.persona where a.persona = p_persona and a.rol = 'gerente')
     and not exists (select 1 from public.nuvoor_pin_activos(p_cuenta) a join public.nuvoor_pines p on p.cuenta_id = p_cuenta and p.persona = a.persona where a.persona <> p_persona and a.rol = 'gerente') then
    return jsonb_build_object('ok', false, 'codigo', 'ultimo', 'error', 'Es el único PIN de gerencia. Cámbialo por otro en lugar de quitarlo.');
  end if;
  delete from public.nuvoor_imprenta_pines where cuenta_id = p_cuenta and persona = p_persona; get diagnostics k = row_count; v_n := v_n + k;
  update public.documentos set actualizado = clock_timestamp(), cuerpo = (cuerpo - 'pin' - 'pinHash') || '{"pin_hash":""}'::jsonb
   where cuenta_id = p_cuenta and coleccion = 'rest_equipo' and cuerpo->>'id' = p_persona and coalesce(cuerpo->>'eventoId', '') = ''
     and (coalesce(cuerpo->>'pin_hash', '') <> '' or coalesce(cuerpo->>'pin', '') <> '' or coalesce(cuerpo->>'pinHash', '') <> ''); get diagnostics k = row_count; v_n := v_n + k;
  delete from public.nuvoor_pines where cuenta_id = p_cuenta and persona = p_persona; get diagnostics k = row_count; v_n := v_n + k;
  -- Lo que tenga abierto con ese PIN se cierra, menos este aparato si es quien lo está quitando.
  delete from public.nuvoor_pin_pases where cuenta_id = p_cuenta and persona = p_persona;
  update public.rest_personal_operadores set vence = clock_timestamp() where cuenta_id = p_cuenta and persona = p_persona and aparato <> p_aparato;
  update public.rest_personal_dispositivos set vence = null where acceso_id in (select id from public.rest_personal_accesos where cuenta_id = p_cuenta and persona_id = p_persona) and aparato <> p_aparato;
  if v_n > 0 then
    begin perform public.seguridad_anota('pin_quitado', 'aviso', 'Se quitó un PIN del personal', 'nuvoor_pines', 'delete', p_cuenta, jsonb_build_object('persona', p_persona));
    exception when others then null; end;
  end if;
  return jsonb_build_object('ok', true, 'quitado', v_n > 0);
end $$;

-- Gerencia registra este aparato como checador del trabajo, o lo quita. Restaurant, Imprenta y Store también pueden seguir usando el suyo.
create or replace function public.nuvoor_pin_terminal(p_cuenta uuid, p_aparato text, p_terminal text, p_activo boolean, p_nombre text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  if public.nuvoor_pin_modo(p_cuenta) not in ('negocio', 'propio') then raise exception 'Un celular personal no puede ser el checador del negocio.' using errcode = '42501'; end if;
  perform public.nuvoor_pin_vigente(p_cuenta);
  perform public.nuvoor_pin_exige_gerencia(p_cuenta, p_aparato);
  if length(coalesce(p_terminal, '')) not between 32 and 200 then raise exception 'Identificador inválido.' using errcode = '22023'; end if;
  insert into public.rest_personal_terminales(cuenta_id, token_hash, usuario, activo, nombre)
  values (p_cuenta, encode(sha256(convert_to(p_terminal, 'UTF8')), 'hex'), auth.uid(), coalesce(p_activo, true), left(coalesce(nullif(btrim(p_nombre), ''), 'Checador del negocio'), 120))
  on conflict (cuenta_id, token_hash) do update set activo = excluded.activo, usuario = excluded.usuario, nombre = excluded.nombre;
  begin perform public.seguridad_anota('checador_registrado', 'aviso', case when coalesce(p_activo, true) then 'Se registró un checador' else 'Se quitó un checador' end, 'rest_personal_terminales', 'update', p_cuenta, jsonb_build_object('aparato', p_aparato));
  exception when others then null; end;
  return jsonb_build_object('ok', true, 'terminal', public.nuvoor_pin_terminal_ok(p_cuenta, p_terminal));
end $$;

-- ---------- El código de la pantalla, también para productos donde cada quien entra con su correo ----------
-- Quién es en este celular. Lo de siempre para los demás; en modo «propio», la persona es quien inició sesión.
create or replace function public.nuvoor_pin_sesion(p_cuenta uuid, p_aparato text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a record;
begin
  if auth.uid() is not null and public.nuvoor_pin_modo_extra(p_cuenta) = 'propio' then
    perform public.nuvoor_pin_vigente(p_cuenta);
    select * into a from public.nuvoor_pin_activos(p_cuenta) x where x.persona = auth.uid()::text limit 1;
    if a.persona is null then raise exception 'No tienes acceso a este negocio.' using errcode = '42501'; end if;
    return jsonb_build_object('cuenta', p_cuenta, 'persona', a.persona, 'nombre', a.nombre, 'rol', a.rol);
  end if;
  return public.nuvoor_personal_sesion(p_cuenta, p_aparato);
end $$;
revoke all on function public.nuvoor_pin_sesion(uuid, text) from public, anon, authenticated;

-- Quién muestra el código y revisa las checadas: la cuenta del negocio o, en los productos con su propia tabla, su gerencia.
create or replace function public.nuvoor_pin_muestra(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.nuvoor_qr_es_dueno(p_cuenta) or (auth.uid() is not null and coalesce(public.nuvoor_pin_gerencia_extra(p_cuenta, ''), false))
$$;
revoke all on function public.nuvoor_pin_muestra(uuid) from public, anon, authenticated;

-- Las funciones del código (SQL 61 y 64) se quedan igual; sólo cambia a quién le preguntan. OJO: si algún día se vuelve a correr el 61 o el 64, hay que correr otra vez este (100).
do $$ declare f record; d text; begin
  for f in select p.oid, p.proname, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'nuvoor\_qr\_%' or p.proname like 'nuvoor\_seguro\_%')
              and (p.prosrc like '%not public.nuvoor_qr_es_dueno(p_cuenta)%' or p.prosrc like '%public.nuvoor_personal_sesion(p_cuenta, p_aparato)%') loop
    d := replace(replace(pg_get_functiondef(f.oid), 'not public.nuvoor_qr_es_dueno(p_cuenta)', 'not public.nuvoor_pin_muestra(p_cuenta)'), 'public.nuvoor_personal_sesion(p_cuenta, p_aparato)', 'public.nuvoor_pin_sesion(p_cuenta, p_aparato)');
    if f.proname = 'nuvoor_qr_token_estado' then
      d := replace(d, 'coalesce(v_nombre, ''Alguien'')', 'coalesce(v_nombre, (select x.nombre from public.nuvoor_pin_activos(p_cuenta) x where x.persona = t.persona limit 1), ''Alguien'')');
    end if;
    execute d;
  end loop;
end $$;

-- El nombre en la revisión de checadas (SQL 64) sólo se buscaba en rest_equipo: ahora, si ahí no está, sale de la lista común (Health y los que vengan).
do $$ begin
  if to_regprocedure('public.nuvoor_seguro_nombre(uuid, text)') is not null then
    execute $f$create or replace function public.nuvoor_seguro_nombre(p_cuenta uuid, p_persona text)
      returns text language sql stable security definer set search_path = public as $q$
        select coalesce((select nullif(btrim(d.cuerpo->>'nombre'), '') from public.documentos d where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo'
                          and d.cuerpo->>'id' = p_persona limit 1),
                        (select x.nombre from public.nuvoor_pin_activos(p_cuenta) x where x.persona = p_persona limit 1), 'Sin nombre')
      $q$
    $f$;
    revoke all on function public.nuvoor_seguro_nombre(uuid, text) from public, anon, authenticated;
  end if;
end $$;

-- Un PIN libre al azar, para el botón «Poner uno libre».
create or replace function public.nuvoor_pin_libre(p_cuenta uuid, p_aparato text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_largo integer; p text; i integer;
begin
  perform public.nuvoor_pin_exige_gerencia(p_cuenta, p_aparato);
  select public.nuvoor_pin_largo(p_cuenta) into v_largo;
  for i in 1..200 loop
    p := lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % (10 ^ v_largo)::bigint)::text, v_largo, '0');
    if not public.nuvoor_pin_debil(p) and not public.nuvoor_pin_ocupado(p_cuenta, '', p) then return jsonb_build_object('ok', true, 'pin', p); end if;
  end loop;
  return jsonb_build_object('ok', false, 'error', 'No encontré uno libre. Sube el número de dígitos.');
end $$;

-- Lo que ve gerencia: quién tiene PIN, quién lo repite y si alguien ha estado probando. Nunca el PIN ni su huella.
create or replace function public.nuvoor_pin_equipo(p_cuenta uuid, p_aparato text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_largo integer;
begin
  perform public.nuvoor_pin_modo(p_cuenta);
  perform public.nuvoor_pin_exige_gerencia(p_cuenta, p_aparato);
  select public.nuvoor_pin_largo(p_cuenta) into v_largo;
  return jsonb_build_object('ok', true, 'largo', v_largo, 'sinCamara', public.nuvoor_pin_sin_camara(p_cuenta),
    'personas', coalesce((select jsonb_agg(jsonb_build_object('persona', a.persona, 'nombre', a.nombre, 'rol', a.rol, 'noCheca', exists (select 1 from public.nuvoor_pin_config c where c.cuenta_id = p_cuenta and a.persona = any(c.no_checan)),
        'estado', case when p.persona is null then 'sin' when cardinality(r.con) > 0 then 'repetido' when p.letras or (p.largo is not null and p.largo <> v_largo) then 'largo' when p.clave is null then 'viejo' else 'listo' end,
        'con', to_jsonb(r.con)) order by lower(a.nombre))
      from public.nuvoor_pin_activos(p_cuenta) a left join public.nuvoor_pines p on p.cuenta_id = p_cuenta and p.persona = a.persona
      left join lateral (select coalesce(array_agg(b.nombre order by b.nombre), '{}') con from public.nuvoor_pines q join public.nuvoor_pin_activos(p_cuenta) b on b.persona = q.persona
                          where q.cuenta_id = p_cuenta and q.persona <> a.persona and p.legado is not null and q.legado = p.legado) r on true), '[]'::jsonb),
    'intentos', (select count(*) from public.nuvoor_pin_intentos where cuenta_id = p_cuenta and nivel > 0 and ultimo > now() - interval '24 hours'));
end $$;

create or replace function public.nuvoor_pin_ajustes(p_cuenta uuid, p_aparato text, p_datos jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.nuvoor_pin_modo(p_cuenta);
  perform public.nuvoor_pin_exige_gerencia(p_cuenta, p_aparato);
  if p_datos ? 'largo' and coalesce(p_datos->>'largo', '') !~ '^[4-8]$' then raise exception 'El PIN lleva de 4 a 8 números.' using errcode = '22023'; end if;
  if p_datos ? 'sinCamara' and coalesce(p_datos->>'sinCamara', '') not in ('revisar', 'exigir') then raise exception 'Escoge una regla para cuando no hay cámara.' using errcode = '22023'; end if;
  insert into public.nuvoor_pin_config(cuenta_id) values (p_cuenta) on conflict do nothing;
  update public.nuvoor_pin_config set largo = coalesce((p_datos->>'largo')::smallint, largo), sin_camara = coalesce(p_datos->>'sinCamara', sin_camara), actualizado = now() where cuenta_id = p_cuenta;
  if jsonb_typeof(p_datos->'noCheca') = 'object' then
    update public.nuvoor_pin_config set no_checan = array_remove(no_checan, p_datos->'noCheca'->>'persona') || case when p_datos->'noCheca'->>'valor' = 'true' then array[left(p_datos->'noCheca'->>'persona', 120)] else '{}'::text[] end
     where cuenta_id = p_cuenta;
  end if;
  return public.nuvoor_pin_equipo(p_cuenta, p_aparato);
end $$;

-- ---------- Permisos ----------
do $$ declare f text; begin
  foreach f in array array['nuvoor_pin_disponible()', 'nuvoor_pin_estado(uuid,text,text)', 'nuvoor_pin_entra(uuid,text,text,text,text)', 'nuvoor_pin_adentro(uuid,text,text)', 'nuvoor_pin_abre(uuid,text,uuid,boolean)',
    'nuvoor_pin_checa(uuid,text,uuid,text,text,text)', 'nuvoor_pin_deshace(uuid,text,uuid)', 'nuvoor_pin_atrasadas(uuid,text,text,jsonb)', 'nuvoor_pin_guarda(uuid,text,text,text,uuid)',
    'nuvoor_pin_quita(uuid,text,text)', 'nuvoor_pin_terminal(uuid,text,text,boolean,text)', 'nuvoor_pin_libre(uuid,text)', 'nuvoor_pin_equipo(uuid,text)', 'nuvoor_pin_ajustes(uuid,text,jsonb)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '100 · PIN único' as migracion, public.nuvoor_pin_disponible() as listo,
       (select case when respaldo is null then 'en el cajón cifrado' else 'en la base (este servidor no tiene cajón cifrado)' end from public.nuvoor_pin_llavero) as llave,
       (select count(*) from public.nuvoor_pines) as pines_que_siguen_sirviendo,
       (select count(*) from (select 1 from public.nuvoor_pines where legado is not null group by cuenta_id, legado having count(*) > 1) r) as pin_repetidos_por_revisar;
