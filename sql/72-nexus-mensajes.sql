-- ============================================================
--  72 · MENSAJES: WHATSAPP, MESSENGER E INSTAGRAM EN IMPRENTA
--       (Nexus, fase 1: la bandeja, todavía sin IA)
--  21 dic 2026. Correr después de 19 (negocios por correo) y 06 (Lab).
--  Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (17 nov 2026): que desde Nuvoor Imprenta se contesten
--  los mensajes de Meta en una sola bandeja, y que después Nexus sea otro
--  agente del equipo que ayude a contestar. Nexus es una empresa aparte con
--  su propia IA (en NVIDIA) que se conecta a Nuvoor como agente (21 dic 2026):
--  la bandeja y los canales viven en Nuvoor y funcionan sin Nexus.
--
--  Qué agrega:
--   1. nexus_canales: qué número de WhatsApp, página de Facebook o cuenta
--      de Instagram es de qué negocio. NO guarda llaves ni tokens: esos
--      viven en los secretos de Supabase.
--   2. nexus_conversaciones y nexus_mensajes: la bandeja. Cada mensaje de
--      Meta se guarda una sola vez (id_meta), aunque Meta lo mande dos.
--   3. nexus_ajustes: el modo de Nexus (por ahora sólo «Apagado»: contesta
--      el equipo, hasta conectar el servicio de Nexus) y el aviso fuera de horario.
--   4. Las funciones que usa la pantalla Mensajes y la función de Supabase
--      «nexus-meta» (la que recibe y manda los mensajes).
--
--  Quién ve qué: Administrador y Ventas del negocio ven y contestan.
--  Diseño y Producción no. Conectar un canal lo hace sólo Nuvoor (el
--  staff dueño del Lab), porque en esta fase las llaves de Meta son las
--  de la cuenta de prueba de Carlos.
--
--  Sin este SQL la app sigue igual: la sección Mensajes dice que falta
--  este paso.
-- ============================================================

begin;

-- ---------- 1. Canales ----------
create table if not exists public.nexus_canales (
  id         uuid        primary key default gen_random_uuid(),
  cuenta_id  uuid        not null references public.cuentas(id) on delete cascade,
  tipo       text        not null check (tipo in ('whatsapp','messenger','instagram')),
  id_externo text        not null check (id_externo ~ '^[0-9]{5,30}$'),  -- WhatsApp: phone_number_id · Messenger: id de la página · Instagram: id de la cuenta
  nombre     text        not null default '' check (length(nombre) <= 80),
  activo     boolean     not null default true,
  conecto    uuid                 default auth.uid(),
  creado     timestamptz not null default now(),
  unique (tipo, id_externo)
);
create index if not exists nexus_canales_cuenta_idx on public.nexus_canales(cuenta_id);
comment on table public.nexus_canales is
  'Número de WhatsApp, página de Facebook o cuenta de Instagram de cada negocio. Sin tokens: esos van en los secretos de Supabase.';

-- ---------- 2. Ajustes ----------
create table if not exists public.nexus_ajustes (
  cuenta_id     uuid        primary key references public.cuentas(id) on delete cascade,
  modo          text        not null default 'apagado' check (modo in ('apagado','copiloto','automatico')),
  aviso_fuera   text        not null default '' check (length(aviso_fuera) <= 600),
  archivar_dias int         not null default 7 check (archivar_dias between 1 and 90),
  por           uuid                 default auth.uid(),
  actualizado   timestamptz not null default now()
);

-- ---------- 3. Conversaciones ----------
create table if not exists public.nexus_conversaciones (
  id              uuid        primary key default gen_random_uuid(),
  cuenta_id       uuid        not null references public.cuentas(id) on delete cascade,
  canal_id        uuid        not null references public.nexus_canales(id) on delete cascade,
  tipo            text        not null check (tipo in ('whatsapp','messenger','instagram')),
  contacto        text        not null check (length(contacto) between 1 and 64),  -- wa_id, PSID o IGSID
  nombre          text        not null default '' check (length(nombre) <= 80),
  telefono        text        not null default '' check (length(telefono) <= 24),
  cliente_id      text                 check (cliente_id is null or length(cliente_id) <= 80),
  estado          text        not null default 'humano' check (estado in ('nexus','te_necesita','humano','cerrada')),
  motivo          text        not null default '' check (length(motivo) <= 120),
  asignado        uuid,
  asignado_nombre text        not null default '' check (length(asignado_nombre) <= 60),
  ultima_entrada  timestamptz,                         -- último mensaje del cliente: abre la ventana de 24 h
  ultimo_mensaje  timestamptz not null default now(),
  ultimo_texto    text        not null default '' check (length(ultimo_texto) <= 160),
  ultimo_de       text        not null default 'cliente' check (ultimo_de in ('cliente','persona','nexus')),
  sin_leer        int         not null default 0 check (sin_leer >= 0),
  archivada       boolean     not null default false,
  creado          timestamptz not null default now(),
  unique (canal_id, contacto)
);
create index if not exists nexus_conv_cuenta_idx on public.nexus_conversaciones(cuenta_id, ultimo_mensaje desc);

-- ---------- 4. Mensajes ----------
create table if not exists public.nexus_mensajes (
  id              uuid        primary key default gen_random_uuid(),
  cuenta_id       uuid        not null references public.cuentas(id) on delete cascade,
  conversacion_id uuid        not null references public.nexus_conversaciones(id) on delete cascade,
  direccion       text        not null check (direccion in ('entra','sale')),
  autor           text        not null check (autor in ('cliente','persona','nexus')),
  autor_id        uuid,
  autor_nombre    text        not null default '' check (length(autor_nombre) <= 60),
  clase           text        not null default 'texto'
                  check (clase in ('texto','imagen','audio','video','documento','ubicacion','sticker','contacto','reaccion','otro')),
  texto           text        not null default '' check (length(texto) <= 4096),
  media           jsonb       not null default '{}'::jsonb,
  id_meta         text                 check (id_meta is null or length(id_meta) between 1 and 200),
  estado          text        not null default 'recibido'
                  check (estado in ('recibido','enviando','enviado','entregado','leido','fallo')),
  error           text        not null default '' check (length(error) <= 300),
  creado          timestamptz not null default now()
);
create unique index if not exists nexus_mensajes_meta_uq on public.nexus_mensajes(id_meta) where id_meta is not null;
create index if not exists nexus_mensajes_conv_idx on public.nexus_mensajes(conversacion_id, creado);

-- ---------- 5. Permisos: leer sí (Admin y Ventas), escribir sólo con las funciones ----------
alter table public.nexus_canales        enable row level security;
alter table public.nexus_ajustes        enable row level security;
alter table public.nexus_conversaciones enable row level security;
alter table public.nexus_mensajes       enable row level security;

revoke all on public.nexus_canales, public.nexus_ajustes, public.nexus_conversaciones, public.nexus_mensajes
  from public, anon, authenticated;
grant select on public.nexus_canales, public.nexus_ajustes, public.nexus_conversaciones, public.nexus_mensajes
  to authenticated;

drop policy if exists nexus_canales_leer on public.nexus_canales;
create policy nexus_canales_leer on public.nexus_canales
  for select using (public.rol_en(cuenta_id) in ('admin','ventas'));
drop policy if exists nexus_ajustes_leer on public.nexus_ajustes;
create policy nexus_ajustes_leer on public.nexus_ajustes
  for select using (public.rol_en(cuenta_id) in ('admin','ventas'));
drop policy if exists nexus_conv_leer on public.nexus_conversaciones;
create policy nexus_conv_leer on public.nexus_conversaciones
  for select using (public.rol_en(cuenta_id) in ('admin','ventas'));
drop policy if exists nexus_msj_leer on public.nexus_mensajes;
create policy nexus_msj_leer on public.nexus_mensajes
  for select using (public.rol_en(cuenta_id) in ('admin','ventas'));

-- ---------- 6. Funciones de la pantalla ----------

-- La señal del Lab y de la app: «el SQL 72 ya está puesto».
create or replace function public.nuvoor_nexus_disponible()
returns boolean language sql immutable as $$ select true $$;

-- ¿Quien entró puede conectar canales? (sólo el staff dueño de Nuvoor, en esta fase)
create or replace function public.nexus_puedo_conectar()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.es_super(), false) $$;

-- Conectar (o volver a prender) un canal para un negocio. Sólo Nuvoor.
create or replace function public.nexus_conecta_canal(
  p_cuenta uuid, p_tipo text, p_id_externo text, p_nombre text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_otra uuid; v_id uuid; v_ext text := btrim(coalesce(p_id_externo,''));
begin
  if auth.uid() is null or not coalesce(public.es_super(), false) then
    raise exception 'Sólo Nuvoor conecta canales por ahora. Avísanos y lo hacemos contigo.' using errcode = '42501';
  end if;
  if p_tipo not in ('whatsapp','messenger','instagram') then
    raise exception 'Escoge WhatsApp, Messenger o Instagram.' using errcode = '22023';
  end if;
  if v_ext !~ '^[0-9]{5,30}$' then
    raise exception 'El identificador del canal son sólo números (lo da Meta).' using errcode = '22023';
  end if;
  if not exists (select 1 from public.cuentas where id = p_cuenta) then
    raise exception 'No encontré ese negocio.' using errcode = '22023';
  end if;
  select cuenta_id into v_otra from public.nexus_canales where tipo = p_tipo and id_externo = v_ext;
  if v_otra is not null and v_otra <> p_cuenta then
    raise exception 'Ese canal ya está conectado a otro negocio.' using errcode = '23505';
  end if;
  insert into public.nexus_canales(cuenta_id, tipo, id_externo, nombre, activo)
  values (p_cuenta, p_tipo, v_ext, left(btrim(coalesce(p_nombre,'')), 80), true)
  on conflict (tipo, id_externo) do update
    set nombre = coalesce(nullif(excluded.nombre,''), nexus_canales.nombre), activo = true
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Apagar un canal (los mensajes que ya llegaron se quedan).
create or replace function public.nexus_quita_canal(p_canal uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not coalesce(public.es_super(), false) then
    raise exception 'Sólo Nuvoor desconecta canales por ahora.' using errcode = '42501';
  end if;
  update public.nexus_canales set activo = false where id = p_canal;
  return jsonb_build_object('ok', found);
end $$;

-- Ajustes del negocio. En la fase 1 Nexus (servicio aparte) no está conectado: sólo «apagado».
create or replace function public.nexus_guarda_ajustes(
  p_cuenta uuid, p_modo text, p_aviso_fuera text, p_archivar_dias int)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.rol_en(p_cuenta) is distinct from 'admin' then
    raise exception 'Sólo el administrador cambia los ajustes de Mensajes.' using errcode = '42501';
  end if;
  if coalesce(p_modo,'apagado') <> 'apagado' then
    raise exception 'Nexus todavía no está conectado a este negocio. Por ahora contesta tu equipo.' using errcode = '22023';
  end if;
  if coalesce(p_archivar_dias, 7) not between 1 and 90 then
    raise exception 'Archivar va de 1 a 90 días.' using errcode = '22023';
  end if;
  insert into public.nexus_ajustes(cuenta_id, modo, aviso_fuera, archivar_dias, por, actualizado)
  values (p_cuenta, 'apagado', left(btrim(coalesce(p_aviso_fuera,'')), 600), coalesce(p_archivar_dias, 7), auth.uid(), now())
  on conflict (cuenta_id) do update
    set modo = excluded.modo, aviso_fuera = excluded.aviso_fuera,
        archivar_dias = excluded.archivar_dias, por = excluded.por, actualizado = now();
  return jsonb_build_object('ok', true);
end $$;

-- Lo que hace una persona sobre una conversación.
create or replace function public.nexus_accion(p_conv uuid, p_accion text, p_dato text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.nexus_conversaciones; v_dato text := left(btrim(coalesce(p_dato,'')), 80);
begin
  select * into c from public.nexus_conversaciones where id = p_conv;
  if not found or auth.uid() is null or public.rol_en(c.cuenta_id) not in ('admin','ventas') then
    raise exception 'No tienes acceso a esa conversación.' using errcode = '42501';
  end if;
  case p_accion
    when 'leida' then
      update public.nexus_conversaciones set sin_leer = 0 where id = p_conv;
    when 'tomar' then
      update public.nexus_conversaciones
         set asignado = auth.uid(), asignado_nombre = left(v_dato, 60),
             estado = 'humano', motivo = '', archivada = false
       where id = p_conv;
    when 'soltar' then
      update public.nexus_conversaciones set asignado = null, asignado_nombre = '' where id = p_conv;
    when 'cerrar' then
      update public.nexus_conversaciones set estado = 'cerrada', sin_leer = 0, motivo = '' where id = p_conv;
    when 'reabrir' then
      update public.nexus_conversaciones set estado = 'humano', archivada = false where id = p_conv;
    when 'archivar' then
      update public.nexus_conversaciones set archivada = true, sin_leer = 0 where id = p_conv;
    when 'desarchivar' then
      update public.nexus_conversaciones set archivada = false where id = p_conv;
    when 'cliente' then
      update public.nexus_conversaciones set cliente_id = nullif(v_dato,'') where id = p_conv;
    when 'nombre' then
      if v_dato = '' then raise exception 'Escribe el nombre.' using errcode = '22023'; end if;
      update public.nexus_conversaciones set nombre = v_dato where id = p_conv;
    when 'nexus' then
      if coalesce((select modo from public.nexus_ajustes where cuenta_id = c.cuenta_id), 'apagado') = 'apagado' then
        raise exception 'Nexus está apagado en este negocio: la conversación sigue con tu equipo.' using errcode = '22023';
      end if;
      update public.nexus_conversaciones set estado = 'nexus', asignado = null, asignado_nombre = '', motivo = '' where id = p_conv;
    else
      raise exception 'Acción desconocida.' using errcode = '22023';
  end case;
  return (select to_jsonb(x) from public.nexus_conversaciones x where x.id = p_conv);
end $$;

-- Antes de mandar: la función nexus-meta la llama CON LA SESIÓN de quien
-- escribe, así que aquí se revisa su permiso y la ventana de 24 horas.
create or replace function public.nexus_prepara_envio(p_conv uuid, p_texto text, p_nombre text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.nexus_conversaciones; k public.nexus_canales; v_txt text := btrim(coalesce(p_texto,'')); v_id uuid;
begin
  select * into c from public.nexus_conversaciones where id = p_conv for update;
  if not found or auth.uid() is null or public.rol_en(c.cuenta_id) not in ('admin','ventas') then
    raise exception 'No tienes acceso a esa conversación.' using errcode = '42501';
  end if;
  select * into k from public.nexus_canales where id = c.canal_id;
  if not k.activo then
    raise exception 'Ese canal está desconectado. Pídele a Nuvoor que lo vuelva a conectar.' using errcode = '22023';
  end if;
  if v_txt = '' then raise exception 'Escribe el mensaje.' using errcode = '22023'; end if;
  if length(v_txt) > 4096 then raise exception 'El mensaje es muy largo (máximo 4,096 letras).' using errcode = '22023'; end if;
  if c.ultima_entrada is null or c.ultima_entrada < now() - interval '24 hours' then
    raise exception 'Pasaron más de 24 horas desde el último mensaje del cliente. Meta sólo deja escribirle con una plantilla aprobada.' using errcode = '22023';
  end if;
  if (select count(*) from public.nexus_mensajes
       where cuenta_id = c.cuenta_id and direccion = 'sale' and creado > now() - interval '1 minute') >= 40 then
    raise exception 'Van muchos mensajes en un minuto. Espera un momento.' using errcode = '22023';
  end if;
  insert into public.nexus_mensajes(cuenta_id, conversacion_id, direccion, autor, autor_id, autor_nombre, clase, texto, estado)
  values (c.cuenta_id, c.id, 'sale', 'persona', auth.uid(), left(btrim(coalesce(p_nombre,'')), 60), 'texto', v_txt, 'enviando')
  returning id into v_id;
  update public.nexus_conversaciones
     set ultimo_mensaje = now(), ultimo_texto = left(v_txt, 160), ultimo_de = 'persona', sin_leer = 0,
         estado = 'humano', motivo = '', archivada = false,
         asignado = coalesce(asignado, auth.uid()),
         asignado_nombre = case when asignado is null then left(btrim(coalesce(p_nombre,'')), 60) else asignado_nombre end
   where id = c.id;
  return jsonb_build_object('mensaje_id', v_id, 'tipo', c.tipo, 'canal', k.id_externo, 'contacto', c.contacto, 'texto', v_txt);
end $$;

-- Lo que contestó Meta al mandar (sólo el servidor).
create or replace function public.nexus_resultado_envio(p_mensaje uuid, p_id_meta text, p_error text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.nexus_mensajes
     set id_meta = coalesce(nullif(left(btrim(coalesce(p_id_meta,'')), 200), ''), id_meta),
         estado  = case when coalesce(p_error,'') <> '' then 'fallo' else 'enviado' end,
         error   = left(coalesce(p_error,''), 300)
   where id = p_mensaje and estado = 'enviando';
end $$;

-- Un mensaje que llegó de Meta (sólo el servidor). p trae:
--   tipo, canal (id_externo), contacto, nombre, telefono, id_meta, clase, texto, media,
--   instante (segundos), eco (true = lo mandó el negocio desde la app de Meta).
create or replace function public.nexus_recibe(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  k public.nexus_canales; v_conv uuid; v_msj uuid; v_modo text;
  v_eco boolean := coalesce((p->>'eco')::boolean, false);
  v_id_meta text := nullif(left(btrim(coalesce(p->>'id_meta','')), 200), '');
  v_contacto text := left(btrim(coalesce(p->>'contacto','')), 64);
  v_clase text := coalesce(p->>'clase','texto');
  v_texto text := left(coalesce(p->>'texto',''), 4096);
  v_cuando timestamptz := coalesce(to_timestamp(nullif(p->>'instante','')::double precision), now());
  v_resumen text;
begin
  select * into k from public.nexus_canales
   where tipo = p->>'tipo' and id_externo = p->>'canal' and activo;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'sin_canal'); end if;
  if v_contacto = '' then return jsonb_build_object('ok', false, 'motivo', 'sin_contacto'); end if;
  if v_clase not in ('texto','imagen','audio','video','documento','ubicacion','sticker','contacto','reaccion','otro') then v_clase := 'otro'; end if;
  if v_cuando > now() + interval '5 minutes' then v_cuando := now(); end if;

  if v_id_meta is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_id_meta, 72));
    if exists (select 1 from public.nexus_mensajes where id_meta = v_id_meta) then
      return jsonb_build_object('ok', true, 'repetido', true);
    end if;
  end if;

  v_modo := coalesce((select modo from public.nexus_ajustes where cuenta_id = k.cuenta_id), 'apagado');
  v_resumen := left(case
    when btrim(v_texto) <> '' then btrim(v_texto)
    when v_clase = 'imagen' then 'Foto'
    when v_clase = 'audio' then 'Nota de voz'
    when v_clase = 'video' then 'Video'
    when v_clase = 'documento' then 'Archivo'
    when v_clase = 'ubicacion' then 'Ubicación'
    when v_clase = 'sticker' then 'Sticker'
    else 'Mensaje' end, 160);

  insert into public.nexus_conversaciones as cv
    (cuenta_id, canal_id, tipo, contacto, nombre, telefono, estado, ultima_entrada, ultimo_mensaje, ultimo_texto, ultimo_de, sin_leer)
  values (k.cuenta_id, k.id, k.tipo, v_contacto,
          left(btrim(coalesce(p->>'nombre','')), 80), left(btrim(coalesce(p->>'telefono','')), 24),
          case when v_modo = 'apagado' then 'humano' else 'nexus' end,
          case when v_eco then null else v_cuando end, v_cuando, v_resumen,
          case when v_eco then 'persona' else 'cliente' end, case when v_eco then 0 else 1 end)
  on conflict (canal_id, contacto) do update set
    nombre         = coalesce(nullif(excluded.nombre,''), cv.nombre),
    telefono       = coalesce(nullif(excluded.telefono,''), cv.telefono),
    ultima_entrada = case when v_eco then cv.ultima_entrada else greatest(coalesce(cv.ultima_entrada, excluded.ultima_entrada), excluded.ultima_entrada) end,
    ultimo_mensaje = greatest(cv.ultimo_mensaje, excluded.ultimo_mensaje),
    ultimo_texto   = case when excluded.ultimo_mensaje >= cv.ultimo_mensaje then excluded.ultimo_texto else cv.ultimo_texto end,
    ultimo_de      = case when excluded.ultimo_mensaje >= cv.ultimo_mensaje then excluded.ultimo_de else cv.ultimo_de end,
    sin_leer       = cv.sin_leer + excluded.sin_leer,
    archivada      = case when v_eco then cv.archivada else false end,
    estado         = case when cv.estado = 'cerrada' and not v_eco
                          then (case when v_modo = 'apagado' then 'humano' else 'nexus' end)
                          else cv.estado end
  returning id into v_conv;

  insert into public.nexus_mensajes(cuenta_id, conversacion_id, direccion, autor, autor_nombre, clase, texto, media, id_meta, estado, creado)
  values (k.cuenta_id, v_conv,
          case when v_eco then 'sale' else 'entra' end,
          case when v_eco then 'persona' else 'cliente' end,
          case when v_eco then 'Desde la app de Meta' else '' end,
          v_clase, v_texto,
          case when jsonb_typeof(p->'media') = 'object' then p->'media' else '{}'::jsonb end,
          v_id_meta, case when v_eco then 'enviado' else 'recibido' end, v_cuando)
  returning id into v_msj;

  return jsonb_build_object('ok', true, 'cuenta', k.cuenta_id, 'conversacion', v_conv, 'mensaje', v_msj);
end $$;

-- Palomitas de WhatsApp: enviado → entregado → leído, o falló (sólo el servidor).
create or replace function public.nexus_estado_envio(p_id_meta text, p_estado text, p_error text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_estado not in ('enviado','entregado','leido','fallo') then return; end if;
  update public.nexus_mensajes m
     set estado = p_estado, error = case when p_estado = 'fallo' then left(coalesce(p_error,''), 300) else m.error end
   where m.id_meta = p_id_meta and m.direccion = 'sale'
     and (p_estado = 'fallo'
          or array_position(array['enviando','enviado','entregado','leido'], m.estado)
             < array_position(array['enviando','enviado','entregado','leido'], p_estado));
end $$;

-- Para ver una foto o un archivo: la función nexus-meta lo pide con la sesión
-- de quien lo abre y aquí se revisa que sea de su negocio.
create or replace function public.nexus_media_de(p_mensaje uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.nexus_mensajes; v_tipo text; v_canal text;
begin
  select * into m from public.nexus_mensajes where id = p_mensaje;
  if not found or auth.uid() is null or public.rol_en(m.cuenta_id) not in ('admin','ventas') then
    raise exception 'No tienes acceso a ese archivo.' using errcode = '42501';
  end if;
  select c.tipo, k.id_externo into v_tipo, v_canal
    from public.nexus_conversaciones c join public.nexus_canales k on k.id = c.canal_id
   where c.id = m.conversacion_id;
  return jsonb_build_object('tipo', v_tipo, 'canal', v_canal, 'clase', m.clase, 'media', m.media);
end $$;

-- ---------- 7. Quién puede llamar qué ----------
revoke all on function public.nuvoor_nexus_disponible()                           from public;
revoke all on function public.nexus_puedo_conectar()                              from public;
revoke all on function public.nexus_conecta_canal(uuid, text, text, text)         from public;
revoke all on function public.nexus_quita_canal(uuid)                             from public;
revoke all on function public.nexus_guarda_ajustes(uuid, text, text, int)         from public;
revoke all on function public.nexus_accion(uuid, text, text)                      from public;
revoke all on function public.nexus_prepara_envio(uuid, text, text)               from public;
revoke all on function public.nexus_resultado_envio(uuid, text, text)             from public, anon, authenticated;
revoke all on function public.nexus_recibe(jsonb)                                 from public, anon, authenticated;
revoke all on function public.nexus_estado_envio(text, text, text)                from public, anon, authenticated;
revoke all on function public.nexus_media_de(uuid)                                from public;

grant execute on function public.nuvoor_nexus_disponible()                        to anon, authenticated;
grant execute on function public.nexus_puedo_conectar()                           to authenticated;
grant execute on function public.nexus_conecta_canal(uuid, text, text, text)      to authenticated;
grant execute on function public.nexus_quita_canal(uuid)                          to authenticated;
grant execute on function public.nexus_guarda_ajustes(uuid, text, text, int)      to authenticated;
grant execute on function public.nexus_accion(uuid, text, text)                   to authenticated;
grant execute on function public.nexus_prepara_envio(uuid, text, text)            to authenticated;
grant execute on function public.nexus_media_de(uuid)                             to authenticated;
grant execute on function public.nexus_resultado_envio(uuid, text, text)          to service_role;
grant execute on function public.nexus_recibe(jsonb)                              to service_role;
grant execute on function public.nexus_estado_envio(text, text, text)             to service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '72 · Mensajes (Nexus fase 1)' as migracion,
       public.nuvoor_nexus_disponible() as listo,
       (select count(*) from public.nexus_canales where activo) as canales_conectados;
