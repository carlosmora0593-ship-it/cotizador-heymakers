-- ============================================================
--  95 · NUVOOR CRM: ANUNCIOS, MENSAJES PROGRAMADOS Y REPARTO
--  24 dic 2026. Correr después del 92. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Carlos (24 dic 2026, «Las dos cosas»): programar de verdad las tres
--  funciones de la maqueta.
--   1. Ranking de anuncios: cuando un cliente llega al tocar un anuncio de
--      Facebook o Instagram, Meta manda de qué anuncio vino. Se guarda en la
--      plática (sólo el primero) y el Embudo muestra qué anuncio trae más
--      prospectos y cuál vende más, por red y por mes.
--   2. Mensaje programado a un cliente: sale a la hora elegida, una sola vez,
--      no sale si lo cancelaron y no sale si ya pasaron 24 horas del último
--      mensaje del cliente (Meta no deja mandar texto libre después).
--   3. Reparto automático de chats nuevos: por turnos o al que tiene menos,
--      sólo entre quien trabaja hoy y recibe chats. Si el cliente ya habló
--      con alguien (mismo teléfono en otra red), vuelve con esa persona.
--      Fuera de horario la plática espera y se reparte al abrir.
--  Las tablas de antes no cambian; sólo se agregan columnas y funciones.
-- ============================================================

begin;

create or replace function public.nuvoor_crm_ventas_disponible()
returns boolean language sql immutable as $$ select true $$;

-- ---------- 1. Columnas nuevas ----------
alter table public.nexus_platicas add column if not exists anuncio_id     text;
alter table public.nexus_platicas add column if not exists anuncio_titulo text not null default '';
alter table public.nexus_platicas add column if not exists anuncio_red    text;
alter table public.nexus_platicas add column if not exists anuncio_al     timestamptz;
alter table public.nexus_platicas add column if not exists reparto_pendiente boolean not null default false;
alter table public.nexus_negocios add column if not exists reparto_auto   boolean not null default false;
alter table public.nexus_negocios add column if not exists reparto_modo   text not null default 'turnos';
alter table public.nexus_negocios add column if not exists reparto_ultimo uuid;
alter table public.nexus_miembros add column if not exists recibe_chats   boolean not null default true;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'nexus_platicas_anuncio_chk') then
    alter table public.nexus_platicas add constraint nexus_platicas_anuncio_chk check (
      (anuncio_id is null or anuncio_id ~ '^[0-9A-Za-z_.:-]{1,80}$') and length(anuncio_titulo) <= 120
      and (anuncio_red is null or anuncio_red in ('facebook','instagram')));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'nexus_negocios_reparto_modo_chk') then
    alter table public.nexus_negocios add constraint nexus_negocios_reparto_modo_chk check (reparto_modo in ('turnos','menos'));
  end if;
end $$;
create index if not exists nexus_platicas_anuncio_idx on public.nexus_platicas(negocio_id, anuncio_al) where anuncio_id is not null;
create index if not exists nexus_platicas_reparto_idx on public.nexus_platicas(negocio_id) where reparto_pendiente;

create table if not exists public.nexus_programados (
  id           uuid        primary key default gen_random_uuid(),
  negocio_id   uuid        not null references public.nexus_negocios(id) on delete cascade,
  platica_id   uuid        not null references public.nexus_platicas(id) on delete cascade,
  texto        text        not null check (length(btrim(texto)) between 1 and 4096),
  cuando       timestamptz not null,
  estado       text        not null default 'pendiente' check (estado in ('pendiente','enviando','enviado','cancelado','vencido','fallo')),
  error        text        not null default '' check (length(error) <= 300),
  mensaje_id   uuid        references public.nexus_mensajes(id) on delete set null,
  creado_por   uuid,
  autor_nombre text        not null default '' check (length(autor_nombre) <= 60),
  creado       timestamptz not null default now(),
  actualizado  timestamptz not null default now()
);
create index if not exists nexus_programados_toca_idx on public.nexus_programados(cuando) where estado = 'pendiente';
create index if not exists nexus_programados_platica_idx on public.nexus_programados(platica_id, cuando);
alter table public.nexus_programados enable row level security;   -- nadie la lee directo: sólo por las funciones
revoke all on public.nexus_programados from anon, authenticated;

-- ---------- 2. Anuncios ----------
-- La función nuvoor-ia lo llama cuando un mensaje trae de qué anuncio vino. Se guarda sólo el primero.
create or replace function public.nexus_ia_guarda_anuncio(p_tipo text, p_canal text, p_contacto text, p_anuncio jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id text := left(btrim(coalesce(p_anuncio->>'id','')), 80); v_red text := p_anuncio->>'red';
        v_tit text := left(btrim(coalesce(p_anuncio->>'titulo','')), 120);
begin
  if v_id !~ '^[0-9A-Za-z_.:-]{1,80}$' then return jsonb_build_object('ok', false, 'motivo', 'sin_anuncio'); end if;
  if v_red is null or v_red not in ('facebook','instagram') then v_red := case when p_tipo = 'instagram' then 'instagram' else 'facebook' end; end if;
  update public.nexus_platicas pl set anuncio_id = v_id, anuncio_titulo = v_tit, anuncio_red = v_red, anuncio_al = now()
    from public.nexus_canales c
   where c.id = pl.canal_id and c.red = p_tipo and c.cuenta = p_canal and pl.contacto = p_contacto and pl.anuncio_id is null;
  return jsonb_build_object('ok', found);
end $$;

-- Ranking del mes: prospectos, ventas y lo vendido por anuncio. Ventas = Ganado en el embudo o cotización pagada.
create or replace function public.nexus_ia_anuncios(p_negocio uuid, p_mes date default null, p_red text default 'todas')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_mes date; v_zona text;
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No estás en ese negocio.' using errcode = '42501'; end if;
  select zona into v_zona from public.nexus_negocios where id = p_negocio;
  v_mes := date_trunc('month', coalesce(p_mes, (now() at time zone v_zona)::date))::date;
  return jsonb_build_object('mes', v_mes, 'red', coalesce(p_red, 'todas'),
    'meses', coalesce((select jsonb_agg(m order by m desc) from (select distinct date_trunc('month', coalesce(anuncio_al, creado) at time zone v_zona)::date m
                from public.nexus_platicas where negocio_id = p_negocio) x), '[]'::jsonb),
    'filas', coalesce((
      with base as (
        select pl.id, pl.anuncio_id, pl.anuncio_titulo, pl.anuncio_red,
               (pl.etapa = 'ganado' or exists (select 1 from public.nexus_cotizaciones q where q.platica_id = pl.id and q.pagada_el is not null)) as vendio,
               coalesce((select sum(q.total) from public.nexus_cotizaciones q where q.platica_id = pl.id and q.pagada_el is not null),
                        case when pl.etapa = 'ganado' then pl.valor end, 0) as monto
          from public.nexus_platicas pl
         where pl.negocio_id = p_negocio
           and date_trunc('month', coalesce(pl.anuncio_al, pl.creado) at time zone v_zona)::date = v_mes
           and (coalesce(p_red, 'todas') = 'todas' or pl.anuncio_red = p_red))
      select jsonb_agg(jsonb_build_object('anuncio', g.anuncio_id, 'titulo', g.titulo, 'red', g.anuncio_red,
               'prospectos', g.prospectos, 'ventas', g.ventas, 'vendido', g.vendido) order by g.vendido desc, g.prospectos desc)
        from (select anuncio_id, anuncio_red, max(anuncio_titulo) titulo, count(*) prospectos,
                     count(*) filter (where vendio) ventas, coalesce(sum(monto) filter (where vendio), 0) vendido
                from base group by anuncio_id, anuncio_red) g), '[]'::jsonb));
end $$;

-- ---------- 3. Mensajes programados ----------
create or replace function public.nexus_ia_programa(p_platica uuid, p_texto text, p_cuando timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica); c public.nexus_canales; v_t text := btrim(coalesce(p_texto,''));
        v_id uuid; v_nombre text; v_limite timestamptz;
begin
  if v_t = '' then raise exception 'Escribe el mensaje que quieres programar.' using errcode = '22023'; end if;
  if length(v_t) > 4096 then raise exception 'El mensaje es muy largo.' using errcode = '22023'; end if;
  if p_cuando is null or p_cuando < now() + interval '1 minute' then raise exception 'Elige una hora que todavía no pase.' using errcode = '22023'; end if;
  select * into c from public.nexus_canales where id = p.canal_id;
  if c.estado <> 'activo' then raise exception 'Ese canal está pausado. Actívalo en Ajustes.' using errcode = '22023'; end if;
  if p.ultimo_cliente is null then raise exception 'El cliente todavía no te escribe: Meta sólo deja mandarle un mensaje aprobado.' using errcode = '22023'; end if;
  v_limite := p.ultimo_cliente + interval '24 hours' - interval '2 minutes';
  if p_cuando > v_limite then
    raise exception 'Para esa hora ya habrán pasado 24 horas del último mensaje del cliente. Meta sólo deja mandar un mensaje aprobado (en Envíos).' using errcode = '22023';
  end if;
  if (select count(*) from public.nexus_programados where platica_id = p.id and estado = 'pendiente') >= 5 then
    raise exception 'Esta plática ya tiene 5 mensajes programados.' using errcode = '22023';
  end if;
  select coalesce(nullif(btrim(m.nombre), ''), '') into v_nombre from public.nexus_miembros m where m.negocio_id = p.negocio_id and m.usuario_id = auth.uid();
  insert into public.nexus_programados(negocio_id, platica_id, texto, cuando, creado_por, autor_nombre)
  values (p.negocio_id, p.id, v_t, p_cuando, auth.uid(), left(coalesce(v_nombre, ''), 60)) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'limite', v_limite);
end $$;

create or replace function public.nexus_ia_programado_cancela(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.nexus_programados;
begin
  select * into r from public.nexus_programados where id = p_id;
  if r.id is null or public.nexus_rol(r.negocio_id) is null then raise exception 'No encontré ese mensaje.' using errcode = '42501'; end if;
  update public.nexus_programados set estado = 'cancelado', actualizado = now() where id = p_id and estado = 'pendiente';
  if not found then raise exception 'Ese mensaje ya salió o ya no estaba programado.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nexus_ia_programados(p_platica uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  return jsonb_build_object('limite', case when p.ultimo_cliente is null then null else p.ultimo_cliente + interval '24 hours' - interval '2 minutes' end,
    'programados', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'texto', x.texto, 'cuando', x.cuando, 'estado', x.estado,
        'error', x.error, 'autor', x.autor_nombre) order by x.cuando)
      from public.nexus_programados x where x.platica_id = p.id and (x.estado in ('pendiente','enviando') or x.actualizado > now() - interval '2 days')), '[]'::jsonb));
end $$;

-- Sólo la función nuvoor-ia (llave de servicio). Toma los que ya tocan, una sola vez:
-- pasan de pendiente a enviando con candado, así dos llamadas a la vez no mandan el mismo.
create or replace function public.nexus_ia_programados_toma(p_negocio uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; pl public.nexus_platicas; c public.nexus_canales; v_m uuid; v_out jsonb := '[]'::jsonb;
begin
  for r in select x.* from public.nexus_programados x
            where x.estado = 'pendiente' and x.cuando <= now() and (p_negocio is null or x.negocio_id = p_negocio)
            order by x.cuando limit 20 for update skip locked loop
    select * into pl from public.nexus_platicas where id = r.platica_id;
    select * into c from public.nexus_canales where id = pl.canal_id;
    if pl.ultimo_cliente is null or now() > pl.ultimo_cliente + interval '24 hours' then
      update public.nexus_programados set estado = 'vencido', error = 'Pasaron 24 horas del último mensaje del cliente', actualizado = now() where id = r.id;
      continue;
    end if;
    if c.id is null or c.estado <> 'activo' then
      update public.nexus_programados set estado = 'fallo', error = 'El canal está pausado', actualizado = now() where id = r.id;
      continue;
    end if;
    insert into public.nexus_mensajes(platica_id, negocio_id, de, texto, estado, autor, autor_nombre, media)
    values (pl.id, pl.negocio_id, 'persona', r.texto, 'pendiente', r.creado_por, r.autor_nombre, jsonb_build_object('programado', r.id)) returning id into v_m;
    update public.nexus_programados set estado = 'enviando', mensaje_id = v_m, actualizado = now() where id = r.id;
    update public.nexus_platicas set ultimo_texto = left(r.texto, 200), ultimo_mensaje = now(), ia_espera_hasta = null where id = pl.id;
    v_out := v_out || jsonb_build_array(jsonb_build_object('programado', r.id, 'mensaje_id', v_m, 'platica_id', pl.id, 'canal_id', c.id,
      'red', c.red, 'cuenta', c.cuenta, 'contacto', pl.contacto, 'prueba', c.prueba, 'texto', r.texto));
  end loop;
  return v_out;
end $$;

create or replace function public.nexus_ia_programado_listo(p_id uuid, p_error text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.nexus_programados set estado = case when coalesce(p_error,'') = '' then 'enviado' else 'fallo' end,
         error = left(coalesce(p_error,''), 300), actualizado = now()
   where id = p_id and estado = 'enviando';
end $$;

-- ---------- 4. Reparto automático ----------
create or replace function public.nexus_ia_reparto(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios;
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No estás en ese negocio.' using errcode = '42501'; end if;
  select * into n from public.nexus_negocios where id = p_negocio;
  return jsonb_build_object('auto', n.reparto_auto, 'modo', n.reparto_modo, 'abierto', public.nexus_ia_modo(p_negocio) in ('siempre','en_horario'),
    'personas', coalesce((select jsonb_agg(jsonb_build_object('usuario', m.usuario_id, 'nombre', m.nombre, 'recibe', m.recibe_chats,
        'hoy', m.ausente_el is distinct from public.nexus_ia_hoy(p_negocio),
        'abiertas', (select count(*) from public.nexus_platicas x where x.negocio_id = p_negocio and x.asignada_a = m.usuario_id
                       and x.etapa not in ('ganado','perdido'))) order by m.creado)
      from public.nexus_miembros m where m.negocio_id = p_negocio), '[]'::jsonb),
    'esperan', (select count(*) from public.nexus_platicas x where x.negocio_id = p_negocio and x.reparto_pendiente));
end $$;

create or replace function public.nexus_ia_guarda_reparto(p_negocio uuid, p_auto boolean, p_modo text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño cambia el reparto.' using errcode = '42501'; end if;
  if coalesce(p_modo,'') not in ('turnos','menos') then raise exception 'Elige por turnos o al que tiene menos.' using errcode = '22023'; end if;
  update public.nexus_negocios set reparto_auto = coalesce(p_auto, false), reparto_modo = p_modo where id = p_negocio;
  if not coalesce(p_auto, false) then update public.nexus_platicas set reparto_pendiente = false where negocio_id = p_negocio and reparto_pendiente; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nexus_ia_recibe_chats(p_negocio uuid, p_usuario uuid, p_recibe boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño cambia quién recibe chats.' using errcode = '42501'; end if;
  update public.nexus_miembros set recibe_chats = coalesce(p_recibe, true) where negocio_id = p_negocio and usuario_id = p_usuario;
  if not found then raise exception 'Esa persona no está en tu equipo.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Elige a quién le toca una plática. Regresa null si nadie puede recibirla ahora.
create or replace function public.nexus_ia_elige(p_platica uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare pl public.nexus_platicas; n public.nexus_negocios; v_hoy date; v_u uuid;
begin
  select * into pl from public.nexus_platicas where id = p_platica;
  select * into n from public.nexus_negocios where id = pl.negocio_id;
  v_hoy := public.nexus_ia_hoy(n.id);
  if public.nexus_ia_modo(n.id) not in ('siempre','en_horario') then return null; end if;
  -- El mismo cliente en otra red (mismo teléfono) vuelve con quien ya lo atendía, si trabaja hoy.
  if btrim(pl.telefono) <> '' then
    select x.asignada_a into v_u from public.nexus_platicas x join public.nexus_miembros m on m.negocio_id = x.negocio_id and m.usuario_id = x.asignada_a
     where x.negocio_id = n.id and x.id <> pl.id and x.telefono = pl.telefono and x.asignada_a is not null
       and m.ausente_el is distinct from v_hoy and m.recibe_chats
     order by x.ultimo_mensaje desc limit 1;
    if v_u is not null then return v_u; end if;
  end if;
  if n.reparto_modo = 'menos' then
    select m.usuario_id into v_u from public.nexus_miembros m
     where m.negocio_id = n.id and m.recibe_chats and m.ausente_el is distinct from v_hoy
     order by (select count(*) from public.nexus_platicas x where x.negocio_id = n.id and x.asignada_a = m.usuario_id and x.etapa not in ('ganado','perdido')),
              m.creado limit 1;
  else
    -- Por turnos: el siguiente después del último que recibió, en el orden en que entraron al equipo.
    with c as (select m.usuario_id, m.creado, row_number() over (order by m.creado, m.usuario_id) k from public.nexus_miembros m
                where m.negocio_id = n.id and m.recibe_chats and m.ausente_el is distinct from v_hoy),
         u as (select k from c where usuario_id = n.reparto_ultimo)
    select c.usuario_id into v_u from c
     order by case when c.k > coalesce((select k from u), 0) then 0 else 1 end, c.k limit 1;
  end if;
  return v_u;
end $$;

create or replace function public.nexus_ia_reparte(p_platica uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_u uuid; v_neg uuid;
begin
  select negocio_id into v_neg from public.nexus_platicas where id = p_platica and asignada_a is null for update;
  if v_neg is null then return null; end if;
  v_u := public.nexus_ia_elige(p_platica);
  if v_u is null then
    update public.nexus_platicas set reparto_pendiente = true where id = p_platica;
    return null;
  end if;
  update public.nexus_platicas set asignada_a = v_u, reparto_pendiente = false where id = p_platica;
  update public.nexus_negocios set reparto_ultimo = v_u where id = v_neg;
  return v_u;
end $$;

-- Al llegar una plática nueva, si el negocio tiene reparto automático.
create or replace function public.nexus_ia_reparte_nueva()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.asignada_a is null and exists (select 1 from public.nexus_negocios where id = new.negocio_id and reparto_auto) then
    perform public.nexus_ia_reparte(new.id);
  end if;
  return null;
end $$;
drop trigger if exists nexus_platicas_reparto on public.nexus_platicas;
create trigger nexus_platicas_reparto after insert on public.nexus_platicas for each row execute function public.nexus_ia_reparte_nueva();

-- Las que esperaban (fuera de horario o nadie trabajaba) se reparten cuando ya se puede. Sólo la función.
create or replace function public.nexus_ia_reparte_pendientes(p_negocio uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare r record; v int := 0;
begin
  for r in select x.id from public.nexus_platicas x join public.nexus_negocios n on n.id = x.negocio_id
            where x.reparto_pendiente and n.reparto_auto and (p_negocio is null or x.negocio_id = p_negocio)
            order by x.creado limit 50 loop
    if public.nexus_ia_reparte(r.id) is not null then v := v + 1; end if;
  end loop;
  update public.nexus_platicas set reparto_pendiente = false where reparto_pendiente and asignada_a is not null;
  return v;
end $$;

-- ---------- 5. Permisos ----------
revoke all on function public.nexus_ia_guarda_anuncio(text, text, text, jsonb)        from public;
revoke all on function public.nexus_ia_anuncios(uuid, date, text)                     from public;
revoke all on function public.nexus_ia_programa(uuid, text, timestamptz)              from public;
revoke all on function public.nexus_ia_programado_cancela(uuid)                       from public;
revoke all on function public.nexus_ia_programados(uuid)                              from public;
revoke all on function public.nexus_ia_programados_toma(uuid)                         from public;
revoke all on function public.nexus_ia_programado_listo(uuid, text)                   from public;
revoke all on function public.nexus_ia_reparto(uuid)                                  from public;
revoke all on function public.nexus_ia_guarda_reparto(uuid, boolean, text)            from public;
revoke all on function public.nexus_ia_recibe_chats(uuid, uuid, boolean)              from public;
revoke all on function public.nexus_ia_elige(uuid)                                    from public;
revoke all on function public.nexus_ia_reparte(uuid)                                  from public;
revoke all on function public.nexus_ia_reparte_pendientes(uuid)                       from public;
grant execute on function public.nexus_ia_anuncios(uuid, date, text)                   to authenticated;
grant execute on function public.nexus_ia_programa(uuid, text, timestamptz)            to authenticated;
grant execute on function public.nexus_ia_programado_cancela(uuid)                     to authenticated;
grant execute on function public.nexus_ia_programados(uuid)                            to authenticated;
grant execute on function public.nexus_ia_reparto(uuid)                                to authenticated;
grant execute on function public.nexus_ia_guarda_reparto(uuid, boolean, text)          to authenticated;
grant execute on function public.nexus_ia_recibe_chats(uuid, uuid, boolean)            to authenticated;
grant execute on function public.nexus_ia_guarda_anuncio(text, text, text, jsonb)      to service_role;
grant execute on function public.nexus_ia_programados_toma(uuid)                       to service_role;
grant execute on function public.nexus_ia_programado_listo(uuid, text)                 to service_role;
grant execute on function public.nexus_ia_reparte_pendientes(uuid)                     to service_role;
grant all on public.nexus_programados to service_role;

commit;
