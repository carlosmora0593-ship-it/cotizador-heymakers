-- ============================================================
--  92 · NUVOOR IA: ENVÍOS MASIVOS POR WHATSAPP
--  23 dic 2026. Correr después del 91. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Carlos (23 dic 2026): «Los envíos masivos sería de estructurarlo al 100
--  y que sea muy fácil de entender».
--   1. Mensajes (plantillas): el dueño escribe el mensaje y Nuvoor IA lo
--      manda a revisión de Meta. Fuera de las 24 horas WhatsApp sólo deja
--      mandar mensajes que Meta ya aprobó.
--   2. Envíos: a quién (etapa del embudo y etiqueta), qué mensaje aprobado,
--      cuántos y cuánto cobra Meta aprox. Se guarda la lista al crearlo.
--   3. Bajas: quien contesta «Ya no quiero promociones» (o «baja», «stop»)
--      o lo pide en WhatsApp, ya no entra a ningún envío.
--   4. Tope por día: Meta deja escribir a 250 personas nuevas al día al
--      empezar; el dueño puede subirlo cuando Meta suba el suyo.
--  Las pláticas, mensajes y canales no cambian; sólo se agregan columnas.
-- ============================================================

begin;

create or replace function public.nuvoor_ia_envios_disponible()
returns boolean language sql immutable as $$ select true $$;

alter table public.nexus_platicas add column if not exists no_promos    boolean not null default false;
alter table public.nexus_platicas add column if not exists no_promos_al timestamptz;
alter table public.nexus_negocios add column if not exists envios_dia   int not null default 250;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'nexus_negocios_envios_dia_chk') then
    alter table public.nexus_negocios add constraint nexus_negocios_envios_dia_chk check (envios_dia between 1 and 1000000);
  end if;
end $$;

create table if not exists public.nexus_plantillas (
  id         uuid        primary key default gen_random_uuid(),
  negocio_id uuid        not null references public.nexus_negocios(id) on delete cascade,
  canal_id   uuid        not null references public.nexus_canales(id) on delete cascade,
  nombre     text        not null check (nombre ~ '^[a-z0-9_]{1,60}$'),      -- el nombre que ve Meta
  titulo     text        not null check (length(btrim(titulo)) between 1 and 60),
  texto      text        not null check (length(btrim(texto)) between 1 and 1000),
  idioma     text        not null default 'es_MX' check (idioma ~ '^[a-z]{2}(_[A-Z]{2})?$'),
  estado     text        not null default 'borrador' check (estado in ('borrador','revision','aprobada','rechazada','pausada')),
  motivo     text        not null default '' check (length(motivo) <= 300),
  meta_id    text        check (meta_id is null or meta_id ~ '^[0-9]{1,40}$'),
  creado     timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  unique (canal_id, nombre)
);
create index if not exists nexus_plantillas_negocio_idx on public.nexus_plantillas(negocio_id, creado desc);

create table if not exists public.nexus_envios (
  id          uuid        primary key default gen_random_uuid(),
  negocio_id  uuid        not null references public.nexus_negocios(id) on delete cascade,
  plantilla_id uuid       not null references public.nexus_plantillas(id) on delete restrict,
  nombre      text        not null check (length(btrim(nombre)) between 1 and 80),
  filtros     jsonb       not null default '{}'::jsonb,
  estado      text        not null default 'listo' check (estado in ('listo','enviando','pausado','terminado','cancelado')),
  total       int         not null default 0,
  creado_por  uuid,
  creado      timestamptz not null default now(),
  iniciado    timestamptz,
  terminado   timestamptz
);
create index if not exists nexus_envios_negocio_idx on public.nexus_envios(negocio_id, creado desc);

create table if not exists public.nexus_envio_destinos (
  envio_id   uuid        not null references public.nexus_envios(id) on delete cascade,
  platica_id uuid        not null references public.nexus_platicas(id) on delete cascade,
  estado     text        not null default 'pendiente' check (estado in ('pendiente','enviando','enviado','fallido','omitido')),
  mensaje_id uuid        references public.nexus_mensajes(id) on delete set null,
  error      text        not null default '' check (length(error) <= 300),
  enviado_al timestamptz,
  primary key (envio_id, platica_id)
);
create index if not exists nexus_envio_destinos_estado_idx on public.nexus_envio_destinos(envio_id, estado);

alter table public.nexus_plantillas     enable row level security;
alter table public.nexus_envios         enable row level security;
alter table public.nexus_envio_destinos enable row level security;
revoke all on public.nexus_plantillas, public.nexus_envios, public.nexus_envio_destinos from anon, authenticated;

-- ---------- Bajas ----------
-- Lo que escribe el cliente para ya no recibir promociones.
create or replace function public.nexus_ia_es_baja(p_texto text)
returns boolean language sql immutable as $$
  select lower(regexp_replace(translate(btrim(coalesce(p_texto,'')), 'ÁÉÍÓÚáéíóú', 'AEIOUaeiou'), '[.!¡¿?]+', '', 'g'))
         in ('baja','stop','no mas promociones','ya no quiero promociones','no quiero promociones',
             'no me manden promociones','no mas mensajes','cancelar promociones','darme de baja','dar de baja')
$$;

create or replace function public.nexus_ia_marca_baja()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.de = 'cliente' and public.nexus_ia_es_baja(new.texto) then
    update public.nexus_platicas set no_promos = true, no_promos_al = now() where id = new.platica_id and not no_promos;
  end if;
  return new;
end $$;
drop trigger if exists nexus_mensajes_baja on public.nexus_mensajes;
create trigger nexus_mensajes_baja after insert on public.nexus_mensajes
  for each row execute function public.nexus_ia_marca_baja();

-- WhatsApp también avisa cuando el cliente detiene o vuelve a aceptar promociones (sólo la función).
create or replace function public.nexus_ia_preferencia(p_canal text, p_contacto text, p_valor text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_valor not in ('stop','resume') then return; end if;
  update public.nexus_platicas pl set no_promos = (p_valor = 'stop'), no_promos_al = now()
    from public.nexus_canales c
   where c.id = pl.canal_id and c.red = 'whatsapp' and c.cuenta = p_canal and pl.contacto = p_contacto;
end $$;

-- ---------- A quién ----------
create or replace function public.nexus_ia_audiencia_q(p_negocio uuid, p_filtros jsonb)
returns table(platica_id uuid, nombre text, no_promos boolean) language sql stable security definer set search_path = public as $$
  select pl.id, coalesce(nullif(pl.nombre,''), pl.telefono), pl.no_promos
    from public.nexus_platicas pl join public.nexus_canales c on c.id = pl.canal_id
   where pl.negocio_id = p_negocio and c.red = 'whatsapp' and c.estado = 'activo'
     and (coalesce(jsonb_array_length(p_filtros->'etapas'), 0) = 0 or pl.etapa in (select jsonb_array_elements_text(p_filtros->'etapas')))
     and (coalesce(jsonb_array_length(p_filtros->'etiquetas'), 0) = 0 or pl.etiqueta in (select jsonb_array_elements_text(p_filtros->'etiquetas')))
     and (coalesce((p_filtros->>'dias')::int, 0) = 0 or pl.ultimo_mensaje > now() - make_interval(days => (p_filtros->>'dias')::int))
$$;

create or replace function public.nexus_ia_audiencia(p_negocio uuid, p_filtros jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then
    raise exception 'Sólo el dueño hace envíos.' using errcode = '42501';
  end if;
  return (select jsonb_build_object('total', count(*) filter (where not a.no_promos),
            'bajas', count(*) filter (where a.no_promos),
            'muestra', coalesce((select jsonb_agg(x.nombre) from (select b.nombre from public.nexus_ia_audiencia_q(p_negocio, p_filtros) b
                                  where not b.no_promos and b.nombre <> '' limit 5) x), '[]'::jsonb))
            from public.nexus_ia_audiencia_q(p_negocio, p_filtros) a);
end $$;

-- ---------- Mensajes para Meta (plantillas) ----------
create or replace function public.nexus_ia_guarda_plantilla(p_negocio uuid, p_titulo text, p_texto text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_canal uuid; v_t text := btrim(coalesce(p_titulo,'')); v_x text := btrim(coalesce(p_texto,'')); v_nom text; v_id uuid;
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then
    raise exception 'Sólo el dueño escribe los mensajes de envío.' using errcode = '42501';
  end if;
  if v_t = '' or length(v_t) > 60 then raise exception 'Ponle un nombre corto al mensaje (hasta 60 letras).' using errcode = '22023'; end if;
  if v_x = '' or length(v_x) > 1000 then raise exception 'El mensaje va de 1 a 1,000 letras.' using errcode = '22023'; end if;
  if v_x ~ '\{\{(?!nombre\}\})' then raise exception 'Sólo puedes usar {{nombre}} para poner el nombre del cliente.' using errcode = '22023'; end if;
  select c.id into v_canal from public.nexus_canales c
   where c.negocio_id = p_negocio and c.red = 'whatsapp' and c.estado = 'activo' order by c.prueba, c.creado limit 1;
  if v_canal is null then raise exception 'Primero conecta WhatsApp en Ajustes → Conectar redes sociales.' using errcode = '22023'; end if;
  v_nom := left(regexp_replace(lower(translate(v_t, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')), '[^a-z0-9]+', '_', 'g'), 40);
  v_nom := trim(both '_' from v_nom);
  if v_nom = '' then v_nom := 'mensaje'; end if;
  v_nom := v_nom || '_' || to_char(now() at time zone 'America/Mexico_City', 'YYMMDDHH24MISS');
  insert into public.nexus_plantillas(negocio_id, canal_id, nombre, titulo, texto)
  values (p_negocio, v_canal, v_nom, v_t, v_x) returning id into v_id;
  return jsonb_build_object('id', v_id, 'nombre', v_nom);
end $$;

-- Lo que la función necesita para mandarla a Meta (la llama con la sesión del dueño).
create or replace function public.nexus_ia_plantilla_prepara(p_plantilla uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  select t.*, c.cuenta, c.prueba, c.extra into r
    from public.nexus_plantillas t join public.nexus_canales c on c.id = t.canal_id where t.id = p_plantilla;
  if not found or public.nexus_rol(r.negocio_id) is distinct from 'dueno' then
    raise exception 'No encontré ese mensaje.' using errcode = '42501';
  end if;
  return jsonb_build_object('id', r.id, 'canal_id', r.canal_id, 'cuenta', r.cuenta, 'prueba', r.prueba, 'waba', coalesce(r.extra->>'waba', ''),
    'nombre', r.nombre, 'idioma', r.idioma, 'texto', r.texto, 'estado', r.estado, 'meta_id', r.meta_id);
end $$;

create or replace function public.nexus_ia_plantilla_estado(p_plantilla uuid, p_estado text, p_motivo text, p_meta_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_estado not in ('borrador','revision','aprobada','rechazada','pausada') then raise exception 'Estado no válido.' using errcode = '22023'; end if;
  update public.nexus_plantillas
     set estado = p_estado, motivo = left(coalesce(p_motivo,''), 300),
         meta_id = coalesce(nullif(p_meta_id,''), meta_id), actualizado = now()
   where id = p_plantilla;
end $$;

-- ---------- Envíos ----------
create or replace function public.nexus_ia_crea_envio(p_negocio uuid, p_nombre text, p_plantilla uuid, p_filtros jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_n int; v_nom text := btrim(coalesce(p_nombre,''));
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then
    raise exception 'Sólo el dueño hace envíos.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.nexus_plantillas where id = p_plantilla and negocio_id = p_negocio and estado = 'aprobada') then
    raise exception 'Elige un mensaje que Meta ya aprobó.' using errcode = '22023';
  end if;
  if v_nom = '' then v_nom := 'Envío del ' || to_char(now() at time zone 'America/Mexico_City', 'DD/MM HH24:MI'); end if;
  insert into public.nexus_envios(negocio_id, plantilla_id, nombre, filtros, creado_por)
  values (p_negocio, p_plantilla, left(v_nom, 80), coalesce(p_filtros, '{}'::jsonb), auth.uid()) returning id into v_id;
  insert into public.nexus_envio_destinos(envio_id, platica_id)
  select v_id, a.platica_id from public.nexus_ia_audiencia_q(p_negocio, p_filtros) a where not a.no_promos;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Nadie cumple con esos filtros.' using errcode = '22023'; end if;
  update public.nexus_envios set total = v_n where id = v_id;
  return jsonb_build_object('id', v_id, 'total', v_n);
end $$;

-- Cuántos más se pueden mandar hoy: el tope del negocio menos lo que ya salió en 24 horas.
create or replace function public.nexus_ia_cupo_envios(p_negocio uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, n.envios_dia - (select count(*) from public.nexus_envio_destinos d join public.nexus_envios e on e.id = d.envio_id
                                      where e.negocio_id = n.id and d.estado in ('enviado','enviando') and d.enviado_al > now() - interval '24 hours'))::int
    from public.nexus_negocios n where n.id = p_negocio
$$;

-- Toma el siguiente grupo para mandar (con la sesión del dueño). Los que se dieron de baja se saltan.
create or replace function public.nexus_ia_envio_toma(p_envio uuid, p_max int default 40)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e record; v_cupo int; v_lote jsonb;
begin
  select * into e from public.nexus_envios where id = p_envio;
  if not found or public.nexus_rol(e.negocio_id) is distinct from 'dueno' then
    raise exception 'No encontré ese envío.' using errcode = '42501';
  end if;
  if e.estado in ('terminado','cancelado') then return jsonb_build_object('lote', '[]'::jsonb, 'cupo', 0, 'estado', e.estado); end if;
  update public.nexus_envio_destinos d set estado = 'omitido', error = 'Se dio de baja'
    from public.nexus_platicas pl where pl.id = d.platica_id and d.envio_id = p_envio and d.estado = 'pendiente' and pl.no_promos;
  -- Si una toma anterior se quedó a medias (se cerró la página), esos vuelven a la fila.
  update public.nexus_envio_destinos set estado = 'pendiente'
   where envio_id = p_envio and estado = 'enviando' and enviado_al < now() - interval '10 minutes';
  v_cupo := public.nexus_ia_cupo_envios(e.negocio_id);
  with t as (
    select d.platica_id from public.nexus_envio_destinos d where d.envio_id = p_envio and d.estado = 'pendiente'
     order by d.platica_id limit least(greatest(coalesce(p_max, 40), 1), 100, v_cupo) for update skip locked),
  u as (update public.nexus_envio_destinos d set estado = 'enviando', enviado_al = now()
         from t where d.envio_id = p_envio and d.platica_id = t.platica_id returning d.platica_id)
  select coalesce(jsonb_agg(jsonb_build_object('platica_id', pl.id, 'contacto', pl.contacto, 'nombre', pl.nombre,
           'canal_id', c.id, 'cuenta', c.cuenta, 'prueba', c.prueba, 'red', c.red)), '[]'::jsonb) into v_lote
    from u join public.nexus_platicas pl on pl.id = u.platica_id join public.nexus_canales c on c.id = pl.canal_id;
  update public.nexus_envios set estado = case when jsonb_array_length(v_lote) > 0 then 'enviando' else estado end,
         iniciado = coalesce(iniciado, now()) where id = p_envio;
  return jsonb_build_object('lote', v_lote, 'cupo', v_cupo,
    'plantilla', (select jsonb_build_object('nombre', t.nombre, 'idioma', t.idioma, 'texto', t.texto, 'usa_nombre', t.texto like '%{{nombre}}%')
                    from public.nexus_plantillas t where t.id = e.plantilla_id),
    'quedan', (select count(*) from public.nexus_envio_destinos where envio_id = p_envio and estado in ('pendiente','enviando')));
end $$;

-- El resultado de cada mensaje (sólo la función). Lo enviado queda en la plática como mensaje.
create or replace function public.nexus_ia_envio_resultado(p_envio uuid, p_platica uuid, p_id_meta text, p_error text, p_texto text)
returns void language plpgsql security definer set search_path = public as $$
declare v_m uuid; e record;
begin
  select * into e from public.nexus_envios where id = p_envio;
  if not found then return; end if;
  if coalesce(p_id_meta,'') <> '' then
    insert into public.nexus_mensajes(platica_id, negocio_id, de, texto, estado, id_meta, autor_nombre)
    values (p_platica, e.negocio_id, 'persona', left(coalesce(p_texto,''), 4096), 'enviado', left(p_id_meta, 200), left('Envío: ' || e.nombre, 60))
    on conflict do nothing returning id into v_m;
    update public.nexus_envio_destinos set estado = 'enviado', mensaje_id = v_m, error = '', enviado_al = now()
     where envio_id = p_envio and platica_id = p_platica;
  else
    update public.nexus_envio_destinos set estado = 'fallido', error = left(coalesce(p_error,'No se pudo mandar'), 300)
     where envio_id = p_envio and platica_id = p_platica;
  end if;
  if not exists (select 1 from public.nexus_envio_destinos where envio_id = p_envio and estado in ('pendiente','enviando')) then
    update public.nexus_envios set estado = 'terminado', terminado = now() where id = p_envio and estado <> 'cancelado';
  end if;
end $$;

create or replace function public.nexus_ia_envio_pausa(p_envio uuid, p_estado text)
returns void language plpgsql security definer set search_path = public as $$
declare e record;
begin
  select * into e from public.nexus_envios where id = p_envio;
  if not found or public.nexus_rol(e.negocio_id) is distinct from 'dueno' then raise exception 'No encontré ese envío.' using errcode = '42501'; end if;
  if p_estado not in ('pausado','cancelado','listo') then raise exception 'Estado no válido.' using errcode = '22023'; end if;
  if e.estado = 'terminado' then return; end if;
  update public.nexus_envios set estado = p_estado, terminado = case when p_estado = 'cancelado' then now() else null end where id = p_envio;
  if p_estado = 'cancelado' then
    update public.nexus_envio_destinos set estado = 'omitido', error = 'Cancelado' where envio_id = p_envio and estado = 'pendiente';
  end if;
end $$;

create or replace function public.nexus_ia_guarda_envios_dia(p_negocio uuid, p_dia int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then raise exception 'Sólo el dueño cambia el tope.' using errcode = '42501'; end if;
  if p_dia is null or p_dia < 1 or p_dia > 1000000 then raise exception 'El tope va de 1 a 1,000,000 personas al día.' using errcode = '22023'; end if;
  update public.nexus_negocios set envios_dia = p_dia where id = p_negocio;
end $$;

-- Todo lo de la pantalla de Envíos.
create or replace function public.nexus_ia_envios(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is distinct from 'dueno' then
    raise exception 'Sólo el dueño hace envíos.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'whatsapp', exists (select 1 from public.nexus_canales c where c.negocio_id = p_negocio and c.red = 'whatsapp' and c.estado = 'activo'),
    'envios_dia', (select envios_dia from public.nexus_negocios where id = p_negocio),
    'cupo', public.nexus_ia_cupo_envios(p_negocio),
    'bajas', (select count(*) from public.nexus_platicas where negocio_id = p_negocio and no_promos),
    'plantillas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'titulo', t.titulo, 'texto', t.texto, 'estado', t.estado,
                     'motivo', t.motivo, 'creado', t.creado) order by t.creado desc) from public.nexus_plantillas t where t.negocio_id = p_negocio), '[]'::jsonb),
    'envios', coalesce((select jsonb_agg(x order by x->>'creado' desc) from (
        select jsonb_build_object('id', e.id, 'nombre', e.nombre, 'estado', e.estado, 'total', e.total, 'creado', e.creado, 'terminado', e.terminado,
          'mensaje', t.titulo,
          'enviados',   (select count(*) from public.nexus_envio_destinos d where d.envio_id = e.id and d.estado = 'enviado'),
          'pendientes', (select count(*) from public.nexus_envio_destinos d where d.envio_id = e.id and d.estado in ('pendiente','enviando')),
          'fallidos',   (select count(*) from public.nexus_envio_destinos d where d.envio_id = e.id and d.estado = 'fallido'),
          'omitidos',   (select count(*) from public.nexus_envio_destinos d where d.envio_id = e.id and d.estado = 'omitido'),
          'entregados', (select count(*) from public.nexus_envio_destinos d join public.nexus_mensajes m on m.id = d.mensaje_id
                          where d.envio_id = e.id and m.estado in ('entregado','leido')),
          'leidos',     (select count(*) from public.nexus_envio_destinos d join public.nexus_mensajes m on m.id = d.mensaje_id
                          where d.envio_id = e.id and m.estado = 'leido'),
          'respondieron', (select count(*) from public.nexus_envio_destinos d where d.envio_id = e.id and d.estado = 'enviado'
                          and exists (select 1 from public.nexus_mensajes m where m.platica_id = d.platica_id and m.de = 'cliente' and m.creado > d.enviado_al)),
          'error', (select d.error from public.nexus_envio_destinos d where d.envio_id = e.id and d.estado = 'fallido' limit 1)) x
          from public.nexus_envios e join public.nexus_plantillas t on t.id = e.plantilla_id where e.negocio_id = p_negocio
          order by e.creado desc limit 30) s), '[]'::jsonb));
end $$;

revoke all on function public.nexus_ia_audiencia_q(uuid, jsonb)                        from public;
revoke all on function public.nexus_ia_audiencia(uuid, jsonb)                          from public;
revoke all on function public.nexus_ia_guarda_plantilla(uuid, text, text)              from public;
revoke all on function public.nexus_ia_plantilla_prepara(uuid)                          from public;
revoke all on function public.nexus_ia_plantilla_estado(uuid, text, text, text)         from public;
revoke all on function public.nexus_ia_crea_envio(uuid, text, uuid, jsonb)              from public;
revoke all on function public.nexus_ia_cupo_envios(uuid)                                from public;
revoke all on function public.nexus_ia_envio_toma(uuid, int)                            from public;
revoke all on function public.nexus_ia_envio_resultado(uuid, uuid, text, text, text)    from public;
revoke all on function public.nexus_ia_envio_pausa(uuid, text)                          from public;
revoke all on function public.nexus_ia_guarda_envios_dia(uuid, int)                     from public;
revoke all on function public.nexus_ia_envios(uuid)                                     from public;
revoke all on function public.nexus_ia_preferencia(text, text, text)                    from public;
grant execute on function public.nexus_ia_audiencia(uuid, jsonb)                       to authenticated;
grant execute on function public.nexus_ia_guarda_plantilla(uuid, text, text)           to authenticated;
grant execute on function public.nexus_ia_plantilla_prepara(uuid)                       to authenticated;
grant execute on function public.nexus_ia_crea_envio(uuid, text, uuid, jsonb)           to authenticated;
grant execute on function public.nexus_ia_envio_toma(uuid, int)                         to authenticated;
grant execute on function public.nexus_ia_envio_pausa(uuid, text)                       to authenticated;
grant execute on function public.nexus_ia_guarda_envios_dia(uuid, int)                  to authenticated;
grant execute on function public.nexus_ia_envios(uuid)                                  to authenticated;
grant execute on function public.nexus_ia_plantilla_estado(uuid, text, text, text)      to service_role;
grant execute on function public.nexus_ia_envio_resultado(uuid, uuid, text, text, text) to service_role;
grant execute on function public.nexus_ia_preferencia(text, text, text)                 to service_role;
grant execute on function public.nuvoor_ia_envios_disponible() to anon, authenticated;

commit;

select '92 · Nuvoor IA: envíos masivos' as migracion, public.nuvoor_ia_envios_disponible() as listo;
