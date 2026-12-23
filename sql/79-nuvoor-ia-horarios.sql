-- ============================================================
--  79 · NUVOOR IA: HORARIOS, QUIÉN CONTESTÓ Y MEDIDOR DE WHATSAPP
--  23 dic 2026. Correr después del 75, 76, 77 y 78. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Decisiones de Carlos (23 dic 2026, «Voy con las 7»):
--   1. El horario es del negocio y cada quien marca si trabaja hoy.
--   2. Dentro del horario la IA espera 5 minutos (el dueño puede poner 3 o 10).
--   3. Si nadie contestó en ese tiempo, la IA contesta sólo lo que está en
--      la base (y cotiza con sus precios); lo demás lo deja al equipo.
--   4. La plática se queda con quien ya atendía al cliente; una nueva es de
--      quien la conteste primero.
--   5. Fuera de horario la IA contesta y cotiza con los precios de la base.
--   6. Los avisos sólo van en la Bandeja, con sonido.
--   7. Al llegar a las respuestas gratis de WhatsApp del mes se avisa al 80%
--      y al 100%, sin cortar nada.
--
--  Sin horario («Usar horario» apagado) todo sigue como antes.
--  Después de correrlo hay que volver a publicar la función nuvoor-ia.
-- ============================================================

begin;

-- ---------- 1. Columnas nuevas ----------
alter table public.nexus_negocios add column if not exists horario_activo boolean not null default false;
alter table public.nexus_negocios add column if not exists horario jsonb not null default '{}'::jsonb;   -- {"1":{"de":"09:00","a":"18:00"}, … "7"}; 1 = lunes
alter table public.nexus_negocios add column if not exists espera_ia int not null default 5;
alter table public.nexus_negocios add column if not exists zona text not null default 'America/Mexico_City';
do $$ begin
  alter table public.nexus_negocios add constraint nexus_negocios_espera_ia_chk check (espera_ia between 1 and 60);
exception when duplicate_object then null; end $$;

alter table public.nexus_miembros add column if not exists ausente_el date;           -- el día que marcó «Hoy no trabajo»
alter table public.nexus_platicas add column if not exists ia_espera_hasta timestamptz; -- la IA contesta a esta hora si nadie lo hizo
alter table public.nexus_mensajes add column if not exists motivo_ia text not null default '';
do $$ begin
  alter table public.nexus_mensajes add constraint nexus_mensajes_motivo_ia_chk check (motivo_ia in ('','fuera_horario','sin_respuesta','nadie_hoy'));
exception when duplicate_object then null; end $$;
create index if not exists nexus_platicas_espera_idx on public.nexus_platicas(ia_espera_hasta) where ia_espera_hasta is not null;

create or replace function public.nuvoor_ia_horarios_disponible()
returns boolean language sql immutable as $$ select true $$;

-- ---------- 2. ¿Está abierto el negocio? ¿Alguien trabaja hoy? ----------
create or replace function public.nexus_ia_hoy(p_negocio uuid)
returns date language sql stable security definer set search_path = public
as $$ select (now() at time zone coalesce((select zona from public.nexus_negocios where id = p_negocio), 'America/Mexico_City'))::date $$;

create or replace function public.nexus_ia_abierto(p_negocio uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios; v_local timestamp; h jsonb;
begin
  select * into n from public.nexus_negocios where id = p_negocio;
  if n.id is null then return false; end if;
  v_local := now() at time zone n.zona;
  h := n.horario -> extract(isodow from v_local)::int::text;
  if h is null or coalesce(h->>'de','') = '' or coalesce(h->>'a','') = '' then return false; end if;
  return v_local::time >= (h->>'de')::time and v_local::time < (h->>'a')::time;
end $$;

-- siempre (sin horario) · en_horario · fuera_horario · nadie_hoy
create or replace function public.nexus_ia_modo(p_negocio uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios;
begin
  select * into n from public.nexus_negocios where id = p_negocio;
  if n.id is null or not n.horario_activo then return 'siempre'; end if;
  if not public.nexus_ia_abierto(p_negocio) then return 'fuera_horario'; end if;
  if not exists (select 1 from public.nexus_miembros m where m.negocio_id = p_negocio
                  and m.ausente_el is distinct from public.nexus_ia_hoy(p_negocio)) then return 'nadie_hoy'; end if;
  return 'en_horario';
end $$;

-- ---------- 3. Lo que la función nuvoor-ia necesita para contestar ----------
create or replace function public.nexus_ia_paquete(p_platica uuid, p_mensaje uuid, p_motivo text,
  p_contestar boolean, p_propone boolean, p_solo_base boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare pl public.nexus_platicas; c public.nexus_canales; n public.nexus_negocios; u public.nexus_uso; m public.nexus_mensajes;
begin
  select * into pl from public.nexus_platicas where id = p_platica;
  select * into c from public.nexus_canales where id = pl.canal_id;
  select * into n from public.nexus_negocios where id = pl.negocio_id;
  select * into m from public.nexus_mensajes where id = p_mensaje;
  select * into u from public.nexus_uso where negocio_id = pl.negocio_id and mes = public.nexus_ia_mes();
  return jsonb_build_object('ok', true, 'contestar', p_contestar, 'propone', p_propone, 'solo_base', p_solo_base, 'motivo_ia', coalesce(p_motivo, ''),
    'mensaje_id', m.id, 'platica_id', pl.id, 'canal_id', c.id, 'red', c.red, 'cuenta', c.cuenta, 'prueba', c.prueba,
    'contacto', pl.contacto, 'cliente', pl.nombre, 'etiqueta', pl.etiqueta, 'clase', m.clase, 'texto', m.texto,
    'negocio', jsonb_build_object('id', n.id, 'nombre', n.nombre, 'giro', n.giro),
    'tope', n.tope_platicas, 'usadas', coalesce(u.platicas, 0), 'ya_contada', pl.contada_mes = public.nexus_ia_mes(),
    'base', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'tipo', b.tipo, 'titulo', b.titulo, 'detalle', b.detalle,
                 'precio', b.precio, 'claves', b.claves, 'activo', b.activo) order by b.tipo, b.orden)
               from public.nexus_base b where b.negocio_id = pl.negocio_id and b.activo), '[]'::jsonb),
    'historial', coalesce((select jsonb_agg(jsonb_build_object('de', h.de, 'texto', h.texto) order by h.creado)
               from (select de, texto, creado from public.nexus_mensajes
                      where platica_id = pl.id and texto <> '' and estado <> 'retenido' order by creado desc limit 12) h), '[]'::jsonb));
end $$;

-- Llega un mensaje de Meta. Igual que en el 76, más el horario.
create or replace function public.nexus_ia_recibe(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.nexus_canales; pl public.nexus_platicas; n public.nexus_negocios;
        v_de text; v_txt text := left(coalesce(p->>'texto',''), 4096); v_id uuid; v_eco boolean := coalesce((p->>'eco')::boolean, false);
        v_resumen text; v_modo text; v_puede boolean;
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
  v_de := case when v_eco then 'persona' else 'cliente' end;
  insert into public.nexus_mensajes(platica_id, negocio_id, de, clase, texto, media, estado, id_meta, creado)
  values (pl.id, pl.negocio_id, v_de, left(coalesce(p->>'clase','texto'), 20), v_txt, coalesce(p->'media','{}'::jsonb),
          case when v_eco then 'enviado' else 'recibido' end, p->>'id_meta', clock_timestamp())
  on conflict do nothing returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', true, 'repetido', true); end if;

  if v_eco then
    -- Alguien contestó desde la app de Meta. Con horario la IA no se apaga: sólo deja de esperar.
    update public.nexus_platicas set ia_activa = case when n.horario_activo then ia_activa else false end,
           ia_espera_hasta = null, ultimo_texto = v_resumen, ultimo_mensaje = now() where id = pl.id;
    return jsonb_build_object('ok', true, 'contestar', false);
  end if;

  update public.nexus_platicas
     set no_leidos = no_leidos + 1, ultimo_texto = v_resumen, ultimo_mensaje = now(), ultimo_cliente = now(),
         etiqueta = case when etiqueta = 'solo_info' then 'prospecto' else etiqueta end
   where id = pl.id returning * into pl;

  v_modo := public.nexus_ia_modo(n.id);
  v_puede := n.ia_sola and pl.ia_activa and not pl.necesita_persona;
  if v_puede and v_modo = 'en_horario' then
    -- En horario y con alguien trabajando: la IA espera; si nadie contesta, entra.
    update public.nexus_platicas set ia_espera_hasta = coalesce(ia_espera_hasta, now() + make_interval(mins => n.espera_ia)) where id = pl.id;
    return jsonb_build_object('ok', true, 'contestar', false, 'espera', true);
  end if;
  return public.nexus_ia_paquete(pl.id, v_id, case v_modo when 'fuera_horario' then 'fuera_horario' when 'nadie_hoy' then 'nadie_hoy' else '' end,
    v_puede, not n.ia_sola and pl.ia_activa, false);
end $$;

-- Las pláticas en las que ya pasó la espera y nadie contestó. Las toma una sola vez.
create or replace function public.nexus_ia_vencidas(p_negocio uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; pl public.nexus_platicas; n public.nexus_negocios; v_ult public.nexus_mensajes; v_modo text; v_out jsonb := '[]'::jsonb;
begin
  for r in select x.id from public.nexus_platicas x
            where x.ia_espera_hasta is not null and x.ia_espera_hasta <= now() and (p_negocio is null or x.negocio_id = p_negocio)
            order by x.ia_espera_hasta limit 20 for update skip locked loop
    update public.nexus_platicas set ia_espera_hasta = null where id = r.id returning * into pl;
    select * into n from public.nexus_negocios where id = pl.negocio_id;
    select * into v_ult from public.nexus_mensajes where platica_id = pl.id and estado <> 'retenido' order by creado desc limit 1;
    if v_ult.de = 'cliente' and n.ia_sola and pl.ia_activa and not pl.necesita_persona then
      v_modo := public.nexus_ia_modo(n.id);
      v_out := v_out || jsonb_build_array(case when v_modo = 'en_horario'
        then public.nexus_ia_paquete(pl.id, v_ult.id, 'sin_respuesta', true, false, true)
        else public.nexus_ia_paquete(pl.id, v_ult.id, case when v_modo in ('fuera_horario','nadie_hoy') then v_modo else '' end, true, false, false) end);
    end if;
  end loop;
  return v_out;
end $$;

-- Por qué contestó la IA (se ve en la burbuja).
create or replace function public.nexus_ia_motivo(p_mensaje uuid, p_motivo text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_motivo,'') not in ('','fuera_horario','sin_respuesta','nadie_hoy') then return jsonb_build_object('ok', false); end if;
  update public.nexus_mensajes set motivo_ia = coalesce(p_motivo,'') where id = p_mensaje and de in ('ia','base','filtro');
  return jsonb_build_object('ok', found);
end $$;

-- ---------- 4. Una persona contesta ----------
-- Como en el 76, más: queda su nombre del equipo, la IA deja de esperar y, si la
-- plática no tenía responsable, queda asignada a quien contestó primero.
create or replace function public.nexus_ia_prepara_envio(p_platica uuid, p_texto text, p_nombre text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica); c public.nexus_canales; v_id uuid; v_t text := btrim(coalesce(p_texto,''));
        v_horario boolean; v_nombre text;
begin
  if v_t = '' then raise exception 'Escribe el mensaje.' using errcode = '22023'; end if;
  if length(v_t) > 4096 then raise exception 'El mensaje es muy largo.' using errcode = '22023'; end if;
  select * into c from public.nexus_canales where id = p.canal_id;
  if c.estado <> 'activo' then raise exception 'Ese canal está pausado. Actívalo en Canales y plan.' using errcode = '22023'; end if;
  select horario_activo into v_horario from public.nexus_negocios where id = p.negocio_id;
  select coalesce(nullif(btrim(m.nombre), ''), nullif(btrim(coalesce(p_nombre,'')), ''), '') into v_nombre
    from public.nexus_miembros m where m.negocio_id = p.negocio_id and m.usuario_id = auth.uid();
  insert into public.nexus_mensajes(platica_id, negocio_id, de, texto, estado, autor, autor_nombre)
  values (p.id, p.negocio_id, 'persona', v_t, 'pendiente', auth.uid(), left(coalesce(v_nombre, btrim(coalesce(p_nombre,''))), 60)) returning id into v_id;
  update public.nexus_platicas
     set ia_activa = case when v_horario then ia_activa else false end,   -- sin horario, como antes: la IA deja la plática
         ia_espera_hasta = null, necesita_persona = false, motivo = '',
         asignada_a = coalesce(asignada_a, auth.uid()),
         ultimo_texto = left(v_t, 200), ultimo_mensaje = now()
   where id = p.id;
  return jsonb_build_object('mensaje_id', v_id, 'canal_id', c.id, 'red', c.red, 'cuenta', c.cuenta, 'contacto', p.contacto, 'prueba', c.prueba, 'texto', v_t);
end $$;

-- ---------- 5. Lo que ve la Bandeja ----------
create or replace function public.nexus_ia_bandeja(p_negocio uuid, p_filtro text default 'todas')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios;
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  select * into n from public.nexus_negocios where id = p_negocio;
  return jsonb_build_object(
    'ia_sola', n.ia_sola,
    'horario', jsonb_build_object('activo', n.horario_activo, 'modo', public.nexus_ia_modo(p_negocio), 'espera', n.espera_ia,
       'trabajo_hoy', coalesce((select m.ausente_el is distinct from public.nexus_ia_hoy(p_negocio) from public.nexus_miembros m
                                 where m.negocio_id = p_negocio and m.usuario_id = auth.uid()), true)),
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
               'ultimo_cliente', p.ultimo_cliente, 'espera_hasta', p.ia_espera_hasta) order by p.ultimo_mensaje desc)
        from (select * from public.nexus_platicas x
               where x.negocio_id = p_negocio
                 and (coalesce(p_filtro,'todas') = 'todas'
                      or (p_filtro = 'prospecto' and x.etiqueta in ('prospecto','cotizado'))
                      or (p_filtro = 'solo_info' and x.etiqueta = 'solo_info')
                      or (p_filtro = 'persona' and x.necesita_persona))
               order by x.ultimo_mensaje desc limit 200) p
        join public.nexus_canales c on c.id = p.canal_id), '[]'::jsonb));
end $$;

create or replace function public.nexus_ia_mensajes(p_platica uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  update public.nexus_platicas set no_leidos = 0 where id = p.id and no_leidos > 0;
  return jsonb_build_object('platica', jsonb_build_object('id', p.id, 'nombre', p.nombre, 'telefono', p.telefono,
             'etiqueta', p.etiqueta, 'ia_activa', p.ia_activa, 'necesita_persona', p.necesita_persona, 'motivo', p.motivo,
             'ultimo_cliente', p.ultimo_cliente, 'espera_hasta', p.ia_espera_hasta,
             'red', (select red from public.nexus_canales where id = p.canal_id)),
    'mensajes', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'de', m.de, 'clase', m.clase, 'texto', m.texto,
             'media', m.media - 'ruta', 'estado', m.estado, 'error', m.error, 'autor_nombre', m.autor_nombre, 'motivo_ia', m.motivo_ia, 'creado', m.creado) order by m.creado)
        from (select * from public.nexus_mensajes where platica_id = p.id order by creado desc limit 200) m), '[]'::jsonb),
    'cotizaciones', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'folio', c.folio, 'total', c.total, 'estado', c.estado, 'creado', c.creado) order by c.creado)
        from public.nexus_cotizaciones c where c.platica_id = p.id), '[]'::jsonb));
end $$;

-- ---------- 6. Ajustes → Horarios ----------
create or replace function public.nexus_ia_horario(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios; v_hoy date := public.nexus_ia_hoy(p_negocio);
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No estás en ese negocio.' using errcode = '42501'; end if;
  select * into n from public.nexus_negocios where id = p_negocio;
  return jsonb_build_object('activo', n.horario_activo, 'horario', n.horario, 'espera', n.espera_ia, 'zona', n.zona,
    'modo', public.nexus_ia_modo(p_negocio), 'hoy', v_hoy,
    'personas', coalesce((select jsonb_agg(jsonb_build_object('usuario', m.usuario_id, 'nombre', m.nombre, 'rol', m.rol,
                   'soy_yo', m.usuario_id = auth.uid(), 'trabaja_hoy', m.ausente_el is distinct from v_hoy) order by m.creado)
       from public.nexus_miembros m where m.negocio_id = p_negocio), '[]'::jsonb));
end $$;

create or replace function public.nexus_ia_guarda_horario(p_negocio uuid, p_activo boolean, p_horario jsonb, p_espera int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k text; v jsonb; v_limpio jsonb := '{}'::jsonb;
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño cambia el horario.' using errcode = '42501'; end if;
  if coalesce(p_espera, 0) not between 1 and 60 then raise exception 'La espera va de 1 a 60 minutos.' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(p_horario, '{}'::jsonb)) <> 'object' then raise exception 'El horario no es válido.' using errcode = '22023'; end if;
  for k, v in select * from jsonb_each(coalesce(p_horario, '{}'::jsonb)) loop
    if k !~ '^[1-7]$' then raise exception 'El horario no es válido.' using errcode = '22023'; end if;
    if jsonb_typeof(v) <> 'object' or coalesce(v->>'de','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or coalesce(v->>'a','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Escribe las horas como 09:00.' using errcode = '22023'; end if;
    if (v->>'de')::time >= (v->>'a')::time then raise exception 'La hora de cierre va después de la de apertura.' using errcode = '22023'; end if;
    v_limpio := v_limpio || jsonb_build_object(k, jsonb_build_object('de', v->>'de', 'a', v->>'a'));
  end loop;
  if coalesce(p_activo, false) and v_limpio = '{}'::jsonb then raise exception 'Marca al menos un día abierto.' using errcode = '22023'; end if;
  update public.nexus_negocios set horario_activo = coalesce(p_activo, false), horario = v_limpio, espera_ia = p_espera where id = p_negocio;
  -- Sin horario ya no hay esperas.
  if not coalesce(p_activo, false) then update public.nexus_platicas set ia_espera_hasta = null where negocio_id = p_negocio and ia_espera_hasta is not null; end if;
  return jsonb_build_object('ok', true, 'modo', public.nexus_ia_modo(p_negocio));
end $$;

-- «Hoy trabajo / Hoy no trabajo». Cada quien el suyo; el dueño puede marcar a cualquiera.
create or replace function public.nexus_ia_trabajo_hoy(p_negocio uuid, p_trabaja boolean, p_usuario uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_u uuid := coalesce(p_usuario, auth.uid());
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No estás en ese negocio.' using errcode = '42501'; end if;
  if v_u is distinct from auth.uid() and not public.nexus_ia_soy_dueno(p_negocio) then
    raise exception 'Sólo el dueño marca a otras personas.' using errcode = '42501'; end if;
  update public.nexus_miembros set ausente_el = case when coalesce(p_trabaja, true) then null else public.nexus_ia_hoy(p_negocio) end
   where negocio_id = p_negocio and usuario_id = v_u;
  if not found then raise exception 'Esa persona no está en tu equipo.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true, 'modo', public.nexus_ia_modo(p_negocio));
end $$;

-- ---------- 7. Resumen por colaborador (últimos días) ----------
create or replace function public.nexus_ia_resumen(p_negocio uuid, p_dias int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_desde timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 366)));
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño ve el resumen.' using errcode = '42501'; end if;
  return jsonb_build_object('dias', greatest(1, least(coalesce(p_dias, 30), 366)), 'filas', coalesce((
    with m as (
      select x.platica_id, x.de, x.autor, x.creado,
             lag(x.de) over w as de_ant, lag(x.creado) over w as creado_ant
        from public.nexus_mensajes x
       where x.negocio_id = p_negocio and x.creado >= v_desde and x.estado <> 'retenido'
      window w as (partition by x.platica_id order by x.creado)),
    q as (
      select case when de = 'persona' then coalesce(autor::text, 'equipo') else 'ia' end as quien, platica_id, creado, de_ant, creado_ant
        from m where de in ('persona','ia','base','filtro')),
    cot as (
      select case when hecha_por = 'ia' then 'ia' else coalesce(creado_por::text, 'equipo') end as quien, count(*) as n
        from public.nexus_cotizaciones where negocio_id = p_negocio and creado >= v_desde group by 1),
    t as (
      select quien, count(distinct platica_id) as platicas, count(*) as mensajes,
             round(avg(extract(epoch from creado - creado_ant) / 60) filter (where de_ant = 'cliente')::numeric, 1) as respuesta_min
        from q group by quien)
    select jsonb_agg(jsonb_build_object('quien', t.quien,
             'nombre', case when t.quien = 'ia' then 'Nuvoor IA' when t.quien = 'equipo' then 'Tu equipo'
                            else coalesce((select nullif(mm.nombre, '') from public.nexus_miembros mm where mm.negocio_id = p_negocio and mm.usuario_id::text = t.quien),
                                          (select x.autor_nombre from public.nexus_mensajes x where x.negocio_id = p_negocio and x.autor::text = t.quien and x.autor_nombre <> '' order by x.creado desc limit 1),
                                          'Sin nombre') end,
             'es_ia', t.quien = 'ia', 'platicas', t.platicas, 'mensajes', t.mensajes, 'respuesta_min', t.respuesta_min,
             'cotizaciones', coalesce((select n from cot where cot.quien = t.quien), 0))
           order by (t.quien = 'ia'), t.platicas desc)
      from t), '[]'::jsonb));
end $$;

-- ---------- 8. Medidor de WhatsApp del mes (por número) ----------
-- Meta cobra cada respuesta después de las primeras 1,000 del mes por número.
-- Aquí contamos lo que salió de cada número desde Nuvoor IA o la app de Meta.
create or replace function public.nexus_ia_medidor(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_mes date := public.nexus_ia_mes();
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño ve el medidor.' using errcode = '42501'; end if;
  return jsonb_build_object('mes', v_mes, 'gratis', 1000, 'usd', 0.0085, 'numeros', coalesce((
    select jsonb_agg(jsonb_build_object('canal', c.id, 'nombre', c.nombre, 'prueba', c.prueba,
             'enviadas', s.total, 'por_ia', s.por_ia, 'por_equipo', s.por_equipo) order by c.creado)
      from public.nexus_canales c
      cross join lateral (
        select count(*) as total,
               count(*) filter (where m.de in ('ia','base','filtro')) as por_ia,
               count(*) filter (where m.de = 'persona') as por_equipo
          from public.nexus_mensajes m join public.nexus_platicas p on p.id = m.platica_id
         where p.canal_id = c.id and m.de <> 'cliente' and m.estado in ('enviado','entregado','leido')
           and m.creado >= (v_mes::timestamp at time zone 'America/Mexico_City')) s
     where c.negocio_id = p_negocio and c.red = 'whatsapp'), '[]'::jsonb));
end $$;

-- ---------- 9. Permisos ----------
revoke all on function public.nexus_ia_hoy(uuid)                                      from public;
revoke all on function public.nexus_ia_abierto(uuid)                                  from public;
revoke all on function public.nexus_ia_modo(uuid)                                     from public;
revoke all on function public.nexus_ia_paquete(uuid, uuid, text, boolean, boolean, boolean) from public;
revoke all on function public.nexus_ia_recibe(jsonb)                                  from public;
revoke all on function public.nexus_ia_vencidas(uuid)                                 from public;
revoke all on function public.nexus_ia_motivo(uuid, text)                             from public;
revoke all on function public.nexus_ia_prepara_envio(uuid, text, text)                from public;
revoke all on function public.nexus_ia_bandeja(uuid, text)                            from public;
revoke all on function public.nexus_ia_mensajes(uuid)                                 from public;
revoke all on function public.nexus_ia_horario(uuid)                                  from public;
revoke all on function public.nexus_ia_guarda_horario(uuid, boolean, jsonb, int)      from public;
revoke all on function public.nexus_ia_trabajo_hoy(uuid, boolean, uuid)              from public;
revoke all on function public.nexus_ia_resumen(uuid, int)                             from public;
revoke all on function public.nexus_ia_medidor(uuid)                                  from public;
grant execute on function public.nuvoor_ia_horarios_disponible()                      to anon, authenticated;
grant execute on function public.nexus_ia_prepara_envio(uuid, text, text)             to authenticated;
grant execute on function public.nexus_ia_bandeja(uuid, text)                         to authenticated;
grant execute on function public.nexus_ia_mensajes(uuid)                              to authenticated;
grant execute on function public.nexus_ia_horario(uuid)                               to authenticated;
grant execute on function public.nexus_ia_guarda_horario(uuid, boolean, jsonb, int)   to authenticated;
grant execute on function public.nexus_ia_trabajo_hoy(uuid, boolean, uuid)           to authenticated;
grant execute on function public.nexus_ia_resumen(uuid, int)                          to authenticated;
grant execute on function public.nexus_ia_medidor(uuid)                               to authenticated;
-- Sólo la función nuvoor-ia (llave de servicio):
grant execute on function public.nexus_ia_recibe(jsonb)                               to service_role;
grant execute on function public.nexus_ia_vencidas(uuid)                              to service_role;
grant execute on function public.nexus_ia_motivo(uuid, text)                          to service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '79 · Nuvoor IA: horarios, quién contestó y medidor' as migracion,
       public.nuvoor_ia_horarios_disponible() as listo,
       (select count(*) from public.nexus_negocios where horario_activo) as negocios_con_horario,
       (select count(*) from public.nexus_platicas where ia_espera_hasta is not null) as esperando_a_la_ia;
