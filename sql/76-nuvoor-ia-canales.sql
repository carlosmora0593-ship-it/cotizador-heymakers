-- ============================================================
--  76 · NUVOOR IA: CANALES DE META, PLÁTICAS, MENSAJES Y COTIZACIONES
--  22 dic 2026. Correr después del 75 (Nuvoor IA privado). Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (22 dic 2026): «quiero la versión completa para empezar
--  a hacer pruebas y conectarlo con Meta y WhatsApp».
--
--  Qué agrega:
--   1. nexus_canales: los WhatsApp, Messenger e Instagram de cada negocio.
--      Sólo guarda ids públicos de Meta (número, página, cuenta).
--   2. nexus_canal_llaves: la llave de cada canal, CIFRADA por la función
--      nuvoor-ia con el secreto NUVOOR_IA_LLAVE. Nadie de la app la lee:
--      sólo la función, con la llave de servicio.
--   3. nexus_platicas y nexus_mensajes: la bandeja. Cada plática lleva su
--      etiqueta del filtro de prospectos (sólo info, prospecto, cotizado,
--      cliente) y si la IA contesta sola o ya la tomó una persona.
--   4. nexus_cotizaciones: cotizaciones con folio, precio de la base y PDF.
--      Los precios los pone la base, no la pantalla ni la IA.
--   5. Una carpeta privada «nuvoor-ia» en Storage para los PDF.
--
--  La app lee todo con funciones que revisan que la persona sea del negocio.
--  Lo que llega de Meta lo guarda la función nuvoor-ia con la llave de
--  servicio (las funciones nexus_ia_recibe… sólo las puede llamar ella).
-- ============================================================

begin;

-- ---------- 0. Ajustes nuevos del negocio ----------
alter table public.nexus_negocios add column if not exists ia_sola boolean not null default true;   -- la IA contesta sola
alter table public.nexus_negocios add column if not exists folio_cot int not null default 0;        -- último folio de cotización

-- ---------- 1. Canales ----------
create table if not exists public.nexus_canales (
  id            uuid        primary key default gen_random_uuid(),
  negocio_id    uuid        not null references public.nexus_negocios(id) on delete cascade,
  red           text        not null check (red in ('whatsapp','messenger','instagram')),
  cuenta        text        not null check (cuenta ~ '^[0-9]{1,30}$'),   -- id del número, de la página o de la cuenta de Instagram
  nombre        text        not null default '' check (length(nombre) <= 80),
  extra         jsonb       not null default '{}'::jsonb,                 -- ids de Meta que no son secretos (waba, página)
  prueba        boolean     not null default false,                       -- número de prueba de Meta (llave en los secretos)
  estado        text        not null default 'activo' check (estado in ('activo','pausado','error')),
  error         text        not null default '' check (length(error) <= 300),
  conectado_por uuid,
  ultimo_evento timestamptz,
  creado        timestamptz not null default now(),
  unique (red, cuenta)
);
create index if not exists nexus_canales_negocio_idx on public.nexus_canales(negocio_id);

create table if not exists public.nexus_canal_llaves (
  canal_id    uuid        primary key references public.nexus_canales(id) on delete cascade,
  cifrado     text        not null check (length(cifrado) between 20 and 8000),
  vence       timestamptz,
  actualizado timestamptz not null default now()
);

-- ---------- 2. Pláticas y mensajes ----------
create table if not exists public.nexus_platicas (
  id               uuid        primary key default gen_random_uuid(),
  negocio_id       uuid        not null references public.nexus_negocios(id) on delete cascade,
  canal_id         uuid        not null references public.nexus_canales(id) on delete cascade,
  contacto         text        not null check (contacto ~ '^[0-9]{1,30}$'),
  nombre           text        not null default '' check (length(nombre) <= 80),
  telefono         text        not null default '' check (length(telefono) <= 32),
  etiqueta         text        not null default 'nueva' check (etiqueta in ('nueva','solo_info','prospecto','cotizado','cliente')),
  ia_activa        boolean     not null default true,       -- false = la tomó una persona
  necesita_persona boolean     not null default false,
  motivo           text        not null default '' check (length(motivo) <= 200),
  no_leidos        int         not null default 0 check (no_leidos >= 0),
  ultimo_texto     text        not null default '' check (length(ultimo_texto) <= 200),
  ultimo_mensaje   timestamptz not null default now(),
  ultimo_cliente   timestamptz,                             -- para la ventana de 24 horas de Meta
  contada_mes      date,                                    -- ya contó como plática este mes
  creado           timestamptz not null default now(),
  unique (canal_id, contacto)
);
create index if not exists nexus_platicas_negocio_idx on public.nexus_platicas(negocio_id, ultimo_mensaje desc);

create table if not exists public.nexus_mensajes (
  id           uuid        primary key default gen_random_uuid(),
  platica_id   uuid        not null references public.nexus_platicas(id) on delete cascade,
  negocio_id   uuid        not null references public.nexus_negocios(id) on delete cascade,
  de           text        not null check (de in ('cliente','ia','filtro','base','persona')),
  clase        text        not null default 'texto' check (length(clase) <= 20),
  texto        text        not null default '' check (length(texto) <= 4096),
  media        jsonb       not null default '{}'::jsonb,
  estado       text        not null default 'recibido' check (estado in ('recibido','pendiente','enviado','entregado','leido','fallo','retenido')),
  error        text        not null default '' check (length(error) <= 300),
  id_meta      text        check (id_meta is null or length(id_meta) <= 200),
  autor        uuid,
  autor_nombre text        not null default '' check (length(autor_nombre) <= 60),
  creado       timestamptz not null default now()
);
create unique index if not exists nexus_mensajes_id_meta_idx on public.nexus_mensajes(id_meta) where id_meta is not null;
create index if not exists nexus_mensajes_platica_idx on public.nexus_mensajes(platica_id, creado);

-- ---------- 3. Cotizaciones ----------
create table if not exists public.nexus_cotizaciones (
  id          uuid          primary key default gen_random_uuid(),
  negocio_id  uuid          not null references public.nexus_negocios(id) on delete cascade,
  platica_id  uuid          references public.nexus_platicas(id) on delete set null,
  folio       text          not null,
  cliente     text          not null default '' check (length(cliente) <= 80),
  partidas    jsonb         not null,
  subtotal    numeric(12,2) not null check (subtotal >= 0),
  iva         numeric(12,2) not null check (iva >= 0),
  total       numeric(12,2) not null check (total >= 0),
  notas       text          not null default '' check (length(notas) <= 500),
  hecha_por   text          not null default 'persona' check (hecha_por in ('persona','ia')),
  estado      text          not null default 'lista' check (estado in ('lista','enviada','fallo')),
  pdf_ruta    text          not null default '' check (length(pdf_ruta) <= 200),
  creado_por  uuid,
  creado      timestamptz   not null default now(),
  unique (negocio_id, folio)
);

-- ---------- 4. Nadie lee las tablas directo ----------
alter table public.nexus_canales      enable row level security;
alter table public.nexus_canal_llaves enable row level security;
alter table public.nexus_platicas     enable row level security;
alter table public.nexus_mensajes     enable row level security;
alter table public.nexus_cotizaciones enable row level security;
revoke all on public.nexus_canales, public.nexus_canal_llaves, public.nexus_platicas, public.nexus_mensajes, public.nexus_cotizaciones
  from public, anon, authenticated;

-- ---------- 5. Carpeta privada para los PDF (sólo si existe Storage) ----------
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets(id, name, public) values ('nuvoor-ia', 'nuvoor-ia', false) on conflict (id) do nothing;
  end if;
end $$;

-- ---------- 6. Funciones de apoyo ----------
create or replace function public.nuvoor_ia_canales_disponible()
returns boolean language sql immutable as $$ select true $$;

create or replace function public.nexus_ia_mes() returns date language sql stable
as $$ select date_trunc('month', now() at time zone 'America/Mexico_City')::date $$;

-- La plática que pide la app, si quien entró es del negocio.
create or replace function public.nexus_ia_platica_mia(p_platica uuid)
returns public.nexus_platicas language plpgsql stable security definer set search_path = public as $$
declare p public.nexus_platicas;
begin
  select * into p from public.nexus_platicas where id = p_platica;
  if p.id is null or public.nexus_rol(p.negocio_id) is null then
    raise exception 'No tienes acceso a esa plática.' using errcode = '42501';
  end if;
  return p;
end $$;

-- ---------- 7. Lo que la app lee y cambia (dueño y equipo) ----------
create or replace function public.nexus_ia_bandeja(p_negocio uuid, p_filtro text default 'todas')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios;
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  select * into n from public.nexus_negocios where id = p_negocio;
  return jsonb_build_object(
    'ia_sola', n.ia_sola,
    'canales', (select count(*) from public.nexus_canales c where c.negocio_id = p_negocio and c.estado = 'activo'),
    'cuentas', jsonb_build_object(
      'todas',     (select count(*) from public.nexus_platicas where negocio_id = p_negocio),
      'prospecto', (select count(*) from public.nexus_platicas where negocio_id = p_negocio and etiqueta in ('prospecto','cotizado')),
      'solo_info', (select count(*) from public.nexus_platicas where negocio_id = p_negocio and etiqueta = 'solo_info'),
      'persona',   (select count(*) from public.nexus_platicas where negocio_id = p_negocio and necesita_persona)),
    'platicas', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'red', c.red, 'nombre', p.nombre, 'telefono', p.telefono,
               'etiqueta', p.etiqueta, 'ia_activa', p.ia_activa, 'necesita_persona', p.necesita_persona, 'motivo', p.motivo,
               'no_leidos', p.no_leidos, 'ultimo_texto', p.ultimo_texto, 'ultimo_mensaje', p.ultimo_mensaje,
               'ultimo_cliente', p.ultimo_cliente) order by p.ultimo_mensaje desc)
        from (select * from public.nexus_platicas x
               where x.negocio_id = p_negocio
                 and (coalesce(p_filtro,'todas') = 'todas'
                      or (p_filtro = 'prospecto' and x.etiqueta in ('prospecto','cotizado'))
                      or (p_filtro = 'solo_info' and x.etiqueta = 'solo_info')
                      or (p_filtro = 'persona' and x.necesita_persona))
               order by x.ultimo_mensaje desc limit 200) p
        join public.nexus_canales c on c.id = p.canal_id), '[]'::jsonb));
end $$;

-- Los mensajes de una plática. Marca como leída.
create or replace function public.nexus_ia_mensajes(p_platica uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  update public.nexus_platicas set no_leidos = 0 where id = p.id and no_leidos > 0;
  return jsonb_build_object('platica', jsonb_build_object('id', p.id, 'nombre', p.nombre, 'telefono', p.telefono,
             'etiqueta', p.etiqueta, 'ia_activa', p.ia_activa, 'necesita_persona', p.necesita_persona, 'motivo', p.motivo,
             'ultimo_cliente', p.ultimo_cliente,
             'red', (select red from public.nexus_canales where id = p.canal_id)),
    'mensajes', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'de', m.de, 'clase', m.clase, 'texto', m.texto,
             'media', m.media - 'ruta', 'estado', m.estado, 'error', m.error, 'autor_nombre', m.autor_nombre, 'creado', m.creado) order by m.creado)
        from (select * from public.nexus_mensajes where platica_id = p.id order by creado desc limit 200) m), '[]'::jsonb),
    'cotizaciones', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'folio', c.folio, 'total', c.total, 'estado', c.estado, 'creado', c.creado) order by c.creado)
        from public.nexus_cotizaciones c where c.platica_id = p.id), '[]'::jsonb));
end $$;

-- Que la IA siga o que la tome una persona (en una plática).
create or replace function public.nexus_ia_toma(p_platica uuid, p_ia boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  update public.nexus_platicas set ia_activa = coalesce(p_ia, true), necesita_persona = false, motivo = '' where id = p.id;
  return jsonb_build_object('ok', true);
end $$;

-- Cambiar la etiqueta del filtro a mano.
create or replace function public.nexus_ia_etiqueta(p_platica uuid, p_etiqueta text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  if p_etiqueta not in ('nueva','solo_info','prospecto','cotizado','cliente') then raise exception 'Esa etiqueta no existe.' using errcode = '22023'; end if;
  update public.nexus_platicas set etiqueta = p_etiqueta where id = p.id;
  return jsonb_build_object('ok', true);
end $$;

-- Canales del negocio (sin llaves). Sólo el dueño.
create or replace function public.nexus_ia_canales(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then raise exception 'Sólo el dueño ve los canales.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'ia_sola', (select ia_sola from public.nexus_negocios where id = p_negocio),
    'es_equipo_nuvoor', coalesce(public.es_staff(), false),
    'canales', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'red', c.red, 'cuenta', c.cuenta, 'nombre', c.nombre,
                 'prueba', c.prueba, 'estado', c.estado, 'error', c.error, 'ultimo_evento', c.ultimo_evento, 'creado', c.creado,
                 'con_llave', exists (select 1 from public.nexus_canal_llaves l where l.canal_id = c.id)) order by c.creado)
       from public.nexus_canales c where c.negocio_id = p_negocio), '[]'::jsonb));
end $$;

-- La IA contesta sola (o sólo propone y una persona manda). Sólo el dueño.
create or replace function public.nexus_ia_ajusta(p_negocio uuid, p_ia_sola boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then raise exception 'Sólo el dueño cambia cómo contesta la IA.' using errcode = '42501'; end if;
  update public.nexus_negocios set ia_sola = coalesce(p_ia_sola, true) where id = p_negocio;
  return jsonb_build_object('ok', true);
end $$;

-- Pausar o quitar un canal. Sólo el dueño. Quitar borra su llave y sus pláticas.
create or replace function public.nexus_ia_canal_estado(p_canal uuid, p_estado text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_neg uuid;
begin
  select negocio_id into v_neg from public.nexus_canales where id = p_canal;
  if v_neg is null or public.nexus_rol(v_neg) is distinct from 'dueno' then raise exception 'Sólo el dueño cambia sus canales.' using errcode = '42501'; end if;
  if p_estado = 'quitar' then delete from public.nexus_canales where id = p_canal;
  elsif p_estado in ('activo','pausado') then update public.nexus_canales set estado = p_estado, error = '' where id = p_canal;
  else raise exception 'Ese estado no existe.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ¿Puede conectar canales en este negocio? (la función nuvoor-ia lo pregunta con la sesión)
create or replace function public.nexus_ia_puedo_conectar(p_negocio uuid)
returns jsonb language sql stable security definer set search_path = public
as $$ select jsonb_build_object('dueno', public.nexus_rol(p_negocio) = 'dueno', 'equipo_nuvoor', coalesce(public.es_staff(), false), 'usuario', auth.uid()) $$;

-- Una persona escribe en la plática. Deja el mensaje pendiente y regresa a dónde mandarlo.
create or replace function public.nexus_ia_prepara_envio(p_platica uuid, p_texto text, p_nombre text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica); c public.nexus_canales; v_id uuid; v_t text := btrim(coalesce(p_texto,''));
begin
  if v_t = '' then raise exception 'Escribe el mensaje.' using errcode = '22023'; end if;
  if length(v_t) > 4096 then raise exception 'El mensaje es muy largo.' using errcode = '22023'; end if;
  select * into c from public.nexus_canales where id = p.canal_id;
  if c.estado <> 'activo' then raise exception 'Ese canal está pausado. Actívalo en Canales y plan.' using errcode = '22023'; end if;
  insert into public.nexus_mensajes(platica_id, negocio_id, de, texto, estado, autor, autor_nombre)
  values (p.id, p.negocio_id, 'persona', v_t, 'pendiente', auth.uid(), left(btrim(coalesce(p_nombre,'')), 60)) returning id into v_id;
  -- Cuando una persona contesta, la IA deja de contestar esa plática.
  update public.nexus_platicas set ia_activa = false, necesita_persona = false, motivo = '', ultimo_texto = left(v_t, 200), ultimo_mensaje = now() where id = p.id;
  return jsonb_build_object('mensaje_id', v_id, 'canal_id', c.id, 'red', c.red, 'cuenta', c.cuenta, 'contacto', p.contacto, 'prueba', c.prueba, 'texto', v_t);
end $$;

-- Cotizar con precios de la base. p_partidas = [{"id": pieza, "cantidad": n}]. Regresa la cotización completa.
create or replace function public.nexus_ia_cotiza_interna(p_platica uuid, p_partidas jsonb, p_notas text, p_hecha_por text, p_usuario uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas; n public.nexus_negocios; v_part jsonb := '[]'::jsonb; v_sub numeric(12,2) := 0; v_folio text; v_id uuid;
        r record; b public.nexus_base; v_cant numeric; v_imp numeric(12,2);
begin
  select * into p from public.nexus_platicas where id = p_platica;
  if p.id is null then raise exception 'No encontré la plática.' using errcode = '22023'; end if;
  if jsonb_typeof(p_partidas) is distinct from 'array' or jsonb_array_length(p_partidas) = 0 then
    raise exception 'Elige al menos un producto.' using errcode = '22023'; end if;
  if jsonb_array_length(p_partidas) > 30 then raise exception 'Una cotización lleva hasta 30 renglones.' using errcode = '22023'; end if;
  for r in select x.value as v from jsonb_array_elements(p_partidas) x loop
    v_cant := nullif(r.v->>'cantidad','')::numeric;
    if v_cant is null or v_cant <= 0 or v_cant > 100000 then raise exception 'Revisa las cantidades.' using errcode = '22023'; end if;
    select x.* into strict b from public.nexus_base x
     where x.id = (r.v->>'id')::uuid and x.negocio_id = p.negocio_id and x.activo
       and x.tipo in ('producto','servicio','paquete') and x.precio is not null;
    v_imp := round(b.precio * v_cant, 2);
    v_sub := v_sub + v_imp;
    v_part := v_part || jsonb_build_array(jsonb_build_object('id', b.id, 'titulo', b.titulo, 'cantidad', v_cant, 'precio', b.precio, 'importe', v_imp));
  end loop;
  update public.nexus_negocios set folio_cot = folio_cot + 1 where id = p.negocio_id returning * into n;
  v_folio := 'COT-' || lpad(n.folio_cot::text, 4, '0');
  insert into public.nexus_cotizaciones(negocio_id, platica_id, folio, cliente, partidas, subtotal, iva, total, notas, hecha_por, creado_por)
  values (p.negocio_id, p.id, v_folio, p.nombre, v_part, v_sub, round(v_sub * 0.16, 2), v_sub + round(v_sub * 0.16, 2),
          left(btrim(coalesce(p_notas,'')), 500), p_hecha_por, p_usuario)
  returning id into v_id;
  update public.nexus_platicas set etiqueta = case when etiqueta = 'cliente' then etiqueta else 'cotizado' end where id = p.id;
  return public.nexus_ia_cotizacion_datos(v_id);
exception
  when no_data_found then raise exception 'Uno de los productos ya no está en la base o no tiene precio.' using errcode = '22023';
  when invalid_text_representation then raise exception 'Revisa los productos y las cantidades.' using errcode = '22023';
end $$;

create or replace function public.nexus_ia_cotizacion_datos(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'folio', c.folio, 'cliente', c.cliente, 'partidas', c.partidas, 'subtotal', c.subtotal,
           'iva', c.iva, 'total', c.total, 'notas', c.notas, 'estado', c.estado, 'creado', c.creado, 'platica_id', c.platica_id,
           'pdf_ruta', c.pdf_ruta, 'negocio', jsonb_build_object('id', n.id, 'nombre', n.nombre, 'giro', n.giro))
    from public.nexus_cotizaciones c join public.nexus_negocios n on n.id = c.negocio_id where c.id = p_id
$$;

-- La persona arma la cotización desde la bandeja.
create or replace function public.nexus_ia_cotiza(p_platica uuid, p_partidas jsonb, p_notas text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  return public.nexus_ia_cotiza_interna(p.id, p_partidas, p_notas, 'persona', auth.uid());
end $$;

-- Leer una cotización (para el PDF), si quien entró es del negocio.
create or replace function public.nexus_ia_cotizacion(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_neg uuid;
begin
  select negocio_id into v_neg from public.nexus_cotizaciones where id = p_id;
  if v_neg is null or public.nexus_rol(v_neg) is null then raise exception 'No tienes acceso a esa cotización.' using errcode = '42501'; end if;
  return public.nexus_ia_cotizacion_datos(p_id);
end $$;

-- ---------- 8. Sólo la función nuvoor-ia (llave de servicio) ----------

-- Llega un mensaje de Meta. Lo guarda (sin repetir) y regresa lo que la IA necesita para contestar.
create or replace function public.nexus_ia_recibe(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.nexus_canales; pl public.nexus_platicas; n public.nexus_negocios; u public.nexus_uso;
        v_de text; v_txt text := left(coalesce(p->>'texto',''), 4096); v_nuevo boolean := false; v_id uuid; v_eco boolean := coalesce((p->>'eco')::boolean, false);
        v_resumen text;
begin
  select * into c from public.nexus_canales where red = p->>'tipo' and cuenta = p->>'canal';
  if c.id is null then return jsonb_build_object('ok', false, 'motivo', 'canal_desconocido'); end if;
  update public.nexus_canales set ultimo_evento = now() where id = c.id;
  if c.estado <> 'activo' then return jsonb_build_object('ok', false, 'motivo', 'canal_pausado'); end if;
  if exists (select 1 from public.nexus_mensajes where id_meta = p->>'id_meta') then
    return jsonb_build_object('ok', true, 'repetido', true);
  end if;
  select * into n from public.nexus_negocios where id = c.negocio_id;

  insert into public.nexus_platicas(negocio_id, canal_id, contacto, nombre, telefono)
  values (c.negocio_id, c.id, p->>'contacto', left(coalesce(p->>'nombre',''), 80), left(coalesce(p->>'telefono',''), 32))
  on conflict (canal_id, contacto) do update
     set nombre = case when excluded.nombre <> '' then excluded.nombre else nexus_platicas.nombre end,
         telefono = case when excluded.telefono <> '' then excluded.telefono else nexus_platicas.telefono end
  returning * into pl;

  v_resumen := case when v_txt <> '' then left(v_txt, 200) else '[' || coalesce(p->>'clase','otro') || ']' end;
  -- Un «eco» es lo que el negocio contestó desde la app de Meta: lo escribió una persona.
  v_de := case when v_eco then 'persona' else 'cliente' end;
  -- La hora es la de llegada (no la del teléfono del cliente) para que la plática quede en orden.
  insert into public.nexus_mensajes(platica_id, negocio_id, de, clase, texto, media, estado, id_meta, creado)
  values (pl.id, pl.negocio_id, v_de, left(coalesce(p->>'clase','texto'), 20), v_txt, coalesce(p->'media','{}'::jsonb),
          case when v_eco then 'enviado' else 'recibido' end, p->>'id_meta', clock_timestamp())
  on conflict do nothing returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', true, 'repetido', true); end if;

  if v_eco then
    update public.nexus_platicas set ia_activa = false, ultimo_texto = v_resumen, ultimo_mensaje = now() where id = pl.id;
    return jsonb_build_object('ok', true, 'contestar', false);
  end if;

  -- Filtro de prospectos: quien recibió el saludo y vuelve a escribir ya es prospecto.
  update public.nexus_platicas
     set no_leidos = no_leidos + 1, ultimo_texto = v_resumen, ultimo_mensaje = now(), ultimo_cliente = now(),
         etiqueta = case when etiqueta = 'solo_info' then 'prospecto' else etiqueta end
   where id = pl.id returning * into pl;
  select * into u from public.nexus_uso where negocio_id = pl.negocio_id and mes = public.nexus_ia_mes();

  return jsonb_build_object('ok', true, 'contestar', n.ia_sola and pl.ia_activa and not pl.necesita_persona,
    'propone', not n.ia_sola and pl.ia_activa,
    'mensaje_id', v_id, 'platica_id', pl.id, 'canal_id', c.id, 'red', c.red, 'cuenta', c.cuenta, 'prueba', c.prueba,
    'contacto', pl.contacto, 'cliente', pl.nombre, 'etiqueta', pl.etiqueta, 'clase', p->>'clase', 'texto', v_txt,
    'negocio', jsonb_build_object('id', n.id, 'nombre', n.nombre, 'giro', n.giro),
    'tope', n.tope_platicas, 'usadas', coalesce(u.platicas, 0), 'ya_contada', pl.contada_mes = public.nexus_ia_mes(),
    'base', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'tipo', b.tipo, 'titulo', b.titulo, 'detalle', b.detalle,
                 'precio', b.precio, 'claves', b.claves, 'activo', b.activo) order by b.tipo, b.orden)
               from public.nexus_base b where b.negocio_id = pl.negocio_id and b.activo), '[]'::jsonb),
    'historial', coalesce((select jsonb_agg(jsonb_build_object('de', h.de, 'texto', h.texto) order by h.creado)
               from (select de, texto, creado from public.nexus_mensajes
                      where platica_id = pl.id and texto <> '' and estado <> 'retenido' order by creado desc limit 12) h), '[]'::jsonb));
end $$;

-- Guarda lo que contestó la IA, el filtro o la base. Cuenta la plática una vez al mes (el filtro no cuenta).
create or replace function public.nexus_ia_guarda_salida(
  p_platica uuid, p_de text, p_texto text, p_estado text, p_id_meta text, p_error text,
  p_media jsonb default '{}'::jsonb, p_clase text default 'texto', p_necesita boolean default false, p_motivo text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare pl public.nexus_platicas; v_id uuid; v_mes date := public.nexus_ia_mes();
begin
  if p_de not in ('ia','filtro','base') then raise exception 'origen no válido' using errcode = '22023'; end if;
  select * into pl from public.nexus_platicas where id = p_platica;
  if pl.id is null then raise exception 'plática no encontrada' using errcode = '22023'; end if;
  if coalesce(p_texto,'') <> '' or p_estado <> 'retenido' then
    insert into public.nexus_mensajes(platica_id, negocio_id, de, clase, texto, media, estado, id_meta, error)
    values (pl.id, pl.negocio_id, p_de, left(coalesce(p_clase,'texto'), 20), left(coalesce(p_texto,''), 4096), coalesce(p_media,'{}'::jsonb),
            p_estado, nullif(p_id_meta,''), left(coalesce(p_error,''), 300))
    returning id into v_id;
  end if;
  insert into public.nexus_uso(negocio_id, mes) values (pl.negocio_id, v_mes) on conflict do nothing;
  if p_de = 'filtro' and p_estado <> 'retenido' then
    update public.nexus_uso set filtro = filtro + 1 where negocio_id = pl.negocio_id and mes = v_mes;
    update public.nexus_platicas set etiqueta = case when etiqueta = 'nueva' then 'solo_info' else etiqueta end where id = pl.id;
  elsif p_de in ('ia','base') and p_estado <> 'retenido' and pl.contada_mes is distinct from v_mes then
    update public.nexus_uso set platicas = platicas + 1 where negocio_id = pl.negocio_id and mes = v_mes;
    update public.nexus_platicas set contada_mes = v_mes where id = pl.id;
  end if;
  if p_de in ('ia','base') and p_estado <> 'retenido' then
    update public.nexus_platicas set etiqueta = 'prospecto' where id = pl.id and etiqueta = 'nueva';
  end if;
  update public.nexus_platicas
     set necesita_persona = coalesce(p_necesita, false) or necesita_persona,
         motivo = case when coalesce(p_necesita, false) then left(coalesce(p_motivo,''), 200) else motivo end,
         ultimo_texto = case when coalesce(p_texto,'') <> '' and p_estado <> 'retenido' then left(p_texto, 200) else ultimo_texto end,
         ultimo_mensaje = case when p_estado <> 'retenido' then now() else ultimo_mensaje end
   where id = pl.id;
  return jsonb_build_object('ok', true, 'mensaje_id', v_id);
end $$;

-- Resultado de un envío de una persona (lo deja enviado o con el error en palabras).
create or replace function public.nexus_ia_resultado_envio(p_mensaje uuid, p_id_meta text, p_error text, p_media jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.nexus_mensajes
     set estado = case when coalesce(p_error,'') = '' then 'enviado' else 'fallo' end,
         id_meta = nullif(p_id_meta,''), error = left(coalesce(p_error,''), 300),
         media = coalesce(p_media, media)
   where id = p_mensaje and estado = 'pendiente';
  return jsonb_build_object('ok', found);
end $$;

-- Palomitas de Meta (entregado, leído, falló).
create or replace function public.nexus_ia_estado_envio(p_id_meta text, p_estado text, p_error text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if p_estado not in ('enviado','entregado','leido','fallo') then return jsonb_build_object('ok', false); end if;
  update public.nexus_mensajes
     set estado = case
           when p_estado = 'fallo' then 'fallo'
           when estado = 'leido' then estado
           when estado = 'entregado' and p_estado = 'enviado' then estado
           else p_estado end,
         error = case when p_estado = 'fallo' then left(coalesce(p_error,''), 300) else error end
   where id_meta = p_id_meta and de <> 'cliente';
  return jsonb_build_object('ok', found);
end $$;

-- Registrar un canal (después del registro integrado de Meta). Revisa que el usuario sea dueño;
-- un número de prueba de Meta sólo lo conecta el equipo de Nuvoor.
create or replace function public.nexus_ia_registra_canal(
  p_negocio uuid, p_usuario uuid, p_red text, p_cuenta text, p_nombre text, p_extra jsonb, p_cifrado text, p_prueba boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_otro uuid;
begin
  if p_red not in ('whatsapp','messenger','instagram') or coalesce(p_cuenta,'') !~ '^[0-9]{1,30}$' then
    raise exception 'Meta no regresó un canal válido.' using errcode = '22023'; end if;
  if not exists (select 1 from public.nexus_miembros where negocio_id = p_negocio and usuario_id = p_usuario and rol = 'dueno') then
    raise exception 'Sólo el dueño conecta canales.' using errcode = '42501'; end if;
  if coalesce(p_prueba, false) and not exists (select 1 from public.staff where id = p_usuario) then
    raise exception 'El número de prueba sólo lo conecta el equipo de Nuvoor.' using errcode = '42501'; end if;
  select negocio_id into v_otro from public.nexus_canales where red = p_red and cuenta = p_cuenta;
  if v_otro is not null and v_otro <> p_negocio then
    raise exception 'Ese canal ya está conectado a otro negocio.' using errcode = '23505'; end if;
  if v_otro is null and (select count(*) from public.nexus_canales where negocio_id = p_negocio) >= 10 then
    raise exception 'Por ahora cada negocio conecta hasta 10 canales.' using errcode = '22023'; end if;
  insert into public.nexus_canales(negocio_id, red, cuenta, nombre, extra, prueba, conectado_por)
  values (p_negocio, p_red, p_cuenta, left(coalesce(p_nombre,''), 80), coalesce(p_extra,'{}'::jsonb), coalesce(p_prueba,false), p_usuario)
  on conflict (red, cuenta) do update set nombre = excluded.nombre, extra = excluded.extra, prueba = excluded.prueba,
     estado = 'activo', error = '', conectado_por = excluded.conectado_por
  returning id into v_id;
  if coalesce(p_cifrado,'') <> '' then
    insert into public.nexus_canal_llaves(canal_id, cifrado) values (v_id, p_cifrado)
    on conflict (canal_id) do update set cifrado = excluded.cifrado, actualizado = now();
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- La llave cifrada de un canal (la función la descifra con NUVOOR_IA_LLAVE).
create or replace function public.nexus_ia_llave(p_canal uuid)
returns text language sql stable security definer set search_path = public
as $$ select cifrado from public.nexus_canal_llaves where canal_id = p_canal $$;

-- Meta rechazó la llave: el canal queda en error y el dueño lo ve en Canales y plan.
create or replace function public.nexus_ia_canal_error(p_canal uuid, p_error text)
returns void language sql security definer set search_path = public
as $$ update public.nexus_canales set estado = 'error', error = left(coalesce(p_error,''), 300) where id = p_canal $$;

-- La IA o la persona armó una cotización: la función la hace aquí, con el usuario si lo hay.
create or replace function public.nexus_ia_cotiza_servicio(p_platica uuid, p_partidas jsonb, p_notas text default '')
returns jsonb language sql security definer set search_path = public
as $$ select public.nexus_ia_cotiza_interna(p_platica, p_partidas, p_notas, 'ia', null) $$;

create or replace function public.nexus_ia_cotizacion_lista(p_id uuid, p_ruta text, p_estado text)
returns void language sql security definer set search_path = public
as $$ update public.nexus_cotizaciones set pdf_ruta = left(coalesce(p_ruta,''), 200),
        estado = case when p_estado in ('lista','enviada','fallo') then p_estado else estado end where id = p_id $$;

-- ---------- 9. Permisos ----------
revoke all on function public.nexus_ia_mes()                                                   from public;
revoke all on function public.nexus_ia_platica_mia(uuid)                                       from public;
revoke all on function public.nexus_ia_bandeja(uuid, text)                                     from public;
revoke all on function public.nexus_ia_mensajes(uuid)                                          from public;
revoke all on function public.nexus_ia_toma(uuid, boolean)                                     from public;
revoke all on function public.nexus_ia_etiqueta(uuid, text)                                    from public;
revoke all on function public.nexus_ia_canales(uuid)                                           from public;
revoke all on function public.nexus_ia_ajusta(uuid, boolean)                                   from public;
revoke all on function public.nexus_ia_canal_estado(uuid, text)                                from public;
revoke all on function public.nexus_ia_puedo_conectar(uuid)                                    from public;
revoke all on function public.nexus_ia_prepara_envio(uuid, text, text)                         from public;
revoke all on function public.nexus_ia_cotiza_interna(uuid, jsonb, text, text, uuid)           from public;
revoke all on function public.nexus_ia_cotizacion_datos(uuid)                                  from public;
revoke all on function public.nexus_ia_cotiza(uuid, jsonb, text)                               from public;
revoke all on function public.nexus_ia_cotizacion(uuid)                                        from public;
revoke all on function public.nexus_ia_recibe(jsonb)                                           from public;
revoke all on function public.nexus_ia_guarda_salida(uuid, text, text, text, text, text, jsonb, text, boolean, text) from public;
revoke all on function public.nexus_ia_resultado_envio(uuid, text, text, jsonb)                from public;
revoke all on function public.nexus_ia_estado_envio(text, text, text)                          from public;
revoke all on function public.nexus_ia_registra_canal(uuid, uuid, text, text, text, jsonb, text, boolean) from public;
revoke all on function public.nexus_ia_llave(uuid)                                             from public;
revoke all on function public.nexus_ia_canal_error(uuid, text)                                 from public;
revoke all on function public.nexus_ia_cotiza_servicio(uuid, jsonb, text)                      from public;
revoke all on function public.nexus_ia_cotizacion_lista(uuid, text, text)                      from public;

grant execute on function public.nuvoor_ia_canales_disponible()                                to anon, authenticated;
grant execute on function public.nexus_ia_bandeja(uuid, text)                                  to authenticated;
grant execute on function public.nexus_ia_mensajes(uuid)                                       to authenticated;
grant execute on function public.nexus_ia_toma(uuid, boolean)                                  to authenticated;
grant execute on function public.nexus_ia_etiqueta(uuid, text)                                 to authenticated;
grant execute on function public.nexus_ia_canales(uuid)                                        to authenticated;
grant execute on function public.nexus_ia_ajusta(uuid, boolean)                                to authenticated;
grant execute on function public.nexus_ia_canal_estado(uuid, text)                             to authenticated;
grant execute on function public.nexus_ia_puedo_conectar(uuid)                                 to authenticated;
grant execute on function public.nexus_ia_prepara_envio(uuid, text, text)                      to authenticated;
grant execute on function public.nexus_ia_cotiza(uuid, jsonb, text)                            to authenticated;
grant execute on function public.nexus_ia_cotizacion(uuid)                                     to authenticated;
-- Sólo la función nuvoor-ia (llave de servicio):
grant execute on function public.nexus_ia_recibe(jsonb)                                        to service_role;
grant execute on function public.nexus_ia_guarda_salida(uuid, text, text, text, text, text, jsonb, text, boolean, text) to service_role;
grant execute on function public.nexus_ia_resultado_envio(uuid, text, text, jsonb)             to service_role;
grant execute on function public.nexus_ia_estado_envio(text, text, text)                       to service_role;
grant execute on function public.nexus_ia_registra_canal(uuid, uuid, text, text, text, jsonb, text, boolean) to service_role;
grant execute on function public.nexus_ia_llave(uuid)                                          to service_role;
grant execute on function public.nexus_ia_canal_error(uuid, text)                              to service_role;
grant execute on function public.nexus_ia_cotiza_servicio(uuid, jsonb, text)                   to service_role;
grant execute on function public.nexus_ia_cotizacion_lista(uuid, text, text)                   to service_role;
grant execute on function public.nexus_ia_cotizacion_datos(uuid)                               to service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '76 · Nuvoor IA: canales de Meta, pláticas y cotizaciones' as migracion,
       public.nuvoor_ia_canales_disponible() as listo,
       (select count(*) from public.nexus_canales) as canales,
       (select count(*) from public.nexus_platicas) as platicas;
