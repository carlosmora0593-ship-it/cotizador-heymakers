-- 52 · CFDI de ventas: cancelación con acuse y refacturación. Exclusivamente TEST.
-- Después de 19, 26 y 28. Repetible. Sin llaves ni datos reales. Nada se borra:
-- sólo se amplían estados, se agregan columnas/tablas y se reemplazan funciones.
begin;

-- 1) Un documento puede tener varias facturas a lo largo del tiempo.
--    Se quita el único (cuenta,sistema,documento,ambiente) y se protege con índices parciales:
--    · sólo UNA factura original (sin reemplazo) no cancelada por documento;
--    · sólo UN reemplazo no cancelado por factura reemplazada (refacturar es idempotente).
alter table public.fiscal_pos_facturas drop constraint if exists fiscal_pos_facturas_cuenta_id_sistema_documento_ambiente_key;
alter table public.fiscal_pos_facturas drop constraint if exists fiscal_pos_facturas_estado_check;
alter table public.fiscal_pos_facturas add constraint fiscal_pos_facturas_estado_check
  check (estado in ('pendiente','procesando','archivos_pendientes','timbrada','cancelacion_pendiente','cancelada'));
alter table public.fiscal_pos_facturas
  add column if not exists reemplaza_id uuid references public.fiscal_pos_facturas(id),
  add column if not exists relacion text check (relacion is null or relacion='04'),
  add column if not exists cancelada_en timestamptz;
create unique index if not exists fiscal_pos_una_original
  on public.fiscal_pos_facturas (cuenta_id,sistema,documento,ambiente)
  where estado<>'cancelada' and reemplaza_id is null;
create unique index if not exists fiscal_pos_un_reemplazo
  on public.fiscal_pos_facturas (reemplaza_id) where reemplaza_id is not null and estado<>'cancelada';

-- 2) Cancelaciones y acuses.
create table if not exists public.fiscal_pos_cancelaciones (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas(id),
  factura_id uuid not null references public.fiscal_pos_facturas(id),
  motivo text not null check (motivo in ('01','02','03','04')),
  uuid_sustituto text check (uuid_sustituto is null or uuid_sustituto ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'),
  estado text not null default 'solicitada' check (estado in ('solicitada','pendiente','cancelada','rechazada','expirada')),
  acuse_pdf_ref text,acuse_xml_ref text,acuse_pdf_sha256 text,acuse_xml_sha256 text,
  pedida_por uuid,error text,
  creado timestamptz not null default now(),actualizado timestamptz not null default now(),
  check (motivo in ('01','04') = (uuid_sustituto is not null))
);
create unique index if not exists fiscal_pos_cancel_activa
  on public.fiscal_pos_cancelaciones (factura_id) where estado in ('solicitada','pendiente','cancelada');
alter table public.fiscal_pos_cancelaciones enable row level security;
revoke all on public.fiscal_pos_cancelaciones from public,anon,authenticated;
grant select on public.fiscal_pos_cancelaciones to authenticated;
drop policy if exists fiscal_pos_cancel_lectura on public.fiscal_pos_cancelaciones;
create policy fiscal_pos_cancel_lectura on public.fiscal_pos_cancelaciones for select to authenticated
  using (public.rol_en(cuenta_id) in ('admin','ventas'));
grant select,insert,update on public.fiscal_pos_cancelaciones to service_role;

-- 3) Función 1 de 3 · contexto: devuelve la factura VIGENTE (la más nueva no cancelada),
--    su cancelación, el historial y, si una refacturación quedó a medias, la anterior aún vigente.
create or replace function public.fiscal_pos_contexto(p_cuenta uuid,p_sistema text,p_documento text default '',p_escritura boolean default false)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare c public.cuentas%rowtype;e public.fiscal_pos_emisores%rowtype;d public.documentos%rowtype;f public.fiscal_pos_facturas%rowtype;
 prev public.fiscal_pos_facturas%rowtype;col text;canc jsonb;hist jsonb:='[]'::jsonb;
begin
 if coalesce(public.rol_en(p_cuenta),'') not in ('admin','ventas') then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 if p_sistema not in ('taller','restaurant','tiendita') or not (p_sistema=coalesce(c.producto,'taller') or coalesce(to_jsonb(c)->'productos','[]'::jsonb) ? p_sistema) then raise exception 'Sistema ajeno a esta cuenta';end if;
 if p_escritura and (c.estado<>'activa' or c.plan='ninguno' or c.vence is null or c.vence<=now()) then raise exception 'La suscripción debe estar activa para generar una factura';end if;
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta and activo;
 if coalesce(p_documento,'')<>'' then
  col:=case when p_sistema='restaurant' then 'rest_tickets' else 'ventas' end;
  select * into d from public.documentos where cuenta_id=p_cuenta and coleccion=col and doc_id=p_documento;
  select * into f from public.fiscal_pos_facturas x where x.cuenta_id=p_cuenta and x.sistema=p_sistema and x.documento=p_documento
   order by (x.estado='cancelada'),x.creado desc limit 1;
  if f.id is not null then
   select to_jsonb(k)-'pedida_por' into canc from public.fiscal_pos_cancelaciones k where k.factura_id=f.id order by k.creado desc limit 1;
   if f.reemplaza_id is not null then select * into prev from public.fiscal_pos_facturas where id=f.reemplaza_id and estado<>'cancelada';end if;
  end if;
  select coalesce(jsonb_agg(to_jsonb(x)-'solicitud'-'secreto_nombre'-'turno'-'hasta'||jsonb_build_object('receptor',x.solicitud->'customer','uso',x.solicitud->'use','cancelacion',
     (select to_jsonb(k)-'pedida_por' from public.fiscal_pos_cancelaciones k where k.factura_id=x.id order by k.creado desc limit 1)) order by x.creado),'[]'::jsonb)
   into hist from public.fiscal_pos_facturas x where x.cuenta_id=p_cuenta and x.sistema=p_sistema and x.documento=p_documento and x.estado='cancelada' and x.id is distinct from f.id;
 end if;
 return jsonb_build_object('emisor',case when e.cuenta_id is null then null else jsonb_build_object('razon',e.razon,'rfc',e.rfc,'cp',e.cp,'ambiente','test','comprobado',e.comprobado) end,
  'documento',d.cuerpo,'firma',case when d.cuerpo is null then null else md5(d.cuerpo::text) end,
  'factura',case when f.id is null then null else to_jsonb(f)-'secreto_nombre'-'turno'-'hasta' end,
  'cancelacion',canc,'historial',hist,
  'anterior_vigente',case when prev.id is null then null else to_jsonb(prev)-'solicitud'-'secreto_nombre'-'turno'-'hasta'||jsonb_build_object('receptor',prev.solicitud->'customer','uso',prev.solicitud->'use',
    'cancelacion',(select to_jsonb(k)-'pedida_por' from public.fiscal_pos_cancelaciones k where k.factura_id=prev.id order by k.creado desc limit 1)) end,
  'rol',public.rol_en(p_cuenta));
end $$;
revoke all on function public.fiscal_pos_contexto(uuid,text,text,boolean) from public,anon;
grant execute on function public.fiscal_pos_contexto(uuid,text,text,boolean) to authenticated;

-- 4) Función 2 de 3 · reserva: busca la factura vigente (no la primera que encuentre) y, si todas
--    están canceladas, permite emitir una nueva.
create or replace function public.fiscal_pos_reserva(p_actor uuid,p_cuenta uuid,p_sistema text,p_documento text,p_firma text,p_solicitud jsonb,p_total bigint,p_token uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare c public.cuentas%rowtype;e public.fiscal_pos_emisores%rowtype;d public.documentos%rowtype;f public.fiscal_pos_facturas%rowtype;col text;
begin
 if not exists(select 1 from public.membresias where usuario_id=p_actor and cuenta_id=p_cuenta and rol in ('admin','ventas')) then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 if c.estado<>'activa' or c.plan='ninguno' or c.vence is null or c.vence<=now() then raise exception 'Suscripción inactiva';end if;
 if p_sistema not in ('taller','restaurant','tiendita') or not (p_sistema=coalesce(c.producto,'taller') or coalesce(to_jsonb(c)->'productos','[]'::jsonb) ? p_sistema) then raise exception 'Sistema incorrecto';end if;
 if p_token is null then raise exception 'Falta turno de emisión';end if;
 perform pg_advisory_xact_lock(hashtext(p_cuenta::text||'/'||p_sistema||'/'||p_documento));
 select * into f from public.fiscal_pos_facturas x where x.cuenta_id=p_cuenta and x.sistema=p_sistema and x.documento=p_documento and x.estado<>'cancelada'
  order by x.creado desc limit 1 for update;
 if f.id is null then
  select * into strict e from public.fiscal_pos_emisores where cuenta_id=p_cuenta and activo;
  col:=case when p_sistema='restaurant' then 'rest_tickets' else 'ventas' end;
  select * into strict d from public.documentos where cuenta_id=p_cuenta and coleccion=col and doc_id=p_documento for share;
  if md5(d.cuerpo::text) is distinct from p_firma then raise exception 'La venta cambió. Revisa los datos de nuevo';end if;
  if p_solicitud is null or jsonb_typeof(p_solicitud)<>'object' or p_total<=0 then raise exception 'Falta validar el comprobante';end if;
  insert into public.fiscal_pos_facturas(cuenta_id,sistema,documento,organizacion,secreto_nombre,origen_firma,solicitud,total_centavos)
  values(p_cuenta,p_sistema,p_documento,e.organizacion,e.secreto_nombre,p_firma,p_solicitud,p_total) returning * into f;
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

-- 5) Función 3 de 3 · resultado: sin cambios de lógica; sólo se conserva el mensaje de turno
--    y las referencias de originales. Se redefine igual para que el archivo sea autosuficiente.
create or replace function public.fiscal_pos_resultado(p_id uuid,p_token uuid,p_datos jsonb,p_final boolean default false)
returns void language plpgsql security definer set search_path=public as $$
declare f public.fiscal_pos_facturas%rowtype;
begin
 select * into strict f from public.fiscal_pos_facturas where id=p_id for update;
 if p_token is null or f.turno is distinct from p_token or f.hasta is null or f.hasta<now() then raise exception 'Turno vencido';end if;
 if p_datos ? 'proveedor_id' then
  if f.proveedor_id is not null and f.proveedor_id<>p_datos->>'proveedor_id' then raise exception 'Otro comprobante ya está asociado';end if;
  update public.fiscal_pos_facturas set proveedor_id=p_datos->>'proveedor_id',uuid_sat=coalesce(p_datos->>'uuid_sat',uuid_sat),estado='archivos_pendientes' where id=p_id;
 end if;
 if p_datos ? 'pdf_ref' then
  if coalesce((select uuid_sat from public.fiscal_pos_facturas where id=p_id),'')!~*'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   or coalesce(p_datos->>'pdf_sha256','')!~'^[a-f0-9]{64}$' or coalesce(p_datos->>'xml_sha256','')!~'^[a-f0-9]{64}$'
   or coalesce(p_datos->>'pdf_ref','') not like f.cuenta_id::text||'/'||f.id::text||'/test/%'
   or coalesce(p_datos->>'xml_ref','') not like f.cuenta_id::text||'/'||f.id::text||'/test/%' then raise exception 'Originales incompletos';end if;
  update public.fiscal_pos_facturas set pdf_ref=p_datos->>'pdf_ref',xml_ref=p_datos->>'xml_ref',pdf_sha256=p_datos->>'pdf_sha256',xml_sha256=p_datos->>'xml_sha256',estado='timbrada',error=null where id=p_id;
 end if;
 if p_datos ? 'error' then update public.fiscal_pos_facturas set error=left(p_datos->>'error',240),estado=case when proveedor_id is null then 'pendiente' else 'archivos_pendientes' end where id=p_id;end if;
 update public.fiscal_pos_facturas set actualizado=clock_timestamp(),turno=case when p_final then null else turno end,hasta=case when p_final then null else hasta end where id=p_id;
end $$;
revoke all on function public.fiscal_pos_resultado(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.fiscal_pos_resultado(uuid,uuid,jsonb,boolean) to service_role;

-- 6) Refacturar: reserva (o recupera) la factura que sustituye a otra, con relación 04.
create or replace function public.fiscal_pos_refactura_reserva(p_actor uuid,p_cuenta uuid,p_original uuid,p_solicitud jsonb,p_token uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare c public.cuentas%rowtype;o public.fiscal_pos_facturas%rowtype;n public.fiscal_pos_facturas%rowtype;
begin
 if not exists(select 1 from public.membresias where usuario_id=p_actor and cuenta_id=p_cuenta and rol in ('admin','ventas')) then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 if c.estado<>'activa' or c.plan='ninguno' or c.vence is null or c.vence<=now() then raise exception 'Suscripción inactiva';end if;
 if p_token is null then raise exception 'Falta turno de emisión';end if;
 select * into strict o from public.fiscal_pos_facturas where id=p_original and cuenta_id=p_cuenta;
 perform pg_advisory_xact_lock(hashtext(p_cuenta::text||'/'||o.sistema||'/'||o.documento));
 select * into n from public.fiscal_pos_facturas where reemplaza_id=o.id and estado<>'cancelada' for update;
 if n.id is null then
  select * into strict o from public.fiscal_pos_facturas where id=p_original for update;
  if o.estado<>'timbrada' then raise exception 'Sólo se puede refacturar una factura vigente y timbrada';end if;
  if p_solicitud is null or jsonb_typeof(p_solicitud)<>'object' then raise exception 'Falta validar la refacturación';end if;
  insert into public.fiscal_pos_facturas(cuenta_id,sistema,documento,organizacion,secreto_nombre,origen_firma,solicitud,total_centavos,reemplaza_id,relacion)
  values(o.cuenta_id,o.sistema,o.documento,o.organizacion,o.secreto_nombre,o.origen_firma,p_solicitud,o.total_centavos,o.id,'04') returning * into n;
 elsif p_solicitud is not null and p_solicitud is distinct from n.solicitud then
  raise exception 'La refacturación ya está en curso con otros datos. Consúltala o reintenta';
 end if;
 if n.estado in ('timbrada','cancelacion_pendiente') then return jsonb_build_object('factura',to_jsonb(n),'adquirido',false);end if;
 if n.hasta is not null and n.hasta>now() then return jsonb_build_object('factura',to_jsonb(n),'adquirido',false);end if;
 update public.fiscal_pos_facturas set turno=p_token,hasta=clock_timestamp()+interval '5 minutes',intentos=intentos+1,
  estado=case when proveedor_id is null then 'procesando' else 'archivos_pendientes' end,actualizado=clock_timestamp() where id=n.id returning * into n;
 return jsonb_build_object('factura',to_jsonb(n),'adquirido',true);
end $$;
revoke all on function public.fiscal_pos_refactura_reserva(uuid,uuid,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_pos_refactura_reserva(uuid,uuid,uuid,jsonb,uuid) to service_role;

-- 7) Cancelación: reserva (o retoma) la solicitud de una factura. No exige suscripción activa:
--    corregir un error fiscal no debe quedar bloqueado por un pago vencido.
create or replace function public.fiscal_pos_cancela_reserva(p_actor uuid,p_cuenta uuid,p_factura uuid,p_motivo text,p_sustituto text,p_token uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare f public.fiscal_pos_facturas%rowtype;k public.fiscal_pos_cancelaciones%rowtype;
begin
 if not exists(select 1 from public.membresias where usuario_id=p_actor and cuenta_id=p_cuenta and rol in ('admin','ventas')) then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 if p_token is null then raise exception 'Falta turno de cancelación';end if;
 select * into strict f from public.fiscal_pos_facturas where id=p_factura and cuenta_id=p_cuenta;
 perform pg_advisory_xact_lock(hashtext(p_cuenta::text||'/'||f.sistema||'/'||f.documento));
 select * into strict f from public.fiscal_pos_facturas where id=p_factura for update;
 if f.estado in ('pendiente','procesando','archivos_pendientes') then raise exception 'La factura todavía no está timbrada';end if;
 if f.hasta is not null and f.hasta>now() then return jsonb_build_object('factura',to_jsonb(f)-'solicitud'-'secreto_nombre'-'turno'-'hasta','adquirido',false);end if;
 if f.estado='timbrada' then
  if p_motivo not in ('01','02','03','04') then raise exception 'Motivo de cancelación inválido';end if;
  if p_motivo in ('01','04') and coalesce(p_sustituto,'')!~*'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then raise exception 'Este motivo necesita el UUID de la factura que la sustituye';end if;
  if p_motivo='01' and not exists(select 1 from public.fiscal_pos_facturas r where r.reemplaza_id=f.id and r.estado='timbrada' and lower(r.uuid_sat)=lower(p_sustituto)) then
   raise exception 'El motivo 01 sólo se usa al refacturar: primero se emite la factura que la sustituye';end if;
  select * into k from public.fiscal_pos_cancelaciones where factura_id=f.id and estado='solicitada';
  if k.id is not null and (k.motivo<>p_motivo or k.uuid_sustituto is distinct from nullif(lower(coalesce(p_sustituto,'')),'')) then raise exception 'Ya hay una cancelación en curso con otro motivo. Consúltala o reintenta';end if;
  if k.id is null then
   insert into public.fiscal_pos_cancelaciones(cuenta_id,factura_id,motivo,uuid_sustituto,pedida_por)
   values(p_cuenta,f.id,p_motivo,case when p_motivo in ('01','04') then lower(p_sustituto) end,p_actor) returning * into k;
  end if;
 else
  select * into strict k from public.fiscal_pos_cancelaciones where factura_id=f.id and estado in ('solicitada','pendiente','cancelada') order by creado desc limit 1;
 end if;
 update public.fiscal_pos_facturas set turno=p_token,hasta=clock_timestamp()+interval '5 minutes',actualizado=clock_timestamp() where id=f.id returning * into f;
 return jsonb_build_object('factura',to_jsonb(f)-'solicitud'-'secreto_nombre'-'turno'-'hasta','cancelacion',to_jsonb(k)-'pedida_por','adquirido',true,
   'proveedor_id',f.proveedor_id,'secreto_nombre',f.secreto_nombre,'organizacion',f.organizacion);
end $$;
revoke all on function public.fiscal_pos_cancela_reserva(uuid,uuid,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_pos_cancela_reserva(uuid,uuid,uuid,text,text,uuid) to service_role;

create or replace function public.fiscal_pos_cancela_resultado(p_id uuid,p_token uuid,p_datos jsonb,p_final boolean default true)
returns void language plpgsql security definer set search_path=public as $$
declare k public.fiscal_pos_cancelaciones%rowtype;f public.fiscal_pos_facturas%rowtype;st text:=p_datos->>'estado';
begin
 select * into strict k from public.fiscal_pos_cancelaciones where id=p_id for update;
 select * into strict f from public.fiscal_pos_facturas where id=k.factura_id for update;
 if p_token is null or f.turno is distinct from p_token or f.hasta is null or f.hasta<now() then raise exception 'Turno vencido';end if;
 if st is not null and st not in ('pendiente','cancelada','rechazada','expirada') then raise exception 'Estado de cancelación inválido';end if;
 if p_datos ? 'acuse_pdf_ref' or p_datos ? 'acuse_xml_ref' then
  if coalesce(p_datos->>'acuse_pdf_sha256','')!~'^[a-f0-9]{64}$' or coalesce(p_datos->>'acuse_xml_sha256','')!~'^[a-f0-9]{64}$'
   or coalesce(p_datos->>'acuse_pdf_ref','') not like f.cuenta_id::text||'/'||f.id::text||'/test/acuse/%'
   or coalesce(p_datos->>'acuse_xml_ref','') not like f.cuenta_id::text||'/'||f.id::text||'/test/acuse/%' then raise exception 'Acuse incompleto';end if;
  update public.fiscal_pos_cancelaciones set acuse_pdf_ref=p_datos->>'acuse_pdf_ref',acuse_xml_ref=p_datos->>'acuse_xml_ref',
   acuse_pdf_sha256=p_datos->>'acuse_pdf_sha256',acuse_xml_sha256=p_datos->>'acuse_xml_sha256' where id=k.id;
 end if;
 if st='pendiente' then
  update public.fiscal_pos_cancelaciones set estado='pendiente',error=null where id=k.id;
  update public.fiscal_pos_facturas set estado='cancelacion_pendiente' where id=f.id;
 elsif st='cancelada' then
  update public.fiscal_pos_cancelaciones set estado='cancelada',error=null where id=k.id;
  update public.fiscal_pos_facturas set estado='cancelada',cancelada_en=coalesce(cancelada_en,now()) where id=f.id;
 elsif st in ('rechazada','expirada') then
  update public.fiscal_pos_cancelaciones set estado=st,error=null where id=k.id;
  update public.fiscal_pos_facturas set estado='timbrada' where id=f.id;
 end if;
 if p_datos ? 'error' then update public.fiscal_pos_cancelaciones set error=left(p_datos->>'error',240) where id=k.id;end if;
 update public.fiscal_pos_facturas set actualizado=clock_timestamp(),turno=case when p_final then null else turno end,hasta=case when p_final then null else hasta end where id=f.id;
 update public.fiscal_pos_cancelaciones set actualizado=clock_timestamp() where id=k.id;
end $$;
revoke all on function public.fiscal_pos_cancela_resultado(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.fiscal_pos_cancela_resultado(uuid,uuid,jsonb,boolean) to service_role;

-- Sólo servidor: datos para hablar con el proveedor sobre UNA factura de una cuenta.
create or replace function public.fiscal_pos_proveedor(p_cuenta uuid,p_factura uuid)
returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object('secreto_nombre',secreto_nombre,'organizacion',organizacion,'proveedor_id',proveedor_id)
 from public.fiscal_pos_facturas where id=p_factura and cuenta_id=p_cuenta and proveedor_id is not null $$;
revoke all on function public.fiscal_pos_proveedor(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_pos_proveedor(uuid,uuid) to service_role;

-- 8) Originales y acuses siguen consultables aunque la factura esté cancelada o la cuenta vencida.
drop policy if exists fiscal_pos_originales on storage.objects;
create policy fiscal_pos_originales on storage.objects for select to authenticated using(
 bucket_id='facturas-ventas' and exists(select 1 from public.fiscal_pos_facturas f where f.estado in ('timbrada','cancelacion_pendiente','cancelada')
 and public.rol_en(f.cuenta_id) in ('admin','ventas') and (f.pdf_ref=name or f.xml_ref=name)));
drop policy if exists fiscal_pos_acuses on storage.objects;
create policy fiscal_pos_acuses on storage.objects for select to authenticated using(
 bucket_id='facturas-ventas' and exists(select 1 from public.fiscal_pos_cancelaciones c
 where public.rol_en(c.cuenta_id) in ('admin','ventas') and (c.acuse_pdf_ref=name or c.acuse_xml_ref=name)));

-- Marca para que el Lab sepa que este SQL ya está instalado.
create or replace function public.nuvoor_cfdi_cancelacion_disponible() returns boolean language sql immutable as $$select true$$;
revoke all on function public.nuvoor_cfdi_cancelacion_disponible() from public;
grant execute on function public.nuvoor_cfdi_cancelacion_disponible() to authenticated;

notify pgrst,'reload schema';
commit;
