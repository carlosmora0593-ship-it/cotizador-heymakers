-- ============================================================
--  113 · RESTAURANT: RENDIMIENTO DE LO QUE SE COCINA POR TANDA
--  2 ene 2027. Correr después del 112. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Para qué: la barbacoa, el menudo y todo lo que se cocina junto se pesa una
--  vez por tanda. Con esto el inventario baja la carne cruda una sola vez, con
--  lo que entra a cocinarse, y ya no con la receta de cada taco.
--  Un negocio que no use Rendimiento no nota nada: su inventario da lo mismo.
--  También deja que la cocina y la caja anoten tandas desde su propio teléfono,
--  sin ver precios. No toca ventas, cobros ni comandas.
--  Si algún día vuelves a correr el 112, corre después éste.
-- ============================================================
begin;

do $$ begin
 if to_regprocedure('public.rest_inv_calcula(uuid,integer,text,timestamptz)') is null then raise exception 'Corre primero el SQL 112 (inventario de Restaurant) y vuelve a correr este.';end if;
end $$;

-- La cuenta completa, desde cero, hasta p_hasta. p_dias agrega lo que se usó cada día (para saber qué comprar).
create or replace function public.rest_inv_calcula(p_cuenta uuid,p_dias integer,p_zona text,p_hasta timestamptz)
returns jsonb language plpgsql stable set search_path=public as $$
declare v_h bigint:=floor(extract(epoch from p_hasta)*1000);v_ini bigint;v_d bigint;v_out jsonb;
begin
 select min(t.ts) into v_ini from (
  select distinct on (e.key) e.key,public.rest_inv_num(d.cuerpo->>'ts')::bigint ts from public.documentos d,jsonb_each(case when jsonb_typeof(d.cuerpo->'items')='object' then d.cuerpo->'items' else '{}' end) e
  join public.documentos i on i.cuenta_id=p_cuenta and i.coleccion='abasto_v1' and i.doc_id='ins_'||e.key
  where d.cuenta_id=p_cuenta and d.coleccion='abasto_v1' and d.cuerpo->>'tipo' in ('conteo','base') and d.cuerpo->>'_borrado' is distinct from 'true'
   and public.rest_inv_num(d.cuerpo->>'ts')<=v_h and public.rest_inv_num(e.value->>'n') is not null and public.rest_inv_factor(e.value->>'u',i.cuerpo) is not null order by e.key,public.rest_inv_num(d.cuerpo->>'ts') desc) t;
 v_d:=v_h-greatest(0,least(coalesce(p_dias,0),120))::bigint*86400000;
 v_ini:=least(coalesce(v_ini,v_d),v_d);

 with ab as materialized (
  select d.doc_id,d.cuerpo c from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='abasto_v1' and d.cuerpo->>'_borrado' is distinct from 'true'
 ), ins as materialized (
  select c->>'id' id,c,public.rest_inv_llano(c->>'nombre') nom from ab where c->>'tipo'='insumo' and c->>'id' is not null
 ), ult as materialized (
  select distinct on (e.key) e.key ins,public.rest_inv_num(a.c->>'ts')::bigint ts,a.c->>'tipo' tipo,public.rest_inv_num(e.value->>'n')*public.rest_inv_factor(e.value->>'u',i.c) n
  from ab a cross join lateral jsonb_each(case when jsonb_typeof(a.c->'items')='object' then a.c->'items' else '{}' end) e join ins i on i.id=e.key
  where a.c->>'tipo' in ('conteo','base') and public.rest_inv_num(a.c->>'ts')<=v_h and public.rest_inv_num(e.value->>'n') is not null and public.rest_inv_factor(e.value->>'u',i.c) is not null
  order by e.key,public.rest_inv_num(a.c->>'ts') desc,a.doc_id desc
 ), ver as (
  -- cada receta con sus versiones: lo que ya se vendió se queda con la receta de ese momento
  select a.c->>'id' plat,v.x->'ings' ings,coalesce(public.rest_inv_num(v.x->>'hasta')::bigint,9000000000000000) hasta
  from ab a left join ab h on h.doc_id='ver_'||(a.c->>'id') and h.c->>'tipo'='version'
  cross join lateral jsonb_array_elements(case when jsonb_typeof(h.c->'antes')='array' then h.c->'antes' else '[]' end||jsonb_build_array(jsonb_build_object('ings',a.c->'ings'))) v(x) where a.c->>'tipo'='receta'
 ), ver2 as (
  select plat,ings,hasta,coalesce(lag(hasta) over (partition by plat order by hasta),0) desde from ver
 ), rec as materialized (
  select v.plat,v.desde,v.hasta,i.id ins,sum(public.rest_inv_num(g.x->>'cant')*public.rest_inv_factor(g.x->>'unidad',i.c)/(1-least(95,greatest(0,coalesce(public.rest_inv_num(g.x->>'merma'),0)))/100)) q
  from ver2 v cross join lateral jsonb_array_elements(case when jsonb_typeof(v.ings)='array' then v.ings else '[]' end) g(x)
  cross join lateral (select z.id,z.c from ins z where z.id=g.x->>'insId' or z.nom=public.rest_inv_llano(g.x->>'nombre') order by (z.id=g.x->>'insId') desc nulls last,z.id limit 1) i
  where public.rest_inv_num(g.x->>'cant')>0 and public.rest_inv_factor(g.x->>'unidad',i.c) is not null and coalesce(g.x->>'ren','')=''
  group by 1,2,3,4
 ), opc as materialized (
  select a.c->>'id' id,i.id ins,sum(public.rest_inv_num(g.x->>'cant')*public.rest_inv_factor(g.x->>'unidad',i.c)) q
  from ab a cross join lateral jsonb_array_elements(case when jsonb_typeof(a.c->'ings')='array' then a.c->'ings' else '[]' end) g(x) join ins i on i.id=g.x->>'insId'
  where a.c->>'tipo'='opcion' and public.rest_inv_num(g.x->>'cant')>0 and public.rest_inv_factor(g.x->>'unidad',i.c) is not null group by 1,2
 ), qui as materialized (
  select a.c->>'id' id,q.x ins from ab a cross join lateral jsonb_array_elements_text(case when jsonb_typeof(a.c->'quita')='array' then a.c->'quita' else '[]' end) q(x) where a.c->>'tipo'='opcion'
 ), lin as materialized (
  select d.doc_id,d.cuerpo c,coalesce(public.rest_inv_num(d.cuerpo->>'enviadaTs'),public.rest_inv_num(d.cuerpo->>'ts'),floor(extract(epoch from d.actualizado)*1000))::bigint ts,coalesce(d.cuerpo->>'enviada','')<>'' mandada
  from public.documentos d where d.cuenta_id=p_cuenta and d.coleccion='rest_lineas' and d.actualizado>=to_timestamp(v_ini/1000.0)-interval '1 day'
 ), usa as materialized (
  select l.c->>'platId' plat,l.c->'mods' mods,l.ts,public.rest_inv_num(l.c->>'cant') cant,false cocina from lin l
  where l.c ? 'platId' and l.c->>'tipo' is distinct from 'cancelacion' and l.c->>'cancelada' is distinct from 'true' and l.ts>=v_ini and l.ts<=v_h
   and (l.mandada or exists(select 1 from public.documentos k where k.cuenta_id=p_cuenta and k.coleccion='rest_comandas' and k.doc_id=regexp_replace(l.doc_id,'linea_.*$','comanda_'||(l.c->>'comandaId')) and k.cuerpo->>'estado'='cobrada'))
  union all
  -- lo que se canceló ya preparado: el ingrediente sí se usó
  select o.cuerpo->>'platId',o.cuerpo->'mods',t.ts,public.rest_inv_num(x.c->>'cant'),true
  from lin x join public.documentos o on o.cuenta_id=p_cuenta and o.coleccion='rest_lineas' and o.doc_id=regexp_replace(x.doc_id,'cancelacion_.*$','linea_'||(x.c->>'linId'))
  cross join lateral (select coalesce(public.rest_inv_num(o.cuerpo->>'enviadaTs'),public.rest_inv_num(o.cuerpo->>'ts'),floor(extract(epoch from o.actualizado)*1000))::bigint ts) t
  where x.c->>'tipo'='cancelacion' and x.c->>'merma'='true' and coalesce(o.cuerpo->>'enviada','')<>'' and t.ts>=v_ini and t.ts<=v_h
 ), rin as materialized (
  -- lo que se lleva por tanda: qué platillos salen de ahí, de qué insumos y desde cuándo
  select coalesce(public.rest_inv_num(a.c->>'desde')::bigint,0) de,coalesce(nullif(public.rest_inv_num(a.c->>'baja')::bigint,0),9000000000000000) hasta,case when jsonb_typeof(a.c->'plats')='object' then a.c->'plats' else '{}' end plats,case when jsonb_typeof(a.c->'ins')='array' then a.c->'ins' else '[]' end ins
  from ab a where a.c->>'tipo'='rinde'
 ), con as materialized (
  select r.ins,u.ts,u.cocina,u.cant*r.q q from usa u join rec r on r.plat=u.plat and u.ts>=r.desde and u.ts<r.hasta
   where not exists(select 1 from rin where u.ts>=rin.de and u.ts<rin.hasta and rin.plats ? u.plat and rin.ins ? r.ins) and (jsonb_typeof(u.mods) is distinct from 'array' or jsonb_array_length(u.mods)=0 or not exists(select 1 from jsonb_array_elements(u.mods) m join qui on qui.id=m->>'opcionId' where qui.ins=r.ins))
  union all
  select o.ins,u.ts,u.cocina,u.cant*o.q from usa u cross join lateral jsonb_array_elements(case when jsonb_typeof(u.mods)='array' then u.mods else '[]' end) m join opc o on o.id=m->>'opcionId'
   where not exists(select 1 from rin where u.ts>=rin.de and u.ts<rin.hasta and rin.plats ? u.plat and rin.ins ? o.ins)
  union all
  -- lo que entró a cocinarse baja una sola vez, al pesarlo
  select i.id,public.rest_inv_num(e.x->>'ts')::bigint,false,public.rest_inv_num(k.value)
  from ab a cross join lateral jsonb_array_elements(case when jsonb_typeof(a.c->'entra')='array' then a.c->'entra' else '[]' end) e(x)
  cross join lateral jsonb_each_text(case when jsonb_typeof(e.x->'ins')='object' then e.x->'ins' else '{}' end) k join ins i on i.id=k.key
  where a.c->>'tipo'='tanda' and public.rest_inv_num(k.value)>0 and public.rest_inv_num(e.x->>'ts')<=v_h
 ), lle as (
  -- lo que llegó de los pedidos, en la medida del insumo
  select i.id ins,coalesce(public.rest_inv_num(r.x->>'ts')::bigint,floor(extract(epoch from ((r.x->>'fecha')||' '||coalesce(nullif(r.x->>'hora',''),'12:00'))::timestamp at time zone p_zona)*1000)::bigint) ts,
   public.rest_inv_num(r.x->'lineas'->>(p.x->>'id'))*coalesce(public.rest_inv_num(r.x->'trae'->>(p.x->>'id')),public.rest_inv_factor(p.x->>'unidad',i.c),0) q
  from ab a cross join lateral jsonb_array_elements(case when jsonb_typeof(a.c->'recepciones')='array' then a.c->'recepciones' else '[]' end) r(x)
  cross join lateral jsonb_array_elements(case when jsonb_typeof(a.c->'partidas')='array' then a.c->'partidas' else '[]' end) p(x) join ins i on i.id=p.x->>'ins'
  where a.c->>'tipo'='pedido' and r.x->>'fecha' ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(r.x->>'hora','') ~ '^(\d{1,2}:\d{2})?$' and public.rest_inv_num(r.x->'lineas'->>(p.x->>'id'))>0
  union all
  -- las compras que se apuntan a mano en Costos
  select i.id,coalesce(public.rest_inv_num(a.c->>'ts')::bigint,floor(extract(epoch from ((a.c->>'fecha')||' 12:00')::timestamp at time zone p_zona)*1000)::bigint),public.rest_inv_num(a.c->>'cant')*public.rest_inv_factor(a.c->>'unidad',i.c)
  from ab a join ins i on i.nom=public.rest_inv_llano(a.c->>'insumo') where a.c->>'tipo'='compra' and a.c->>'fecha' ~ '^\d{4}-\d{2}-\d{2}$' and public.rest_inv_num(a.c->>'cant')>0 and public.rest_inv_factor(a.c->>'unidad',i.c) is not null
 ), mer as (
  select i.id ins,public.rest_inv_num(a.c->>'ts')::bigint ts,public.rest_inv_num(a.c->>'cant')*public.rest_inv_factor(a.c->>'unidad',i.c) q from ab a join ins i on i.id=a.c->>'ins' where a.c->>'tipo'='merma' and public.rest_inv_num(a.c->>'cant')>0
 ), a1 as (select c.ins,sum(c.q) filter (where not c.cocina) venta,sum(c.q) filter (where c.cocina) cocina from con c join ult u on u.ins=c.ins and c.ts>u.ts group by 1
 ), a2 as (select l.ins,sum(l.q) q from lle l join ult u on u.ins=l.ins and l.ts>u.ts and l.ts<=v_h group by 1
 ), a3 as (select m.ins,sum(m.q) q from mer m join ult u on u.ins=m.ins and m.ts>u.ts and m.ts<=v_h group by 1)
 select jsonb_build_object('ahora',v_h,'tandas',true,
  'existe',coalesce((select jsonb_object_agg(u.ins,jsonb_build_object('n',round(u.n+coalesce(a2.q,0)-coalesce(a1.venta,0)-coalesce(a1.cocina,0)-coalesce(a3.q,0),4),'base',round(u.n,4),'ts',u.ts,'tipo',u.tipo,
    'llego',round(coalesce(a2.q,0),4),'venta',round(coalesce(a1.venta,0),4),'cocina',round(coalesce(a1.cocina,0),4),'merma',round(coalesce(a3.q,0),4)))
   from ult u left join a1 using(ins) left join a2 using(ins) left join a3 using(ins)),'{}'),
  'dias',case when coalesce(p_dias,0)<=0 then '[]' else coalesce((select jsonb_agg(jsonb_build_array(z.ins,z.f,round(z.v,4),round(z.k,4)) order by z.f,z.ins) from (
    select ins,to_char(to_timestamp(ts/1000.0) at time zone p_zona,'YYYY-MM-DD') f,coalesce(sum(q) filter (where not cocina),0) v,coalesce(sum(q) filter (where cocina),0) k from con where ts>=v_d group by 1,2) z),'[]') end,
  'sinReceta',case when coalesce(p_dias,0)<=0 then '[]' else coalesce((select jsonb_agg(jsonb_build_array(z.plat,z.n) order by z.n desc,z.plat) from (
    select u.plat,sum(u.cant) n from usa u where u.ts>=v_h-28::bigint*86400000 and not exists(select 1 from rec r where r.plat=u.plat) and not exists(select 1 from rin where rin.hasta=9000000000000000 and rin.plats ? u.plat) group by 1 order by 2 desc limit 200) z),'[]') end,
  'primera',case when coalesce(p_dias,0)<=0 then null else (select min(ts) from usa where ts>=v_d) end) into v_out;
 return v_out;
end $$;
revoke all on function public.rest_inv_calcula(uuid,integer,text,timestamptz) from public,anon,authenticated;

-- El personal en su teléfono: qué se cocina y sus tandas, sin lo que costó.
do $$ declare d text;v_a text;v_b text;
begin
 d:=pg_get_functiondef('public.rest_compras_cuerpo(jsonb,text)'::regprocedure);v_a:='when p_cuerpo->>''tipo''=''insumo'' then';
 if d not like '%''rinde''%' then
  if position(v_a in d)=0 then raise exception 'Corre primero el SQL 111 (compras de Restaurant) y vuelve a correr este.';end if;
  execute replace(d,v_a,'when p_cuerpo->>''tipo'' in (''rinde'',''tanda'') then p_cuerpo-''costo''-''precio'''||chr(10)||'  '||v_a);
 end if;
 d:=pg_get_functiondef('public.rest_compras_lee(uuid,text,timestamptz)'::regprocedure);v_a:='(''insumo'',''proveedor'',''pedido'',''falta'')';
 if d not like '%''rinde''%' then
  if position(v_a in d)=0 then raise exception 'Corre primero el SQL 111 (compras de Restaurant) y vuelve a correr este.';end if;
  execute replace(d,v_a,'(''insumo'',''proveedor'',''pedido'',''falta'',''rinde'',''tanda'')');
 end if;
 -- Anotar una tanda: queda con el nombre de quien está en el teléfono. No puede cambiar lo que costó ni borrarla.
 d:=pg_get_functiondef('public.rest_compras_guarda(uuid,text,text,jsonb,integer)'::regprocedure);v_a:='''base'',''version'')';v_b:='elsif v_n->>''tipo''=''insumo'' and v_o is null then';
 if d not like '%''rinde''%' then
  if position(v_a in d)=0 or position(v_b in d)=0 then raise exception 'Corre primero el SQL 112 (inventario de Restaurant) y vuelve a correr este.';end if;
  d:=replace(d,v_a,'''base'',''version'',''rinde'',''tanda'')');
  execute replace(d,v_b,$x$elsif v_n->>'tipo'='tanda' and p_id='tan_'||coalesce(v_n->>'id','') then
   if not exists(select 1 from public.documentos where cuenta_id=p_cuenta and coleccion='abasto_v1' and doc_id='ren_'||coalesce(v_n->>'ren','') and cuerpo->>'_borrado' is distinct from 'true') then raise exception 'Gerencia todavía no escoge qué se cocina por tanda.' using errcode='22023';end if;
   if v_o is not null and (v_o->>'ren' is distinct from v_n->>'ren' or v_o->>'_borrado'='true') then raise exception 'Esa tanda ya no se puede cambiar.' using errcode='42501';end if;
   if v_o->'cierra' is not null and v_o->'cierra'->>'f' is distinct from v_n->'cierra'->>'f' then raise exception 'Esa tanda ya quedó cerrada. La corrige gerencia.' using errcode='42501';end if;
   v_n:=(v_n-'precio'-'_borrado')||case when v_o ? 'precio' then jsonb_build_object('precio',v_o->'precio') else '{}' end;
   if v_o is null then v_n:=v_n||jsonb_build_object('q',v_ctx->'nombre');end if;
   if v_n ? 'cierra' and v_o->'cierra' is null then v_n:=jsonb_set(v_n,'{cierra,q}',v_ctx->'nombre');end if;
  $x$||v_b);
 end if;
end $$;

-- El Lab detecta con esto si ya quedó puesto.
create or replace function public.nuvoor_rest_rendimiento_disponible()
returns boolean language sql stable as $$ select true $$;
revoke all on function public.nuvoor_rest_rendimiento_disponible() from public;
grant execute on function public.nuvoor_rest_rendimiento_disponible() to anon,authenticated;

notify pgrst, 'reload schema';
commit;
select public.nuvoor_rest_rendimiento_disponible() as rendimiento_listo;
