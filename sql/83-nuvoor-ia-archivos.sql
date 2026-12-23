-- ============================================================
--  83 · NUVOOR IA: ARCHIVOS POR PLÁTICA Y MOCKUP CON LOGO
--  23 dic 2026. Correr después del 82. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Decisiones de Carlos (21 dic 2026): cada plática tiene sus archivos
--  (fotos, documentos, audios, videos y cotizaciones) y, cuando el cliente
--  manda su logo, se arma un mockup con ese logo para mandárselo.
--
--  Los archivos se bajan de Meta la primera vez que alguien los abre y se
--  guardan en la carpeta privada «nuvoor-ia» (la del SQL 76). Después se
--  abren con una liga que dura una hora. Sólo los ve el equipo del negocio.
--  Después de correrlo hay que volver a publicar la función nuvoor-ia.
-- ============================================================

begin;

create or replace function public.nuvoor_ia_archivos_disponible()
returns boolean language sql immutable as $$ select true $$;

create index if not exists nexus_mensajes_archivos_idx on public.nexus_mensajes(platica_id, creado desc)
  where clase in ('imagen','documento','audio','video','sticker') or media ? 'ruta';

-- Los archivos de una plática (lo ve cualquiera del equipo del negocio).
create or replace function public.nexus_ia_archivos(p_platica uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  return jsonb_build_object(
    'archivos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'clase', case when m.media ? 'mockup' then 'mockup' else m.clase end,
                   'nombre', coalesce(m.media->>'nombre', ''), 'mime', coalesce(m.media->>'mime', ''), 'de', m.de, 'texto', left(m.texto, 120),
                   'guardado', m.media ? 'ruta', 'creado', m.creado) order by m.creado desc)
       from (select * from public.nexus_mensajes x
              where x.platica_id = p.id and (x.clase in ('imagen','documento','audio','video','sticker') or x.media ? 'ruta')
              order by x.creado desc limit 100) m), '[]'::jsonb),
    'cotizaciones', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'folio', c.folio, 'total', c.total, 'creado', c.creado) order by c.creado desc)
       from public.nexus_cotizaciones c where c.platica_id = p.id), '[]'::jsonb));
end $$;

-- Lo que la función necesita para bajar o abrir un archivo. Revisa que quien pide sea del negocio.
create or replace function public.nexus_ia_archivo_de(p_mensaje uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.nexus_mensajes; p public.nexus_platicas; c public.nexus_canales;
begin
  select * into m from public.nexus_mensajes where id = p_mensaje;
  if m.id is null then raise exception 'Ese archivo no existe.' using errcode = '22023'; end if;
  p := public.nexus_ia_platica_mia(m.platica_id);
  if not (m.clase in ('imagen','documento','audio','video','sticker') or m.media ? 'ruta') then
    raise exception 'Ese mensaje no tiene archivo.' using errcode = '22023'; end if;
  select * into c from public.nexus_canales where id = p.canal_id;
  return jsonb_build_object('mensaje_id', m.id, 'clase', m.clase, 'media', m.media, 'negocio_id', p.negocio_id, 'platica_id', p.id,
    'canal_id', c.id, 'red', c.red, 'cuenta', c.cuenta, 'prueba', c.prueba);
end $$;

-- La función guarda dónde quedó el archivo (sólo con la llave de servicio).
create or replace function public.nexus_ia_guarda_ruta(p_mensaje uuid, p_ruta text, p_mime text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_ruta, '') !~ '^[0-9a-f-]{36}/(archivos|mockups)/[0-9a-f-]{36}\.[a-z0-9]{2,5}$' then
    raise exception 'Ruta no válida.' using errcode = '22023'; end if;
  update public.nexus_mensajes set media = media || jsonb_build_object('ruta', p_ruta, 'mime', left(coalesce(p_mime, ''), 80))
   where id = p_mensaje;
  return jsonb_build_object('ok', found);
end $$;

revoke all on function public.nexus_ia_archivos(uuid)                 from public;
revoke all on function public.nexus_ia_archivo_de(uuid)               from public;
revoke all on function public.nexus_ia_guarda_ruta(uuid, text, text)  from public;
grant execute on function public.nuvoor_ia_archivos_disponible()       to anon, authenticated;
grant execute on function public.nexus_ia_archivos(uuid)               to authenticated;
grant execute on function public.nexus_ia_archivo_de(uuid)             to authenticated;
-- Sólo la función nuvoor-ia (llave de servicio):
grant execute on function public.nexus_ia_guarda_ruta(uuid, text, text) to service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '83 · Nuvoor IA: archivos por plática y mockup' as migracion,
       public.nuvoor_ia_archivos_disponible() as listo,
       (select count(*) from public.nexus_mensajes where media ? 'ruta') as archivos_guardados;
