-- ============================================================
--  104 · NUVOOR HEALTH & FITNESS · FACTURA DE UN COBRO (mismo camino que Imprenta, Store y Restaurant)
--  28 dic 2026. Correr después del 65 (facturación real), del 140 (factura en línea) y del 101 (cobros).
--  Es seguro repetirlo. No agregues aquí correos, RFC, nombres de pacientes ni llaves.
-- ============================================================
--  Respuesta de Carlos (28 dic 2026): «Sí, el mismo camino».
--
--  Health factura con la misma función facturacion-ventas, el mismo emisor del
--  negocio (Ajustes → Facturación electrónica) y la misma tabla fiscal_pos_facturas.
--  Aquí sólo se enchufa:
--   1. 'salud' como sistema de facturas.
--   2. El cobro como documento: el folio, el total, cómo pagaron y sus conceptos con
--      la clave SAT. Nada del expediente ni el nombre del paciente: el receptor es
--      quien pide la factura, con su RFC.
--   3. La clave SAT de cada concepto: el cobro no se cambia (SQL 101), así que la
--      clave se guarda aparte (salud_cobros_fiscal) y se recuerda por concepto para
--      la siguiente vez. Ya no se cambia en cuanto el cobro tiene una factura.
--   4. Quién factura: el dueño o recepción (los que ven la caja).
--   5. Un cobro con factura vigente no se cancela: primero se cancela la factura.
--  fiscal_pos_contexto y fiscal_pos_reserva son las del SQL 65, iguales para
--  taller, restaurant y tiendita; sólo se agrega la rama de 'salud'.
--  Si alguien vuelve a correr el 65, hay que volver a correr este.
-- ============================================================

begin;

do $$ begin
  if to_regprocedure('public.fiscal_emisor_live_llave(uuid,text)') is null then
    raise exception 'Primero corre el SQL 65 (facturación real).';
  end if;
  if to_regprocedure('public.salud_ve_caja(uuid)') is null then
    raise exception 'Primero corre el SQL 101 (cobros de Health & Fitness).';
  end if;
end $$;

-- ---------- 1. Health como sistema de facturas ----------
alter table public.fiscal_pos_facturas drop constraint if exists fiscal_pos_facturas_sistema_check;
alter table public.fiscal_pos_facturas add constraint fiscal_pos_facturas_sistema_check
  check (sistema in ('taller','restaurant','tiendita','salud'));

-- ---------- 2. Claves SAT de un cobro, y las que el negocio ya usó ----------
create table if not exists public.salud_cobros_fiscal (
  cobro_id     uuid        primary key references public.salud_cobros(id) on delete cascade,
  cuenta_id    uuid        not null references public.cuentas(id) on delete cascade,
  conceptos    jsonb       not null check (jsonb_typeof(conceptos) = 'array'),
  actualizado  timestamptz not null default now(),
  por          uuid
);
create table if not exists public.salud_claves_sat (
  cuenta_id    uuid        not null references public.cuentas(id) on delete cascade,
  concepto     text        not null check (char_length(concepto) between 1 and 120),
  clave        text        not null check (clave ~ '^\d{8}$'),
  unidad       text        not null default 'E48' check (unidad in ('E48','H87','ACT')),
  actualizado  timestamptz not null default now(),
  primary key (cuenta_id, concepto)
);
alter table public.salud_cobros_fiscal enable row level security;
alter table public.salud_claves_sat enable row level security;
-- Sin políticas: sólo se tocan con las funciones de abajo.
revoke all on public.salud_cobros_fiscal from public, anon, authenticated;
revoke all on public.salud_claves_sat from public, anon, authenticated;

-- El nombre del concepto para recordar su clave: sin espacios de más y en minúsculas.
create or replace function public.salud_concepto_llave(p text)
returns text language sql immutable as $$ select left(lower(regexp_replace(btrim(coalesce(p,'')), '\s+', ' ', 'g')), 120) $$;

-- El cobro como documento para facturar. Sólo datos de la venta, nunca del expediente.
create or replace function public.salud_cobro_fiscal(p_cuenta uuid, p_documento text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k public.salud_cobros%rowtype; g jsonb; x jsonb; i int := 0; conc jsonb := '[]'::jsonb; falta int := 0;
        v_clave text; v_unidad text; v_cant numeric; v_imp numeric; v_suma numeric := 0;
begin
  if coalesce(p_documento,'') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then return null; end if;
  select * into k from public.salud_cobros where id = p_documento::uuid and cuenta_id = p_cuenta;
  if k.id is null then return null; end if;
  select f.conceptos into g from public.salud_cobros_fiscal f where f.cobro_id = k.id;
  for x in select * from jsonb_array_elements(k.conceptos) loop
    v_clave := coalesce(nullif(g->i->>'clave',''), nullif(x->>'clave',''));
    v_unidad := coalesce(nullif(g->i->>'unidad',''), nullif(x->>'unidad',''), 'E48');
    if v_clave is null then falta := falta + 1; end if;
    v_cant := (x->>'cant')::numeric;
    v_imp := round(v_cant * (x->>'precio')::numeric, 2);
    v_suma := v_suma + v_imp;
    conc := conc || jsonb_build_array(jsonb_build_object(
      'descripcion', btrim(x->>'concepto'), 'cantidad', v_cant, 'importe', v_imp,
      'iva', coalesce(x->>'iva','16'), 'clave', coalesce(v_clave,''), 'unidad', v_unidad));
    i := i + 1;
  end loop;
  return jsonb_build_object(
    'id', k.id, 'folio', k.folio, 'estado', k.estado, 'metodo', k.metodo,
    'total', k.total, 'recibido', k.recibido, 'cancelada', k.estado = 'cancelado',
    'faltan_claves', falta,
    'cfdi', jsonb_build_object('version', 1,
      'forma', case k.metodo when 'efectivo' then '01' when 'transferencia' then '03' when 'tarjeta' then '04' end,
      'total', v_suma, 'conceptos', conc));
end $$;
revoke all on function public.salud_cobro_fiscal(uuid,text) from public, anon, authenticated;

-- Quién puede facturar en Health, con el usuario que pide (la función de facturas
-- entra como servicio y pasa el usuario aparte).
create or replace function public.salud_factura_puede(p_actor uuid, p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membresias m where m.usuario_id = p_actor and m.cuenta_id = p_cuenta and m.rol = 'admin')
      or exists (select 1 from public.salud_profesionales p
                  where p.cuenta_id = p_cuenta and p.usuario_id = p_actor and p.activo and p.cargo = 'recepcion')
$$;
revoke all on function public.salud_factura_puede(uuid,uuid) from public, anon, authenticated;

-- ¿El cobro ya tiene una factura que no está cancelada? (en cualquier ambiente)
create or replace function public.salud_cobro_facturado(p_cuenta uuid, p_cobro uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.fiscal_pos_facturas f
                  where f.cuenta_id = p_cuenta and f.sistema = 'salud' and f.documento = p_cobro::text and f.estado <> 'cancelada')
$$;
revoke all on function public.salud_cobro_facturado(uuid,uuid) from public, anon, authenticated;

-- Para la hoja de facturar: los conceptos del cobro con la clave que ya tienen o
-- la que el negocio usó la última vez para ese concepto.
create or replace function public.salud_cobro_claves(p_cuenta uuid, p_cobro uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare k public.salud_cobros%rowtype; g jsonb; x jsonb; i int := 0; out jsonb := '[]'::jsonb; s public.salud_claves_sat%rowtype;
begin
  if not public.salud_ve_caja(p_cuenta) then raise exception 'Sólo el dueño o recepción facturan.' using errcode = '42501'; end if;
  select * into k from public.salud_cobros where id = p_cobro and cuenta_id = p_cuenta;
  if k.id is null then raise exception 'No encuentro ese cobro.' using errcode = '22023'; end if;
  select f.conceptos into g from public.salud_cobros_fiscal f where f.cobro_id = k.id;
  for x in select * from jsonb_array_elements(k.conceptos) loop
    select * into s from public.salud_claves_sat c where c.cuenta_id = p_cuenta and c.concepto = public.salud_concepto_llave(x->>'concepto');
    out := out || jsonb_build_array(jsonb_build_object(
      'concepto', x->>'concepto',
      'clave', coalesce(nullif(g->i->>'clave',''), nullif(x->>'clave',''), s.clave, ''),
      'unidad', coalesce(nullif(g->i->>'unidad',''), nullif(x->>'unidad',''), s.unidad, 'E48'),
      'recordada', g->i->>'clave' is null and x->>'clave' is null and s.clave is not null));
    i := i + 1;
  end loop;
  return jsonb_build_object('conceptos', out, 'facturado', public.salud_cobro_facturado(p_cuenta, k.id), 'estado', k.estado);
end $$;
revoke all on function public.salud_cobro_claves(uuid,uuid) from public, anon;
grant execute on function public.salud_cobro_claves(uuid,uuid) to authenticated;

-- Guarda las claves SAT de un cobro antes de facturarlo, y las recuerda por concepto.
create or replace function public.salud_cobro_pon_claves(p_cuenta uuid, p_cobro uuid, p_conceptos jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k public.salud_cobros%rowtype; x jsonb; c jsonb; i int := 0; lista jsonb := '[]'::jsonb; v_clave text; v_unidad text;
begin
  if not public.salud_ve_caja(p_cuenta) then raise exception 'Sólo el dueño o recepción facturan.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(p_cuenta::text||'/salud/'||p_cobro::text));
  select * into k from public.salud_cobros where id = p_cobro and cuenta_id = p_cuenta for update;
  if k.id is null then raise exception 'No encuentro ese cobro.' using errcode = '22023'; end if;
  if k.estado <> 'pagado' then raise exception 'Ese cobro está cancelado.' using errcode = '22023'; end if;
  if public.salud_cobro_facturado(p_cuenta, k.id) then
    raise exception 'Ese cobro ya tiene factura: sus claves ya no se cambian.' using errcode = '22023'; end if;
  if jsonb_typeof(p_conceptos) <> 'array' or jsonb_array_length(p_conceptos) <> jsonb_array_length(k.conceptos) then
    raise exception 'Pon una clave por cada concepto.' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(k.conceptos) loop
    c := p_conceptos->i;
    v_clave := btrim(coalesce(c->>'clave',''));
    v_unidad := coalesce(nullif(btrim(c->>'unidad'),''), 'E48');
    if v_clave !~ '^\d{8}$' then raise exception 'La clave SAT lleva 8 números.' using errcode = '22023'; end if;
    if v_unidad not in ('E48','H87','ACT') then raise exception 'Unidad no válida.' using errcode = '22023'; end if;
    lista := lista || jsonb_build_array(jsonb_build_object('clave', v_clave, 'unidad', v_unidad));
    insert into public.salud_claves_sat(cuenta_id, concepto, clave, unidad, actualizado)
    values (p_cuenta, public.salud_concepto_llave(x->>'concepto'), v_clave, v_unidad, now())
    on conflict (cuenta_id, concepto) do update set clave = excluded.clave, unidad = excluded.unidad, actualizado = now();
    i := i + 1;
  end loop;
  insert into public.salud_cobros_fiscal(cobro_id, cuenta_id, conceptos, actualizado, por)
  values (k.id, p_cuenta, lista, now(), auth.uid())
  on conflict (cobro_id) do update set conceptos = excluded.conceptos, actualizado = now(), por = auth.uid();
  return public.salud_cobro_claves(p_cuenta, k.id);
end $$;
revoke all on function public.salud_cobro_pon_claves(uuid,uuid,jsonb) from public, anon;
grant execute on function public.salud_cobro_pon_claves(uuid,uuid,jsonb) to authenticated;

-- ---------- 3. Un cobro con factura vigente no se cancela ----------
create or replace function public.salud_cobro_con_factura()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'cancelado' and old.estado <> 'cancelado' and public.salud_cobro_facturado(old.cuenta_id, old.id) then
    raise exception 'Este cobro tiene factura. Primero cancela la factura y luego el cobro.' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists salud_cobro_con_factura on public.salud_cobros;
create trigger salud_cobro_con_factura before update on public.salud_cobros
  for each row execute function public.salud_cobro_con_factura();

-- ---------- 4. contexto (SQL 65) con la rama de Health ----------
create or replace function public.fiscal_pos_contexto(p_cuenta uuid,p_sistema text,p_documento text default '',p_escritura boolean default false)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare c public.cuentas%rowtype;e public.fiscal_pos_emisores%rowtype;d public.documentos%rowtype;f public.fiscal_pos_facturas%rowtype;
 prev public.fiscal_pos_facturas%rowtype;col text;canc jsonb;hist jsonb:='[]'::jsonb;amb text;cuerpo jsonb;
begin
 if p_sistema='salud' then
  if not public.salud_ve_caja(p_cuenta) then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 elsif coalesce(public.rol_en(p_cuenta),'') not in ('admin','ventas') then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 if p_sistema not in ('taller','restaurant','tiendita','salud') or not (p_sistema=coalesce(c.producto,'taller') or coalesce(to_jsonb(c)->'productos','[]'::jsonb) ? p_sistema) then raise exception 'Sistema ajeno a esta cuenta';end if;
 if p_escritura and (c.estado<>'activa' or c.plan='ninguno' or c.vence is null or c.vence<=now()) then raise exception 'La suscripción debe estar activa para generar una factura';end if;
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta and activo;
 amb:=coalesce(e.ambiente,'test');
 if coalesce(p_documento,'')<>'' then
  if p_sistema='salud' then
   cuerpo:=public.salud_cobro_fiscal(p_cuenta,p_documento);
  else
   col:=case when p_sistema='restaurant' then 'rest_tickets' else 'ventas' end;
   select * into d from public.documentos where cuenta_id=p_cuenta and coleccion=col and doc_id=p_documento;
   cuerpo:=d.cuerpo;
  end if;
  select * into f from public.fiscal_pos_facturas x where x.cuenta_id=p_cuenta and x.sistema=p_sistema and x.documento=p_documento and x.ambiente in (amb,'live')
   order by (x.estado='cancelada'),(x.ambiente<>'live'),x.creado desc limit 1;
  if f.id is not null then
   select to_jsonb(k)-'pedida_por' into canc from public.fiscal_pos_cancelaciones k where k.factura_id=f.id order by k.creado desc limit 1;
   if f.reemplaza_id is not null then select * into prev from public.fiscal_pos_facturas where id=f.reemplaza_id and estado<>'cancelada';end if;
  end if;
  select coalesce(jsonb_agg(to_jsonb(x)-'solicitud'-'secreto_nombre'-'turno'-'hasta'||jsonb_build_object('receptor',x.solicitud->'customer','uso',x.solicitud->'use','cancelacion',
     (select to_jsonb(k)-'pedida_por' from public.fiscal_pos_cancelaciones k where k.factura_id=x.id order by k.creado desc limit 1)) order by x.creado),'[]'::jsonb)
   into hist from public.fiscal_pos_facturas x where x.cuenta_id=p_cuenta and x.sistema=p_sistema and x.documento=p_documento and x.ambiente in (amb,'live') and x.estado='cancelada' and x.id is distinct from f.id;
 end if;
 return jsonb_build_object('emisor',case when e.cuenta_id is null then null else jsonb_build_object('razon',e.razon,'rfc',e.rfc,'cp',e.cp,'ambiente',amb,'comprobado',e.comprobado) end,
  'ambiente',amb,
  'documento',cuerpo,'firma',case when cuerpo is null then null else md5(cuerpo::text) end,
  'factura',case when f.id is null then null else to_jsonb(f)-'secreto_nombre'-'turno'-'hasta' end,
  'cancelacion',canc,'historial',hist,
  'anterior_vigente',case when prev.id is null then null else to_jsonb(prev)-'solicitud'-'secreto_nombre'-'turno'-'hasta'||jsonb_build_object('receptor',prev.solicitud->'customer','uso',prev.solicitud->'use',
    'cancelacion',(select to_jsonb(k)-'pedida_por' from public.fiscal_pos_cancelaciones k where k.factura_id=prev.id order by k.creado desc limit 1)) end,
  'rol',public.rol_en(p_cuenta));
end $$;
revoke all on function public.fiscal_pos_contexto(uuid,text,text,boolean) from public,anon;
grant execute on function public.fiscal_pos_contexto(uuid,text,text,boolean) to authenticated;

-- ---------- 5. reserva (SQL 65) con la rama de Health ----------
create or replace function public.fiscal_pos_reserva(p_actor uuid,p_cuenta uuid,p_sistema text,p_documento text,p_firma text,p_solicitud jsonb,p_total bigint,p_token uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare c public.cuentas%rowtype;e public.fiscal_pos_emisores%rowtype;d public.documentos%rowtype;f public.fiscal_pos_facturas%rowtype;col text;cuerpo jsonb;
begin
 if p_sistema='salud' then
  if not public.salud_factura_puede(p_actor,p_cuenta) then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 elsif not exists(select 1 from public.membresias where usuario_id=p_actor and cuenta_id=p_cuenta and rol in ('admin','ventas')) then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 if c.estado<>'activa' or c.plan='ninguno' or c.vence is null or c.vence<=now() then raise exception 'Suscripción inactiva';end if;
 if p_sistema not in ('taller','restaurant','tiendita','salud') or not (p_sistema=coalesce(c.producto,'taller') or coalesce(to_jsonb(c)->'productos','[]'::jsonb) ? p_sistema) then raise exception 'Sistema incorrecto';end if;
 if p_token is null then raise exception 'Falta turno de emisión';end if;
 perform pg_advisory_xact_lock(hashtext(p_cuenta::text||'/'||p_sistema||'/'||p_documento));
 select * into strict e from public.fiscal_pos_emisores where cuenta_id=p_cuenta and activo;
 select * into f from public.fiscal_pos_facturas x where x.cuenta_id=p_cuenta and x.sistema=p_sistema and x.documento=p_documento and x.ambiente in (e.ambiente,'live') and x.estado<>'cancelada'
  order by (x.ambiente<>'live'),x.creado desc limit 1 for update;
 if f.id is null then
  if p_sistema='salud' then
   -- El mismo candado que la hoja de claves, para que no cambien mientras se reserva.
   perform pg_advisory_xact_lock(hashtext(p_cuenta::text||'/salud/'||p_documento));
   perform 1 from public.salud_cobros where cuenta_id=p_cuenta and id::text=p_documento for share;
   cuerpo:=public.salud_cobro_fiscal(p_cuenta,p_documento);
   if cuerpo is null then raise exception 'No encuentro ese cobro';end if;
   if cuerpo->>'estado'<>'pagado' then raise exception 'Ese cobro está cancelado';end if;
  else
   col:=case when p_sistema='restaurant' then 'rest_tickets' else 'ventas' end;
   select * into strict d from public.documentos where cuenta_id=p_cuenta and coleccion=col and doc_id=p_documento for share;
   cuerpo:=d.cuerpo;
  end if;
  if md5(cuerpo::text) is distinct from p_firma then raise exception 'La venta cambió. Revisa los datos de nuevo';end if;
  if p_solicitud is null or jsonb_typeof(p_solicitud)<>'object' or p_total<=0 then raise exception 'Falta validar el comprobante';end if;
  insert into public.fiscal_pos_facturas(cuenta_id,sistema,documento,ambiente,organizacion,secreto_nombre,origen_firma,solicitud,total_centavos)
  values(p_cuenta,p_sistema,p_documento,e.ambiente,e.organizacion,e.secreto_nombre,p_firma,p_solicitud,p_total) returning * into f;
 elsif p_solicitud is not null and p_solicitud is distinct from f.solicitud then
  raise exception 'La solicitud ya está fijada. Consulta la factura existente';
 end if;
 if f.estado in ('timbrada','cancelacion_pendiente') then return jsonb_build_object('factura',to_jsonb(f),'adquirido',false);end if;
 if f.hasta is not null and f.hasta>now() then return jsonb_build_object('factura',to_jsonb(f),'adquirido',false);end if;
 update public.fiscal_pos_facturas set turno=p_token,hasta=clock_timestamp()+interval '5 minutes',intentos=intentos+1,
 estado=case when proveedor_id is null then 'procesando' else 'archivos_pendientes' end,actualizado=clock_timestamp() where id=f.id returning * into f;
 return jsonb_build_object('factura',to_jsonb(f),'adquirido',true);
end $$;
revoke all on function public.fiscal_pos_reserva(uuid,uuid,text,text,text,jsonb,bigint,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_pos_reserva(uuid,uuid,text,text,text,jsonb,bigint,uuid) to service_role;

-- ---------- 6. Señal para Lab ----------
create or replace function public.nuvoor_health_factura_disponible()
returns boolean language sql stable as $$ select true $$;
revoke all on function public.nuvoor_health_factura_disponible() from public, anon;
grant execute on function public.nuvoor_health_factura_disponible() to authenticated;

commit;
