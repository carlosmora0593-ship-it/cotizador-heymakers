-- 65 · Facturación real (CFDI con validez fiscal) para las ventas de cada negocio.
-- Después de 28, 52, 55 y 56. Repetible. Sin llaves ni datos reales en este archivo.
--
-- Qué cambia:
--   · Un negocio puede pasar de "pruebas" a "real" desde Ajustes → Facturación electrónica.
--     Lo pide el administrador del negocio y el servidor (configurar-emisor-cfdi) crea en
--     Facturapi la llave LIVE de su organización. Esa llave se guarda cifrada en Supabase Vault;
--     jamás en una tabla, en el navegador ni en el repositorio.
--   · Las facturas guardan su ambiente ('test' o 'live'). Las de prueba no estorban a las reales:
--     una venta que se timbró en pruebas se puede timbrar de verdad después.
--   · Los originales (PDF/XML) y acuses se guardan en <cuenta>/<factura>/<ambiente>/...
--   · Nada se borra: las facturas de prueba siguen consultables mientras el negocio esté en pruebas,
--     y una factura real se sigue viendo (y se puede cancelar) aunque el negocio vuelva a pruebas.
--
-- El interruptor general es el secreto FACTURACION_REAL=activada de las funciones. Sin él,
-- ningún negocio puede activar ni timbrar en real aunque esta migración esté instalada.
begin;

-- 1) Ambiente en emisores y facturas.
alter table public.fiscal_pos_facturas drop constraint if exists fiscal_pos_facturas_ambiente_check;
alter table public.fiscal_pos_facturas add constraint fiscal_pos_facturas_ambiente_check check (ambiente in ('test','live'));

alter table public.fiscal_pos_emisores
  add column if not exists ambiente text not null default 'test',
  add column if not exists live_secreto uuid,
  add column if not exists live_desde timestamptz,
  add column if not exists live_por uuid;
alter table public.fiscal_pos_emisores drop constraint if exists fiscal_pos_emisores_ambiente_check;
alter table public.fiscal_pos_emisores add constraint fiscal_pos_emisores_ambiente_check
  check (ambiente in ('test','live') and (ambiente='test' or live_secreto is not null));

-- 2) Sólo servidor: activa el modo real del negocio y guarda (o reutiliza) su llave LIVE en Vault.
create or replace function public.fiscal_emisor_live_activa(p_actor uuid,p_cuenta uuid,p_org text,p_llave text default null)
returns jsonb language plpgsql security definer set search_path=public,vault as $$
declare e public.fiscal_pos_emisores%rowtype;v_id uuid;
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sólo el dueño o administrador del negocio puede activar la facturación real' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtext('emisor/'||p_cuenta::text));
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta for update;
 if e.cuenta_id is null or not e.activo then raise exception 'Primero conecta tus sellos digitales';end if;
 if e.organizacion is distinct from p_org or e.secreto_nombre<>'FACTURAPI_POS_PRUEBA_AUTOSERVICIO' then raise exception 'La organización no corresponde a este negocio. Recarga la página';end if;
 if e.csd_vigencia_hasta is null or e.csd_vigencia_hasta<=now() then raise exception 'Tus sellos digitales están vencidos. Súbelos de nuevo';end if;
 v_id:=e.live_secreto;
 if p_llave is not null then
  if p_llave!~'^sk_live_[A-Za-z0-9_-]{10,200}$' then raise exception 'La llave real no tiene el formato esperado';end if;
  if v_id is null then
   v_id:=vault.create_secret(p_llave,'nuvoor_facturapi_live_'||p_cuenta::text||'_'||floor(extract(epoch from clock_timestamp()))::text,'Llave LIVE de Facturapi del negocio '||p_cuenta::text);
  else
   perform vault.update_secret(v_id,p_llave);
  end if;
 end if;
 if v_id is null then raise exception 'Falta la llave real de este negocio';end if;
 update public.fiscal_pos_emisores set ambiente='live',live_secreto=v_id,live_desde=coalesce(live_desde,now()),live_por=p_actor,
  actualizado_por=p_actor,actualizado=now() where cuenta_id=p_cuenta;
 return jsonb_build_object('ambiente','live','live_desde',(select live_desde from public.fiscal_pos_emisores where cuenta_id=p_cuenta));
end $$;
revoke all on function public.fiscal_emisor_live_activa(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_live_activa(uuid,uuid,text,text) to service_role;

-- 3) Sólo servidor: regresa el negocio a pruebas. La llave se conserva para volver sin crear otra.
create or replace function public.fiscal_emisor_live_desactiva(p_actor uuid,p_cuenta uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sólo el dueño o administrador del negocio puede cambiar el modo de facturación' using errcode='42501';end if;
 update public.fiscal_pos_emisores set ambiente='test',actualizado_por=p_actor,actualizado=now() where cuenta_id=p_cuenta;
 return jsonb_build_object('ambiente','test');
end $$;
revoke all on function public.fiscal_emisor_live_desactiva(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_live_desactiva(uuid,uuid) to service_role;

-- 4) Sólo servidor: la llave LIVE de una organización, para timbrar, cancelar o bajar originales.
--    No exige que el negocio siga en modo real: una factura real ya emitida se debe poder cancelar.
create or replace function public.fiscal_emisor_live_llave(p_cuenta uuid,p_org text)
returns text language plpgsql stable security definer set search_path=public,vault as $$
declare e public.fiscal_pos_emisores%rowtype;k text;
begin
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta and organizacion=p_org;
 if e.cuenta_id is null or e.live_secreto is null then raise exception 'Este negocio no tiene facturación real activada';end if;
 select decrypted_secret into k from vault.decrypted_secrets where id=e.live_secreto;
 if k is null then raise exception 'No se encontró la llave real de este negocio';end if;
 return k;
end $$;
revoke all on function public.fiscal_emisor_live_llave(uuid,text) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_live_llave(uuid,text) to service_role;

-- 5) contexto: el emisor dice su ambiente. Se ven las facturas de ese ambiente y siempre las reales.
create or replace function public.fiscal_pos_contexto(p_cuenta uuid,p_sistema text,p_documento text default '',p_escritura boolean default false)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare c public.cuentas%rowtype;e public.fiscal_pos_emisores%rowtype;d public.documentos%rowtype;f public.fiscal_pos_facturas%rowtype;
 prev public.fiscal_pos_facturas%rowtype;col text;canc jsonb;hist jsonb:='[]'::jsonb;amb text;
begin
 if coalesce(public.rol_en(p_cuenta),'') not in ('admin','ventas') then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 if p_sistema not in ('taller','restaurant','tiendita') or not (p_sistema=coalesce(c.producto,'taller') or coalesce(to_jsonb(c)->'productos','[]'::jsonb) ? p_sistema) then raise exception 'Sistema ajeno a esta cuenta';end if;
 if p_escritura and (c.estado<>'activa' or c.plan='ninguno' or c.vence is null or c.vence<=now()) then raise exception 'La suscripción debe estar activa para generar una factura';end if;
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta and activo;
 amb:=coalesce(e.ambiente,'test');
 if coalesce(p_documento,'')<>'' then
  col:=case when p_sistema='restaurant' then 'rest_tickets' else 'ventas' end;
  select * into d from public.documentos where cuenta_id=p_cuenta and coleccion=col and doc_id=p_documento;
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
  'documento',d.cuerpo,'firma',case when d.cuerpo is null then null else md5(d.cuerpo::text) end,
  'factura',case when f.id is null then null else to_jsonb(f)-'secreto_nombre'-'turno'-'hasta' end,
  'cancelacion',canc,'historial',hist,
  'anterior_vigente',case when prev.id is null then null else to_jsonb(prev)-'solicitud'-'secreto_nombre'-'turno'-'hasta'||jsonb_build_object('receptor',prev.solicitud->'customer','uso',prev.solicitud->'use',
    'cancelacion',(select to_jsonb(k)-'pedida_por' from public.fiscal_pos_cancelaciones k where k.factura_id=prev.id order by k.creado desc limit 1)) end,
  'rol',public.rol_en(p_cuenta));
end $$;
revoke all on function public.fiscal_pos_contexto(uuid,text,text,boolean) from public,anon;
grant execute on function public.fiscal_pos_contexto(uuid,text,text,boolean) to authenticated;

-- 6) reserva: la factura nueva nace con el ambiente del emisor. Una real vigente siempre tiene prioridad.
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
 select * into strict e from public.fiscal_pos_emisores where cuenta_id=p_cuenta and activo;
 select * into f from public.fiscal_pos_facturas x where x.cuenta_id=p_cuenta and x.sistema=p_sistema and x.documento=p_documento and x.ambiente in (e.ambiente,'live') and x.estado<>'cancelada'
  order by (x.ambiente<>'live'),x.creado desc limit 1 for update;
 if f.id is null then
  col:=case when p_sistema='restaurant' then 'rest_tickets' else 'ventas' end;
  select * into strict d from public.documentos where cuenta_id=p_cuenta and coleccion=col and doc_id=p_documento for share;
  if md5(d.cuerpo::text) is distinct from p_firma then raise exception 'La venta cambió. Revisa los datos de nuevo';end if;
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

-- 7) resultado: los originales van en la carpeta de su ambiente.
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
   or coalesce(p_datos->>'pdf_ref','') not like f.cuenta_id::text||'/'||f.id::text||'/'||f.ambiente||'/%'
   or coalesce(p_datos->>'xml_ref','') not like f.cuenta_id::text||'/'||f.id::text||'/'||f.ambiente||'/%' then raise exception 'Originales incompletos';end if;
  update public.fiscal_pos_facturas set pdf_ref=p_datos->>'pdf_ref',xml_ref=p_datos->>'xml_ref',pdf_sha256=p_datos->>'pdf_sha256',xml_sha256=p_datos->>'xml_sha256',estado='timbrada',error=null where id=p_id;
 end if;
 if p_datos ? 'error' then update public.fiscal_pos_facturas set error=left(p_datos->>'error',240),estado=case when proveedor_id is null then 'pendiente' else 'archivos_pendientes' end where id=p_id;end if;
 update public.fiscal_pos_facturas set actualizado=clock_timestamp(),turno=case when p_final then null else turno end,hasta=case when p_final then null else hasta end where id=p_id;
end $$;
revoke all on function public.fiscal_pos_resultado(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.fiscal_pos_resultado(uuid,uuid,jsonb,boolean) to service_role;

-- 8) refacturar: la nueva hereda el ambiente de la que sustituye.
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
  insert into public.fiscal_pos_facturas(cuenta_id,sistema,documento,ambiente,organizacion,secreto_nombre,origen_firma,solicitud,total_centavos,reemplaza_id,relacion)
  values(o.cuenta_id,o.sistema,o.documento,o.ambiente,o.organizacion,o.secreto_nombre,o.origen_firma,p_solicitud,o.total_centavos,o.id,'04') returning * into n;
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

-- 9) cancelación: el servidor necesita saber el ambiente para usar la llave correcta.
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
   'proveedor_id',f.proveedor_id,'secreto_nombre',f.secreto_nombre,'organizacion',f.organizacion,'ambiente',f.ambiente);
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
   or coalesce(p_datos->>'acuse_pdf_ref','') not like f.cuenta_id::text||'/'||f.id::text||'/'||f.ambiente||'/acuse/%'
   or coalesce(p_datos->>'acuse_xml_ref','') not like f.cuenta_id::text||'/'||f.id::text||'/'||f.ambiente||'/acuse/%' then raise exception 'Acuse incompleto';end if;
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

create or replace function public.fiscal_pos_proveedor(p_cuenta uuid,p_factura uuid)
returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object('secreto_nombre',secreto_nombre,'organizacion',organizacion,'proveedor_id',proveedor_id,'ambiente',ambiente)
 from public.fiscal_pos_facturas where id=p_factura and cuenta_id=p_cuenta and proveedor_id is not null $$;
revoke all on function public.fiscal_pos_proveedor(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_pos_proveedor(uuid,uuid) to service_role;

-- 10) Ficha de Ajustes y contexto del servidor: dicen el ambiente del negocio.
create or replace function public.fiscal_emisor_ficha(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare e public.fiscal_pos_emisores%rowtype;rol text:=public.rol_en(p_cuenta);c public.cuentas%rowtype;a public.fiscal_aceptaciones_legales%rowtype;
begin
 if coalesce(rol,'') not in ('admin','ventas') then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta;
 if e.aviso_aceptacion_id is not null then select * into a from public.fiscal_aceptaciones_legales where id=e.aviso_aceptacion_id;end if;
 return jsonb_build_object(
  'conectado',coalesce(e.activo,false),
  'autoservicio',coalesce(e.secreto_nombre='FACTURAPI_POS_PRUEBA_AUTOSERVICIO',false),
  'rfc',coalesce(e.rfc,''),'razon',coalesce(e.razon,''),'regimen',coalesce(e.regimen,''),'cp',coalesce(e.cp,''),
  'csd_vigencia_desde',e.csd_vigencia_desde,'csd_vigencia_hasta',e.csd_vigencia_hasta,'serie_cfdi',e.serie_cfdi,'folio_cfdi',e.folio_cfdi,
  'comprobado',case when coalesce(e.activo,false) then e.comprobado end,
  'aviso',case when a.id is null then null else jsonb_build_object('aceptado_en',a.aceptado_en,'version',a.version_texto,
    'correo',case when rol='admin' then a.correo end,'pdf_path',case when rol='admin' then a.pdf_path end) end,
  'negocio',c.nombre,'puede_editar',rol='admin',
  'ambiente',coalesce(e.ambiente,'test'),'live_desde',e.live_desde,'live_listo',e.live_secreto is not null);
end $$;
revoke all on function public.fiscal_emisor_ficha(uuid) from public,anon;
grant execute on function public.fiscal_emisor_ficha(uuid) to authenticated;

create or replace function public.fiscal_emisor_autoservicio_contexto(p_actor uuid,p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare e public.fiscal_pos_emisores%rowtype;c public.cuentas%rowtype;
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sólo el dueño o administrador del negocio puede configurar la facturación' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta;
 return jsonb_build_object('negocio',c.nombre,
  'organizacion',e.organizacion,'activo',coalesce(e.activo,false),
  'autoservicio',coalesce(e.secreto_nombre='FACTURAPI_POS_PRUEBA_AUTOSERVICIO',false),
  'org_autoservicio',e.org_autoservicio,'secreto_nombre',e.secreto_nombre,
  'rfc',e.rfc,'razon',e.razon,'regimen',e.regimen,'cp',e.cp,'serie_cfdi',e.serie_cfdi,'folio_cfdi',e.folio_cfdi,
  'csd_vigencia_hasta',e.csd_vigencia_hasta,
  'ambiente',coalesce(e.ambiente,'test'),'live_listo',e.live_secreto is not null,'live_desde',e.live_desde,
  'orgs_con_facturas',coalesce((select jsonb_agg(distinct f.organizacion) from public.fiscal_pos_facturas f where f.cuenta_id=p_cuenta),'[]'::jsonb));
end $$;
revoke all on function public.fiscal_emisor_autoservicio_contexto(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_autoservicio_contexto(uuid,uuid) to service_role;

-- Marca para que el Lab y las funciones sepan que este SQL ya está instalado.
create or replace function public.nuvoor_facturacion_real_disponible() returns boolean language sql immutable as $$select true$$;
revoke all on function public.nuvoor_facturacion_real_disponible() from public;
grant execute on function public.nuvoor_facturacion_real_disponible() to authenticated,service_role;

notify pgrst,'reload schema';
commit;
