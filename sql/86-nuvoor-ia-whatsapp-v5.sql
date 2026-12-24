-- ============================================================
--  86 · NUVOOR IA: WHATSAPP CON TU MISMO NÚMERO (REGISTRO V5)
--  23 dic 2026. Correr después del 85. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Decisión de Carlos (23 dic 2026, «Voy con las 6»): conectar WhatsApp con
--  coexistencia: el negocio sigue usando la app WhatsApp Business en su
--  celular y Nuvoor IA ve y contesta las mismas pláticas.
--  Meta manda el historial (hasta 180 días) en partes. Aquí sólo se guarda:
--  nunca hace contestar a la IA ni cuenta como mensaje sin leer.
--  Requisitos de Meta (no de Nuvoor): la app WhatsApp Business 2.24.17 o más
--  nueva y que la app de Meta de Nuvoor sea Tech Provider.
-- ============================================================

begin;

create or replace function public.nuvoor_ia_whatsapp_v5_disponible()
returns boolean language sql immutable as $$ select true $$;

-- p: lista de mensajes del historial [{canal, contacto, id_meta, clase, texto, media, instante, de}]
create or replace function public.nexus_ia_importa(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x jsonb; c public.nexus_canales; pl public.nexus_platicas; v_n int := 0; v_cuando timestamptz; v_de text;
begin
  if jsonb_typeof(coalesce(p, '[]'::jsonb)) <> 'array' then raise exception 'El historial no es una lista.' using errcode = '22023'; end if;
  for x in select value from jsonb_array_elements(p) limit 500 loop
    if coalesce(x->>'contacto', '') !~ '^[0-9]{1,30}$' or coalesce(x->>'id_meta', '') = '' then continue; end if;
    select * into c from public.nexus_canales where red = 'whatsapp' and cuenta = x->>'canal';
    if c.id is null then continue; end if;
    if exists (select 1 from public.nexus_mensajes where id_meta = x->>'id_meta') then continue; end if;
    v_cuando := case when coalesce(x->>'instante', '') ~ '^[0-9]{9,11}$' then to_timestamp((x->>'instante')::bigint) else now() end;
    v_cuando := least(v_cuando, now());
    v_de := case when x->>'de' = 'persona' then 'persona' else 'cliente' end;
    insert into public.nexus_platicas(negocio_id, canal_id, contacto, telefono, ultimo_mensaje, ia_activa)
    values (c.negocio_id, c.id, x->>'contacto', '+' || (x->>'contacto'), v_cuando, true)
    on conflict (canal_id, contacto) do nothing;
    select * into pl from public.nexus_platicas where canal_id = c.id and contacto = x->>'contacto';
    insert into public.nexus_mensajes(platica_id, negocio_id, de, clase, texto, media, estado, id_meta, creado)
    values (pl.id, pl.negocio_id, v_de, left(coalesce(x->>'clase', 'texto'), 20), left(coalesce(x->>'texto', ''), 4096),
            coalesce(x->'media', '{}'::jsonb) || '{"historial": true}'::jsonb,
            case when v_de = 'persona' then 'enviado' else 'recibido' end, x->>'id_meta', v_cuando)
    on conflict do nothing;
    -- La plática muestra lo último, pero el historial no abre la ventana de 24 horas ni deja mensajes sin leer.
    update public.nexus_platicas
       set ultimo_texto = case when v_cuando >= ultimo_mensaje then left(coalesce(nullif(x->>'texto', ''), '[' || coalesce(x->>'clase', 'otro') || ']'), 200) else ultimo_texto end,
           ultimo_mensaje = greatest(ultimo_mensaje, v_cuando)
     where id = pl.id;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'guardados', v_n);
end $$;

revoke all on function public.nexus_ia_importa(jsonb) from public;
grant execute on function public.nuvoor_ia_whatsapp_v5_disponible() to anon, authenticated;
-- Sólo la función nuvoor-ia (llave de servicio):
grant execute on function public.nexus_ia_importa(jsonb) to service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '86 · Nuvoor IA: WhatsApp con tu mismo número' as migracion, public.nuvoor_ia_whatsapp_v5_disponible() as listo,
       (select count(*) from public.nexus_mensajes where media ? 'historial') as mensajes_del_historial;
