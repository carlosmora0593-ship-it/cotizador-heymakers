-- 56 · Facturación electrónica: Aviso de Privacidad y Carta de Responsabilidad de Sellos (CSD).
-- Después de 55. Repetible. Exclusivamente TEST. Sin llaves ni datos reales.
--
-- Qué agrega:
--   · public.fiscal_aceptaciones_legales: quién aceptó, cuándo (hora del servidor), su correo,
--     la versión del texto, la huella SHA-256 del texto, un sello de auditoría y la ruta del PDF.
--   · Bucket privado 'expedientes-legales' (sólo PDF). Se guarda la RUTA, nunca una URL pública.
--     Lo pueden abrir el personal de Nuvoor (Lab) y el administrador del negocio, con URL firmada.
--   · fiscal_pos_emisores: csd_vigencia_desde, aviso_aceptacion_id y aviso_pdf_path.
--   · Lab → Negocios y cuentas → negocio → Expediente: lista y descarga.
--
-- Equivalencias con lo que se pidió para la tabla "negocios" (no existe; el negocio es public.cuentas
-- y su emisor public.fiscal_pos_emisores):
--   facturapi_org_id      → fiscal_pos_emisores.organizacion          (SQL 55)
--   vigencia del CSD      → fiscal_pos_emisores.csd_vigencia_desde/_hasta
--   PDF de aceptación     → fiscal_pos_emisores.aviso_pdf_path (ruta dentro del bucket privado)
--
-- La subida del PDF y el registro de la aceptación sólo los hace el servidor (configurar-emisor-cfdi)
-- con la llave de servicio. El .key, la contraseña y el .cer siguen sin guardarse en ningún lado.
begin;

create table if not exists public.fiscal_aceptaciones_legales (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null,               -- sin llave foránea a propósito: la constancia se conserva aunque el negocio se borre
  usuario_id uuid not null,
  correo text not null,
  negocio text not null default '',
  rfc text not null default '',
  razon text not null default '',
  tipo text not null default 'aviso_csd',
  version_texto text not null,
  hash_texto text not null,
  aceptado_en timestamptz not null default now(),
  sello text not null,
  ip text,
  agente text,
  pdf_path text,
  pdf_sha256 text,
  pdf_subido timestamptz,
  usado_en timestamptz,
  constraint fiscal_aceptaciones_tipo_check check (tipo in ('aviso_csd')),
  constraint fiscal_aceptaciones_version_check check (version_texto ~ '^[A-Za-z0-9._-]{1,60}$'),
  constraint fiscal_aceptaciones_hash_check check (hash_texto ~ '^[0-9a-f]{64}$'),
  constraint fiscal_aceptaciones_sello_check check (sello ~ '^[0-9a-f]{64}$'),
  constraint fiscal_aceptaciones_pdf_check check (pdf_path is null or pdf_path ~ '^[0-9a-f-]{36}/aviso-csd-[0-9a-f-]{36}\.pdf$'),
  constraint fiscal_aceptaciones_pdf_sha_check check (pdf_sha256 is null or pdf_sha256 ~ '^[0-9a-f]{64}$')
);
create index if not exists fiscal_aceptaciones_cuenta on public.fiscal_aceptaciones_legales(cuenta_id, aceptado_en desc);
alter table public.fiscal_aceptaciones_legales enable row level security;
revoke all on public.fiscal_aceptaciones_legales from public, anon, authenticated;
grant select, insert, update on public.fiscal_aceptaciones_legales to service_role;

alter table public.fiscal_pos_emisores
  add column if not exists csd_vigencia_desde timestamptz,
  add column if not exists aviso_aceptacion_id uuid,
  add column if not exists aviso_pdf_path text;

-- Bucket privado: sólo PDF de hasta 1 MB. Nadie sube desde el navegador; sube el servidor.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('expedientes-legales','expedientes-legales',false,1048576,array['application/pdf'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- ¿Puede quien llama abrir este archivo? Personal de Nuvoor o administrador del negocio.
create or replace function public.expediente_legal_puede_ver(p_name text)
returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.fiscal_aceptaciones_legales a
  where a.pdf_path=p_name and (public.es_staff() or coalesce(public.rol_en(a.cuenta_id),'')='admin'))
$$;
revoke all on function public.expediente_legal_puede_ver(text) from public, anon;
grant execute on function public.expediente_legal_puede_ver(text) to authenticated;

drop policy if exists expedientes_legales_lectura on storage.objects;
create policy expedientes_legales_lectura on storage.objects for select to authenticated using(
 bucket_id='expedientes-legales' and public.expediente_legal_puede_ver(name));

-- 1) Sólo servidor: registra la aceptación. Hora y correo los pone la base, no el navegador.
create or replace function public.fiscal_aviso_registra(p_actor uuid,p_cuenta uuid,p_datos jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_id uuid:=gen_random_uuid();v_en timestamptz:=now();v_correo text;v_negocio text;
 v_version text:=coalesce(p_datos->>'version','');v_hash text:=lower(coalesce(p_datos->>'hash',''));
 v_rfc text:=upper(trim(coalesce(p_datos->>'rfc','')));v_razon text:=trim(coalesce(p_datos->>'razon',''));v_sello text;
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sólo el dueño o administrador del negocio puede aceptar el aviso' using errcode='42501';end if;
 if v_version!~'^[A-Za-z0-9._-]{1,60}$' then raise exception 'Versión del aviso inválida';end if;
 if v_hash!~'^[0-9a-f]{64}$' then raise exception 'Huella del aviso inválida';end if;
 if v_rfc<>'' and v_rfc!~'^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$' then raise exception 'RFC inválido';end if;
 select email into v_correo from auth.users where id=p_actor;
 if coalesce(v_correo,'')='' then raise exception 'Tu usuario no tiene correo. Agrega uno antes de aceptar';end if;
 select nombre into v_negocio from public.cuentas where id=p_cuenta;
 v_sello:=encode(sha256(convert_to(concat_ws('|','nuvoor-aviso-csd',v_id::text,p_cuenta::text,p_actor::text,lower(v_correo),
   to_char(v_en at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),v_version,v_hash,v_rfc,left(v_razon,300)),'UTF8')),'hex');
 insert into public.fiscal_aceptaciones_legales(id,cuenta_id,usuario_id,correo,negocio,rfc,razon,version_texto,hash_texto,aceptado_en,sello,ip,agente)
 values(v_id,p_cuenta,p_actor,v_correo,coalesce(v_negocio,''),v_rfc,left(v_razon,300),v_version,v_hash,v_en,v_sello,
  nullif(left(coalesce(p_datos->>'ip',''),64),''),nullif(left(coalesce(p_datos->>'agente',''),300),''));
 return jsonb_build_object('id',v_id,'aceptado_en',v_en,'correo',v_correo,'negocio',coalesce(v_negocio,''),'sello',v_sello,
  'version',v_version,'hash',v_hash,'rfc',v_rfc,'razon',left(v_razon,300));
end $$;
revoke all on function public.fiscal_aviso_registra(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.fiscal_aviso_registra(uuid,uuid,jsonb) to service_role;

-- 2) Sólo servidor: la aceptación que acompaña a la carga de sellos. Debe ser de este negocio,
--    de quien sube los sellos, de la versión vigente del texto y de las últimas 2 horas.
create or replace function public.fiscal_aviso_para_sellos(p_actor uuid,p_cuenta uuid,p_id uuid,p_version text)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare a public.fiscal_aceptaciones_legales%rowtype;
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sólo el dueño o administrador del negocio puede configurar la facturación' using errcode='42501';end if;
 select * into a from public.fiscal_aceptaciones_legales where id=p_id;
 if a.id is null or a.cuenta_id<>p_cuenta or a.usuario_id<>p_actor then raise exception 'Acepta el Aviso de Privacidad y la carta de responsabilidad para continuar';end if;
 if a.version_texto<>p_version then raise exception 'El aviso cambió. Recarga la página y vuelve a aceptarlo';end if;
 if a.aceptado_en<now()-interval '2 hours' then raise exception 'Tu aceptación ya tiene más de 2 horas. Vuelve a aceptar el aviso';end if;
 return jsonb_build_object('id',a.id,'sello',a.sello,'pdf_path',a.pdf_path,'pdf_sha256',a.pdf_sha256);
end $$;
revoke all on function public.fiscal_aviso_para_sellos(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.fiscal_aviso_para_sellos(uuid,uuid,uuid,text) to service_role;

-- 3) Sólo servidor: apunta el PDF ya subido. Una sola vez por aceptación.
create or replace function public.fiscal_aviso_adjunta_pdf(p_actor uuid,p_cuenta uuid,p_id uuid,p_path text,p_sha text)
returns void language plpgsql security definer set search_path=public as $$
declare a public.fiscal_aceptaciones_legales%rowtype;
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 if p_path is distinct from (p_cuenta::text||'/aviso-csd-'||p_id::text||'.pdf') then raise exception 'Ruta del PDF inválida';end if;
 if coalesce(p_sha,'')!~'^[0-9a-f]{64}$' then raise exception 'Huella del PDF inválida';end if;
 select * into a from public.fiscal_aceptaciones_legales where id=p_id for update;
 if a.id is null or a.cuenta_id<>p_cuenta or a.usuario_id<>p_actor then raise exception 'Aceptación no encontrada';end if;
 if a.pdf_path is not null then return;end if;
 update public.fiscal_aceptaciones_legales set pdf_path=p_path,pdf_sha256=p_sha,pdf_subido=now() where id=p_id;
end $$;
revoke all on function public.fiscal_aviso_adjunta_pdf(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.fiscal_aviso_adjunta_pdf(uuid,uuid,uuid,text,text) to service_role;

-- 4) Sólo servidor: después de guardar el emisor (SQL 55), liga la aceptación y el inicio de vigencia.
create or replace function public.fiscal_emisor_aviso_vincula(p_actor uuid,p_cuenta uuid,p_id uuid,p_vigencia_desde timestamptz)
returns void language plpgsql security definer set search_path=public as $$
declare a public.fiscal_aceptaciones_legales%rowtype;
begin
 if not public.fiscal_emisor_es_admin(p_actor,p_cuenta) then raise exception 'Sin permiso en este negocio' using errcode='42501';end if;
 select * into a from public.fiscal_aceptaciones_legales where id=p_id for update;
 if a.id is null or a.cuenta_id<>p_cuenta or a.usuario_id<>p_actor or a.pdf_path is null then raise exception 'Aceptación no encontrada';end if;
 update public.fiscal_aceptaciones_legales set usado_en=coalesce(usado_en,now()) where id=p_id;
 update public.fiscal_pos_emisores set aviso_aceptacion_id=p_id,aviso_pdf_path=a.pdf_path,
  csd_vigencia_desde=coalesce(p_vigencia_desde,csd_vigencia_desde),actualizado=now()
  where cuenta_id=p_cuenta and activo;
end $$;
revoke all on function public.fiscal_emisor_aviso_vincula(uuid,uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.fiscal_emisor_aviso_vincula(uuid,uuid,uuid,timestamptz) to service_role;

-- 5) La ficha de Ajustes (SQL 55) ahora también dice desde cuándo vale el sello y si hay aviso aceptado.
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
  'negocio',c.nombre,'puede_editar',rol='admin','ambiente','test');
end $$;
revoke all on function public.fiscal_emisor_ficha(uuid) from public,anon;
grant execute on function public.fiscal_emisor_ficha(uuid) to authenticated;

-- 6) Lab → Negocios y cuentas → negocio → Expediente. Sólo personal de Nuvoor.
create or replace function public.lab_expediente_lista(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
 if not public.es_staff() then raise exception 'Sólo el personal de Nuvoor' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'tipo',a.tipo,'version',a.version_texto,'hash',a.hash_texto,
   'aceptado_en',a.aceptado_en,'correo',a.correo,'rfc',a.rfc,'razon',a.razon,'sello',a.sello,'tiene_pdf',a.pdf_path is not null,
   'en_uso',exists(select 1 from public.fiscal_pos_emisores e where e.cuenta_id=a.cuenta_id and e.aviso_aceptacion_id=a.id),
   'usado_en',a.usado_en) order by a.aceptado_en desc)
  from public.fiscal_aceptaciones_legales a where a.cuenta_id=p_cuenta),'[]'::jsonb);
end $$;
revoke all on function public.lab_expediente_lista(uuid) from public,anon;
grant execute on function public.lab_expediente_lista(uuid) to authenticated;

create or replace function public.lab_expediente_archivo(p_id uuid)
returns text language plpgsql stable security definer set search_path=public as $$
declare v text;
begin
 if not public.es_staff() then raise exception 'Sólo el personal de Nuvoor' using errcode='42501';end if;
 select pdf_path into v from public.fiscal_aceptaciones_legales where id=p_id;
 if v is null then raise exception 'Este registro no tiene PDF';end if;
 return v;
end $$;
revoke all on function public.lab_expediente_archivo(uuid) from public,anon;
grant execute on function public.lab_expediente_archivo(uuid) to authenticated;

-- Marca para que el Lab y la función sepan que este SQL ya está instalado.
create or replace function public.nuvoor_aviso_legal_disponible() returns boolean language sql immutable as $$select true$$;
revoke all on function public.nuvoor_aviso_legal_disponible() from public;
grant execute on function public.nuvoor_aviso_legal_disponible() to authenticated, service_role;

notify pgrst,'reload schema';
commit;
