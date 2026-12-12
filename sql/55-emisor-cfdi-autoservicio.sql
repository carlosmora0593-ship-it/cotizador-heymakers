-- 55 · Facturación electrónica: cada negocio sube sus sellos (CSD) desde Ajustes.
-- Después de 28 y 52. Repetible. Exclusivamente TEST. Sin llaves ni datos reales.
--
-- El negocio es public.cuentas y su emisor sigue siendo public.fiscal_pos_emisores
-- (una fila por cuenta). Aquí sólo se agregan columnas y funciones nuevas:
--   · no cambia fiscal_pos_contexto, fiscal_pos_reserva ni nada del SQL 52;
--   · no toca la función facturacion-suscripcion ni sus tablas.
--
-- Equivalencias con lo que se pidió para la tabla "negocios":
--   facturapi_org_id   → fiscal_pos_emisores.organizacion
--   datos fiscales     → razon, rfc, cp (ya existían) + regimen (nueva)
--   csd_vigencia_hasta → fiscal_pos_emisores.csd_vigencia_hasta (nueva)
--   serie_cfdi         → fiscal_pos_emisores.serie_cfdi (nueva)
--   folio_cfdi         → fiscal_pos_emisores.folio_cfdi (nueva)
--
-- Jamás se guardan el .cer, el .key ni la contraseña. La llave TEST de la organización
-- tampoco se guarda: secreto_nombre='FACTURAPI_POS_PRUEBA_AUTOSERVICIO' le indica al
-- servidor que la pida a Facturapi con FACTURAPI_USER_KEY cada vez que la necesita.
begin;

alter table public.fiscal_pos_emisores
  add column if not exists regimen text not null default '',
  add column if not exists csd_vigencia_hasta timestamptz,
  add column if not exists csd_numero text,
  add column if not exists serie_cfdi text,
  add column if not exists folio_cfdi integer,
  add column if not exists org_autoservicio text,
  add column if not exists actualizado_por uuid,
  add column if not exists actualizado timestamptz;

alter table public.fiscal_pos_emisores drop constraint if exists fiscal_pos_emisores_serie_cfdi_check;
alter table public.fiscal_pos_emisores add constraint fiscal_pos_emisores_serie_cfdi_check
  check (serie_cfdi is null or serie_cfdi ~ '^[A-Z0-9]{1,10}$');
alter table public.fiscal_pos_emisores drop constraint if exists fiscal_pos_emisores_folio_cfdi_check;
alter table public.fiscal_pos_emisores add constraint fiscal_pos_emisores_folio_cfdi_check
  check (folio_cfdi is null or folio_cfdi between 1 and 999999999);
alter table public.fiscal_pos_emisores drop constraint if exists fiscal_pos_emisores_org_autoservicio_check;
alter table public.fiscal_pos_emisores add constraint fiscal_pos_emisores_org_autoservicio_check
  check (org_autoservicio is null or org_autoservicio ~ '^[a-zA-Z0-9_-]{1,100}$');

-- Sólo el dueño o administrador del negocio (no el personal del Restaurant).
create or replace function public.fiscal_emisor_es_admin(p_actor uuid,p_cuenta uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.membresias m where m.usuario_id=p_actor and m.cuenta_id=p_cuenta and m.rol='admin')
$$;
revoke all on function public.fiscal_emisor_es_admin(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_es_admin(uuid,uuid) to service_role;

-- 1) Ficha para la pantalla de Ajustes. Admin y ventas la ven; sólo admin la edita.
--    No devuelve la organización ni el nombre del secreto.
create or replace function public.fiscal_emisor_ficha(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare e public.fiscal_pos_emisores%rowtype;rol text:=public.rol_en(p_cuenta);c public.cuentas%rowtype;
begin
 if coalesce(rol,'') not in ('admin','ventas') then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into strict c from public.cuentas where id=p_cuenta;
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta;
 return jsonb_build_object(
  'conectado',coalesce(e.activo,false),
  'autoservicio',coalesce(e.secreto_nombre='FACTURAPI_POS_PRUEBA_AUTOSERVICIO',false),
  'rfc',coalesce(e.rfc,''),'razon',coalesce(e.razon,''),'regimen',coalesce(e.regimen,''),'cp',coalesce(e.cp,''),
  'csd_vigencia_hasta',e.csd_vigencia_hasta,'serie_cfdi',e.serie_cfdi,'folio_cfdi',e.folio_cfdi,
  'comprobado',case when coalesce(e.activo,false) then e.comprobado end,
  'negocio',c.nombre,'puede_editar',rol='admin','ambiente','test');
end $$;
revoke all on function public.fiscal_emisor_ficha(uuid) from public,anon;
grant execute on function public.fiscal_emisor_ficha(uuid) to authenticated;

-- 2) Sólo servidor: lo que la función necesita saber antes de hablar con Facturapi.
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
  'orgs_con_facturas',coalesce((select jsonb_agg(distinct f.organizacion) from public.fiscal_pos_facturas f where f.cuenta_id=p_cuenta),'[]'::jsonb));
end $$;
revoke all on function public.fiscal_emisor_autoservicio_contexto(uuid,uuid) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_autoservicio_contexto(uuid,uuid) to service_role;

-- 3) Sólo servidor: apunta la organización recién creada ANTES de subir sellos,
--    para que un error (contraseña, archivo) no deje organizaciones huérfanas al reintentar.
--    Si el negocio aún no tenía emisor, la fila queda inactiva: la facturación no la ve.
create or replace function public.fiscal_emisor_autoservicio_reserva(p_actor uuid,p_cuenta uuid,p_org text)
returns void language plpgsql security definer set search_path=public as $$
declare e public.fiscal_pos_emisores%rowtype;
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sólo el dueño o administrador del negocio puede configurar la facturación' using errcode='42501';end if;
 if coalesce(p_org,'')!~'^[a-zA-Z0-9_-]{1,100}$' then raise exception 'Organización inválida';end if;
 perform pg_advisory_xact_lock(hashtext('emisor/'||p_cuenta::text));
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta for update;
 if e.cuenta_id is null then
  insert into public.fiscal_pos_emisores(cuenta_id,organizacion,secreto_nombre,activo,org_autoservicio,actualizado_por,actualizado)
  values(p_cuenta,p_org,'FACTURAPI_POS_PRUEBA_AUTOSERVICIO',false,p_org,p_actor,now());
 elsif e.org_autoservicio is null or e.org_autoservicio=p_org then
  update public.fiscal_pos_emisores set org_autoservicio=p_org,actualizado_por=p_actor,actualizado=now() where cuenta_id=p_cuenta;
 else
  raise exception 'Este negocio ya tiene otra organización de facturación. Recarga la página';
 end if;
end $$;
revoke all on function public.fiscal_emisor_autoservicio_reserva(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_autoservicio_reserva(uuid,uuid,text) to service_role;

-- 4) Sólo servidor: guarda el emisor YA comprobado con Facturapi y lo deja activo.
create or replace function public.fiscal_emisor_autoservicio_guarda(p_actor uuid,p_cuenta uuid,p_org text,p_datos jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare e public.fiscal_pos_emisores%rowtype;
 v_rfc text:=upper(trim(coalesce(p_datos->>'rfc','')));v_razon text:=trim(coalesce(p_datos->>'razon',''));
 v_regimen text:=coalesce(p_datos->>'regimen','');v_cp text:=coalesce(p_datos->>'cp','');
 v_serie text:=upper(trim(coalesce(p_datos->>'serie','')));v_folio int;v_vig timestamptz;v_num text:=nullif(p_datos->>'csd_numero','');
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sólo el dueño o administrador del negocio puede configurar la facturación' using errcode='42501';end if;
 if v_rfc!~'^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$' then raise exception 'RFC inválido';end if;
 if length(v_razon)<3 or length(v_razon)>300 then raise exception 'Razón social inválida';end if;
 if v_regimen!~'^[0-9]{3}$' then raise exception 'Régimen fiscal inválido';end if;
 if v_cp!~'^[0-9]{5}$' then raise exception 'Código postal inválido';end if;
 if v_serie!~'^[A-Z0-9]{1,10}$' then raise exception 'Serie inválida';end if;
 if coalesce(p_datos->>'folio','')!~'^[0-9]{1,9}$' then raise exception 'Folio inválido';end if;
 v_folio:=(p_datos->>'folio')::int;if v_folio<1 then raise exception 'Folio inválido';end if;
 v_vig:=nullif(p_datos->>'csd_vigencia_hasta','')::timestamptz;
 if v_vig is null or v_vig<=now() then raise exception 'El certificado está vencido o no tiene fecha de vigencia';end if;
 if v_num is not null and v_num!~'^[0-9]{1,40}$' then raise exception 'Número de certificado inválido';end if;
 perform pg_advisory_xact_lock(hashtext('emisor/'||p_cuenta::text));
 select * into e from public.fiscal_pos_emisores where cuenta_id=p_cuenta for update;
 if e.cuenta_id is null or e.org_autoservicio is distinct from p_org then raise exception 'La organización no corresponde a este negocio. Recarga la página';end if;
 -- Igual que fiscal_pos_emisor_asigna: no se cambia de organización si ya hay facturas con otra.
 if exists(select 1 from public.fiscal_pos_facturas f where f.cuenta_id=p_cuenta and f.organizacion<>p_org) then
  raise exception 'Este negocio ya tiene facturas con otro emisor. Pide a Nuvoor que revise la conexión antes de cambiarla';end if;
 update public.fiscal_pos_emisores set organizacion=p_org,secreto_nombre='FACTURAPI_POS_PRUEBA_AUTOSERVICIO',
  razon=left(v_razon,300),rfc=v_rfc,cp=v_cp,regimen=v_regimen,csd_vigencia_hasta=v_vig,csd_numero=coalesce(v_num,csd_numero),
  serie_cfdi=v_serie,folio_cfdi=v_folio,comprobado=now(),activo=true,actualizado_por=p_actor,actualizado=now()
  where cuenta_id=p_cuenta;
 return jsonb_build_object('conectado',true,'rfc',v_rfc,'csd_vigencia_hasta',v_vig,'serie_cfdi',v_serie,'folio_cfdi',v_folio);
end $$;
revoke all on function public.fiscal_emisor_autoservicio_guarda(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_autoservicio_guarda(uuid,uuid,text,jsonb) to service_role;

-- Marca para que el Lab y la función sepan que este SQL ya está instalado.
create or replace function public.nuvoor_emisor_autoservicio_disponible() returns boolean language sql immutable as $$select true$$;
revoke all on function public.nuvoor_emisor_autoservicio_disponible() from public;
grant execute on function public.nuvoor_emisor_autoservicio_disponible() to authenticated;

notify pgrst,'reload schema';
commit;
