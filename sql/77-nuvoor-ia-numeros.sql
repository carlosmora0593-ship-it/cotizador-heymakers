-- ============================================================
--  77 · NUVOOR IA: RECORDAR CÓMO SE LE ESCRIBE A CADA CLIENTE EN WHATSAPP
--  22 dic 2026. Correr después del 76. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (22 dic 2026): «hagamos que esto no pase con ningún
--  whatsapp en ningún país». WhatsApp a veces manda el número de un cliente
--  en una forma (por ejemplo México con el «1» viejo, Argentina con el «9»,
--  Brasil con o sin el «9» extra) y Meta sólo acepta contestarle en otra.
--  La función nuvoor-ia prueba la otra forma del mismo celular y, si
--  funciona, la guarda aquí para que las siguientes respuestas salgan
--  a la primera.
--
--  Sin este SQL todo sigue funcionando: sólo no se recuerda la forma que
--  funcionó y se vuelve a probar cada vez.
-- ============================================================

begin;

alter table public.nexus_platicas add column if not exists envio_a text
  check (envio_a is null or envio_a ~ '^[0-9]{1,30}$');

create or replace function public.nuvoor_ia_numeros_disponible()
returns boolean language sql immutable as $$ select true $$;

-- La forma del número que ya funcionó con esa plática (sólo la función nuvoor-ia).
create or replace function public.nexus_ia_envio_a(p_platica uuid)
returns text language sql stable security definer set search_path = public
as $$ select envio_a from public.nexus_platicas where id = p_platica $$;

create or replace function public.nexus_ia_recuerda_envio(p_platica uuid, p_numero text)
returns void language sql security definer set search_path = public
as $$ update public.nexus_platicas set envio_a = p_numero
       where id = p_platica and coalesce(p_numero, '') ~ '^[0-9]{1,30}$' $$;

revoke all on function public.nexus_ia_envio_a(uuid)              from public;
revoke all on function public.nexus_ia_recuerda_envio(uuid, text) from public;
grant execute on function public.nuvoor_ia_numeros_disponible()   to anon, authenticated;
grant execute on function public.nexus_ia_envio_a(uuid)           to service_role;
grant execute on function public.nexus_ia_recuerda_envio(uuid, text) to service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '77 · Nuvoor IA: número de WhatsApp que funcionó' as migracion,
       public.nuvoor_ia_numeros_disponible() as listo,
       (select count(*) from public.nexus_platicas where envio_a is not null) as platicas_con_numero_recordado;
