-- ============================================================
--  111 · RESTAURANT: PROVEEDORES Y COMPRAS DESDE EL CELULAR DEL PERSONAL
--  30 dic 2026. Correr después de 20 y 38. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Para qué: quien entra con su propio correo y su PIN (cocina, caja o gerencia)
--  puede apuntar lo que falta, pedirlo y apuntar lo que llegó, desde su teléfono.
--  Sin este SQL las compras funcionan igual en los equipos del negocio.
--  Quién puede qué:
--    · gerencia: todo.
--    · caja y cocina: apuntan lo que falta, levantan pedidos (quedan por
--      autorizar) y apuntan lo que llegó. Nunca ven precios, pagos ni facturas.
--    · meseros: nada.
--  Los datos viven en documentos, colección abasto_v1. No toca nada de ventas.
-- ============================================================
begin;

-- Lo que cada puesto puede leer. Caja y cocina no reciben dinero ni datos fiscales.
create or replace function public.rest_compras_cuerpo(p_cuerpo jsonb,p_rol text)
returns jsonb language sql immutable set search_path=public as $$
 select case
  when p_rol='gerente' then p_cuerpo
  when p_cuerpo->>'tipo'='insumo' then (p_cuerpo-'provs'-'costo')||jsonb_build_object('provs',
    coalesce((select jsonb_object_agg(k,'{}'::jsonb) from jsonb_object_keys(coalesce(p_cuerpo->'provs','{}')) k),'{}'))
  when p_cuerpo->>'tipo'='proveedor' then jsonb_strip_nulls(jsonb_build_object('tipo','proveedor','id',p_cuerpo->'id','rev',p_cuerpo->'rev','nombre',p_cuerpo->'nombre','dias',p_cuerpo->'dias','_borrado',p_cuerpo->'_borrado'))
  when p_cuerpo->>'tipo'='pedido' then (p_cuerpo-'pagos'-'factura'-'credito'-'recepciones'-'partidas')||jsonb_build_object(
    'partidas',coalesce((select jsonb_agg(x-'costo') from jsonb_array_elements(coalesce(p_cuerpo->'partidas','[]')) x),'[]'),
    'recepciones',coalesce((select jsonb_agg(x-'costos') from jsonb_array_elements(coalesce(p_cuerpo->'recepciones','[]')) x),'[]'))
  else p_cuerpo end
$$;
revoke all on function public.rest_compras_cuerpo(jsonb,text) from public,anon,authenticated;

create or replace function public.rest_compras_lee(p_cuenta uuid,p_aparato text,p_desde timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_rol text;v_out jsonb;
begin
 v_rol:=public.rest_personal_sesion(p_cuenta,p_aparato)->>'rol';
 if v_rol not in ('gerente','cajero','cocina') then raise exception 'Tu puesto no ve las compras.' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('doc_id',d.doc_id,'actualizado',d.actualizado,'cuerpo',public.rest_compras_cuerpo(d.cuerpo,v_rol)) order by d.actualizado,d.doc_id),'[]') into v_out
 from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='abasto_v1' and (p_desde is null or d.actualizado>=p_desde)
 and (v_rol='gerente' or d.cuerpo->>'tipo' in ('insumo','proveedor','pedido','falta'));
 return v_out;
end $$;
revoke all on function public.rest_compras_lee(uuid,text,timestamptz) from public;
grant execute on function public.rest_compras_lee(uuid,text,timestamptz) to authenticated;

-- Guarda una cosa. p_base es la revisión que tenía el teléfono: si ya cambió, regresa la de la nube y el teléfono junta los cambios.
create or replace function public.rest_compras_guarda(p_cuenta uuid,p_aparato text,p_id text,p_cuerpo jsonb,p_base integer)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_ctx jsonb;v_rol text;v_o jsonb;v_n jsonb;v_row public.documentos%rowtype;v_x jsonb;v_l jsonb;v_out jsonb;v_ins jsonb;
begin
 v_ctx:=public.rest_personal_sesion(p_cuenta,p_aparato);v_rol:=v_ctx->>'rol';
 if v_rol not in ('gerente','cajero','cocina') then raise exception 'Tu puesto no hace compras.' using errcode='42501';end if;
 if coalesce(p_id,'') !~ '^[a-zA-Z0-9_-]{1,140}$' or jsonb_typeof(p_cuerpo)<>'object' or length(p_cuerpo::text)>200000
  or coalesce(p_cuerpo->>'tipo','') not in ('insumo','proveedor','pedido','falta','receta','compra','fijos') then raise exception 'Ese dato de compras no es válido.' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_cuenta::text||'|abasto|'||p_id,0));
 select * into v_row from public.documentos where cuenta_id=p_cuenta and coleccion='abasto_v1' and doc_id=p_id for update;
 v_o:=v_row.cuerpo;
 if coalesce((v_o->>'rev')::integer,0)<>coalesce(p_base,0) then
  return jsonb_build_object('conflicto',true,'row',jsonb_build_object('doc_id',p_id,'actualizado',v_row.actualizado,'cuerpo',public.rest_compras_cuerpo(v_o,v_rol)));
 end if;
 v_n:=p_cuerpo;
 if v_rol<>'gerente' then
  if v_n->>'tipo'='falta' and p_id='falta' then
   v_n:=coalesce(v_o,'{"tipo":"falta","id":"falta"}')||jsonb_build_object('items',coalesce(p_cuerpo->'items','{}'));
  elsif v_n->>'tipo'='pedido' and v_o is null then
   if jsonb_typeof(p_cuerpo->'partidas')<>'array' or jsonb_array_length(p_cuerpo->'partidas') not between 1 and 200 then raise exception 'El pedido no trae nada.' using errcode='22023';end if;
   v_out:='[]';
   for v_x in select value from jsonb_array_elements(p_cuerpo->'partidas') loop
    select cuerpo into v_ins from public.documentos where cuenta_id=p_cuenta and coleccion='abasto_v1' and doc_id='ins_'||(v_x->>'ins') and cuerpo->>'_borrado' is distinct from 'true';
    v_out:=v_out||jsonb_build_array((v_x-'costo')||jsonb_build_object('costo',coalesce((v_ins->'provs'->(p_cuerpo->>'provId')->>'precio')::numeric,0)));
   end loop;
   v_n:=jsonb_strip_nulls(jsonb_build_object('tipo','pedido','id',p_cuerpo->'id','provId',p_cuerpo->'provId','fecha',p_cuerpo->'fecha','hora',p_cuerpo->'hora','para',p_cuerpo->'para','urge',p_cuerpo->'urge','nota',p_cuerpo->'nota'))
    ||jsonb_build_object('partidas',v_out,'recepciones','[]'::jsonb,'solicita',v_ctx->'nombre','solicitaId',v_ctx->'persona',
      'credito',coalesce((select (cuerpo->>'credito')::numeric from public.documentos where cuenta_id=p_cuenta and coleccion='abasto_v1' and doc_id='prov_'||(p_cuerpo->>'provId')),0),
      'bitacora',jsonb_build_array(jsonb_build_object('id',p_cuerpo->>'id','f',p_cuerpo->>'fecha','h',p_cuerpo->>'hora','t','Lo pidió '||(v_ctx->>'nombre'))));
  elsif v_n->>'tipo'='pedido' then
   -- Sólo se agrega lo que llegó, una vez cada recepción y con el nombre de quien está en el teléfono.
   if v_o->'autoriza' is null or v_o->'cancela' is not null or v_o->'rechaza' is not null then raise exception 'Este pedido todavía no se puede recibir.' using errcode='42501';end if;
   v_n:=v_o;
   for v_x in select value from jsonb_array_elements(coalesce(p_cuerpo->'recepciones','[]')) loop
    if not exists(select 1 from jsonb_array_elements(coalesce(v_o->'recepciones','[]')) r where r->>'id'=v_x->>'id') then
     select coalesce(jsonb_object_agg(e.key,least(greatest(e.value::numeric,0),1000000)),'{}') into v_l from jsonb_each_text(coalesce(v_x->'lineas','{}')) e
      where exists(select 1 from jsonb_array_elements(v_o->'partidas') q where q->>'id'=e.key) and e.value ~ '^[0-9]+(\.[0-9]+)?$';
     v_n:=jsonb_set(v_n,'{recepciones}',coalesce(v_n->'recepciones','[]')||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id',v_x->'id','fecha',v_x->'fecha','hora',v_x->'hora','lineas',v_l,'nota',v_x->'nota','quien',v_ctx->'nombre'))));
     v_n:=jsonb_set(v_n,'{bitacora}',coalesce(v_n->'bitacora','[]')||jsonb_build_array(jsonb_build_object('id',v_x->>'id','f',v_x->>'fecha','h',v_x->>'hora','t',(v_ctx->>'nombre')||' apuntó lo que llegó')));
    end if;
   end loop;
  elsif v_n->>'tipo'='insumo' and v_o is null then
   v_n:=jsonb_strip_nulls(jsonb_build_object('tipo','insumo','id',p_cuerpo->'id','nombre',left(p_cuerpo->>'nombre',80),'area',p_cuerpo->'area','unidad',p_cuerpo->'unidad','compra',p_cuerpo->'compra','ideal',p_cuerpo->'ideal'))||'{"provs":{}}';
  else raise exception 'Eso lo cambia gerencia.' using errcode='42501';end if;
 end if;
 if v_n->>'tipo'='pedido' and coalesce(v_n->>'folio','')='' then
  insert into public.documentos as d(cuenta_id,coleccion,doc_id,cuerpo) values(p_cuenta,'rest_contadores','compras',jsonb_build_object('ultimo',1))
  on conflict(cuenta_id,coleccion,doc_id) do update set cuerpo=jsonb_set(d.cuerpo,'{ultimo}',to_jsonb(coalesce((d.cuerpo->>'ultimo')::integer,0)+1))
  returning cuerpo into v_l;
  v_n:=v_n||jsonb_build_object('folio','OC-'||lpad(v_l->>'ultimo',4,'0'));
 end if;
 v_n:=v_n||jsonb_build_object('rev',coalesce(p_base,0)+1);
 insert into public.documentos(cuenta_id,coleccion,doc_id,cuerpo) values(p_cuenta,'abasto_v1',p_id,v_n)
 on conflict(cuenta_id,coleccion,doc_id) do update set cuerpo=excluded.cuerpo returning * into v_row;
 return jsonb_build_object('ok',true,'row',jsonb_build_object('doc_id',p_id,'actualizado',v_row.actualizado,'cuerpo',public.rest_compras_cuerpo(v_row.cuerpo,v_rol)));
end $$;
revoke all on function public.rest_compras_guarda(uuid,text,text,jsonb,integer) from public;
grant execute on function public.rest_compras_guarda(uuid,text,text,jsonb,integer) to authenticated;

-- El Lab detecta con esto si ya quedó puesto.
create or replace function public.nuvoor_rest_compras_disponible()
returns boolean language sql stable as $$ select true $$;
revoke all on function public.nuvoor_rest_compras_disponible() from public;
grant execute on function public.nuvoor_rest_compras_disponible() to anon,authenticated;

commit;
select public.nuvoor_rest_compras_disponible() as compras_listas;
