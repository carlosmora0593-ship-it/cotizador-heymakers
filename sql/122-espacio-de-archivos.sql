-- ============================================================
--  122 · Cuánto espacio queda para los archivos de los clientes
-- ------------------------------------------------------------
--  Para qué: Imprenta ya guarda el archivo original del cliente (PDF,
--  Illustrator, imagen grande…). Todos los negocios comparten el mismo espacio
--  y el plan gratis da 1 GB en total. Si se pasa, el servicio puede limitar
--  toda la app, así que hay que parar antes.
--  Qué hace: le dice a la app cuánto lugar queda. Cuando ya no cabe un
--  original, la app guarda sólo la copia ligera y lo avisa.
--  No borra ni mueve ningún archivo, no cambia tablas y se puede correr dos veces.
--  Sin este SQL la app funciona igual, con un tope de 200 MB por negocio.
--
--  Si un día se contrata más espacio, se cambian los dos números de abajo y se
--  vuelve a correr.
-- ============================================================
begin;

create or replace function public.nuvoor_espacio_archivos()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  tope_total   constant bigint := 850::bigint * 1048576;   -- entre todos los negocios (el plan gratis da 1 GB)
  tope_negocio constant bigint := 400::bigint * 1048576;   -- cada negocio
  cuenta uuid := public.mi_cuenta();
  total  bigint;
  mio    bigint;
begin
  if auth.uid() is null or cuenta is null then return null; end if;
  select coalesce(sum(t), 0), coalesce(sum(t) filter (where suyo), 0)
    into total, mio
    from (select case when o.metadata->>'size' ~ '^\d+$' then (o.metadata->>'size')::bigint else 0 end as t,
                 o.bucket_id = 'disenos' and split_part(o.name, '/', 1) = cuenta::text as suyo
            from storage.objects o) x;
  -- a cada negocio se le dice lo suyo y lo que le queda, no lo que ocupan los demás
  return jsonb_build_object('usado', mio, 'queda', greatest(0, least(tope_total - total, tope_negocio - mio)));
end $$;
revoke all on function public.nuvoor_espacio_archivos() from public, anon;
grant execute on function public.nuvoor_espacio_archivos() to authenticated;

-- La pantalla del Lab pregunta si esta migración ya está puesta.
create or replace function public.nuvoor_espacio_archivos_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_espacio_archivos_disponible() from public, anon;
grant execute on function public.nuvoor_espacio_archivos_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '122 · Espacio de archivos' as migracion,
       public.nuvoor_espacio_archivos_disponible() as puesta,
       round(coalesce(sum(case when metadata->>'size' ~ '^\d+$' then (metadata->>'size')::bigint else 0 end), 0) / 1048576.0, 1) as mb_usados_en_total,
       count(*) as archivos
  from storage.objects;
