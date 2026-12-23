-- ============================================================
--  88 · NUVOOR IA: NOMBRE DEL ASISTENTE, CATÁLOGO DESDE EXCEL Y CITAS
--  23 dic 2026. Correr después del 87. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Mejoras que pidió Carlos (23 dic 2026) antes de pasar a main:
--   1. «Como tú» puede tomar como ejemplo los mensajes que el dueño ya mandó.
--   2. El asistente tiene el nombre que el negocio elija. Si un cliente
--      pregunta en serio, dice que es un asistente automático y ofrece pasar
--      con una persona: nunca dice que es humano.
--   3. El catálogo se carga de una vez con un Excel (la misma plantilla y el
--      mismo lector de «Importar artículos» de Nuvoor). Sólo se guarda lo que
--      sirve para vender: nombre, categoría, precio de venta y detalles.
--      Nunca costos ni existencias.
--   4. Citas para los giros que agendan: el dueño las activa, la IA ofrece
--      horarios libres dentro del horario del negocio y agenda, desde
--      cualquier red. Nunca empalma dos citas.
--   5. Calendario del negocio (Google, Outlook, Apple): las citas salen en
--      su calendario con una liga privada, y lo que ya tiene ocupado en ese
--      calendario no se ofrece. Sin llaves de Google: se usa la dirección
--      privada en formato iCal que da cada calendario.
--  Después de correrlo hay que volver a publicar la función nuvoor-ia.
-- ============================================================

begin;

create or replace function public.nuvoor_ia_catalogo_citas_disponible()
returns boolean language sql immutable as $$ select true $$;

-- ---------- 1 y 2. Personalidad con nombre ----------
create or replace function public.nexus_ia_limpia_personalidad(p jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare v jsonb := coalesce(p, '{}'::jsonb); e text; k text; n numeric; o jsonb;
begin
  if jsonb_typeof(v) <> 'object' then raise exception 'La personalidad no es válida.' using errcode = '22023'; end if;
  e := coalesce(v->>'estilo', 'cercano');
  if e not in ('cercano','formal','divertido','propio') then raise exception 'Elige un estilo de la lista.' using errcode = '22023'; end if;
  o := jsonb_build_object('estilo', e);
  foreach k in array array['formalidad','humor','largo','iniciativa'] loop
    if v ? k then
      if jsonb_typeof(v->k) <> 'number' then raise exception 'Las barras van de 0 a 100.' using errcode = '22023'; end if;
      n := (v->>k)::numeric;
      if n < 0 or n > 100 then raise exception 'Las barras van de 0 a 100.' using errcode = '22023'; end if;
      o := o || jsonb_build_object(k, round(n)::int);
    end if;
  end loop;
  foreach k in array array['usa','nunca','pasa'] loop
    if v ? k then o := o || jsonb_build_object(k, left(btrim(coalesce(v->>k, '')), 300)); end if;
  end loop;
  if v ? 'ejemplos' then o := o || jsonb_build_object('ejemplos', left(btrim(coalesce(v->>'ejemplos', '')), 800)); end if;
  if v ? 'nombre' then
    if length(btrim(coalesce(v->>'nombre', ''))) > 40 then raise exception 'El nombre del asistente es muy largo.' using errcode = '22023'; end if;
    o := o || jsonb_build_object('nombre', btrim(coalesce(v->>'nombre', '')));
  end if;
  return o;
end $$;

-- Los últimos mensajes que mandó el dueño, para usarlos como ejemplo de cómo escribe.
create or replace function public.nexus_ia_mis_mensajes(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño usa sus mensajes como ejemplo.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(t.texto order by t.creado desc) from (
    select m.texto, m.creado from public.nexus_mensajes m
     where m.negocio_id = p_negocio and m.de = 'persona' and m.autor = auth.uid() and m.estado <> 'fallo'
       and length(m.texto) between 12 and 400 and not (m.media ? 'cotizacion') and not (m.media ? 'mockup')
     order by m.creado desc limit 12) t), '[]'::jsonb);
end $$;

-- ---------- 3. Catálogo desde Excel ----------
-- Categoría de cada pieza: Mi negocio agrupa por ella.
alter table public.nexus_base add column if not exists categoria text not null default '' check (length(categoria) <= 60);

create or replace function public.nexus_base_de(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then
    raise exception 'No tienes acceso a ese negocio.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', b.id, 'tipo', b.tipo, 'titulo', b.titulo, 'detalle', b.detalle, 'categoria', b.categoria,
                                        'precio', b.precio, 'claves', b.claves, 'orden', b.orden, 'activo', b.activo, 'actualizado', b.actualizado)
                     order by b.tipo, b.categoria, b.orden, b.titulo)
      from public.nexus_base b where b.negocio_id = p_negocio), '[]'::jsonb);
end $$;

-- Cambiar la categoría de una pieza (el formulario la manda después de guardar).
create or replace function public.nexus_ia_pieza_categoria(p_id uuid, p_categoria text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_neg uuid;
begin
  select negocio_id into v_neg from public.nexus_base where id = p_id;
  if v_neg is null or not public.nexus_ia_soy_dueno(v_neg) then raise exception 'Sólo el dueño cambia lo que Nuvoor IA sabe del negocio.' using errcode = '42501'; end if;
  update public.nexus_base set categoria = left(btrim(coalesce(p_categoria, '')), 60), actualizado = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;
-- Hasta 2,000 piezas por negocio (antes 500), para que quepa un catálogo completo.
create or replace function public.nexus_guarda_pieza(
  p_negocio uuid, p_id uuid, p_tipo text, p_titulo text, p_detalle text, p_precio numeric, p_claves text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_titulo text := left(btrim(coalesce(p_titulo,'')), 120);
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then
    raise exception 'Sólo el dueño cambia lo que Nuvoor IA sabe del negocio.' using errcode = '42501';
  end if;
  if p_tipo not in ('producto','servicio','paquete','fecha','regla','respuesta','saludo') then
    raise exception 'Ese tipo de pieza no existe.' using errcode = '22023';
  end if;
  if v_titulo = '' then raise exception 'Escribe el nombre o la pregunta.' using errcode = '22023'; end if;
  if p_precio is not null and p_precio < 0 then raise exception 'El precio no puede ser negativo.' using errcode = '22023'; end if;
  if p_id is null then
    if (select count(*) from public.nexus_base where negocio_id = p_negocio) >= 2000 then
      raise exception 'Llegaste a 2,000 piezas. Junta algunas o borra las que ya no uses.' using errcode = '22023';
    end if;
    insert into public.nexus_base(negocio_id, tipo, titulo, detalle, precio, claves, orden)
    values (p_negocio, p_tipo, v_titulo, left(coalesce(p_detalle,''), 1000), p_precio, left(btrim(coalesce(p_claves,'')), 300),
            coalesce((select max(orden) + 1 from public.nexus_base where negocio_id = p_negocio and tipo = p_tipo), 0))
    returning id into v_id;
  else
    update public.nexus_base
       set tipo = p_tipo, titulo = v_titulo, detalle = left(coalesce(p_detalle,''), 1000), precio = p_precio,
           claves = left(btrim(coalesce(p_claves,'')), 300), actualizado = now()
     where id = p_id and negocio_id = p_negocio
    returning id into v_id;
    if v_id is null then raise exception 'No encontré esa pieza.' using errcode = '22023'; end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- p: [{tipo, titulo, precio, detalle, claves}]. Se cruza por nombre: si ya existe se actualiza, si no se agrega.
-- Sólo entran esas cinco cosas: un costo u otra columna que llegue se ignora.
create or replace function public.nexus_ia_importa_base(p_negocio uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; v_t text; v_tipo text; v_pr numeric; v_id uuid; v_nuevos int := 0; v_act int := 0; v_total int;
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño carga el catálogo.' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p, '[]'::jsonb)) <> 'array' then raise exception 'El catálogo no es una lista.' using errcode = '22023'; end if;
  if jsonb_array_length(p) > 2000 then raise exception 'Son más de 2,000 artículos. Divide el archivo.' using errcode = '22023'; end if;
  select count(*) into v_total from public.nexus_base where negocio_id = p_negocio;
  for x in select value from jsonb_array_elements(p) loop
    v_t := left(btrim(coalesce(x->>'titulo', '')), 120);
    if v_t = '' then continue; end if;
    v_tipo := case when x->>'tipo' = 'servicio' then 'servicio' else 'producto' end;
    v_pr := case when coalesce(x->>'precio', '') ~ '^[0-9]+(\.[0-9]+)?$' then (x->>'precio')::numeric else null end;
    select id into v_id from public.nexus_base where negocio_id = p_negocio and tipo in ('producto','servicio','paquete') and lower(titulo) = lower(v_t) limit 1;
    if v_id is not null then
      update public.nexus_base set precio = coalesce(v_pr, precio),
             categoria = case when coalesce(x->>'categoria', '') <> '' then left(btrim(x->>'categoria'), 60) else categoria end,
             detalle = case when coalesce(x->>'detalle', '') <> '' then left(x->>'detalle', 1000) else detalle end,
             claves = case when coalesce(x->>'claves', '') <> '' then left(btrim(x->>'claves'), 300) else claves end,
             activo = true, actualizado = now()
       where id = v_id;
      v_act := v_act + 1;
    else
      if v_total >= 2000 then raise exception 'Llegaste a 2,000 piezas. Junta algunas o borra las que ya no uses.' using errcode = '22023'; end if;
      insert into public.nexus_base(negocio_id, tipo, titulo, detalle, precio, claves, orden, categoria)
      values (p_negocio, v_tipo, v_t, left(coalesce(x->>'detalle', ''), 1000), v_pr, left(btrim(coalesce(x->>'claves', '')), 300), v_total,
              left(btrim(coalesce(x->>'categoria', '')), 60));
      v_total := v_total + 1; v_nuevos := v_nuevos + 1;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'nuevos', v_nuevos, 'actualizados', v_act);
end $$;

-- ---------- 4. Citas ----------
alter table public.nexus_negocios add column if not exists citas jsonb not null default '{}'::jsonb;   -- {"activo":true,"minutos":30,"anticipacion":2,"servicios":"…"}
create table if not exists public.nexus_citas (
  id          uuid        primary key default gen_random_uuid(),
  negocio_id  uuid        not null references public.nexus_negocios(id) on delete cascade,
  platica_id  uuid        references public.nexus_platicas(id) on delete set null,
  cliente     text        not null default '' check (length(cliente) <= 80),
  inicio      timestamptz not null,
  minutos     int         not null default 30 check (minutos between 5 and 480),
  servicio    text        not null default '' check (length(servicio) <= 120),
  notas       text        not null default '' check (length(notas) <= 500),
  estado      text        not null default 'agendada' check (estado in ('agendada','confirmada','cancelada','asistio','no_vino')),
  hecha_por   text        not null default 'persona' check (hecha_por in ('persona','ia')),
  creado_por  uuid,
  creado      timestamptz not null default now()
);
create index if not exists nexus_citas_negocio_idx on public.nexus_citas(negocio_id, inicio);
-- Calendario del negocio. cal_url es secreta: sólo la lee la función. cal_token es la liga privada de salida.
alter table public.nexus_negocios add column if not exists cal_url text check (cal_url is null or length(cal_url) <= 1000);
alter table public.nexus_negocios add column if not exists cal_token text;
alter table public.nexus_negocios add column if not exists cal_sincronizado timestamptz;
alter table public.nexus_negocios add column if not exists cal_error text not null default '' check (length(cal_error) <= 200);
create unique index if not exists nexus_negocios_cal_token_idx on public.nexus_negocios(cal_token) where cal_token is not null;
create table if not exists public.nexus_cal_ocupado (
  negocio_id uuid        not null references public.nexus_negocios(id) on delete cascade,
  inicio     timestamptz not null,
  fin        timestamptz not null check (fin > inicio)
);
create index if not exists nexus_cal_ocupado_idx on public.nexus_cal_ocupado(negocio_id, inicio);
alter table public.nexus_cal_ocupado enable row level security;
revoke all on table public.nexus_cal_ocupado from anon, authenticated;
alter table public.nexus_citas enable row level security;
revoke all on table public.nexus_citas from anon, authenticated;

create or replace function public.nexus_ia_citas_config(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  return (select jsonb_build_object('activo', coalesce((citas->>'activo')::boolean, false), 'minutos', coalesce((citas->>'minutos')::int, 30),
                  'anticipacion', coalesce((citas->>'anticipacion')::int, 2), 'servicios', coalesce(citas->>'servicios', ''),
                  'horario', horario, 'horario_activo', horario_activo,
                  'calendario', cal_url is not null, 'cal_host', case when cal_url is null then '' else substring(cal_url from '^https://([^/]+)') end,
                  'cal_sincronizado', cal_sincronizado, 'cal_error', cal_error,
                  'cal_token', case when public.nexus_ia_soy_dueno(p_negocio) then cal_token else null end)
            from public.nexus_negocios where id = p_negocio);
end $$;

create or replace function public.nexus_ia_guarda_citas(p_negocio uuid, p_activo boolean, p_minutos int, p_anticipacion int, p_servicios text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño cambia las citas.' using errcode = '42501'; end if;
  if coalesce(p_minutos, 0) not in (15, 20, 30, 45, 60, 90, 120) then raise exception 'Elige cuánto dura cada cita.' using errcode = '22023'; end if;
  if coalesce(p_anticipacion, -1) not between 0 and 72 then raise exception 'La anticipación va de 0 a 72 horas.' using errcode = '22023'; end if;
  update public.nexus_negocios set citas = jsonb_build_object('activo', coalesce(p_activo, false), 'minutos', p_minutos,
         'anticipacion', p_anticipacion, 'servicios', left(btrim(coalesce(p_servicios, '')), 300)) where id = p_negocio;
  return jsonb_build_object('ok', true);
end $$;

-- Horarios libres de los próximos 7 días dentro del horario del negocio (sin horario: lunes a sábado de 9 a 18).
create or replace function public.nexus_ia_libres_de(p_negocio uuid, p_max int default 12)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios; v_min int; v_ant int; v_hoy date; d int; h jsonb; t timestamp; v_fin timestamp; v_ini timestamptz; v_out jsonb := '[]'::jsonb; v_n int := 0;
begin
  select * into n from public.nexus_negocios where id = p_negocio;
  if n.id is null or not coalesce((n.citas->>'activo')::boolean, false) then return '[]'::jsonb; end if;
  v_min := coalesce((n.citas->>'minutos')::int, 30); v_ant := coalesce((n.citas->>'anticipacion')::int, 2);
  v_hoy := (now() at time zone n.zona)::date;
  for d in 0..20 loop
    h := case when n.horario <> '{}'::jsonb then n.horario -> extract(isodow from v_hoy + d)::int::text
              when extract(isodow from v_hoy + d) <= 6 then '{"de":"09:00","a":"18:00"}'::jsonb else null end;
    continue when h is null or coalesce(h->>'de', '') = '' or coalesce(h->>'a', '') = '';
    t := (v_hoy + d) + (h->>'de')::time; v_fin := (v_hoy + d) + (h->>'a')::time;
    while t + make_interval(mins => v_min) <= v_fin loop
      v_ini := t at time zone n.zona;
      if v_ini >= now() + make_interval(hours => v_ant)
         and not exists (select 1 from public.nexus_citas c where c.negocio_id = p_negocio and c.estado in ('agendada','confirmada')
                          and c.inicio < v_ini + make_interval(mins => v_min) and c.inicio + make_interval(mins => c.minutos) > v_ini)
         and not exists (select 1 from public.nexus_cal_ocupado o where o.negocio_id = p_negocio
                          and o.inicio < v_ini + make_interval(mins => v_min) and o.fin > v_ini) then
        v_out := v_out || to_jsonb(to_char(t, 'YYYY-MM-DD"T"HH24:MI'));
        v_n := v_n + 1; exit when v_n >= p_max;
      end if;
      t := t + make_interval(mins => v_min);
    end loop;
    exit when v_n >= p_max;
  end loop;
  return v_out;
end $$;

create or replace function public.nexus_ia_citas(p_negocio uuid, p_desde date, p_dias int default 7)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_zona text;
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  select zona into v_zona from public.nexus_negocios where id = p_negocio;
  return jsonb_build_object('zona', v_zona, 'libres', public.nexus_ia_libres_de(p_negocio, 150),
    'citas', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'platica_id', c.platica_id, 'cliente', c.cliente,
                 'inicio', to_char(c.inicio at time zone v_zona, 'YYYY-MM-DD"T"HH24:MI'), 'minutos', c.minutos, 'servicio', c.servicio,
                 'notas', c.notas, 'estado', c.estado, 'hecha_por', c.hecha_por,
                 'red', (select k.red from public.nexus_platicas pl join public.nexus_canales k on k.id = pl.canal_id where pl.id = c.platica_id)) order by c.inicio)
       from public.nexus_citas c where c.negocio_id = p_negocio
        and c.inicio >= (coalesce(p_desde, (now() at time zone v_zona)::date)::timestamp at time zone v_zona)
        and c.inicio < ((coalesce(p_desde, (now() at time zone v_zona)::date) + greatest(1, least(coalesce(p_dias, 7), 62)))::timestamp at time zone v_zona)), '[]'::jsonb));
end $$;

-- Agendar (equipo). p_inicio en hora local del negocio, como «2026-12-24T10:30».
create or replace function public.nexus_ia_agenda(p_negocio uuid, p_platica uuid, p_inicio text, p_minutos int, p_servicio text, p_notas text, p_cliente text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n public.nexus_negocios; p public.nexus_platicas; v_ini timestamptz; v_min int; v_id uuid;
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  if p_platica is not null then p := public.nexus_ia_platica_mia(p_platica);
    if p.negocio_id <> p_negocio then raise exception 'Esa plática no es de este negocio.' using errcode = '42501'; end if; end if;
  select * into n from public.nexus_negocios where id = p_negocio;
  if coalesce(p_inicio, '') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then raise exception 'Escribe el día y la hora.' using errcode = '22023'; end if;
  v_ini := p_inicio::timestamp at time zone n.zona;
  v_min := coalesce(p_minutos, (n.citas->>'minutos')::int, 30);
  if v_min not between 5 and 480 then raise exception 'La duración no es válida.' using errcode = '22023'; end if;
  if exists (select 1 from public.nexus_citas c where c.negocio_id = p_negocio and c.estado in ('agendada','confirmada')
              and c.inicio < v_ini + make_interval(mins => v_min) and c.inicio + make_interval(mins => c.minutos) > v_ini) then
    raise exception 'Ya hay una cita a esa hora.' using errcode = '22023'; end if;
  if exists (select 1 from public.nexus_cal_ocupado o where o.negocio_id = p_negocio and o.inicio < v_ini + make_interval(mins => v_min) and o.fin > v_ini) then
    raise exception 'Tu calendario ya tiene algo a esa hora.' using errcode = '22023'; end if;
  insert into public.nexus_citas(negocio_id, platica_id, cliente, inicio, minutos, servicio, notas, creado_por)
  values (p_negocio, p.id, left(coalesce(nullif(btrim(p_cliente), ''), p.nombre, ''), 80), v_ini, v_min, left(btrim(coalesce(p_servicio, '')), 120),
          left(btrim(coalesce(p_notas, '')), 500), auth.uid())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.nexus_ia_cita_estado(p_cita uuid, p_estado text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.nexus_citas;
begin
  select * into c from public.nexus_citas where id = p_cita;
  if c.id is null or public.nexus_rol(c.negocio_id) is null then raise exception 'No tienes acceso a esa cita.' using errcode = '42501'; end if;
  if coalesce(p_estado, '') not in ('agendada','confirmada','cancelada','asistio','no_vino') then raise exception 'Ese estado no existe.' using errcode = '22023'; end if;
  update public.nexus_citas set estado = p_estado where id = c.id;
  return jsonb_build_object('ok', true);
end $$;

-- Conectar o quitar el calendario del negocio (dirección privada en formato iCal).
create or replace function public.nexus_ia_guarda_calendario(p_negocio uuid, p_url text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v text := btrim(coalesce(p_url, ''));
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño conecta el calendario.' using errcode = '42501'; end if;
  if v = '' then
    update public.nexus_negocios set cal_url = null, cal_sincronizado = null, cal_error = '' where id = p_negocio;
    delete from public.nexus_cal_ocupado where negocio_id = p_negocio;
    return jsonb_build_object('ok', true, 'calendario', false);
  end if;
  v := regexp_replace(v, '^webcals?://', 'https://');
  if v !~ '^https://(calendar\.google\.com|outlook\.office365\.com|outlook\.live\.com|outlook\.office\.com|p[0-9]+-caldav\.icloud\.com|calendar\.zoho\.com)/[^\s]+$' then
    raise exception 'Pega la dirección privada en formato iCal de Google Calendar, Outlook o Apple.' using errcode = '22023';
  end if;
  update public.nexus_negocios set cal_url = v, cal_sincronizado = null, cal_error = '' where id = p_negocio;
  return jsonb_build_object('ok', true, 'calendario', true);
end $$;

-- Liga privada para ver las citas en tu calendario. Crear una nueva apaga la anterior.
create or replace function public.nexus_ia_liga_calendario(p_negocio uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño crea la liga del calendario.' using errcode = '42501'; end if;
  update public.nexus_negocios set cal_token = v where id = p_negocio;
  return jsonb_build_object('ok', true, 'token', v);
end $$;

-- Para la función: el calendario que hay que leer.
create or replace function public.nexus_ia_cal_de(p_negocio uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('url', cal_url, 'zona', zona, 'sincronizado', cal_sincronizado) from public.nexus_negocios where id = p_negocio
$$;
-- Para la función: lo ocupado del calendario en los próximos días (reemplaza lo anterior).
create or replace function public.nexus_ia_guarda_ocupado(p_negocio uuid, p jsonb, p_error text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; n int := 0;
begin
  if coalesce(p_error, '') <> '' then
    update public.nexus_negocios set cal_error = left(p_error, 200), cal_sincronizado = now() where id = p_negocio;
    return jsonb_build_object('ok', false);
  end if;
  delete from public.nexus_cal_ocupado where negocio_id = p_negocio;
  for x in select value from jsonb_array_elements(coalesce(p, '[]'::jsonb)) limit 2000 loop
    begin
      insert into public.nexus_cal_ocupado(negocio_id, inicio, fin) values (p_negocio, (x->>'inicio')::timestamptz, (x->>'fin')::timestamptz);
      n := n + 1;
    exception when others then null;
    end;
  end loop;
  update public.nexus_negocios set cal_sincronizado = now(), cal_error = '' where id = p_negocio;
  return jsonb_build_object('ok', true, 'ocupados', n);
end $$;
-- Para la función: las citas que salen en la liga privada.
create or replace function public.nexus_ia_cal_feed(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nombre', n.nombre, 'citas', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'inicio', c.inicio, 'minutos', c.minutos,
           'servicio', c.servicio, 'cliente', c.cliente, 'estado', c.estado, 'notas', c.notas)) from public.nexus_citas c
          where c.negocio_id = n.id and c.estado in ('agendada','confirmada') and c.inicio > now() - interval '30 days'), '[]'::jsonb))
    from public.nexus_negocios n where p_token is not null and length(p_token) >= 32 and n.cal_token = p_token
$$;

-- Para la función: si las citas están activas, qué horarios puede ofrecer la IA.
create or replace function public.nexus_ia_citas_servicio(p_negocio uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('activo', coalesce((citas->>'activo')::boolean, false), 'minutos', coalesce((citas->>'minutos')::int, 30),
         'servicios', coalesce(citas->>'servicios', ''), 'libres', public.nexus_ia_libres_de(p_negocio, 12))
    from public.nexus_negocios where id = p_negocio
$$;

-- La IA agenda sólo un horario que siga libre.
create or replace function public.nexus_ia_agenda_ia(p_platica uuid, p_inicio text, p_servicio text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas; n public.nexus_negocios; v_id uuid;
begin
  select * into p from public.nexus_platicas where id = p_platica;
  if p.id is null then raise exception 'plática no encontrada' using errcode = '22023'; end if;
  select * into n from public.nexus_negocios where id = p.negocio_id;
  if not (public.nexus_ia_libres_de(n.id, 200) ? coalesce(p_inicio, '')) then return jsonb_build_object('ok', false, 'motivo', 'ocupado'); end if;
  insert into public.nexus_citas(negocio_id, platica_id, cliente, inicio, minutos, servicio, hecha_por)
  values (n.id, p.id, left(p.nombre, 80), p_inicio::timestamp at time zone n.zona, coalesce((n.citas->>'minutos')::int, 30),
          left(btrim(coalesce(p_servicio, '')), 120), 'ia')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

revoke all on function public.nexus_ia_mis_mensajes(uuid)                                       from public;
revoke all on function public.nexus_ia_importa_base(uuid, jsonb)                                from public;
revoke all on function public.nexus_ia_pieza_categoria(uuid, text)                              from public;
revoke all on function public.nexus_ia_citas_config(uuid)                                       from public;
revoke all on function public.nexus_ia_guarda_citas(uuid, boolean, int, int, text)              from public;
revoke all on function public.nexus_ia_libres_de(uuid, int)                                     from public;
revoke all on function public.nexus_ia_citas(uuid, date, int)                                   from public;
revoke all on function public.nexus_ia_agenda(uuid, uuid, text, int, text, text, text)          from public;
revoke all on function public.nexus_ia_cita_estado(uuid, text)                                  from public;
revoke all on function public.nexus_ia_citas_servicio(uuid)                                     from public;
revoke all on function public.nexus_ia_agenda_ia(uuid, text, text)                              from public;
revoke all on function public.nexus_ia_guarda_calendario(uuid, text)                            from public;
revoke all on function public.nexus_ia_liga_calendario(uuid)                                    from public;
revoke all on function public.nexus_ia_cal_de(uuid)                                             from public;
revoke all on function public.nexus_ia_guarda_ocupado(uuid, jsonb, text)                        from public;
revoke all on function public.nexus_ia_cal_feed(text)                                           from public;
grant execute on function public.nuvoor_ia_catalogo_citas_disponible()                           to anon, authenticated;
grant execute on function public.nexus_guarda_pieza(uuid, uuid, text, text, text, numeric, text)  to authenticated;
grant execute on function public.nexus_ia_mis_mensajes(uuid)                                     to authenticated;
grant execute on function public.nexus_ia_importa_base(uuid, jsonb)                              to authenticated;
grant execute on function public.nexus_ia_pieza_categoria(uuid, text)                            to authenticated;
grant execute on function public.nexus_ia_citas_config(uuid)                                     to authenticated;
grant execute on function public.nexus_ia_guarda_citas(uuid, boolean, int, int, text)            to authenticated;
grant execute on function public.nexus_ia_citas(uuid, date, int)                                 to authenticated;
grant execute on function public.nexus_ia_agenda(uuid, uuid, text, int, text, text, text)        to authenticated;
grant execute on function public.nexus_ia_cita_estado(uuid, text)                                to authenticated;
-- Sólo la función nuvoor-ia (llave de servicio):
grant execute on function public.nexus_ia_citas_servicio(uuid)                                   to service_role;
grant execute on function public.nexus_ia_agenda_ia(uuid, text, text)                            to service_role;
grant execute on function public.nexus_ia_cal_de(uuid)                                           to service_role;
grant execute on function public.nexus_ia_guarda_ocupado(uuid, jsonb, text)                      to service_role;
grant execute on function public.nexus_ia_cal_feed(text)                                         to service_role;
grant execute on function public.nexus_ia_guarda_calendario(uuid, text)                          to authenticated;
grant execute on function public.nexus_ia_liga_calendario(uuid)                                  to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '88 · Nuvoor IA: nombre, catálogo y citas' as migracion, public.nuvoor_ia_catalogo_citas_disponible() as listo,
       (select count(*) from public.nexus_citas) as citas;
