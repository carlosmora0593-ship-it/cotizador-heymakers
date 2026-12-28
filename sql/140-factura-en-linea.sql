-- ============================================================
--  140 · FACTURA EN LÍNEA: EL CLIENTE FACTURA SU TICKET DE RESTAURANT
--  27 dic 2026. Correr después de 33, 38, 42, 52, 55, 65 y 69. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (27 dic 2026): «para restaurant podremos hacer que los
--  clientes facturen sus compras con su ticket en línea ?»
--
--  Cómo queda:
--   · Cada cuenta cobrada lleva un código que no se puede adivinar. Va dentro
--     del desglose fiscal del ticket (cfdi.codigo), así sobrevive aunque cobre
--     una persona con su propio acceso.
--   · El cliente escanea el código, revisa su consumo y hace su factura.
--   · Usa el MISMO candado que la caja (fiscal_pos_reserva y el índice
--     fiscal_pos_una_original): una venta, una factura, sin importar quién llegó
--     primero ni desde dónde.
--   · Lo que ya no se puede hacer solo (pasó el plazo, ya está en la factura
--     global, algo del restaurante falta) se queda como solicitud «Por atender».
--
--  Nace apagado. Cada negocio lo prende en Ventas → Facturas en línea.
--  No cambia ninguna función ni tabla de las que usa hoy la caja. Al final agrega dos funciones y una tabla para que la caja
--  pueda corregir los datos que el SAT no aceptó.
-- ============================================================

begin;

-- ---------- 1. Tablas (sólo se llega a ellas por funciones) ----------
create table if not exists public.factura_linea_ajustes (
  cuenta_id   uuid primary key references public.cuentas(id) on delete cascade,
  activa      boolean not null default false,
  imprime     text not null default 'siempre' check (imprime in ('siempre','pide')),
  plazo       text not null default '7'       check (plazo in ('dia','3','7','mes','anio')),
  cierre      text not null default 'mes'     check (cierre in ('dia','sem','mes','no')),   -- cada cuándo hace su factura global
  actualizado timestamptz not null default now()
);
create table if not exists public.factura_linea_emitidas (          -- las que hizo el cliente (la caja no aparece aquí)
  factura_id  uuid primary key references public.fiscal_pos_facturas(id) on delete cascade,
  cuenta_id   uuid not null references public.cuentas(id) on delete cascade,
  documento   text not null,
  correo      text not null default '',
  enviados    int  not null default 0,
  creado      timestamptz not null default now()
);
create index if not exists factura_linea_emitidas_cuenta on public.factura_linea_emitidas(cuenta_id, creado desc);
create table if not exists public.factura_linea_solicitudes (
  id          uuid primary key default gen_random_uuid(),
  cuenta_id   uuid not null references public.cuentas(id) on delete cascade,
  documento   text not null,
  motivo      text not null check (motivo in ('vencida','global','anio','restaurante','falla')),
  detalle     text not null default '',
  receptor    jsonb not null,
  contacto    text not null default '',
  estado      text not null default 'pendiente' check (estado in ('pendiente','hecha','descartada')),
  creado      timestamptz not null default now(),
  atendida    timestamptz,
  atendida_por uuid
);
create unique index if not exists factura_linea_una_pendiente on public.factura_linea_solicitudes(cuenta_id, documento) where estado = 'pendiente';
create table if not exists public.factura_linea_intentos (          -- sólo una huella, nunca la dirección de nadie
  clave   text not null,
  ventana timestamptz not null,
  fallos  int not null default 0,
  primary key (clave, ventana)
);
alter table public.factura_linea_ajustes     enable row level security;
alter table public.factura_linea_emitidas    enable row level security;
alter table public.factura_linea_solicitudes enable row level security;
alter table public.factura_linea_intentos    enable row level security;
revoke all on public.factura_linea_ajustes, public.factura_linea_emitidas, public.factura_linea_solicitudes, public.factura_linea_intentos from public, anon, authenticated;
grant all on public.factura_linea_ajustes, public.factura_linea_emitidas, public.factura_linea_solicitudes, public.factura_linea_intentos to service_role;

-- Para encontrar un ticket por su código sin recorrer todos.
create index if not exists factura_linea_codigo_idx on public.documentos ((cuerpo->'cfdi'->>'codigo'))
  where coleccion = 'rest_tickets' and cuerpo->'cfdi'->>'codigo' is not null;

-- ---------- 2. Hasta qué día se puede (el día completo, hora de Ciudad de México) ----------
create or replace function public.factura_linea_limite(p_fecha date, p_plazo text, p_cierre text)
returns date language sql immutable set search_path = public as $$
  select least(
    case p_plazo when 'dia' then p_fecha when '3' then p_fecha + 3 when '7' then p_fecha + 7
                 when 'mes' then (date_trunc('month', p_fecha) + interval '1 month - 1 day')::date
                 else make_date(extract(year from p_fecha)::int, 12, 31) end,
    -- después de la factura global la venta ya está declarada: no se factura otra vez
    case p_cierre when 'dia' then p_fecha
                  when 'sem' then p_fecha + ((7 - extract(isodow from p_fecha)::int) % 7)
                  when 'mes' then (date_trunc('month', p_fecha) + interval '1 month - 1 day')::date end,
    make_date(extract(year from p_fecha)::int, 12, 31))
$$;
revoke all on function public.factura_linea_limite(date,text,text) from public, anon;
grant execute on function public.factura_linea_limite(date,text,text) to authenticated, service_role;

-- ---------- 3. Un ticket por su código, con todo lo que decide si se puede ----------
-- Es interna: trae datos del negocio y de quien facturó. El servidor escoge qué enseña.
create or replace function public.factura_linea_contexto(p_codigo text, p_ahora timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d public.documentos%rowtype; n int; c public.cuentas%rowtype; e public.fiscal_pos_emisores%rowtype; f public.fiscal_pos_facturas%rowtype;
  a public.factura_linea_ajustes%rowtype; com jsonb; cfg jsonb; amb text; hoy date := (p_ahora at time zone 'America/Mexico_City')::date;
  fecha date; limite date; cierre date; est text := 'libre'; mot text := ''; txt text;
begin
  if coalesce(p_codigo,'') !~ '^[2-9A-HJ-NP-Z]{12}$' then return jsonb_build_object('estado','no_existe'); end if;
  select count(*) into n from public.documentos where coleccion = 'rest_tickets' and cuerpo->'cfdi'->>'codigo' = p_codigo;
  -- dos tickets con el mismo código no se enseñan: no hay cómo saber de quién es
  if n <> 1 then return jsonb_build_object('estado','no_existe'); end if;
  select * into d from public.documentos where coleccion = 'rest_tickets' and cuerpo->'cfdi'->>'codigo' = p_codigo;
  select * into c from public.cuentas where id = d.cuenta_id;
  if not ('restaurant' = coalesce(c.producto,'') or coalesce(to_jsonb(c)->'productos','[]'::jsonb) ? 'restaurant') then return jsonb_build_object('estado','no_existe'); end if;
  select * into a from public.factura_linea_ajustes where cuenta_id = c.id;
  select * into e from public.fiscal_pos_emisores where cuenta_id = c.id and activo;
  amb := coalesce(e.ambiente, 'test');
  select * into f from public.fiscal_pos_facturas x where x.cuenta_id = c.id and x.sistema = 'restaurant' and x.documento = d.doc_id and x.ambiente in (amb,'live')
   order by (x.estado = 'cancelada'), (x.ambiente <> 'live'), x.creado desc limit 1;
  -- el ticket ya no cambia, pero en su comanda el restaurante puede haber anotado que la facturó por fuera
  select cuerpo into com from public.documentos where cuenta_id = c.id and coleccion = 'rest_comandas' and doc_id = replace(d.doc_id, 'ticket_', 'comanda_');
  select cuerpo into cfg from public.documentos where cuenta_id = c.id and coleccion = 'rest_config' and doc_id = 'config_general';

  txt := coalesce(nullif(d.cuerpo->'analiticaVenta'->>'fecha',''), d.cuerpo->>'fecha');
  begin fecha := txt::date; exception when others then fecha := null; end;
  if fecha is null then fecha := (d.actualizado at time zone 'America/Mexico_City')::date; end if;
  fecha := least(fecha, hoy);                                        -- un aparato con el reloj adelantado no gana días
  limite := public.factura_linea_limite(fecha, coalesce(a.plazo,'7'), coalesce(a.cierre,'mes'));
  cierre := public.factura_linea_limite(fecha, 'anio', coalesce(a.cierre,'mes'));

  if coalesce(d.cuerpo->>'_eliminado','') = 'true' or coalesce(d.cuerpo->>'cancelada','') = 'true' or coalesce(com->>'cancelada','') = 'true' then est := 'cancelada';
  elsif f.id is not null and f.estado in ('timbrada','cancelacion_pendiente') then est := 'facturada';
  elsif f.id is not null and f.estado = 'cancelada' then est := 'caja'; mot := 'cancelada';
  elsif f.id is not null then est := 'proceso';
  elsif coalesce(d.cuerpo->'factura'->>'folioFiscal', com->'factura'->>'folioFiscal', '') <> '' then est := 'caja'; mot := 'externa';
  elsif coalesce(com->'factura'->>'requiere','') = 'true' then est := 'caja'; mot := 'preparando';
  elsif not coalesce(a.activa, false) then est := 'apagada';
  elsif c.estado <> 'activa' or c.plan = 'ninguno' or c.vence is null or c.vence <= p_ahora then est := 'restaurante'; mot := 'plan';
  elsif public.nuvoor_en_prueba_gratis(c.id) then est := 'restaurante'; mot := 'prueba';
  elsif e.cuenta_id is null then est := 'restaurante'; mot := 'sellos';
  elsif e.csd_vigencia_hasta is not null and e.csd_vigencia_hasta <= p_ahora then est := 'restaurante'; mot := 'sellos_vencidos';
  elsif coalesce(d.cuerpo->>'appId','') <> '' then est := 'no_facturable'; mot := 'app';
  elsif extract(year from hoy) > extract(year from fecha) then est := 'anio';
  elsif coalesce(a.cierre,'mes') <> 'no' and hoy > cierre then est := 'global';
  elsif hoy > limite then est := 'vencida';
  end if;
  return jsonb_build_object('estado', est, 'motivo', mot, 'cuenta', c.id, 'negocio', coalesce(nullif(cfg->>'nombre',''), c.nombre), 'telefono', coalesce(cfg->>'tel',''),
    'documento', d.doc_id, 'cuerpo', d.cuerpo, 'firma', md5(d.cuerpo::text), 'fecha', fecha, 'limite', limite, 'ambiente', amb,
    'emisor', case when e.cuenta_id is null then null else jsonb_build_object('razon', e.razon, 'rfc', e.rfc) end,
    'factura', case when f.id is null then null else to_jsonb(f) end,
    'en_linea', exists(select 1 from public.factura_linea_emitidas x where x.factura_id = f.id),
    'solicitud', (select jsonb_build_object('rfc', s.receptor->>'rfc', 'creado', s.creado) from public.factura_linea_solicitudes s where s.cuenta_id = c.id and s.documento = d.doc_id and s.estado = 'pendiente'));
end $$;
revoke all on function public.factura_linea_contexto(text,timestamptz) from public, anon, authenticated;
grant execute on function public.factura_linea_contexto(text,timestamptz) to service_role;

-- ---------- 4. Freno a quien prueba códigos o RFC ----------
-- Devuelve los minutos que faltan (0 = puede seguir). Con p_suma anota un fallo.
create or replace function public.factura_linea_freno(p_clave text, p_tope int, p_minutos int, p_suma boolean default false, p_ahora timestamptz default clock_timestamp())
returns int language plpgsql security definer set search_path = public as $$
declare v timestamptz; n int; paso interval := make_interval(mins => greatest(1, p_minutos));
begin
  if coalesce(p_clave,'') = '' then return 0; end if;
  v := date_bin(paso, p_ahora, timestamptz '2026-01-01');
  if p_suma then
    insert into public.factura_linea_intentos(clave, ventana, fallos) values (left(p_clave,120), v, 1)
      on conflict (clave, ventana) do update set fallos = public.factura_linea_intentos.fallos + 1 returning fallos into n;
    delete from public.factura_linea_intentos where ctid in (select ctid from public.factura_linea_intentos where ventana < p_ahora - interval '2 days' limit 200);
  else
    select fallos into n from public.factura_linea_intentos where clave = left(p_clave,120) and ventana = v;
  end if;
  if coalesce(n,0) < p_tope then return 0; end if;
  return greatest(1, ceil(extract(epoch from (v + paso - p_ahora)) / 60)::int);
end $$;
revoke all on function public.factura_linea_freno(text,int,int,boolean,timestamptz) from public, anon, authenticated;
grant execute on function public.factura_linea_freno(text,int,int,boolean,timestamptz) to service_role;

-- ---------- 5. Apartar la factura: el mismo candado de la caja ----------
-- p_atiende: la persona del restaurante que atiende una solicitud (puede pasar el plazo). Vacío = el cliente.
-- p_solicitud vacío = seguir con la que ya estaba apartada.
create or replace function public.factura_linea_reserva(p_codigo text, p_firma text, p_solicitud jsonb, p_total bigint, p_token uuid, p_correo text default '', p_atiende uuid default null, p_ahora timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; cta uuid; doc text; dueno uuid; r jsonb; ok text[];
begin
  x := public.factura_linea_contexto(p_codigo, p_ahora);
  if x->>'estado' = 'no_existe' then raise exception 'No encontramos ese ticket' using errcode = 'P0002'; end if;
  cta := (x->>'cuenta')::uuid; doc := x->>'documento';
  if p_atiende is not null and not exists(select 1 from public.membresias where usuario_id = p_atiende and cuenta_id = cta and rol in ('admin','ventas')) then
    raise exception 'Sin permiso en este negocio' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(cta::text||'/restaurant/'||doc));      -- la misma llave que usa la caja
  x := public.factura_linea_contexto(p_codigo, p_ahora);                          -- otra vez, ya con el candado
  ok := case when p_solicitud is null then array['proceso'] when p_atiende is null then array['libre'] else array['libre','vencida','global','anio','apagada'] end;
  if not (x->>'estado' = any(ok)) then return jsonb_build_object('estado', x->>'estado', 'motivo', x->>'motivo', 'adquirido', false); end if;
  if p_solicitud is null and not (x->>'en_linea')::boolean then return jsonb_build_object('estado','caja','adquirido',false); end if;
  -- La reserva de la caja pide a alguien del negocio. El cliente no es nadie ahí: se usa al titular, igual que en el acceso del personal (SQL 38).
  select coalesce(p_atiende, (select usuario_id from public.membresias where cuenta_id = cta and rol = 'admin' order by usuario_id limit 1)) into dueno;
  if dueno is null then raise exception 'El negocio necesita que su dueño revise el acceso.' using errcode = '42501'; end if;
  r := public.fiscal_pos_reserva(dueno, cta, 'restaurant', doc, coalesce(p_firma, x->>'firma'), p_solicitud, p_total, p_token);
  if p_solicitud is not null then
    insert into public.factura_linea_emitidas(factura_id, cuenta_id, documento, correo) values ((r->'factura'->>'id')::uuid, cta, doc, left(coalesce(p_correo,''),200)) on conflict do nothing;
  end if;
  return r || jsonb_build_object('estado','proceso');
end $$;
revoke all on function public.factura_linea_reserva(text,text,jsonb,bigint,uuid,text,uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.factura_linea_reserva(text,text,jsonb,bigint,uuid,text,uuid,timestamptz) to service_role;

-- ---------- 6. El SAT dijo que no: se suelta el ticket para corregir los datos ----------
-- Sólo si no se timbró nada, la pidió el cliente y quien suelta es quien tiene el turno.
-- p_fallida: el timbrador la recibió, no la pudo timbrar y ya la dio por perdida (estado «failed»).
create or replace function public.factura_linea_suelta(p_id uuid, p_token uuid, p_fallida boolean default false)
returns boolean language plpgsql security definer set search_path = public as $$
declare f public.fiscal_pos_facturas%rowtype;
begin
  select * into f from public.fiscal_pos_facturas where id = p_id for update;
  if f.id is null or p_token is null or f.turno is distinct from p_token or (f.proveedor_id is not null and not p_fallida) or f.uuid_sat is not null
     or f.estado not in ('pendiente','procesando','archivos_pendientes') or not exists(select 1 from public.factura_linea_emitidas where factura_id = p_id) then return false; end if;
  delete from public.fiscal_pos_facturas where id = p_id;
  return true;
end $$;
revoke all on function public.factura_linea_suelta(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.factura_linea_suelta(uuid,uuid,boolean) to service_role;

create or replace function public.factura_linea_correo(p_id uuid, p_tope int default 3)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.factura_linea_emitidas set enviados = enviados + 1 where factura_id = p_id and enviados < p_tope;
  return found;
end $$;
revoke all on function public.factura_linea_correo(uuid,int) from public, anon, authenticated;
grant execute on function public.factura_linea_correo(uuid,int) to service_role;

-- ---------- 7. Pedírsela al restaurante ----------
create or replace function public.factura_linea_pide(p_codigo text, p_receptor jsonb, p_contacto text, p_motivo text default '', p_detalle text default '', p_ahora timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; m text; ya public.factura_linea_solicitudes%rowtype;
begin
  x := public.factura_linea_contexto(p_codigo, p_ahora);
  m := case when x->>'estado' in ('vencida','global','anio','restaurante') then x->>'estado' when x->>'estado' = 'libre' and p_motivo in ('falla','restaurante') then p_motivo end;
  if m is null then return jsonb_build_object('estado', x->>'estado', 'pedida', false); end if;
  perform pg_advisory_xact_lock(hashtext('linea-pide/'||(x->>'cuenta')||'/'||(x->>'documento')));
  select * into ya from public.factura_linea_solicitudes where cuenta_id = (x->>'cuenta')::uuid and documento = x->>'documento' and estado = 'pendiente';
  if ya.id is not null then return jsonb_build_object('estado', x->>'estado', 'pedida', ya.receptor->>'rfc' = p_receptor->>'rfc', 'repetida', true); end if;
  insert into public.factura_linea_solicitudes(cuenta_id, documento, motivo, detalle, receptor, contacto)
  values ((x->>'cuenta')::uuid, x->>'documento', m, left(coalesce(nullif(p_detalle,''), x->>'motivo', ''),240),
    jsonb_build_object('rfc', p_receptor->>'rfc', 'razon', p_receptor->>'razon', 'cp', p_receptor->>'cp', 'regimen', p_receptor->>'regimen', 'uso', p_receptor->>'uso'), left(coalesce(p_contacto,''),200));
  return jsonb_build_object('estado', x->>'estado', 'pedida', true);
end $$;
revoke all on function public.factura_linea_pide(text,jsonb,text,text,text,timestamptz) from public, anon, authenticated;
grant execute on function public.factura_linea_pide(text,jsonb,text,text,text,timestamptz) to service_role;

-- ---------- 8. Lo que ve y ajusta el restaurante ----------
-- Quien cobra necesita saber si el ticket lleva código. Lo demás es sólo de administración y ventas.
create or replace function public.factura_linea_ficha(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.factura_linea_ajustes%rowtype; rol text := public.rol_en(p_cuenta); e public.fiscal_pos_emisores%rowtype; c public.cuentas%rowtype; r jsonb;
begin
  if auth.uid() is null or (rol is null and not exists(select 1 from public.rest_personal_accesos where cuenta_id = p_cuenta and usuario_id = auth.uid() and activo and estado = 'activo')) then
    raise exception 'Sin permiso en este negocio' using errcode = '42501'; end if;
  select * into a from public.factura_linea_ajustes where cuenta_id = p_cuenta;
  select * into e from public.fiscal_pos_emisores where cuenta_id = p_cuenta and activo;
  r := jsonb_build_object('activa', coalesce(a.activa,false), 'imprime', coalesce(a.imprime,'siempre'), 'plazo', coalesce(a.plazo,'7'), 'cierre', coalesce(a.cierre,'mes'), 'prueba', coalesce(e.ambiente,'test') <> 'live');
  if coalesce(rol,'') not in ('admin','ventas') then return r; end if;
  select * into c from public.cuentas where id = p_cuenta;
  return r || jsonb_build_object('ve', true, 'puede_editar', rol = 'admin',
    'falta', case when c.estado <> 'activa' or c.plan = 'ninguno' or c.vence is null or c.vence <= now() then 'plan' when public.nuvoor_en_prueba_gratis(p_cuenta) then 'prueba'
                  when e.cuenta_id is null then 'sellos' when e.csd_vigencia_hasta is not null and e.csd_vigencia_hasta <= now() then 'sellos_vencidos' else '' end,
    'por_atender', (select count(*) from public.factura_linea_solicitudes s where s.cuenta_id = p_cuenta and s.estado = 'pendiente'
       and not exists(select 1 from public.fiscal_pos_facturas f where f.cuenta_id = p_cuenta and f.sistema = 'restaurant' and f.documento = s.documento and f.ambiente in (coalesce(e.ambiente,'test'),'live') and f.estado in ('timbrada','cancelacion_pendiente'))));
end $$;
revoke all on function public.factura_linea_ficha(uuid) from public, anon;
grant execute on function public.factura_linea_ficha(uuid) to authenticated;

create or replace function public.factura_linea_guarda(p_cuenta uuid, p_ajustes jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare f jsonb;
begin
  if public.rol_en(p_cuenta) is distinct from 'admin' then raise exception 'Sólo el dueño o administrador puede cambiar esto' using errcode = '42501'; end if;
  f := public.factura_linea_ficha(p_cuenta);
  if coalesce((p_ajustes->>'activa')::boolean, false) and not (f->>'activa')::boolean and f->>'falta' <> '' then
    raise exception '%', case f->>'falta' when 'sellos' then 'Primero conecta tus sellos en Ajustes → Facturación electrónica' when 'sellos_vencidos' then 'Tus sellos ya vencieron. Renuévalos en Ajustes → Facturación electrónica'
      else 'Tus clientes pueden facturar cuando tu suscripción pagada esté activa' end using errcode = 'P0001'; end if;
  insert into public.factura_linea_ajustes as t (cuenta_id, activa, imprime, plazo, cierre) values (p_cuenta,
    coalesce((p_ajustes->>'activa')::boolean, (f->>'activa')::boolean), coalesce(p_ajustes->>'imprime', f->>'imprime'), coalesce(p_ajustes->>'plazo', f->>'plazo'), coalesce(p_ajustes->>'cierre', f->>'cierre'))
  on conflict (cuenta_id) do update set activa = excluded.activa, imprime = excluded.imprime, plazo = excluded.plazo, cierre = excluded.cierre, actualizado = now();
  return public.factura_linea_ficha(p_cuenta);
end $$;
revoke all on function public.factura_linea_guarda(uuid,jsonb) from public, anon;
grant execute on function public.factura_linea_guarda(uuid,jsonb) to authenticated;

create or replace function public.factura_linea_lista(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare amb text;
begin
  if coalesce(public.rol_en(p_cuenta),'') not in ('admin','ventas') then raise exception 'Sin permiso en este negocio' using errcode = '42501'; end if;
  select coalesce(max(ambiente),'test') into amb from public.fiscal_pos_emisores where cuenta_id = p_cuenta and activo;
  return jsonb_build_object('ficha', public.factura_linea_ficha(p_cuenta),
    'mes', (select jsonb_build_object('facturas', count(*), 'importe', coalesce(sum(f.total_centavos),0)/100.0, 'en_linea', count(l.factura_id))
      from public.fiscal_pos_facturas f left join public.factura_linea_emitidas l on l.factura_id = f.id
      where f.cuenta_id = p_cuenta and f.sistema = 'restaurant' and f.ambiente = amb and f.estado in ('timbrada','cancelacion_pendiente') and f.creado > now() - interval '30 days'),
    'facturas', (select coalesce(jsonb_agg(t order by t.creado desc),'[]') from (
      select f.id, f.documento, f.estado, f.total_centavos/100.0 as total, f.creado, coalesce(f.error,'') as error, f.solicitud->'customer'->>'legal_name' as razon, f.solicitud->'customer'->>'tax_id' as rfc,
             l.factura_id is not null as en_linea, d.cuerpo->>'folio' as folio, d.cuerpo->>'mesaNombre' as mesa, (f.hasta is not null and f.hasta > now()) as trabajando, d.cuerpo->'cfdi'->>'codigo' as codigo
      from public.fiscal_pos_facturas f left join public.factura_linea_emitidas l on l.factura_id = f.id
        left join public.documentos d on d.cuenta_id = p_cuenta and d.coleccion = 'rest_tickets' and d.doc_id = f.documento
      where f.cuenta_id = p_cuenta and f.sistema = 'restaurant' and f.ambiente in (amb,'live') order by f.creado desc limit 200) t),
    'solicitudes', (select coalesce(jsonb_agg(t order by t.creado desc),'[]') from (
      select s.id, s.documento, s.motivo, s.detalle, s.receptor, s.contacto, s.creado, d.cuerpo->>'folio' as folio, d.cuerpo->>'mesaNombre' as mesa, d.cuerpo->'cfdi'->>'codigo' as codigo,
             coalesce(d.cuerpo->'analiticaVenta'->>'fecha', d.cuerpo->>'fecha') as fecha, coalesce((d.cuerpo->>'total')::numeric,0) - coalesce((d.cuerpo->>'propina')::numeric,0) as total
      from public.factura_linea_solicitudes s left join public.documentos d on d.cuenta_id = p_cuenta and d.coleccion = 'rest_tickets' and d.doc_id = s.documento
      where s.cuenta_id = p_cuenta and s.estado = 'pendiente'
        and not exists(select 1 from public.fiscal_pos_facturas f where f.cuenta_id = p_cuenta and f.sistema = 'restaurant' and f.documento = s.documento and f.ambiente in (amb,'live') and f.estado in ('timbrada','cancelacion_pendiente'))
      order by s.creado desc limit 200) t));
end $$;
revoke all on function public.factura_linea_lista(uuid) from public, anon;
grant execute on function public.factura_linea_lista(uuid) to authenticated;

create or replace function public.factura_linea_atiende(p_cuenta uuid, p_id uuid, p_estado text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.rol_en(p_cuenta),'') not in ('admin','ventas') then raise exception 'Sin permiso en este negocio' using errcode = '42501'; end if;
  if p_estado not in ('hecha','descartada') then raise exception 'Estado no válido' using errcode = '22023'; end if;
  update public.factura_linea_solicitudes set estado = p_estado, atendida = now(), atendida_por = auth.uid() where id = p_id and cuenta_id = p_cuenta and estado = 'pendiente';
  return found;
end $$;
revoke all on function public.factura_linea_atiende(uuid,uuid,text) from public, anon;
grant execute on function public.factura_linea_atiende(uuid,uuid,text) to authenticated;

-- ---------- La caja también puede corregir lo que el SAT no aceptó ----------
-- Antes la solicitud quedaba fija y «Reintentar» mandaba los mismos datos malos. Sirve a Restaurant, Imprenta y Store.
-- Sólo se suelta si no hay nada timbrado y quien suelta es quien tiene el turno. Queda anotado; una factura timbrada nunca se toca.
create table if not exists public.fiscal_pos_rechazos (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id) on delete cascade,
  sistema text not null, documento text not null, ambiente text not null,
  campos jsonb not null default '[]'::jsonb, mensaje text not null default '',
  creado timestamptz not null default now()
);
create index if not exists fiscal_pos_rechazos_doc_idx on public.fiscal_pos_rechazos(cuenta_id, sistema, documento);
alter table public.fiscal_pos_rechazos enable row level security;      -- sin políticas: sólo el servidor
revoke all on public.fiscal_pos_rechazos from public, anon, authenticated;

create or replace function public.fiscal_pos_suelta(p_id uuid, p_token uuid, p_fallida boolean default false, p_detalle jsonb default '{}'::jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare f public.fiscal_pos_facturas%rowtype;
begin
  select * into f from public.fiscal_pos_facturas where id = p_id for update;
  if f.id is null or p_token is null or f.turno is distinct from p_token or (f.proveedor_id is not null and not p_fallida) or f.uuid_sat is not null
     or f.estado not in ('pendiente','procesando','archivos_pendientes') then return false; end if;
  insert into public.fiscal_pos_rechazos(cuenta_id, sistema, documento, ambiente, campos, mensaje)
  values (f.cuenta_id, f.sistema, f.documento, f.ambiente, coalesce(p_detalle->'campos','[]'::jsonb), left(coalesce(p_detalle->>'mensaje',''),240));
  delete from public.fiscal_pos_facturas where id = p_id;
  return true;
end $$;
revoke all on function public.fiscal_pos_suelta(uuid,uuid,boolean,jsonb) from public, anon, authenticated;
grant execute on function public.fiscal_pos_suelta(uuid,uuid,boolean,jsonb) to service_role;

create or replace function public.fiscal_pos_vueltas(p_cuenta uuid, p_sistema text, p_documento text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.fiscal_pos_rechazos where cuenta_id = p_cuenta and sistema = p_sistema and documento = p_documento $$;
revoke all on function public.fiscal_pos_vueltas(uuid,text,text) from public, anon, authenticated;
grant execute on function public.fiscal_pos_vueltas(uuid,text,text) to service_role;

-- Marca para que el Lab y las pantallas sepan que este SQL ya está puesto.
create or replace function public.nuvoor_factura_linea_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_factura_linea_disponible() from public, anon;
grant execute on function public.nuvoor_factura_linea_disponible() to authenticated, service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '140 · Factura en línea' as migracion,
       (select count(*) from public.factura_linea_ajustes where activa) as negocios_que_la_prendieron,
       (select count(*) from public.factura_linea_solicitudes where estado = 'pendiente') as solicitudes_por_atender;
